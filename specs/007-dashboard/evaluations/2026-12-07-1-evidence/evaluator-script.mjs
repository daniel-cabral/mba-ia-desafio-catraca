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
const norm = s => (s ?? "").replace(/\s+/g, " ").trim();
function redact(s) { return s.replace(/(catraca_session=)([^;\s"]{8})[^;\s"]+/g, "$1$2..."); }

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
async function sessionCookie(c) { const ck = (await c.cookies()).find(x => x.name === "catraca_session"); return ck ? `${ck.name}=${ck.value}` : null; }

const IDS = ["dashboard-confirmed","dashboard-pending","dashboard-checkins","dashboard-available","dashboard-revenue","dashboard-refunded"];
async function readDash(p) {
  await p.waitForFunction(() => { const e = document.querySelector('[data-testid=dashboard-confirmed]'); return e && e.textContent.trim() !== "…"; }, null, { timeout: 15000 });
  const vals = [];
  for (const id of IDS) vals.push(norm(await p.locator(`[data-testid=${id}]`).textContent()));
  const dts = (await p.locator("[data-testid=dashboard] dt").allTextContents()).map(norm);
  const h2 = await p.locator("section h2", { hasText: "Painel" }).count();
  return { vals, labels: dts, painelHeading: h2 };
}
function fmt(r) { return r.vals.join(", "); }
function check(item, r, expected) {
  const ok = r.vals.join("|") === expected.join("|") && r.labels.join("|") === "Confirmados|Pendentes|Check-ins|Vagas disponíveis|Receita|Estornados";
  log(`${item} dashboard reads: ${fmt(r)} | labels: ${r.labels.join(", ")} | 'Painel' heading count ${r.painelHeading} | expected ${expected.join(", ")} -> ${ok ? "MATCH" : "MISMATCH"}`);
  return ok;
}
const ROWS_SQL = "select t.status, checked_in_at is not null, t.price_cents from tickets t join events e on e.id=t.event_id where e.name='Painel Show'";
async function r12(item) {
  const rows = (await PSQL(ROWS_SQL)).split("\n").filter(Boolean).map(l => { const [st, ci, pc] = l.split("|"); return { st, ci: ci === "t", pc: Number(pc) }; });
  const ev = (await psql("select status, capacity from events where name='Painel Show'")).split("|");
  const cnt = f => rows.filter(f).length;
  const conf = cnt(r => r.st === "confirmed"), pend = cnt(r => r.st === "pending");
  const ci = cnt(r => r.st === "confirmed" && r.ci);
  const avail = ev[0] === "cancelled" ? 0 : Number(ev[1]) - conf - pend;
  const rev = rows.filter(r => r.st === "confirmed").reduce((s, r) => s + r.pc, 0);
  const refd = cnt(r => r.st === "refunded");
  const revStr = "R$ " + (rev / 100).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const exp = [conf, pend, ci, avail, revStr, refd].map(String);
  log(`${item} R12 over rows (event status=${ev[0]}, capacity=${ev[1]}): ${exp.join(", ")}`);
  return exp;
}

const card = (p, name) => p.locator("li[data-testid=storefront-event]", { has: p.locator("h2", { hasText: new RegExp("^" + name + "$") }) });
async function buy(p, eventName, cardNo) {
  await go(p, "/");
  const item = card(p, eventName);
  await item.locator("input[name=cardNumber]").fill(cardNo);
  await Promise.all([p.waitForURL(/\/meus-ingressos/), item.locator("button:has-text(\"Comprar\")").click()]);
  await p.waitForLoadState("networkidle");
  const t = Date.now();
  const code = await psql(`select t.code from tickets t join users u on u.id=t.participant_id where u.email='p1.f07@example.com' order by t.created_at desc limit 1`);
  log(`P1 bought ${eventName} with ${cardNo} -> ticket ${code}`);
  return { code, t };
}
async function waitStatus(code, status, maxMs) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) { const s = await psql(`select status from tickets where code='${code}'`); if (s === status) { log(`ticket ${code} is ${status}`); return true; } await sleep(500); }
  log(`ticket ${code} did not reach ${status} within ${maxMs} ms`); return false;
}

const results = {};
let captured = null;
try {
// ---------- D01
log("===== D01");
const A = await ctx(); await login(A.p, "organizador.a@catraca.test", "organizador-a");
await go(A.p, "/organizador/eventos/novo");
await A.p.fill("input[name=name]", "Painel Show");
await A.p.fill("input[name=startsAt]", tomorrowLocal());
await A.p.fill("input[name=location]", "Teatro Central");
await A.p.fill("input[name=capacity]", "2");
await A.p.fill("input[name=price]", "100");
await Promise.all([A.p.waitForURL(/\/organizador\/eventos\/(?!novo)[^/]+$/), A.p.click("main button[type=submit]")]);
await A.p.waitForLoadState("networkidle");
const id = A.p.url().split("/").pop();
await A.p.click("button:has-text(\"Publicar\")");
await A.p.waitForSelector("button:has-text(\"Publicar\")", { state: "detached" });
await A.p.waitForLoadState("networkidle");
log(`created and published Painel Show (startsAt ${tomorrowLocal()}, capacity 2, price 100) id=${id}`);
await PSQL("select id, name, status, capacity, price_cents, starts_at from events where name='Painel Show'");
// open management page fresh, capture the dashboard request
const dashReqs = [];
A.p.on("request", r => { if (r.url().includes("_serverFn") || r.url().includes("createServerFn")) dashReqs.push(r); });
await go(A.p, "/organizador/eventos/" + id);
let d = await readDash(A.p);
for (const r of dashReqs) {
  const resp = await r.response(); const body = resp ? await resp.text().catch(() => "") : "";
  if (body.includes("revenueCents")) { captured = { url: r.url(), method: r.method(), headers: await r.allHeaders(), status: resp.status(), body }; }
}
log("captured dashboard request:", captured ? { url: captured.url, method: captured.method, headers: Object.fromEntries(Object.entries(captured.headers).map(([k, v]) => [k, redact(v)])), status: captured.status, body: captured.body } : "NONE");
await shot(A.p, "d01-management");
results.D01 = check("D01", d, ["0","0","0","2","R$ 0,00","0"]);

// ---------- D02
log("===== D02");
const P1 = await ctx(); await signup(P1.p, "P1 F07", "p1.f07@example.com", "senha-p1-f07");
const K1 = await buy(P1.p, "Painel Show", "4000000000000001");
await waitStatus(K1.code, "confirmed", 15000);
await go(P1.p, "/meus-ingressos"); log("P1 meus-ingressos:", norm(await P1.p.locator("main").textContent()));
await shot(P1.p, "d02-p1-k1-confirmado");
// A's page: was opened in D01 (before the purchase). Reload once so it reflects current state before the edit (not required, recorded)
await go(A.p, "/organizador/eventos/" + id);
d = await readDash(A.p); log("D02 before save (fresh load):", fmt(d));
let navs = 0; A.p.on("framenavigated", f => { if (f === A.p.mainFrame()) navs++; });
let dashRespAfter = 0; A.p.on("response", r => { if (captured && r.url().split("?")[0] === captured.url.split("?")[0]) dashRespAfter++; });
await A.p.fill("input[name=capacity]", "3");
await A.p.fill("input[name=price]", "150");
const dashResp = A.p.waitForResponse(r => captured && r.url().split("?")[0] === captured.url.split("?")[0], { timeout: 15000 });
await A.p.click("button:has-text(\"Salvar alterações\")");
await A.p.locator("main form p[role=alert]").waitFor();
log("save message:", norm(await A.p.locator("main form p[role=alert]").textContent()));
await dashResp; await A.p.waitForLoadState("networkidle"); await sleep(500);
d = await readDash(A.p);
log(`D02 main-frame navigations after save: ${navs}; dashboard responses after save: ${dashRespAfter}`);
await shot(A.p, "d02-after-save");
await PSQL("select capacity, price_cents from events where name='Painel Show'");
results.D02 = check("D02", d, ["1","0","0","2","R$ 100,00","0"]) && navs === 0;

// ---------- D03
log("===== D03");
const K2 = await buy(P1.p, "Painel Show", "4000000000000001");
const K3 = await buy(P1.p, "Painel Show", "4000000000000004");
await waitStatus(K2.code, "confirmed", 15000);
await A.p.reload({ waitUntil: "networkidle" });
const secs = ((Date.now() - K3.t) / 1000).toFixed(1);
d = await readDash(A.p);
const e3 = await r12("D03");
log(`D03 read ${secs} s after K3 purchase response`);
await shot(A.p, "d03-reload");
results.D03 = check("D03", d, ["2","1","0","0","R$ 250,00","0"]) && Number(secs) < 30;
results.D09 = [d.vals.join("|") === e3.join("|")];

// ---------- D04
log("===== D04");
await PSQL(`update tickets set checked_in_at=now() where code='${K1.code}'`);
await A.p.reload({ waitUntil: "networkidle" });
d = await readDash(A.p); const e4 = await r12("D04");
await shot(A.p, "d04-checkin");
results.D04 = check("D04", d, ["2","1","1","0","R$ 250,00","0"]);
results.D09.push(d.vals.join("|") === e4.join("|"));

// ---------- D05
log("===== D05");
await waitStatus(K3.code, "declined", 60000);
log(`K3 declined ${((Date.now() - K3.t) / 1000).toFixed(1)} s after its purchase`);
await A.p.reload({ waitUntil: "networkidle" });
d = await readDash(A.p); const e5 = await r12("D05");
await shot(A.p, "d05-declined");
results.D05 = check("D05", d, ["2","0","1","1","R$ 250,00","0"]);
results.D09.push(d.vals.join("|") === e5.join("|"));

// ---------- D06
log("===== D06");
await PSQL("update events set status='cancelled' where name='Painel Show'");
await PSQL(`update tickets set status='refunded' where code in ('${K1.code}','${K2.code}')`);
await A.p.reload({ waitUntil: "networkidle" });
d = await readDash(A.p); const e6 = await r12("D06");
await shot(A.p, "d06-cancelled");
results.D06 = check("D06", d, ["0","0","0","0","R$ 0,00","2"]);
results.D09.push(d.vals.join("|") === e6.join("|"));

// ---------- D07
log("===== D07");
const B = await ctx(); await login(B.p, "organizador.b@catraca.test", "organizador-b");
await go(B.p, "/organizador/eventos/" + id); await sleep(1000);
const btext = norm(await B.p.locator("body").textContent());
log(`D07 B at ${B.p.url()} page text: ${btext}`);
const dashCount = await B.p.locator("[data-testid^=dashboard]").count();
log(`D07 'Painel' in text: ${btext.includes("Painel")}; 'Painel Show' in text: ${btext.includes("Painel Show")}; dashboard testid elements: ${dashCount}; 'R$' in text: ${btext.includes("R$")}`);
await shot(B.p, "d07-organizer-b");
results.D07 = !btext.includes("Painel") && dashCount === 0 && !btext.includes("R$");

// ---------- D08
log("===== D08");
const S = await ctx(); await login(S.p, "participante@catraca.test", "participante-1");
const cookies = { "organizer B": await sessionCookie(B.c), "seed participant": await sessionCookie(S.c), "no cookie": null };
results.D08 = true;
if (!captured) { results.D08 = false; log("no captured request"); }
else for (const [who, ck] of Object.entries(cookies)) {
  const h = { ...captured.headers }; delete h.cookie;
  const args = ["-s", "-i", "-X", captured.method, captured.url];
  for (const [k, v] of Object.entries(h)) { if (k === "content-length") continue; args.push("-H", `${k}: ${v}`); }
  if (ck) args.push("-H", `cookie: ${ck}`);
  const { stdout } = await pexec("curl", args);
  const shown = args.map(x => redact(x));
  log(`REPLAY with ${who}:\n$ curl ${shown.map(x => JSON.stringify(x)).join(" ")}\n--- response ---\n${stdout}`);
  const status = Number((stdout.match(/^HTTP\/\S+ (\d+)/) || [])[1]);
  const leak = /revenueCents|availableSeats|"confirmed"\s*:|checkIns|refunded/.test(stdout);
  log(`${who}: HTTP ${status}, dashboard fields present: ${leak}`);
  if (status < 400 || leak) results.D08 = false;
}
// sanity: replay with A's own cookie to show the request itself works
{
  const h = { ...captured.headers };
  const args = ["-s", "-i", "-X", captured.method, captured.url];
  for (const [k, v] of Object.entries(h)) { if (k === "content-length") continue; args.push("-H", `${k}: ${v}`); }
  const { stdout } = await pexec("curl", args);
  log(`CONTROL replay with organizer A's own cookie:\n${redact(stdout)}`);
}
} catch (e) { log("ERROR", e.stack || String(e)); }
log("RESULTS", results);
await browser.close();
logf.end();
