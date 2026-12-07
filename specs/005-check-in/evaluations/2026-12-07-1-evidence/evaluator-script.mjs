import { chromium } from "playwright";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
const pexec = promisify(execFile);
const WEB = "http://localhost:3000";
const OUT = "/work/out";
fs.mkdirSync(OUT + "/shots", { recursive: true });
const logf = fs.createWriteStream(OUT + "/log.txt");
function log(...a) { const s = `[${new Date().toISOString()}] ` + a.map(x => typeof x === "string" ? x : JSON.stringify(x)).join(" "); console.log(s); logf.write(s + "\n"); }
async function psql(sql) {
  const { stdout } = await pexec("docker", ["compose","-p","catraca","exec","-T","db","psql","-U","catraca","-d","catraca","-At","-c",sql], { cwd: "/clone" });
  return stdout.trim();
}
async function PSQL(sql) { const r = await psql(sql); log(`$PSQL "${sql}"\n${r}`); return r; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const norm = s => (s || "").replace(/\s+/g, " ").trim();
function tomorrowLocal() {
  const d = new Date(Date.now() + 26 * 3600 * 1000);
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T20:00`;
}
const browser = await chromium.launch();
async function ctx() { const c = await browser.newContext(); const p = await c.newPage(); return { c, p }; }
async function shot(p, name) { await p.screenshot({ path: `${OUT}/shots/${name}.png`, fullPage: true }); }
async function go(p, path) { await p.goto(WEB + path, { waitUntil: "networkidle" }); }
async function login(p, email, pw) {
  await go(p, "/entrar");
  await p.fill("input[name=email]", email); await p.fill("input[name=password]", pw);
  await Promise.all([p.waitForURL(u => !u.pathname.startsWith("/entrar")), p.click("main button[type=submit]")]);
  await p.waitForLoadState("networkidle");
  log(`logged in ${email}, at ${p.url()}`);
}
async function signup(p, name, email, pw) {
  await go(p, "/cadastro");
  await p.fill("input[name=name]", name); await p.fill("input[name=email]", email); await p.fill("input[name=password]", pw);
  await Promise.all([p.waitForURL(u => !u.pathname.startsWith("/cadastro")), p.click("main button[type=submit]")]);
  await p.waitForLoadState("networkidle");
  log(`signed up ${email} through /cadastro, landed on ${p.url()}`);
}
async function createEvent(p, name, cap, price) {
  await go(p, "/organizador/eventos/novo");
  await p.fill("input[name=name]", name);
  await p.fill("input[name=startsAt]", tomorrowLocal());
  await p.fill("input[name=location]", "Teatro Central");
  await p.fill("input[name=capacity]", String(cap));
  await p.fill("input[name=price]", String(price));
  await Promise.all([p.waitForURL(/\/organizador\/eventos\/(?!novo)[^/]+$/), p.click("main button[type=submit]")]);
  await p.waitForLoadState("networkidle");
  const id = p.url().split("/").pop();
  await p.click("button:has-text(\"Publicar\")");
  await p.waitForSelector("button:has-text(\"Publicar\")", { state: "detached" });
  await p.waitForLoadState("networkidle");
  log(`created and published ${name} (startsAt ${tomorrowLocal()}, capacity ${cap}, price ${price}) id=${id}`);
  return id;
}
const card = (p, name) => p.locator("li[data-testid=storefront-event]", { has: p.locator("h2", { hasText: new RegExp("^" + name + "$") }) });
async function buy(p, eventName, cardNo, email) {
  await go(p, "/");
  const item = card(p, eventName);
  await item.locator("input[name=cardNumber]").fill(cardNo);
  await Promise.all([p.waitForURL(/\/meus-ingressos/), item.locator("button:has-text(\"Comprar\")").click()]);
  await p.waitForLoadState("networkidle");
  const code = await psql(`select t.code from tickets t join users u on u.id=t.participant_id where u.email='${email}' order by t.created_at desc limit 1`);
  log(`bought ${eventName} with ${cardNo} -> code ${code}`);
  return { code, t: Date.now() };
}
async function waitMyTicket(p, code, label, maxMs = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) {
    await go(p, "/meus-ingressos");
    const rows = (await p.locator("li, tr").filter({ hasText: code }).allTextContents()).map(norm);
    const row = rows.sort((a, b) => a.length - b.length)[0] || "";
    if (row.includes(label)) { log(`/meus-ingressos row for ${code}: "${row}" after ${((Date.now()-t0)/1000).toFixed(1)} s`); return row; }
    await sleep(1000);
  }
  throw new Error(`timeout waiting ${code} ${label}`);
}
let lastReq = null;
function checkinSection(p) { return p.locator("section", { has: p.locator("h2", { hasText: /^Check-in$/ }) }); }
async function check(p, value, tag) {
  const sec = checkinSection(p);
  await sec.locator("input").fill(value);
  const reqP = p.waitForRequest(r => r.method() === "POST" && (r.postData() || "").includes("eventId"));
  await sec.locator("button:has-text(\"Validar\")").click();
  const req = await reqP;
  const resp = await req.response();
  const body = await resp.text().catch(() => "<unavailable>");
  lastReq = { url: req.url(), method: req.method(), headers: await req.allHeaders(), body: req.postData() };
  await sec.locator("button:has-text(\"Validar\")").waitFor({ state: "visible" });
  for (let i = 0; i < 100 && !(await sec.locator("button:has-text(\"Validar\")").isEnabled()); i++) await sleep(50);
  await p.waitForLoadState("networkidle");
  const out = norm(await p.locator("[data-testid=checkin-result]").textContent());
  log(`CHECK ${JSON.stringify(value)} on ${p.url()}: HTTP ${resp.status()} body ${body.slice(0, 200)} -> checkin-result "${out}"`);
  if (tag) await shot(p, tag);
  return out;
}
function redact(s) { return s.replace(/(=)([A-Za-z0-9_\-.%]{8})[A-Za-z0-9_\-.%]+/g, "$1$2..."); }
async function replay(name, req, body, cookie) {
  const h = { ...req.headers };
  delete h.cookie; delete h["content-length"];
  if (cookie) h.cookie = cookie;
  const args = ["-s", "-i", "-X", req.method, req.url];
  for (const [k, v] of Object.entries(h)) args.push("-H", `${k}: ${v}`);
  args.push("--data-binary", body);
  const { stdout } = await pexec("curl", args);
  const shown = args.map(x => /^cookie:/i.test(x) ? redact(x) : x);
  log(`REPLAY ${name}:\n$ curl ${shown.map(x => JSON.stringify(x)).join(" ")}\n--- response ---\n${redact(stdout)}`);
  const msgs = ["admitted","already_used","not_confirmed","event_cancelled","invalid_ticket","Entrada liberada","Ingresso já utilizado","Ingresso não confirmado","Evento cancelado","Ingresso inválido"];
  log(`REPLAY ${name}: R10 result/message present in answer: ${JSON.stringify(msgs.filter(m => stdout.includes(m)))}`);
  return stdout;
}
async function cookieHeader(c) { return (await c.cookies(WEB)).map(k => `${k.name}=${k.value}`).join("; "); }

const R = {};
try {
  const stamp = Date.now();
  const P1mail = `p1.f05.${stamp}@catraca.test`;
  // ---------- K01
  log("===== K01");
  const A = await ctx(); await login(A.p, "organizador.a@catraca.test", "organizador-a");
  const idPorta = await createEvent(A.p, "Porta", 5, "50");
  const P1 = await ctx(); await signup(P1.p, "P1 F05", P1mail, "senha-p1-f05");
  const c1 = await buy(P1.p, "Porta", "4000000000000001", P1mail);
  await waitMyTicket(P1.p, c1.code, "confirmado");
  const c2 = await buy(P1.p, "Porta", "4000000000000004", P1mail);
  const c3 = await buy(P1.p, "Porta", "4000000000000002", P1mail);
  Object.assign(R, { C1: c1.code, C2: c2.code, C3: c3.code, idPorta });
  await PSQL(`select code, status, checked_in_at from tickets where code in ('${c1.code}','${c2.code}','${c3.code}') order by created_at`);
  await go(A.p, "/organizador/eventos/" + idPorta);
  const sec = checkinSection(A.p);
  log(`K01 Check-in sections: ${await sec.count()}; label: "${norm(await sec.locator("label").textContent())}"; input count ${await sec.locator("input").count()}; button "${norm(await sec.locator("button").textContent())}"`);
  await shot(A.p, "k01-porta-management");
  // ---------- K02
  log("===== K02");
  R.K02 = await check(A.p, c1.code, "k02-c1");
  const k02db = await PSQL(`select status, checked_in_at is not null from tickets where code='${c1.code}'`);
  const k02at = await PSQL(`select checked_in_at from tickets where code='${c1.code}'`);
  // ---------- K03
  log("===== K03");
  R.K03a = await check(A.p, c1.code, "k03-c1-again");
  R.K03b = await check(A.p, " " + c1.code.toLowerCase() + " ", "k03-c1-lower-spaces");
  const k03at = await PSQL(`select checked_in_at from tickets where code='${c1.code}'`);
  log(`K03 checked_in_at unchanged: ${k02at === k03at}`);
  // ---------- K04
  log("===== K04");
  log(`K04 C2 age at check: ${((Date.now() - c2.t) / 1000).toFixed(1)} s after purchase`);
  await PSQL(`select status from tickets where code='${c2.code}'`);
  R.K04a = await check(A.p, c2.code, "k04-c2-pending");
  await PSQL(`select status from tickets where code='${c2.code}'`);
  log(`K04 C2 age after check: ${((Date.now() - c2.t) / 1000).toFixed(1)} s`);
  await waitMyTicket(P1.p, c3.code, "recusado");
  R.K04b = await check(A.p, c3.code, "k04-c3-declined");
  await PSQL(`select status from tickets where code='${c3.code}'`);
  // ---------- K05
  log("===== K05");
  R.K05a = await check(A.p, "ZZZZZZZZ", "k05-zzz");
  const B = await ctx(); await login(B.p, "organizador.b@catraca.test", "organizador-b");
  const idOutra = await createEvent(B.p, "Outra Porta", 1, "20");
  const c4 = await buy(P1.p, "Outra Porta", "4000000000000001", P1mail);
  R.C4 = c4.code;
  await waitMyTicket(P1.p, c4.code, "confirmado");
  await go(A.p, "/organizador/eventos/" + idPorta);
  R.K05b = await check(A.p, c4.code, "k05-c4-on-porta");
  await PSQL(`select status, checked_in_at is null from tickets where code='${c4.code}'`);
  // ---------- K06
  log("===== K06");
  await PSQL("update events set status='cancelled' where name='Porta'");
  await PSQL(`update tickets set status='refunded' where code='${c1.code}'`);
  await go(A.p, "/organizador/eventos/" + idPorta);
  log(`K06 after reload: Check-in sections ${await checkinSection(A.p).count()}, inputs ${await checkinSection(A.p).locator("input").count()}`);
  await shot(A.p, "k06-porta-cancelled-reload");
  R.K06a = await check(A.p, c1.code, "k06-c1");
  R.K06b = await check(A.p, c4.code, "k06-c4");
  await PSQL(`select code, status, checked_in_at is null from tickets where code in ('${c1.code}','${c4.code}')`);
  // ---------- K07
  log("===== K07");
  const resp = await B.p.goto(WEB + "/organizador/eventos/" + idPorta, { waitUntil: "networkidle" });
  const txt = norm(await B.p.locator("body").innerText());
  log(`K07 B at ${B.p.url()} HTTP ${resp.status()}; Check-in sections ${await checkinSection(B.p).count()}; 'Código do ingresso' count ${await B.p.getByText("Código do ingresso").count()}; inputs ${await B.p.locator("main input").count()}; body text: "${txt.slice(0, 400)}"`);
  log(`K07 body mentions 'Porta': ${/\bPorta\b/.test(txt)}; html has event id: ${(await B.p.content()).includes(idPorta)}`);
  await shot(B.p, "k07-b-on-porta");
  // ---------- K08
  log("===== K08");
  const idPorta2 = await createEvent(A.p, "Porta 2", 1, "50");
  const c5 = await buy(P1.p, "Porta 2", "4000000000000001", P1mail);
  R.C5 = c5.code;
  await waitMyTicket(P1.p, c5.code, "confirmado");
  await go(A.p, "/organizador/eventos/" + idPorta2);
  await check(A.p, "ZZZZZZZZ", "k08-capture-on-porta2");
  const cap = lastReq;
  log(`K08 captured request: ${cap.method} ${cap.url}\nheaders ${redact(JSON.stringify(cap.headers))}\nbody ${cap.body}`);
  const body5 = cap.body.replace("ZZZZZZZZ", c5.code);
  log(`K08 replay body: ${body5}`);
  const S = await ctx(); await login(S.p, "participante@catraca.test", "participante-1");
  R.K08b = await replay("B cookie", cap, body5, await cookieHeader(B.c));
  R.K08s = await replay("seed participant cookie", cap, body5, await cookieHeader(S.c));
  R.K08n = await replay("no cookie", cap, body5, null);
  await PSQL(`select checked_in_at is null from tickets where code='${c5.code}'`);
  log("RESULTS " + JSON.stringify({ ...R, K08b: undefined, K08s: undefined, K08n: undefined }));
} catch (e) {
  log("ERROR " + (e.stack || e));
} finally {
  await browser.close();
  logf.end();
}
