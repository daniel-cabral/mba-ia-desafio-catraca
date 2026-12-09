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
const R = {}; // item -> list of check results
function chk(item, desc, ok) { (R[item] ??= []).push([desc, ok]); log(`CHECK ${item}: ${desc} -> ${ok ? "OK" : "FAIL"}`); return ok; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const norm = s => (s ?? "").replace(/\s+/g, " ").trim();
const ts = () => Date.now();
const iso = t => new Date(t).toISOString();

async function PSQL(sql) {
  const { stdout } = await pexec("docker", ["compose","-p","catraca","exec","-T","db","psql","-U","catraca","-d","catraca","-At","-c",sql], { cwd: "/clone" });
  log(`$PSQL "${sql}"\n${stdout.trim()}`); return stdout.trim();
}
async function curl(args, label) {
  const full = ["-s", "-w", "\nHTTP %{http_code}", ...args];
  const { stdout } = await pexec("curl", full);
  const i = stdout.lastIndexOf("\nHTTP ");
  const body = stdout.slice(0, i); const code = Number(stdout.slice(i + 6));
  log(`${label ?? ""} curl ${args.map(a => /[\s{}"]/.test(a) ? `'${a}'` : a).join(" ")}\n  -> ${code} ${body}`);
  let json = null; try { json = JSON.parse(body); } catch {}
  return { code, body, json };
}
const H = ["-H", `X-Api-Key: ${KEY}`];
const listing = (label) => curl([...H, `${API}/api/partner/events`], label);
const buyApi = (ev, email, card, label) => curl(["-X", "POST", `${API}/api/partner/events/${ev}/purchases`, ...H, "-H", "Content-Type: application/json", "-d", JSON.stringify({ buyerEmail: email, cardNumber: card })], label);
const ticket = (id, label) => curl([...H, `${API}/api/partner/tickets/${id}`], label);
async function waitTicket(id, status, maxMs, from) {
  const end = from + maxMs;
  while (true) {
    const r = await ticket(id, "poll");
    if (r.json?.status === status) { const t = ts(); log(`ticket ${id} reached ${status} at ${iso(t)} (+${((t - from) / 1000).toFixed(1)} s)`); return { ok: t <= end, t, r }; }
    if (ts() > end + 3000) return { ok: false, t: ts(), r };
    await sleep(400);
  }
}

const browser = await chromium.launch();
async function ctx() { const c = await browser.newContext(); const p = await c.newPage(); return { c, p }; }
async function shot(p, name) { await p.screenshot({ path: `${OUT}/shots/${name}.png`, fullPage: true }); log(`screenshot ${name}.png`); }
async function go(p, path) { await p.goto(path.startsWith("http") ? path : WEB + path, { waitUntil: "networkidle" }); }
async function mainText(p) { return norm(await p.locator("body").innerText()); }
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
  log(`signed up ${email} via /cadastro, at ${p.url()}`);
}
async function createEvent(p, name, startsAt, capacity, price) {
  await go(p, "/organizador/eventos/novo");
  await p.fill("input[name=name]", name); await p.fill("input[name=startsAt]", startsAt);
  await p.fill("input[name=location]", "Teatro Central"); await p.fill("input[name=capacity]", capacity); await p.fill("input[name=price]", price);
  await p.click("button:has-text('Criar evento')");
  try { await p.waitForURL(u => /\/organizador\/eventos\/(?!novo)[^/]+$/.test(u.pathname), { timeout: 8000 }); } catch {}
  await p.waitForLoadState("networkidle");
  const m = p.url().match(/\/organizador\/eventos\/([^/?]+)$/);
  const id = m && m[1] !== "novo" ? m[1] : null;
  log(`create "${name}" startsAt=${startsAt} cap=${capacity} price=${price} -> url ${p.url()} id ${id}`);
  return id;
}
async function publish(p) {
  await p.click("button:has-text('Publicar')");
  await p.waitForSelector("button:has-text('Publicar')", { state: "detached", timeout: 10000 });
  await p.waitForLoadState("networkidle");
  log(`published, header: ${norm(await p.locator("main > p").first().innerText())}`);
}
const IDS = ["dashboard-confirmed","dashboard-pending","dashboard-checkins","dashboard-available","dashboard-revenue","dashboard-refunded"];
async function readDash(p) {
  await p.waitForFunction(() => { const e = document.querySelector('[data-testid=dashboard-confirmed]'); return e && e.textContent.trim() !== "…"; }, null, { timeout: 15000 });
  const vals = []; for (const id of IDS) vals.push(norm(await p.locator(`[data-testid=${id}]`).textContent()));
  const labels = (await p.locator("[data-testid=dashboard] dt").allTextContents()).map(norm);
  log(`dashboard: ${labels.map((l, i) => `${l}=${vals[i]}`).join(", ")}`);
  return vals;
}
async function reloadDash(p, url) { await go(p, url); return readDash(p); }
async function checkIn(p, code) {
  const out = p.locator("[data-testid=checkin-result]");
  const before = norm(await out.textContent());
  await p.getByLabel("Código do ingresso").fill(code);
  const t = ts();
  await p.click("button:has-text('Validar')");
  await p.waitForFunction(b => { const o = document.querySelector("[data-testid=checkin-result]"); return o && o.textContent.trim() !== "" && o.textContent.trim() !== b; }, before, { timeout: 10000 }).catch(() => {});
  await p.waitForLoadState("networkidle");
  const r = norm(await out.textContent());
  log(`check-in "${code}" at ${iso(t)} -> "${r}"`);
  return r;
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const nbsp = s => s.replace(/ /g, " ");

const NEXT = "2027-01-15T20:00";
const YESTERDAY = (() => { const d = new Date(Date.now() - 24 * 3600 * 1000); const z = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T20:00`; })();
const SUF = String(Date.now()).slice(-5);
const E1N = `Show E1 F08 ${SUF}`, E2N = `Show E2 F08 ${SUF}`, E3N = `Show E3 F08 ${SUF}`, E4N = `Carga E4 F08 ${SUF}`, E5N = `Carga E5 F08 ${SUF}`;
const T = {}; // timestamps

try {
  const A = await ctx(); const V = await ctx();
  await login(A.p, "organizador.a@catraca.test", "organizador-a");

  // Step 2
  log("===== STEP 2");
  const E1 = await createEvent(A.p, E1N, NEXT, "2", "100,00");
  const E1URL = `${WEB}/organizador/eventos/${E1}`;
  log(`E1 management header: ${norm(await A.p.locator("main > p").first().innerText())}`);
  await shot(A.p, "s02-e1-draft");
  await go(V.p, "/"); const vt = await mainText(V.p); await shot(V.p, "s02-storefront-loggedout");
  chk("I02", `logged-out storefront does not contain "${E1N}"`, !vt.includes(E1N));
  let L = await listing("step2");
  chk("I02", "API listing has no E1", L.code === 200 && Array.isArray(L.json) && !L.json.some(e => e.id === E1 || e.name === E1N));
  await PSQL(`select status, capacity, price_cents from events where id='${E1}'`);

  // Step 3
  log("===== STEP 3");
  const bad = await createEvent(A.p, `Ontem F08 ${SUF}`, YESTERDAY, "2", "100,00");
  const alerts = (await A.p.locator("[role=alert]").allTextContents()).map(norm);
  log(`step3 url ${A.p.url()} alerts ${JSON.stringify(alerts)}`); await shot(A.p, "s03-yesterday-rejected");
  chk("I03", "creation with yesterday's date stays on form with an error", bad === null && alerts.some(a => a.includes("futuro")));
  const cnt = await PSQL(`select count(*) from events where name='Ontem F08 ${SUF}'`);
  chk("I03", "no event created", cnt === "0");

  // Step 4
  log("===== STEP 4");
  await go(A.p, E1URL); await publish(A.p); await shot(A.p, "s04-e1-published");
  await go(V.p, "/"); const li = V.p.locator(`[data-testid=storefront-event][data-event-id="${E1}"]`);
  const liT = (await li.count()) ? norm(await li.innerText()) : ""; log(`storefront E1 card: ${liT}`); await shot(V.p, "s04-storefront");
  chk("I04", "E1 in storefront", liT.includes(E1N));
  L = await listing("step4"); const e1l = L.json?.find(e => e.id === E1);
  chk("I04", "E1 in listing with availableSeats 2 and priceCents 10000", e1l?.availableSeats === 2 && e1l?.priceCents === 10000);

  // Step 5
  log("===== STEP 5");
  const P = await ctx(); const pEmail = `p1.f08.${SUF}@example.com`;
  await signup(P.p, "Participante F08", pEmail, "senha-f08-123");
  await go(P.p, "/");
  const pli = P.p.locator(`[data-testid=storefront-event][data-event-id="${E1}"]`);
  await pli.locator("input[name=cardNumber]").fill("4000000000000001");
  T.s5 = ts();
  await Promise.all([P.p.waitForURL(u => u.pathname === "/meus-ingressos", { timeout: 10000 }), pli.locator("button:has-text('Comprar')").click()]);
  await P.p.waitForLoadState("networkidle");
  const myRow = () => P.p.locator("[data-testid=my-ticket]", { hasText: E1N });
  let row = norm(await myRow().innerText()); log(`step5 Meus ingressos first view (+${((ts() - T.s5) / 1000).toFixed(1)} s): ${row}`); await shot(P.p, "s05-pending");
  chk("I05", "ticket appears pending first", row.includes("pendente"));
  let confirmedAt = null;
  while (ts() - T.s5 < 8000) { await sleep(500); await P.p.reload({ waitUntil: "networkidle" }); row = norm(await myRow().innerText()); if (row.includes("confirmado")) { confirmedAt = ts(); break; } }
  log(`step5 after reload: ${row} at +${confirmedAt ? ((confirmedAt - T.s5) / 1000).toFixed(1) : "never"} s`); await shot(P.p, "s05-confirmed");
  chk("I05", "confirmed within 5 s (reloading)", confirmedAt && confirmedAt - T.s5 <= 5000);
  const C1 = row.split(" ").pop(); log(`C1 = ${C1}`);
  chk("I05", "row shows event name and code", row.includes(E1N) && /^[A-Z0-9]{6,}$/.test(C1));

  // Step 6
  log("===== STEP 6");
  T.s6 = ts(); log(`T6 timestamp ${iso(T.s6)}`);
  const r6 = await buyApi(E1, "t2@example.com", "4000000000000004", "step6");
  const T2 = r6.json?.ticketId, C2 = r6.json?.code;
  chk("I06", "202 with pending", r6.code === 202 && r6.json?.status === "pending");
  L = await listing("step6"); chk("I06", "listing E1 availableSeats 0", L.json?.find(e => e.id === E1)?.availableSeats === 0);

  // Step 7
  log("===== STEP 7");
  T.s7 = ts();
  const r7 = await buyApi(E1, "t2b@example.com", "4000000000000001", "step7");
  chk("I07", `409 sold_out at +${((T.s7 - T.s6) / 1000).toFixed(1)} s from step 6`, r7.code === 409 && r7.body.trim() === '{"error":"sold_out"}' && T.s7 - T.s6 < 30000);
  await go(P.p, "/"); const pli7 = norm(await P.p.locator(`[data-testid=storefront-event][data-event-id="${E1}"]`).innerText());
  log(`step7 participant storefront E1 card at +${((ts() - T.s6) / 1000).toFixed(1)} s: ${pli7}`); await shot(P.p, "s07-esgotados");
  chk("I07", "storefront shows Ingressos esgotados to the step 5 participant before 30 s", pli7.includes("Ingressos esgotados") && ts() - T.s6 < 30000);

  // Step 8
  log("===== STEP 8");
  const w8 = T.s6 + 45000 - ts(); log(`waiting ${(w8 / 1000).toFixed(1)} s until 45 s after step 6`); if (w8 > 0) await sleep(w8);
  const r8 = await ticket(T2, `step8 (+${((ts() - T.s6) / 1000).toFixed(1)} s)`);
  chk("I08", "T2 declined after 45 s", r8.json?.status === "declined");
  L = await listing("step8"); chk("I08", "E1 availableSeats 1", L.json?.find(e => e.id === E1)?.availableSeats === 1);
  const r8b = await buyApi(E1, "t3@example.com", "4000000000000001", "step8 T3"); T.t3 = ts();
  const T3 = r8b.json?.ticketId; const w3 = await waitTicket(T3, "confirmed", 5000, T.t3);
  chk("I08", "T3 202 and confirmed within 5 s", r8b.code === 202 && w3.ok);

  // Step 9
  log("===== STEP 9");
  await go(A.p, E1URL);
  await A.p.fill("input[name=capacity]", "1"); await A.p.click("button:has-text('Salvar alterações')");
  await A.p.waitForSelector("form [role=alert]", { timeout: 10000 }); await A.p.waitForLoadState("networkidle");
  const m9a = norm(await A.p.locator("form [role=alert]").first().textContent()); log(`capacity 1 -> "${m9a}"`); await shot(A.p, "s09-capacity1-rejected");
  const cap1 = await PSQL(`select capacity, price_cents from events where id='${E1}'`);
  chk("I09", "capacity 1 rejected", m9a.startsWith("A lotação não pode ficar abaixo") && cap1 === "2|10000");
  await go(A.p, E1URL);
  await A.p.fill("input[name=capacity]", "3"); await A.p.fill("input[name=price]", "150,00"); await A.p.click("button:has-text('Salvar alterações')");
  await A.p.waitForSelector("form [role=alert]", { timeout: 10000 }); await A.p.waitForLoadState("networkidle");
  const m9b = norm(await A.p.locator("form [role=alert]").first().textContent()); log(`capacity 3 + price 150,00 -> "${m9b}"`); await shot(A.p, "s09-saved");
  const cap3 = await PSQL(`select capacity, price_cents from events where id='${E1}'`);
  chk("I09", "R$ 150,00 and 3 accepted", m9b === "Alterações salvas" && cap3 === "3|15000");
  const r9 = await buyApi(E1, "t4@example.com", "4000000000000001", "step9 T4"); T.t4 = ts();
  const T4 = r9.json?.ticketId; const w4 = await waitTicket(T4, "confirmed", 6000, T.t4);
  chk("I09", "T4 confirmed", r9.code === 202 && w4.r.json?.status === "confirmed");
  const d9 = await reloadDash(A.p, E1URL); await shot(A.p, "s09-dashboard");
  chk("I09", "dashboard 3,0,0,0,R$ 350,00,0", eq(d9.map(nbsp), ["3", "0", "0", "0", "R$ 350,00", "0"]));
  await PSQL(`select t.status, t.checked_in_at is not null, t.price_cents from tickets t join events e on e.id=t.event_id where e.name='${E1N}'`);

  // Step 10
  log("===== STEP 10");
  await go(A.p, E1URL);
  const c10 = [await checkIn(A.p, C1), await checkIn(A.p, C1), await checkIn(A.p, C2), await checkIn(A.p, "ZZZZZZZZ")];
  await shot(A.p, "s10-checkins");
  chk("I10", "four messages in order", eq(c10, ["Entrada liberada", "Ingresso já utilizado", "Ingresso não confirmado", "Ingresso inválido para este evento"]));
  const d10 = await reloadDash(A.p, E1URL); await shot(A.p, "s10-dashboard");
  chk("I10", "dashboard Check-ins 1 with Confirmados 3", d10[2] === "1" && d10[0] === "3");
  log(`copied management URL: ${A.p.url()}`);
  const c1id = await PSQL(`select id from tickets where code='${C1}'`);
  const r10 = await ticket(c1id, "step10 C1 ticket route");
  chk("I10", "ticket route checkedIn: true", r10.json?.checkedIn === true);
  await PSQL(`select t.status, t.checked_in_at is not null, t.price_cents from tickets t join events e on e.id=t.event_id where e.name='${E1N}'`);

  // Step 11
  log("===== STEP 11");
  const B = await ctx(); await login(B.p, "organizador.b@catraca.test", "organizador-b");
  await go(B.p, "/organizador/eventos"); const bl = await mainText(B.p); log(`B list: ${bl}`); await shot(B.p, "s11-b-list");
  chk("I11", "B's list has no E1", !bl.includes(E1N) && !bl.includes(E1));
  const sensitive = [E1N, C1, C2, "R$ 150,00", "Painel", "Check-in"];
  async function viewAs(label, p) {
    await go(p, E1URL); const t = await mainText(p); log(`${label} opens E1 URL -> ${p.url()} | text: ${t}`); await shot(p, `s11-${label}-e1url`);
    const mgmt = await p.locator("[data-testid=event-management]").count();
    return { t, url: p.url(), mgmt };
  }
  const vb = await viewAs("orgB", B.p);
  chk("I11", "E1 URL shows no E1 data to B", vb.mgmt === 0 && !sensitive.some(s => vb.t.includes(s)));
  const E2 = await createEvent(B.p, E2N, NEXT, "1", "20,00"); await publish(B.p);
  L = await listing("step11"); const E2id = L.json?.find(e => e.name === E2N)?.id; log(`E2 id from listing: ${E2id}`);
  const r11 = await buyApi(E2id, "c3@example.com", "4000000000000001", "step11 C3"); const C3 = r11.json?.code;
  chk("I11", "E2 bought by API (C3)", r11.code === 202 && !!C3 && E2id === E2);
  const S = await ctx(); await login(S.p, "participante@catraca.test", "participante-1");
  const vs = await viewAs("seedParticipant", S.p);
  const vv = await viewAs("visitor", V.p);
  for (const [lbl, v] of [["seed participant", vs], ["visitor", vv]]) {
    const leaked = [C1, C2, "Painel", "Check-in", "Confirmados"].filter(s => v.t.includes(s));
    chk("I11", `E1 URL gives no organizer area / management data to ${lbl} (url ${v.url}; mgmt=${v.mgmt}; leaked ${JSON.stringify(leaked)}; storefront-listed name present=${v.t.includes(E1N)})`, v.mgmt === 0 && leaked.length === 0);
  }
  await go(A.p, E1URL); const c11 = await checkIn(A.p, C3); await shot(A.p, "s11-c3-at-e1");
  chk("I11", "C3 at E1's check-in -> Ingresso inválido para este evento", c11 === "Ingresso inválido para este evento");

  // Step 12
  log("===== STEP 12");
  const E3 = await createEvent(A.p, E3N, NEXT, "5", "50,00"); await publish(A.p);
  const E3URL = `${WEB}/organizador/eventos/${E3}`;
  const r12a = await buyApi(E3, "t5@example.com", "4000000000000003", "step12 T5"); T.t5 = ts(); log(`T5 timestamp ${iso(T.t5)}`);
  const r12b = await buyApi(E3, "t6@example.com", "4000000000000001", "step12 T6"); T.t6 = ts();
  const T5 = r12a.json?.ticketId, T6 = r12b.json?.ticketId, C6 = r12b.json?.code;
  chk("I12", "T5 and T6 accepted", r12a.code === 202 && r12b.code === 202);
  const w6 = await waitTicket(T6, "confirmed", 6000, T.t6); chk("I12", "T6 confirmed", w6.r.json?.status === "confirmed");
  await A.p.click("button:has-text('Cancelar evento')"); T.cancel = ts();
  await A.p.waitForSelector("button:has-text('Cancelar evento')", { state: "detached", timeout: 10000 }); await A.p.waitForLoadState("networkidle");
  log(`E3 cancelled at ${iso(T.cancel)}, +${((T.cancel - T.t5) / 1000).toFixed(1)} s from T5`); await shot(A.p, "s12-e3-cancelled");
  chk("I12", "E3 cancelled before 30 s from T5", T.cancel - T.t5 < 30000 && (await PSQL(`select status from events where id='${E3}'`)) === "cancelled");

  // Step 13
  log("===== STEP 13");
  await go(V.p, "/"); const v13 = await mainText(V.p); await shot(V.p, "s13-storefront");
  L = await listing("step13");
  chk("I13", "E3 absent from storefront and listing", !v13.includes(E3N) && !L.json?.some(e => e.id === E3));
  const r13 = await buyApi(E3, "t7@example.com", "4000000000000001", "step13");
  chk("I13", "API purchase 404 event_not_available", r13.code === 404 && r13.body.trim() === '{"error":"event_not_available"}');
  const w6r = await waitTicket(T6, "refunded", 10000, T.cancel); const w5c = await waitTicket(T5, "cancelled", 10000, T.cancel);
  chk("I13", "within 10 s T6 refunded and T5 cancelled", w6r.ok && w5c.ok);
  await go(A.p, E3URL); const a13 = await mainText(A.p); await shot(A.p, "s13-e3-management");
  const editBtns = await A.p.locator("button:has-text('Salvar alterações'), input[name=name], input[name=capacity], input[name=price], button:has-text('Publicar'), button:has-text('Cancelar evento')").count();
  log(`E3 management text: ${a13} | edit controls: ${editBtns}`);
  chk("I13", "E3 management page offers no edit", editBtns === 0);

  // Step 14
  log("===== STEP 14");
  const w14 = T.t5 + 45000 - ts(); log(`waiting ${(w14 / 1000).toFixed(1)} s until 45 s after T5`); if (w14 > 0) await sleep(w14);
  const r14 = await ticket(T5, `step14 (+${((ts() - T.t5) / 1000).toFixed(1)} s from T5)`);
  chk("I14", "T5 still cancelled after 45 s", r14.json?.status === "cancelled");
  await go(A.p, E3URL);
  const hasField = await A.p.getByLabel("Código do ingresso").count();
  let c14;
  if (hasField) c14 = await checkIn(A.p, C6); else { c14 = norm(await A.p.locator("main").innerText()); log(`no check-in field; page: ${c14}`); }
  await shot(A.p, "s14-c6-checkin");
  chk("I14", "C6 at E3's check-in -> Evento cancelado", hasField ? c14 === "Evento cancelado" : c14.includes("Evento cancelado"));
  const d14 = await reloadDash(A.p, E3URL); await shot(A.p, "s14-dashboard");
  chk("I14", "dashboard 0,0,0,0,R$ 0,00,1", eq(d14.map(nbsp), ["0", "0", "0", "0", "R$ 0,00", "1"]));
  await PSQL(`select t.status, t.checked_in_at is not null, t.price_cents from tickets t join events e on e.id=t.event_id where e.name='${E3N}'`);

  // Step 15
  for (const [lbl, name] of [["E4", E4N], ["E5", E5N]]) {
    log(`===== STEP 15 ${lbl}`);
    const id = await createEvent(A.p, name, NEXT, "5", "10,00"); await publish(A.p);
    const cmd = `seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\\n" -X POST "$API/api/partner/events/$EV/purchases" -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' | sort | uniq -c`;
    const tb = ts();
    const { stdout } = await pexec("bash", ["-c", cmd], { env: { ...process.env, API, KEY, EV: id } });
    log(`${lbl}=${id} burst at ${iso(tb)}:\n${cmd}\n${stdout}`);
    const lines = stdout.trim().split("\n").map(norm);
    chk("I15", `${lbl}: exactly 5 202 and 25 409`, eq(lines, ["5 202", "25 409"]));
    let d = null, okAt = null; const url = `${WEB}/organizador/eventos/${id}`;
    while (ts() - tb < 12000) { d = await reloadDash(A.p, url); if (d[0] === "5" && d[3] === "0") { okAt = ts(); break; } await sleep(500); }
    await shot(A.p, `s15-${lbl}-dashboard`);
    chk("I15", `${lbl}: dashboard Confirmados 5 and Vagas 0 within 10 s (at +${okAt ? ((okAt - tb) / 1000).toFixed(1) : "never"} s)`, okAt && okAt - tb <= 10000);
    await PSQL(`select t.status, count(*) from tickets t join events e on e.id=t.event_id where e.id='${id}' group by 1`);
  }

  // Step 16
  log("===== STEP 16");
  const routes = [
    ["GET events", (h) => [...h, `${API}/api/partner/events`]],
    ["POST purchases", (h) => ["-X", "POST", `${API}/api/partner/events/${E1}/purchases`, ...h, "-H", "Content-Type: application/json", "-d", '{"buyerEmail":"x@example.com","cardNumber":"4000000000000001"}']],
    ["GET ticket", (h) => [...h, `${API}/api/partner/tickets/${T2}`]],
  ];
  for (const [n, f] of routes) {
    const a = await curl(f([]), `step16 ${n} no header`); const b = await curl(f(["-H", "X-Api-Key: wrong-key"]), `step16 ${n} wrong key`);
    chk("I16", `${n}: 401 unauthorized without header and with wrong key`, a.code === 401 && a.body.trim() === '{"error":"unauthorized"}' && b.code === 401 && b.body.trim() === '{"error":"unauthorized"}');
  }
  const r16a = await curl(["-X", "POST", `${API}/api/partner/events/${E1}/purchases`, ...H, "-H", "Content-Type: application/json", "-d", '{"buyerEmail":"x@example.com","cardNumber":"123"}'], "step16 card 123");
  chk("I16", "card 123 -> 422 invalid_request", r16a.code === 422 && r16a.body.trim() === '{"error":"invalid_request"}');
  const r16b = await ticket("tkt_nao_existe_123", "step16 unknown ticket");
  chk("I16", "unknown ticketId -> 404 ticket_not_found", r16b.code === 404 && r16b.body.trim() === '{"error":"ticket_not_found"}');

  log(`IDS ${JSON.stringify({ E1, E2, E3, C1, C2, C3, C6, T2, T3, T4, T5, T6, names: { E1N, E2N, E3N, E4N, E5N }, timestamps: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, iso(v)])) })}`);
} catch (e) {
  log("ERROR " + (e.stack || e));
} finally {
  log("SUMMARY " + JSON.stringify(Object.fromEntries(Object.entries(R).map(([k, v]) => [k, v.every(x => x[1])]))));
  for (const [k, v] of Object.entries(R)) for (const [d, ok] of v) log(`  ${k} ${ok ? "OK  " : "FAIL"} ${d}`);
  await browser.close(); logf.end();
}
