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

function poll(name, code, t0, maxMs, stopOnNonPending = true) {
  return new Promise(resolve => {
    const reads = []; let k = 0; let done = false; let inflight = 0; let finished = false;
    const finish = () => { if (finished) return; finished = true; reads.sort((a,b)=>a.launch-b.launch); resolve(reads); };
    const tick = () => {
      if (done) return;
      const launch = (Date.now() - t0) / 1000;
      inflight++;
      psql(`select status from tickets where code='${code}'`).then(st => {
        const end = (Date.now() - t0) / 1000;
        reads.push({ launch, end, st });
        inflight--;
        if (stopOnNonPending && st !== "pending") done = true;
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
  const lines = reads.map(r => `+${r.launch.toFixed(2)}s (returned +${r.end.toFixed(2)}s) ${r.st}`);
  const first = reads.find(r => r.st !== "pending");
  log(`TIMING ${name}:\n` + lines.join("\n") + `\nFirst non-pending: ${first ? first.st + " read launched at +" + first.launch.toFixed(2) + "s, returned +" + first.end.toFixed(2) + "s" : "none"}`);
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
let captured = null;
async function buy(p, eventName, cardNo, { expectRedirect = true, capture = false } = {}) {
  const item = card(p, eventName);
  await item.locator("input[name=cardNumber]").fill(cardNo);
  const reqP = p.waitForRequest(r => r.method() === "POST" && (r.postData() || "").includes("cardNumber"));
  const t1 = Date.now();
  await item.locator("button:has-text(\"Comprar\")").click();
  const req = await reqP;
  const resp = await req.response();
  const t0 = Date.now();
  const body = await resp.text().catch(() => "<unavailable>");
  const timing = req.timing();
  const info = { url: req.url(), method: req.method(), headers: await req.allHeaders(), body: req.postData(), status: resp.status(), respBody: body, clickToResponseMs: t0 - t1, requestStartToResponseEndMs: timing.responseEnd - timing.requestStart };
  if (capture) captured = info;
  log(`purchase ${eventName} card="${cardNo}": HTTP ${info.status}, click->response ${info.clickToResponseMs} ms, requestStart->responseEnd ${info.requestStartToResponseEndMs.toFixed(1)} ms, body ${body.slice(0, 300)}`);
  if (expectRedirect) { await p.waitForURL(/\/meus-ingressos/); await p.waitForLoadState("networkidle"); }
  return { t0, info };
}
async function newestCode(email) { return psql(`select t.code from tickets t join users u on u.id=t.participant_id where u.email='${email}' order by t.created_at desc limit 1`); }
function redact(s) { return s.replace(/(=)([A-Za-z0-9_\-.%]{8})[A-Za-z0-9_\-.%]+/g, "$1$2..."); }
async function replay(name, opts = {}, removeCookie = false) {
  const h = { ...captured.headers, ...(opts.headers || {}) };
  if (removeCookie) delete h.cookie;
  const args = ["-s", "-i", "-X", captured.method, captured.url];
  for (const [k, v] of Object.entries(h)) { if (k === "content-length") continue; args.push("-H", `${k}: ${v}`); }
  args.push("--data-binary", opts.body ?? captured.body);
  const { stdout } = await pexec("curl", args);
  const shown = args.map(x => /^cookie:/i.test(x) ? redact(x) : x);
  log(`REPLAY ${name}:\n$ curl ${shown.map(x => JSON.stringify(x)).join(" ")}\n--- response ---\n${stdout}`);
  return stdout;
}
const ticketCount = () => PSQL("select count(*) from tickets");

try {
// ---------- C01
log("===== C01");
const A = await ctx(); await login(A.p, "organizador.a@catraca.test", "organizador-a"); log("organizer A logged in, at " + A.p.url());
const idRasc = await createEvent(A.p, "Loja Rascunho", 2, "100", false);
const idShow = await createEvent(A.p, "Loja Show", 2, "100", true);
const idCanc = await createEvent(A.p, "Loja Cancelada", 2, "100", true);
await PSQL("update events set status='cancelled' where name='Loja Cancelada'");
await PSQL("select name, status, capacity, price_cents, starts_at from events where name like 'Loja %' order by name");
// ---------- C02
log("===== C02");
const V = await ctx(); await go(V.p, "/");
log("visitor storefront items:", (await V.p.locator("li[data-testid=storefront-event]").allTextContents()).map(norm));
log("Loja Show item:", norm(await card(V.p, "Loja Show").textContent()));
log("link href:", await card(V.p, "Loja Show").locator("a").getAttribute("href"), "text:", norm(await card(V.p, "Loja Show").locator("a").textContent()));
log("storefront-event count for Loja Rascunho / Loja Cancelada:", await card(V.p, "Loja Rascunho").count(), await card(V.p, "Loja Cancelada").count());
log("data-event-id elements for rascunho/cancelada ids:", await V.p.locator(`[data-event-id="${idRasc}"]`).count(), await V.p.locator(`[data-event-id="${idCanc}"]`).count());
await shot(V.p, "c02-visitor-storefront");
// ---------- C03
log("===== C03");
await go(A.p, "/");
log("organizer view Loja Show:", norm(await card(A.p, "Loja Show").textContent()));
log("organizer: inputs cardNumber:", await A.p.locator("input[name=cardNumber]").count(), "; text 'Número do cartão':", await A.p.getByText("Número do cartão").count(), "; buttons Comprar:", await A.p.locator("button:has-text(\"Comprar\")").count());
await shot(A.p, "c03-organizer-storefront");
// ---------- C04
log("===== C04");
const P1mail = `p1.f03.${Date.now()}@catraca.test`;
const P1 = await ctx(); await signup(P1.p, "Participante Um", P1mail, "senha-p1-123");
await go(P1.p, "/");
const b4 = await buy(P1.p, "Loja Show", "4000000000000001", { capture: true });
const K1 = await newestCode(P1mail);
const poll5 = poll("C05", K1, b4.t0, 10000);
log("captured purchase request:", { url: captured.url, method: captured.method, headers: { ...captured.headers, cookie: redact(captured.headers.cookie || "") }, body: captured.body });
log("landed at", P1.p.url());
const rows4 = (await P1.p.locator("li[data-testid=my-ticket]").allTextContents()).map(norm);
log("my-ticket rows:", rows4, "K1=", K1, "matches ^[A-Z0-9]{8}$:", /^[A-Z0-9]{8}$/.test(K1));
await PSQL(`select status, channel, price_cents from tickets where code='${K1}'`);
await shot(P1.p, "c04-meus-ingressos-pendente");
// ---------- C05
log("===== C05");
summarizePoll("C05 K1", await poll5);
await go(P1.p, "/meus-ingressos");
log("after reload:", (await P1.p.locator("li[data-testid=my-ticket]").allTextContents()).map(norm));
await shot(P1.p, "c05-meus-ingressos-confirmado");
// ---------- C06
log("===== C06");
await go(P1.p, "/");
const b6 = await buy(P1.p, "Loja Show", "4000000000000004");
const K2 = await newestCode(P1mail);
const poll9 = poll("C09", K2, b6.t0, 45000);
log("K2=", K2);
await go(P1.p, "/");
log("storefront Loja Show after K2:", norm(await card(P1.p, "Loja Show").textContent()), "; cardNumber inputs in Loja Show:", await card(P1.p, "Loja Show").locator("input[name=cardNumber]").count());
await shot(P1.p, "c06-storefront-esgotado");
// ---------- C07
log("===== C07");
await editEvent(A.p, idShow, { capacity: 1 });
log(`C07 elapsed since K2 purchase: ${((Date.now() - b6.t0)/1000).toFixed(2)} s`);
await shot(A.p, "c07-capacity-rejected");
await PSQL(`select capacity from events where id='${idShow}'`);
await PSQL(`select status from tickets where code='${K2}'`);
// ---------- C08
log("===== C08");
await replay("C08 unchanged");
log(`C08 elapsed since K2 purchase: ${((Date.now() - b6.t0)/1000).toFixed(2)} s`);
await go(P1.p, "/");
log("storefront Loja Show:", norm(await card(P1.p, "Loja Show").textContent()));
await shot(P1.p, "c08-storefront-esgotado");
await PSQL("select count(*) from tickets t join events e on e.id=t.event_id where e.name='Loja Show'");
await PSQL(`select status from tickets where code='${K2}'`);
// ---------- C09
log("===== C09");
summarizePoll("C09 K2", await poll9);
await go(P1.p, "/");
log("storefront Loja Show:", norm(await card(P1.p, "Loja Show").textContent()));
await shot(P1.p, "c09-storefront-vagas1");
await go(P1.p, "/meus-ingressos");
log("my tickets:", (await P1.p.locator("li[data-testid=my-ticket]").allTextContents()).map(norm));
await shot(P1.p, "c09-meus-ingressos-recusado");
// ---------- C10
log("===== C10");
await editEvent(A.p, idShow, { capacity: 3, price: "150" });
await shot(A.p, "c10-edit-saved");
await PSQL(`select capacity, price_cents from events where id='${idShow}'`);
await go(P1.p, "/");
await buy(P1.p, "Loja Show", "4000000000000001");
const K3 = await newestCode(P1mail);
log("K3=", K3);
await PSQL(`select code, price_cents from tickets where code in ('${K1}','${K3}') order by code`);
// ---------- C11
log("===== C11");
const idLenta = await createEvent(A.p, "Loja Lenta", 10, "10", true);
await go(P1.p, "/");
const b4a = await buy(P1.p, "Loja Lenta", "4000000000000002"); const K4 = await newestCode(P1mail); const pK4 = poll("C11 K4", K4, b4a.t0, 10000);
await go(P1.p, "/");
const b5a = await buy(P1.p, "Loja Lenta", "4000000000009999"); const K5 = await newestCode(P1mail); const pK5 = poll("C11 K5", K5, b5a.t0, 10000);
await go(P1.p, "/");
const b6a = await buy(P1.p, "Loja Lenta", "4000000000000003"); const K6 = await newestCode(P1mail); const pK6 = poll("C11 K6", K6, b6a.t0, 45000);
log("K4,K5,K6=", K4, K5, K6);
// ---------- C12 (while K6 pending)
log("===== C12");
const before12 = await ticketCount();
for (const bad of ["123", "4000 0000 0000 0001", "400000000000001", "40000000000000011", "400000000000000a"]) {
  await go(P1.p, "/");
  await buy(P1.p, "Loja Lenta", bad, { expectRedirect: false });
  await P1.p.locator("main > p[role=alert]").waitFor();
  log(`C12 card "${bad}" (len ${bad.length}): alert = ${norm(await P1.p.locator("main > p[role=alert]").textContent())}; url=${P1.p.url()}`);
  await shot(P1.p, "c12-" + bad.replace(/\s/g, "_"));
}
const after12 = await ticketCount();
log(`C12 ticket count before ${before12} after ${after12}`);
summarizePoll("C11 K4", await pK4); summarizePoll("C11 K5", await pK5);
// ---------- C13
log("===== C13");
const b13 = await ticketCount();
await replay("C13 Loja Rascunho id", { body: captured.body.replaceAll(idShow, idRasc) });
await replay("C13 Loja Cancelada id", { body: captured.body.replaceAll(idShow, idCanc) });
const a13 = await ticketCount(); log(`C13 count ${b13} -> ${a13}`);
// ---------- C14
log("===== C14");
const orgCookies = await A.c.cookies(WEB);
const orgCookie = orgCookies.map(c => `${c.name}=${c.value}`).join("; ");
log("organizer cookie names:", orgCookies.map(c => c.name));
await replay("C14 organizer cookie", { headers: { cookie: orgCookie } });
await replay("C14 no cookie", {}, true);
const a14 = await ticketCount(); log(`C14 count ${a13} -> ${a14}`);
// ---------- C15
log("===== C15");
const P2mail = `p2.f03.${Date.now()}@catraca.test`;
const P2 = await ctx(); await signup(P2.p, "Participante Dois", P2mail, "senha-p2-123");
await go(P2.p, "/");
await buy(P2.p, "Loja Lenta", "4000000000000001");
const K7 = await newestCode(P2mail); log("K7=", K7);
await go(P1.p, "/meus-ingressos");
const p1rows = (await P1.p.locator("li[data-testid=my-ticket]").allTextContents()).map(norm);
log("P1 rows:", p1rows); log("P1 has", [K1,K2,K3,K4,K5,K6].map(k => k + ":" + p1rows.some(r => r.includes(k))), "has K7:", p1rows.some(r => r.includes(K7)));
await shot(P1.p, "c15-p1");
await go(P2.p, "/meus-ingressos");
log("P2 rows:", (await P2.p.locator("li[data-testid=my-ticket]").allTextContents()).map(norm));
await shot(P2.p, "c15-p2");
// ---------- C16
log("===== C16");
for (const cmd of [`curl -s -o /dev/null -w "%{http_code} %{redirect_url}\\n" ${WEB}/meus-ingressos`, `curl -s -L ${WEB}/meus-ingressos | grep -c 'data-testid="my-ticket"'`]) {
  const r = await pexec("bash", ["-c", cmd]).catch(e => e); log(`$ ${cmd}\n${r.stdout}`);
}
await go(A.p, "/meus-ingressos"); log("organizer /meus-ingressos landed at", A.p.url()); await shot(A.p, "c16-organizer");
// ---------- C17
log("===== C17");
await PSQL(`insert into tickets (id,event_id,code,channel,participant_id,buyer_email,price_cents,status) select 'tkt_c17'||g, e.id, 'C17CODE'||g, 'storefront', u.id, u.email, 1000, s::ticket_status from events e, users u, (values (1,'cancelled'),(2,'refunded')) v(g,s) where e.name='Loja Lenta' and u.email='${P1mail}'`);
await go(P1.p, "/meus-ingressos");
const txt17 = await P1.p.locator("main").innerText();
log("P1 page text:\n" + txt17);
log("labels present:", ["pendente","confirmado","recusado","cancelado","estornado"].map(l => l + ":" + txt17.includes(l)));
await shot(P1.p, "c17-labels");
summarizePoll("C11 K6", await pK6);
// ---------- C18
log("===== C18");
await go(P1.p, "/");
const b18 = await buy(P1.p, "Loja Lenta", "4000000000000003"); const K8 = await newestCode(P1mail); log("K8=", K8);
const pK8 = poll("C18 K8", K8, b18.t0, 45500, false);
await PSQL(`update tickets set status='cancelled' where code='${K8}'`); log(`cancel finished at +${((Date.now()-b18.t0)/1000).toFixed(2)}s`);
await sleep(Math.max(0, b18.t0 + 45000 - Date.now()));
log(`C18 read at +${((Date.now()-b18.t0)/1000).toFixed(2)}s`); await PSQL(`select status, gateway_outcome, gateway_due_at, now() from tickets where code='${K8}'`);
summarizePoll("C18 K8", await pK8);
// ---------- C19
log("===== C19");
await go(P1.p, "/");
const b19 = await buy(P1.p, "Loja Lenta", "4000000000000003"); const K9 = await newestCode(P1mail); log("K9=", K9);
const pK9 = poll("C19 K9", K9, b19.t0, 40500, false);
const rs = await pexec("docker", ["compose","-p","catraca","restart","worker"], { cwd: "/clone" });
log(`$ docker compose -p catraca restart worker (finished at +${((Date.now()-b19.t0)/1000).toFixed(2)}s)\n${rs.stdout}${rs.stderr}`);
await sleep(Math.max(0, b19.t0 + 40000 - Date.now()));
log(`C19 read at +${((Date.now()-b19.t0)/1000).toFixed(2)}s`); await PSQL(`select status, gateway_outcome, gateway_due_at, now() from tickets where code='${K9}'`);
summarizePoll("C19 K9", await pK9);
// ---------- C20
log("===== C20");
const hdr = Object.entries(captured.headers).filter(([k]) => k !== "content-length").map(([k, v]) => `${k}: ${v}`).join("\n");
fs.writeFileSync(`/work/out/c20-headers.txt`, hdr + "\n");
for (const nm of ["Rajada 1", "Rajada 2"]) {
  const id = await createEvent(A.p, nm, 5, "10", true);
  fs.writeFileSync(`/work/out/c20-body-${id}.json`, captured.body.replaceAll(idShow, id));
  const r = await pexec("bash", ["-c", `seq 30 | xargs -P 30 -I{} curl -s -X POST "${captured.url}" -H @/work/out/c20-headers.txt --data-binary @/work/out/c20-body-${id}.json -w "\\n" | sed -E 's/.*"sold_out".*/sold_out/' | sort | uniq -c`]);
  log(`${nm} (id ${id}): $ seq 30 | xargs -P 30 -I{} curl -s -X POST "${captured.url}" -H @c20-headers.txt --data-binary @c20-body-${id}.json -w "\\n" | sed -E 's/.*"sold_out".*/sold_out/' | sort | uniq -c\n${r.stdout}`);
  await PSQL(`select count(*) from tickets t join events e on e.id=t.event_id where e.name='${nm}' and t.status in ('pending','confirmed')`);
  await PSQL(`select count(*) from tickets t join events e on e.id=t.event_id where e.name='${nm}'`);
}
await go(P1.p, "/");
for (const nm of ["Rajada 1", "Rajada 2"]) log(nm, "storefront:", norm(await card(P1.p, nm).textContent()));
await shot(P1.p, "c20-storefront");
// ---------- C21
log("===== C21");
await PSQL("select count(*), count(distinct code) from tickets");
await PSQL("select count(*) from tickets t where row_to_json(t)::text ~ '[0-9]{16}'");
log("CODES", { K1, K2, K3, K4, K5, K6, K7, K8, K9, P1mail, P2mail, idRasc, idShow, idCanc, idLenta });
} catch (e) { log("ERROR", String(e.stack || e)); }
await browser.close();
logf.end();
