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
const logf = fs.createWriteStream(OUT + "/log.txt");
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
// ---------- P01
log("===== P01");
const routes = [
  ["GET events", `"${API}/api/partner/events"`],
  ["POST purchases", `-X POST -H "Content-Type: application/json" -d '{"cardNumber":"123"}' "${API}/api/partner/events/x/purchases"`],
  ["GET ticket", `"${API}/api/partner/tickets/x"`],
];
const p01 = [];
for (const [nm, rest] of routes) for (const [kn, kh] of [["no key", ""], ["empty key", `-H "X-Api-Key;"`], ["wrong key", `-H "X-Api-Key: wrong"`]]) {
  const r = await call(`curl -s -w ' %{http_code}\\n' ${kh} ${rest}`);
  p01.push({ nm, kn, status: r.status, body: r.body, ok: r.status === 401 && r.body === '{"error":"unauthorized"}' });
}
log("P01 summary", p01); R.P01 = p01.every(x => x.ok);
// ---------- P02
log("===== P02");
const p02 = [];
p02.push((await call(`curl -s -w ' %{http_code}\\n' ${H} "${API}/api/partner/events"`)).status);
p02.push((await call(`curl -s -w ' %{http_code}\\n' ${H} -X POST -d '{"cardNumber":"123"}' "${API}/api/partner/events/x/purchases"`)).status);
p02.push((await call(`curl -s -w ' %{http_code}\\n' ${H} "${API}/api/partner/tickets/x"`)).status);
log("P02 statuses", p02); R.P02 = p02.every(s => s !== 401);
// ---------- P03
log("===== P03");
const A = await ctx(); await login(A.p, "organizador.a@catraca.test", "organizador-a"); log("organizer A logged in, at " + A.p.url());
const idRasc = await createEvent(A.p, "Api Rascunho", 2, "100", false);
const idShow = await createEvent(A.p, "Api Show", 2, "100", true);
const idCanc = await createEvent(A.p, "Api Cancelada", 2, "100", true);
await PSQL("update events set status='cancelled' where name='Api Cancelada'");
await PSQL("select id, name, status from events where name like 'Api %' order by name");
const l3 = await listing();
const show = findEv(l3, "Api Show");
const E1 = show?.id;
const p03 = { status: l3.status, show, rasc: !!findEv(l3, "Api Rascunho"), canc: !!findEv(l3, "Api Cancelada"),
  keys: show && Object.keys(show).sort().join(","), idIsString: typeof show?.id === "string",
  startsOk: /^\d{4}-\d{2}-\d{2}T21:00:00-03:00$/.test(show?.startsAt || ""), price: show?.priceCents, seats: show?.availableSeats, E1, idShow };
log("P03 check", p03);
R.P03 = p03.status === 200 && !p03.rasc && !p03.canc && p03.keys === "availableSeats,id,name,priceCents,startsAt" && p03.idIsString && p03.startsOk && p03.price === 10000 && p03.seats === 2;
// ---------- P04
log("===== P04");
const idEdit = await createEvent(A.p, "Api Edit", 2, "100", true);
await editEvent(A.p, idEdit, { capacity: 4, price: "150" });
await shot(A.p, "p04-edit-saved");
const l4 = await listing(); const ed = findEv(l4, "Api Edit"); log("P04 Api Edit object", ed);
R.P04 = ed?.priceCents === 15000 && ed?.availableSeats === 4;
// ---------- P05
log("===== P05");
const b5 = await ticketCount();
const r5raw = await sh(`curl -s -w ' %{http_code} time_total=%{time_total}\\n' ${H} -X POST -d '{"buyerEmail":"t1@example.com","cardNumber":"4000000000000001"}' "${API}/api/partner/events/${E1}/purchases"`);
const T0_5 = Date.now();
const m5 = r5raw.trim().match(/^([\s\S]*) (\d{3}) time_total=([\d.]+)$/);
const j5 = JSON.parse(m5[1]); const T1 = j5.ticketId;
const poll5 = pollTicket("P05", T1, T0_5, 10000);
const first5 = summarizePoll("P05 $T1", await poll5);
await PSQL(`select channel, participant_id is null, buyer_email from tickets where id='${T1}'`);
const dbRow5 = await psql(`select channel, participant_id is null, buyer_email from tickets where id='${T1}'`);
const p05 = { status: Number(m5[2]), time: Number(m5[3]), keys: Object.keys(j5).sort().join(","), code: j5.code, codeOk: /^[A-Z0-9]{8}$/.test(j5.code), st: j5.status, first: first5?.st, firstAt: first5?.end, dbRow5, T1 };
log("P05 check", p05, "tickets before", b5);
R.P05 = p05.status === 202 && p05.time < 1 && p05.keys === "code,status,ticketId" && p05.codeOk && p05.st === "pending" && p05.first === "confirmed" && p05.firstAt <= 5 && dbRow5 === "partner|t|t1@example.com";
// ---------- P06
log("===== P06");
const P1mail = `p1.f04.${Date.now()}@catraca.test`;
const P1 = await ctx(); await signup(P1.p, "Participante Um", P1mail, "senha-p1-123");
await go(P1.p, "/");
await buy(P1.p, "Api Show", "4000000000000001");
const K1 = await PSQL(`select t.code from tickets t join users u on u.id=t.participant_id where u.email='${P1mail}' order by t.created_at desc limit 1`);
await shot(P1.p, "p06-meus-ingressos");
const l6 = await listing(); const show6 = findEv(l6, "Api Show"); log("P06 Api Show in listing", show6);
const r6 = await call(`curl -s -w ' %{http_code}\\n' ${H} -X POST -d '{"buyerEmail":"t6@example.com","cardNumber":"4000000000000001"}' "${API}/api/partner/events/${E1}/purchases"`);
await go(P1.p, "/");
const item6 = norm(await card(P1.p, "Api Show").textContent()); log("P06 storefront Api Show item:", item6);
await shot(P1.p, "p06-storefront-esgotado");
const idK1 = await PSQL(`select id from tickets where code='${K1}'`);
const t6 = await call(`curl -s -w ' %{http_code}\\n' ${H} "${API}/api/partner/tickets/${idK1}"`);
const p06 = { seats: show6?.availableSeats, buy: [r6.status, r6.body], esgotado: item6.includes("Ingressos esgotados"), tStatus: t6.status, tKeys: t6.json && Object.keys(t6.json).sort().join(","), t: t6.json, K1, idK1 };
log("P06 check", p06);
R.P06 = p06.seats === 0 && r6.status === 409 && r6.body === '{"error":"sold_out"}' && p06.esgotado && t6.status === 200 && p06.tKeys === "checkedIn,code,eventId,status,ticketId" && t6.json.code === K1 && t6.json.eventId === E1 && t6.json.ticketId === idK1 && t6.json.checkedIn === false;
// ---------- P07
log("===== P07");
const idRec = await createEvent(A.p, "Api Recusa", 1, "100", true);
const l7a0 = await listing(); const ER = findEv(l7a0, "Api Recusa")?.id; log("Api Recusa id from listing", ER, "seats before", findEv(l7a0, "Api Recusa")?.availableSeats);
const r7 = await call(`curl -s -w ' %{http_code}\\n' ${H} -X POST -d '{"buyerEmail":"t2@example.com","cardNumber":"4000000000000002"}' "${API}/api/partner/events/${ER}/purchases"`);
const T0_7 = Date.now(); const T2 = r7.json?.ticketId;
const poll7 = pollTicket("P07", T2, T0_7, 10000);
const l7a = await listing(); const s7a = findEv(l7a, "Api Recusa")?.availableSeats;
const first7 = summarizePoll("P07 $T2", await poll7);
const l7b = await listing(); const s7b = findEv(l7b, "Api Recusa")?.availableSeats;
const p07 = { buy: r7.status, T2, s7a, first: first7?.st, firstLaunch: first7?.launch, firstAt: first7?.end, s7b };
log("P07 check", p07);
R.P07 = r7.status === 202 && s7a === 0 && first7?.st === "declined" && first7.end >= 2 && first7.end <= 5.5 && s7b === 1;
// ---------- P08
log("===== P08");
const b8 = await ticketCount();
const bodies = [`'{"buyerEmail":"a@example.com","cardNumber":"123"}'`, `'{"buyerEmail":"a@example.com","cardNumber":4000000000000001}'`, `'{"cardNumber":"4000000000000001"}'`, `'{"buyerEmail":"a@example.com"}'`, `'{"buyerEmail":"nope","cardNumber":"4000000000000001"}'`, `'not json'`];
const p08 = [];
for (const b of bodies) { const r = await call(`curl -s -w ' %{http_code}\\n' ${H} -X POST -d ${b} "${API}/api/partner/events/${E1}/purchases"`); p08.push([r.status, r.body]); }
{ const r = await call(`curl -s -w ' %{http_code}\\n' ${H} -X POST -d ${bodies[0]} "${API}/api/partner/events/nope/purchases"`); p08.push([r.status, r.body]); }
const a8 = await ticketCount();
log("P08 check", p08, "count", b8, a8);
R.P08 = p08.every(([s, b]) => s === 422 && b === '{"error":"invalid_request"}') && b8 === a8;
// ---------- P09
log("===== P09");
const b9 = await ticketCount(); const p09 = [];
for (const id of ["nope", idRasc, idCanc]) { const r = await call(`curl -s -w ' %{http_code}\\n' ${H} -X POST -d '{"buyerEmail":"a@example.com","cardNumber":"4000000000000001"}' "${API}/api/partner/events/${id}/purchases"`); p09.push([id, r.status, r.body]); }
const a9 = await ticketCount();
log("P09 check", p09, "count", b9, a9);
R.P09 = p09.every(([, s, b]) => s === 404 && b === '{"error":"event_not_available"}') && b9 === a9;
// ---------- P10
log("===== P10");
const r10a = await call(`curl -s -w ' %{http_code}\\n' ${H} "${API}/api/partner/tickets/nope"`);
await PSQL(`update tickets set checked_in_at=now() where id='${T1}'`);
const r10b = await call(`curl -s -w ' %{http_code}\\n' ${H} "${API}/api/partner/tickets/${T1}"`);
R.P10 = r10a.status === 404 && r10a.body === '{"error":"ticket_not_found"}' && r10b.status === 200 && r10b.json?.status === "confirmed" && r10b.json?.checkedIn === true;
// ---------- P11
log("===== P11");
const p11 = [];
for (const nm of ["Rajada API 1", "Rajada API 2"]) {
  await createEvent(A.p, nm, 5, "10", true);
  const E4 = findEv(await listing(), nm)?.id; log(`${nm} id from listing: ${E4}`);
  const out = await sh(`seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\\n" \\
  -X POST "${API}/api/partner/events/${E4}/purchases" \\
  -H "X-Api-Key: ${KEY}" -H "Content-Type: application/json" \\
  -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' | sort | uniq -c`);
  await sleep(10000);
  const st = await PSQL(`select status, count(*) from tickets t join events e on e.id=t.event_id where e.name='${nm}' group by status`);
  const ok = /^\s*5 202\s*\n\s*25 409\s*$/.test(out.trim()) && st === "confirmed|5";
  p11.push({ nm, E4, out: out.trim(), st, ok });
}
log("P11 check", p11); R.P11 = p11.every(x => x.ok);
// ---------- P13
log("===== P13");
const h1 = await sh(`curl -s -D - -o /dev/null "${API}/api/partner/events"`);
const h2 = await sh(`curl -s -D - -o /dev/null ${H} "${API}/api/partner/tickets/nope"`);
const ct = h => (h.match(/^content-type:\s*(.*)$/im) || [])[1]?.trim();
log("P13 content types", ct(h1), ct(h2));
R.P13 = /^application\/json\b/.test(ct(h1) || "") && /^application\/json\b/.test(ct(h2) || "");
log("IDS", { idRasc, idShow, idCanc, idEdit, idRec, E1, T1, T2, K1, idK1, P1mail });
} catch (e) { log("ERROR", String(e.stack || e)); }
log("RESULTS", R);
await browser.close();
logf.end();
