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
const norm = s => s.replace(/\s+/g, " ").trim();

// Reads the ticket status every 0.5 s from t0 until stop(status) or maxMs.
function poll(code, t0, maxMs, stop) {
  return new Promise(resolve => {
    const reads = []; let k = 0; let done = false; let inflight = 0; let finished = false;
    const finish = () => { if (finished) return; finished = true; reads.sort((a,b)=>a.launch-b.launch); resolve(reads); };
    const tick = () => {
      if (done) return;
      const launch = (Date.now() - t0) / 1000;
      inflight++;
      psql(`select status from tickets where code='${code}'`).then(st => {
        reads.push({ launch, end: (Date.now() - t0) / 1000, st });
        inflight--;
        if (stop(st)) done = true;
        if (done && inflight === 0) finish();
      });
      k++;
      if (k * 500 > maxMs) { done = true; const w = setInterval(() => { if (inflight === 0) { clearInterval(w); finish(); } }, 50); return; }
      setTimeout(tick, Math.max(0, t0 + k * 500 - Date.now()));
    };
    tick();
  });
}
function summarizePoll(name, reads, target) {
  const lines = reads.map(r => `+${r.launch.toFixed(2)}s (returned +${r.end.toFixed(2)}s) ${r.st}`);
  const first = reads.find(r => r.st === target);
  log(`TIMING ${name}:\n` + lines.join("\n") + `\nFirst '${target}': ${first ? "read launched at +" + first.launch.toFixed(2) + "s, returned +" + first.end.toFixed(2) + "s" : "none"}`);
}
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
async function createEvent(p, name, cap, price, publish) {
  await go(p, "/organizador/eventos/novo");
  await p.fill("input[name=name]", name);
  await p.fill("input[name=startsAt]", tomorrowLocal());
  await p.fill("input[name=location]", "Teatro Central");
  await p.fill("input[name=capacity]", String(cap));
  await p.fill("input[name=price]", String(price));
  await Promise.all([p.waitForURL(/\/organizador\/eventos\/(?!novo)[^/]+$/), p.click("main button[type=submit]")]);
  await p.waitForLoadState("networkidle");
  const id = p.url().split("/").pop();
  if (publish) {
    await p.click("button:has-text(\"Publicar\")");
    await p.waitForSelector("button:has-text(\"Publicar\")", { state: "detached" });
    await p.waitForLoadState("networkidle");
  }
  log(`created event ${name} (startsAt ${tomorrowLocal()}, capacity ${cap}, price ${price}) id=${id} published=${publish}`);
  return id;
}
const cancelBtn = p => p.locator("button", { hasText: "Cancelar evento" });
async function mgmt(p, id, label) {
  await go(p, "/organizador/eventos/" + id);
  const main = norm(await p.locator("main").innerText());
  const info = { url: p.url(), cancelButtons: await cancelBtn(p).count(), publishButtons: await p.locator("button", { hasText: /^Publicar$/ }).count(), saveButtons: await p.locator("button", { hasText: "Salvar alterações" }).count(), nameInputs: await p.locator("input[name=name]").count(), forms: await p.locator("main form").count() };
  log(`management page ${label} (${id}):`, info, "main text:", main);
  await shot(p, label);
  return { ...info, main };
}
const card = (p, name) => p.locator("li[data-testid=storefront-event]", { has: p.locator("h2", { hasText: new RegExp("^" + name + "$") }) });
function redact(s) { return s.replace(/(=)([A-Za-z0-9_\-.%]{8})[A-Za-z0-9_\-.%]+/g, "$1$2..."); }
async function reqInfo(req) {
  const resp = await req.response();
  const body = await resp.text().catch(() => "<unavailable>");
  return { url: req.url(), method: req.method(), headers: await req.allHeaders(), body: req.postData(), status: resp.status(), respBody: body };
}
function showReq(r) { return { url: r.url, method: r.method, headers: { ...r.headers, cookie: redact(r.headers.cookie || "") }, body: r.body, status: r.status, respBody: r.respBody.slice(0, 400) }; }
let purchaseReq = null;
async function buy(p, eventName, cardNo, capture = false) {
  const item = card(p, eventName);
  await item.locator("input[name=cardNumber]").fill(cardNo);
  const reqP = p.waitForRequest(r => r.method() === "POST" && (r.postData() || "").includes("cardNumber"));
  await item.locator("button:has-text(\"Comprar\")").click();
  const info = await reqInfo(await reqP);
  const t = Date.now();
  if (capture) purchaseReq = info;
  log(`purchase ${eventName} card ${cardNo}: HTTP ${info.status} body ${info.respBody.slice(0, 300)}`);
  await p.waitForURL(/\/meus-ingressos/); await p.waitForLoadState("networkidle");
  return t;
}
async function newestCode(email) { return psql(`select t.code from tickets t join users u on u.id=t.participant_id where u.email='${email}' order by t.created_at desc limit 1`); }
async function replay(name, base, { body, cookie, removeCookie } = {}) {
  const h = { ...base.headers };
  if (cookie !== undefined) h.cookie = cookie;
  if (removeCookie) delete h.cookie;
  const args = ["-s", "-i", "-X", base.method, base.url];
  for (const [k, v] of Object.entries(h)) { if (k === "content-length") continue; args.push("-H", `${k}: ${v}`); }
  args.push("--data-binary", body ?? base.body);
  const { stdout } = await pexec("curl", args);
  const shown = args.map(x => /^cookie:/i.test(x) ? redact(x) : x);
  log(`REPLAY ${name}:\n$ curl ${shown.map(x => JSON.stringify(x)).join(" ")}\n--- response ---\n${stdout}`);
  return stdout;
}
const cookieOf = async c => (await c.cookies(WEB)).map(k => `${k.name}=${k.value}`).join("; ");

try {
// ---------- X01
log("===== X01");
const A = await ctx(); await login(A.p, "organizador.a@catraca.test", "organizador-a");
const idRasc = await createEvent(A.p, "Fim Rascunho", 5, "50", false);
const idShow = await createEvent(A.p, "Fim Show", 5, "50", true);
await PSQL("select name, status, capacity, price_cents, starts_at from events where name like 'Fim %' order by name");
await mgmt(A.p, idRasc, "x01-fim-rascunho");
await mgmt(A.p, idShow, "x01-fim-show");
// ---------- X02
log("===== X02");
const P1mail = `p1.f06.${Date.now()}@catraca.test`;
const P1 = await ctx(); await signup(P1.p, "Participante Um", P1mail, "senha-p1-123");
await go(P1.p, "/");
const tK5 = await buy(P1.p, "Fim Show", "4000000000000003", true); const K5 = await newestCode(P1mail);
log("captured purchase request:", showReq(purchaseReq));
await go(P1.p, "/"); await buy(P1.p, "Fim Show", "4000000000000001"); const K6 = await newestCode(P1mail);
await go(P1.p, "/"); await buy(P1.p, "Fim Show", "4000000000000002"); const K7 = await newestCode(P1mail);
log("K5,K6,K7 =", K5, K6, K7, `elapsed since K5 purchase: ${((Date.now()-tK5)/1000).toFixed(2)} s`);
for (let i = 0; i < 60; i++) {
  const s = await psql(`select code||'='||status from tickets where code in ('${K5}','${K6}','${K7}') order by code`);
  log(`wait read +${((Date.now()-tK5)/1000).toFixed(2)}s since K5: ${s.replace(/\n/g, ", ")}`);
  if (s.includes(`${K6}=confirmed`) && s.includes(`${K7}=declined`)) break;
  await sleep(500);
}
await PSQL(`select code, status, gateway_outcome, gateway_due_at from tickets where code in ('${K5}','${K6}','${K7}') order by created_at`);
await go(A.p, "/organizador/eventos/" + idShow);
const cancelReqP = A.p.waitForRequest(r => r.method() === "POST" && (r.postData() || "").includes(idShow));
const T0 = Date.now();
await cancelBtn(A.p).click();
log(`T0: pressed Cancelar evento at ${new Date(T0).toISOString()}, ${((T0-tK5)/1000).toFixed(2)} s after the K5 purchase`);
const pollK6 = poll(K6, T0, 15000, s => s !== "confirmed");
const pollK5 = poll(K5, T0, 15000, s => s !== "pending");
const cancelReq = await reqInfo(await cancelReqP);
log("captured cancel request:", showReq(cancelReq));
await cancelBtn(A.p).waitFor({ state: "detached" });
await A.p.waitForLoadState("networkidle");
log("after cancel: Cancelar evento buttons:", await cancelBtn(A.p).count(), "; main text:", norm(await A.p.locator("main").innerText()));
await shot(A.p, "x02-fim-show-cancelado");
await PSQL("select status from events where name='Fim Show'");
// ---------- X03
log("===== X03");
summarizePoll(`X03 K6 ${K6}`, await pollK6, "refunded");
summarizePoll(`X03 K5 ${K5}`, await pollK5, "cancelled");
await PSQL(`select status from tickets where code='${K7}'`);
await go(P1.p, "/meus-ingressos");
const rows = (await P1.p.locator("li[data-testid=my-ticket]").allTextContents()).map(norm);
log("P1 /meus-ingressos rows:", rows);
for (const [k, l] of [[K6, "estornado"], [K5, "cancelado"], [K7, "recusado"]]) log(`row of ${k} contains '${l}':`, rows.some(r => r.includes(k) && r.includes(l)));
await shot(P1.p, "x03-meus-ingressos");
// ---------- X04
log("===== X04");
const V = await ctx(); await go(V.p, "/");
log("logged-out storefront items:", (await V.p.locator("li[data-testid=storefront-event]").allTextContents()).map(norm));
log("Fim Show cards:", await card(V.p, "Fim Show").count(), "; text 'Fim Show' occurrences:", await V.p.getByText("Fim Show").count());
await shot(V.p, "x04-storefront-logged-out");
const cntSql = "select count(*) from tickets t join events e on e.id=t.event_id where e.name='Fim Show'";
await PSQL(cntSql);
await replay("X04 purchase replay for Fim Show as P1", purchaseReq);
await PSQL(cntSql);
// ---------- X05
log("===== X05");
await mgmt(A.p, idShow, "x05-fim-show");
await go(A.p, "/organizador/eventos/" + idRasc);
const saveReqP = A.p.waitForRequest(r => r.method() === "POST" && (r.postData() || "").includes(idRasc) && (r.postData() || "").includes("Fim Rascunho"));
await A.p.click("button:has-text(\"Salvar alterações\")");
const saveReq = await reqInfo(await saveReqP);
log("captured save request (Fim Rascunho, unchanged values):", showReq(saveReq));
await A.p.waitForLoadState("networkidle");
await replay("X05 save replay with Fim Show id and new name", saveReq, { body: saveReq.body.replaceAll(idRasc, idShow).replaceAll("Fim Rascunho", "Fim Show Editado") });
await PSQL("select name, status from events where name like 'Fim Show%'");
// ---------- X06
log("===== X06");
await sleep(Math.max(0, tK5 + 45000 - Date.now()));
log(`X06 read at +${((Date.now()-tK5)/1000).toFixed(2)} s after the K5 purchase`);
await PSQL(`select status, gateway_outcome, gateway_due_at, now() from tickets where code='${K5}'`);
// ---------- X07
log("===== X07");
const B = await ctx(); await login(B.p, "organizador.b@catraca.test", "organizador-b");
const b7 = await mgmt(B.p, idShow, "x07-organizer-b-fim-show");
log("X07 main text contains 'Fim Show':", b7.main.includes("Fim Show"), "; contains 'Teatro Central':", b7.main.includes("Teatro Central"));
// ---------- X08
log("===== X08");
const idAlvo = await createEvent(A.p, "Fim Alvo", 5, "50", true);
const S = await ctx(); await login(S.p, "participante@catraca.test", "participante-1");
const alvoBody = cancelReq.body.replaceAll(idShow, idAlvo);
await replay("X08 cancel Fim Alvo with organizer B cookie", cancelReq, { body: alvoBody, cookie: await cookieOf(B.c) });
await replay("X08 cancel Fim Alvo with seed participant cookie", cancelReq, { body: alvoBody, cookie: await cookieOf(S.c) });
await replay("X08 cancel Fim Alvo with no cookie", cancelReq, { body: alvoBody, removeCookie: true });
await PSQL("select status from events where name='Fim Alvo'");
await replay("X08 cancel Fim Rascunho as A", cancelReq, { body: cancelReq.body.replaceAll(idShow, idRasc) });
await PSQL("select status from events where name='Fim Rascunho'");
log("CODES", { K5, K6, K7, P1mail, idRasc, idShow, idAlvo });
} catch (e) { log("ERROR", String(e.stack || e)); }
await browser.close();
logf.end();
