import { chromium } from "playwright";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
const pexec = promisify(execFile);
const WEB = "http://localhost:3000";
const API = "http://localhost:3000";
const KEY = "pk_test_catraca_parceiro";
const OUT = "/work/out";
fs.mkdirSync(OUT + "/shots", { recursive: true });
const logf = fs.createWriteStream(OUT + "/log-p11.txt");
function log(...a) { const s = `[${new Date().toISOString()}] ` + a.map(x => typeof x === "string" ? x : JSON.stringify(x)).join(" "); console.log(s); logf.write(s + "\n"); }
async function psql(sql) {
  const { stdout } = await pexec("docker", ["compose","-p","catraca","exec","-T","db","psql","-U","catraca","-d","catraca","-At","-c",sql], { cwd: "/clone" });
  return stdout.trim();
}
async function PSQL(sql) { const r = await psql(sql); log(`$PSQL "${sql}"\n${r}`); return r; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const norm = s => s.replace(/\s+/g, " ").trim();
const H = `-H "X-Api-Key: ${KEY}" -H "Content-Type: application/json"`;
// Runs a curl command line through bash, logs command and output. Returns { body, status, raw }.
async function sh(cmd, quiet = false) {
  const r = await pexec("bash", ["-c", cmd], { maxBuffer: 1 << 24 }).catch(e => e);
  const out = (r.stdout || "") + (r.stderr || "");
  if (!quiet) log(`$ ${cmd}\n${out.trimEnd()}`);
  return out;
}
async function call(cmd) {
  const raw = (await sh(cmd)).trimEnd();
  const m = raw.match(/^([\s\S]*) (\d{3})$/);
  const body = m ? m[1] : raw; const status = m ? Number(m[2]) : 0;
  let json = null; try { json = JSON.parse(body); } catch {}
  return { body, status, json, raw };
}
const listing = () => call(`curl -s -w ' %{http_code}\\n' ${H} "${API}/api/partner/events"`);
const findEv = (l, name) => (l.json || []).find(e => e.name === name);
const ticketCount = async () => Number(await PSQL("select count(*) from tickets"));

function tomorrowAt(h) {
  const d = new Date(Date.now() + 24 * 3600 * 1000);
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(h)}:00`;
}
function pollTicket(name, id, t0, maxMs) {
  return new Promise(resolve => {
    const reads = []; let k = 0; let done = false; let inflight = 0; let finished = false;
    const finish = () => { if (finished) return; finished = true; reads.sort((a,b)=>a.launch-b.launch); resolve(reads); };
    const tick = () => {
      if (done) return;
      const launch = (Date.now() - t0) / 1000;
      inflight++;
      sh(`curl -s -w ' %{http_code}' ${H} "${API}/api/partner/tickets/${id}"`, true).then(out => {
        const end = (Date.now() - t0) / 1000;
        let st = out; try { st = JSON.parse(out.replace(/ \d{3}$/, "")).status; } catch {}
        reads.push({ launch, end, st, out: out.trim() });
        inflight--;
        if (st !== "pending") done = true;
        if (done && inflight === 0) finish();
      });
      k++;
      const next = t0 + k * 500;
      if (next - t0 > maxMs) { done = true; const w = setInterval(() => { if (inflight === 0) { clearInterval(w); finish(); } }, 50); return; }
      setTimeout(tick, Math.max(0, next - Date.now()));
    };
    tick();
  });
}
function summarizePoll(name, reads) {
  const first = reads.find(r => r.st !== "pending");
  log(`TIMING ${name} (GET /api/partner/tickets every 0.5 s from T0):\n` + reads.map(r => `+${r.launch.toFixed(2)}s (returned +${r.end.toFixed(2)}s) ${r.out}`).join("\n") +
    `\nFirst non-pending: ${first ? first.st + " read launched at +" + first.launch.toFixed(2) + "s, returned +" + first.end.toFixed(2) + "s" : "none"}`);
  return first;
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
}
async function signup(p, name, email, pw) {
  await go(p, "/cadastro");
  await p.fill("input[name=name]", name); await p.fill("input[name=email]", email); await p.fill("input[name=password]", pw);
  await Promise.all([p.waitForURL(u => !u.pathname.startsWith("/cadastro")), p.click("main button[type=submit]")]);
  await p.waitForLoadState("networkidle");
  log(`signed up ${email} through /cadastro, landed on ${p.url()}`);
}
async function createEvent(p, name, cap, price, publish, hour = 21) {
  await go(p, "/organizador/eventos/novo");
  await p.fill("input[name=name]", name);
  await p.fill("input[name=startsAt]", tomorrowAt(hour));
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
  log(`created event ${name} (startsAt ${tomorrowAt(hour)}, capacity ${cap}, price ${price}) id=${id} published=${publish}`);
  return id;
}
async function editEvent(p, id, changes) {
  await go(p, "/organizador/eventos/" + id);
  for (const [k, v] of Object.entries(changes)) await p.fill(`input[name=${k}]`, String(v));
  await p.click("button:has-text(\"Salvar alterações\")");
  const alert = p.locator("main form p[role=alert]");
  await alert.waitFor();
  await p.waitForLoadState("networkidle");
  const t = await alert.textContent();
  log(`edit ${id} ${JSON.stringify(changes)} -> message: ${t}`);
  return t;
}
const card = (p, name) => p.locator("li[data-testid=storefront-event]", { has: p.locator("h2", { hasText: new RegExp("^" + name + "$") }) });
async function buy(p, eventName, cardNo) {
  const item = card(p, eventName);
  await item.locator("input[name=cardNumber]").fill(cardNo);
  const reqP = p.waitForRequest(r => r.method() === "POST" && (r.postData() || "").includes("cardNumber"));
  await item.locator("button:has-text(\"Comprar\")").click();
  const req = await reqP; const resp = await req.response();
  log(`storefront purchase ${eventName} card="${cardNo}": HTTP ${resp.status()}`);
  await p.waitForURL(/\/meus-ingressos/); await p.waitForLoadState("networkidle");
}
const R = {};
try {
log("===== P11 (continuation; contract SQL fixed: status -> t.status)");
const p11 = [];
log("Rajada API 1: burst already ran at 16:35:31Z (5 202, 25 409, see log.txt); DB check now (> 10 s after burst)");
{ const st = await PSQL(`select t.status, count(*) from tickets t join events e on e.id=t.event_id where e.name='Rajada API 1' group by t.status`); p11.push({ nm: "Rajada API 1", out: "5 202 / 25 409 (log.txt)", st, ok: st === "confirmed|5" }); }
const A = await ctx(); await login(A.p, "organizador.a@catraca.test", "organizador-a");
for (const nm of ["Rajada API 2"]) {
  await createEvent(A.p, nm, 5, "10", true);
  const E4 = findEv(await listing(), nm)?.id; log(`${nm} id from listing: ${E4}`);
  const out = await sh(`seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\n" \
  -X POST "${API}/api/partner/events/${E4}/purchases" \
  -H "X-Api-Key: ${KEY}" -H "Content-Type: application/json" \
  -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' | sort | uniq -c`);
  await sleep(10000);
  const st = await PSQL(`select t.status, count(*) from tickets t join events e on e.id=t.event_id where e.name='${nm}' group by t.status`);
  const ok = /^\s*5 202\s*\n\s*25 409\s*$/.test(out.trim()) && st === "confirmed|5";
  p11.push({ nm, E4, out: out.trim(), st, ok });
}
log("P11 check", p11); R.P11 = p11.every(x => x.ok);
log("===== P13");
const h1 = await sh(`curl -s -D - -o /dev/null "${API}/api/partner/events"`);
const h2 = await sh(`curl -s -D - -o /dev/null ${H} "${API}/api/partner/tickets/nope"`);
const ct = h => (h.match(/^content-type:\s*(.*)$/im) || [])[1]?.trim();
log("P13 content types", ct(h1), ct(h2));
R.P13 = /^application\/json\b/.test(ct(h1) || "") && /^application\/json\b/.test(ct(h2) || "");
} catch (e) { log("ERROR", String(e.stack || e)); }
log("RESULTS", R);
await browser.close();
logf.end();
