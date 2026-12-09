import { chromium } from "playwright";
import fs from "node:fs";
import { execSync } from "node:child_process";

const WEB = "http://localhost:3000", API = WEB, KEY = "pk_test_catraca_parceiro";
const EV = "/w/ev";
const STATE = `${EV}/state.json`;
const phase = process.argv[2];
const S = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};
const save = () => fs.writeFileSync(STATE, JSON.stringify(S, null, 2));
const LOG = `${EV}/flow-log.txt`;
const log = (step, msg, data) => {
  const line = `${new Date().toISOString()} [${step}] ${msg}${data !== undefined ? " " + JSON.stringify(data) : ""}`;
  console.log(line); fs.appendFileSync(LOG, line + "\n");
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => s.replace(/\s+/g, " ");
async function api(method, path, body, key = KEY) {
  const headers = { "Content-Type": "application/json" };
  if (key !== null) headers["X-Api-Key"] = key;
  const r = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  return { status: r.status, body: json };
}
const listing = async () => (await api("GET", "/api/partner/events")).body;
const ticket = async (id) => (await api("GET", `/api/partner/tickets/${id}`)).body;

const browser = await chromium.launch();
async function ctxFor(name) {
  const f = `${EV}/storage-${name}.json`;
  const ctx = await browser.newContext(fs.existsSync(f) ? { storageState: f } : {});
  return ctx;
}
async function persist(ctx, name) { await ctx.storageState({ path: `${EV}/storage-${name}.json` }); }
async function login(page, email, pw) {
  await page.goto(`${WEB}/entrar`); await page.waitForLoadState("networkidle");
  await page.fill('input[name="email"]', email); await page.fill('input[name="password"]', pw);
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.startsWith("/entrar"), { timeout: 15000 });
  await page.waitForLoadState("networkidle");
}
const shot = (page, name) => page.screenshot({ path: `${EV}/${name}.png`, fullPage: true });
const text = async (page) => norm(await page.locator("body").innerText());
async function createEvent(page, ev) {
  await page.goto(`${WEB}/organizador/eventos/novo`); await page.waitForLoadState("networkidle");
  await page.fill('input[name="name"]', ev.name);
  await page.fill('input[name="startsAt"]', ev.startsAt);
  await page.fill('input[name="location"]', ev.location);
  await page.fill('input[name="capacity"]', ev.capacity);
  await page.fill('input[name="price"]', ev.price);
  await page.click('button:has-text("Criar evento")');
}
async function createAndWait(page, ev) {
  await createEvent(page, ev);
  await page.waitForURL(/\/organizador\/eventos\/(?!novo)[^/]+$/, { timeout: 15000 });
  await page.waitForLoadState("networkidle");
  return page.url().split("/").pop();
}
async function publish(page) {
  await page.click('button:has-text("Publicar")');
  await page.locator('button:has-text("Publicar")').waitFor({ state: "detached", timeout: 15000 });
  await page.waitForLoadState("networkidle");
}
async function dashboard(page) {
  await page.waitForFunction(() => document.querySelector('[data-testid="dashboard-confirmed"]')?.textContent !== "…", null, { timeout: 15000 });
  const g = async (id) => norm(await page.locator(`[data-testid="dashboard-${id}"]`).innerText());
  return { confirmed: await g("confirmed"), pending: await g("pending"), checkIns: await g("checkins"), available: await g("available"), revenue: await g("revenue"), refunded: await g("refunded") };
}
async function checkIn(page, code) {
  await page.fill('section:has(h2:has-text("Check-in")) input', code);
  await page.click('button:has-text("Validar")');
  await sleep(300);
  await page.locator('button:has-text("Validar"):not([disabled])').waitFor({ timeout: 15000 });
  await page.waitForLoadState("networkidle"); await sleep(1000);
  return norm(await page.locator('[data-testid="checkin-result"]').innerText());
}
async function pollTicket(id, want, maxMs, step) {
  const t0 = Date.now(); let t;
  while (Date.now() - t0 < maxMs) { t = await ticket(id); if (t.status === want) break; await sleep(250); }
  log(step, `ticket ${id} reached`, { status: t.status, afterMs: Date.now() - t0 });
  return t;
}
const nextMonth = "2027-01-15T20:00";
const tag = S.tag ?? (S.tag = new Date().toISOString().slice(11, 19).replace(/:/g, ""));

if (phase === "A") {
  // Step 2
  const ctxA = await ctxFor("orgA"); const pA = await ctxA.newPage();
  await login(pA, "organizador.a@catraca.test", "organizador-a"); await persist(ctxA, "orgA");
  S.E1name = `E1 Jazz F08v2 ${tag}`;
  S.E1 = await createAndWait(pA, { name: S.E1name, startsAt: nextMonth, location: "Porao", capacity: "2", price: "100,00" });
  log("step2", "E1 created", { id: S.E1, url: pA.url(), page: (await text(pA)).slice(0, 300) }); await shot(pA, "s02-E1-draft-management"); save();
  const ctxV = await ctxFor("visitor"); const pV = await ctxV.newPage();
  await pV.goto(WEB); await pV.waitForLoadState("networkidle");
  log("step2", "storefront logged out contains E1?", (await text(pV)).includes(S.E1name)); await shot(pV, "s02-storefront-visitor");
  const l2 = await listing(); log("step2", "API listing contains E1?", { found: l2.some((e) => e.id === S.E1), listing: l2 });
  // Step 3
  S.Epast = `E0 Ontem F08v2 ${tag}`;
  await createEvent(pA, { name: S.Epast, startsAt: "2026-12-08T20:00", location: "Porao", capacity: "2", price: "100,00" });
  await sleep(2500);
  log("step3", "after submit yesterday", { url: pA.url(), alerts: await pA.locator('[role="alert"]').allInnerTexts() }); await shot(pA, "s03-yesterday-rejected");
  await pA.goto(`${WEB}/organizador/eventos`); await pA.waitForLoadState("networkidle");
  log("step3", "organizer list contains past event?", (await text(pA)).includes(S.Epast)); await shot(pA, "s03-organizer-list");
  save();
  // Step 4
  await pA.goto(`${WEB}/organizador/eventos/${S.E1}`); await pA.waitForLoadState("networkidle");
  await publish(pA); log("step4", "published", (await text(pA)).slice(0, 200)); await shot(pA, "s04-E1-published");
  await pV.reload(); await pV.waitForLoadState("networkidle");
  log("step4", "storefront contains E1?", (await text(pV)).includes(S.E1name)); await shot(pV, "s04-storefront-visitor");
  log("step4", "API listing E1", (await listing()).find((e) => e.id === S.E1));
  // Step 5
  const ctxP = await ctxFor("newpart"); const pP = await ctxP.newPage();
  S.newEmail = `novo.${tag}@example.com`;
  await pP.goto(`${WEB}/cadastro`); await pP.waitForLoadState("networkidle");
  await pP.fill('input[name="name"]', `Novo Participante ${tag}`); await pP.fill('input[name="email"]', S.newEmail); await pP.fill('input[name="password"]', "senha-segura-1");
  await pP.click('button:has-text("Criar conta")');
  await pP.waitForURL((u) => !u.pathname.startsWith("/cadastro"), { timeout: 15000 }); await pP.waitForLoadState("networkidle");
  log("step5", "signed up", { url: pP.url(), hello: (await text(pP)).slice(0, 120) }); await persist(ctxP, "newpart");
  const li = pP.locator(`li[data-event-id="${S.E1}"]`);
  await li.locator('input[name="cardNumber"]').fill("4000000000000001");
  const tBuy = Date.now(); log("step5", "click Comprar");
  await li.locator('button:has-text("Comprar")').click();
  await pP.waitForURL(/meus-ingressos/, { timeout: 15000 }); await pP.waitForLoadState("networkidle");
  const first = norm(await pP.locator('[data-testid="my-ticket"]').first().innerText());
  log("step5", "first view of Meus ingressos", { afterMs: Date.now() - tBuy, ticket: first }); await shot(pP, "s05-meus-ingressos-pending");
  let row = first;
  while (!row.includes("confirmado") && Date.now() - tBuy < 15000) { await sleep(500); await pP.reload(); await pP.waitForLoadState("networkidle"); row = norm(await pP.locator('[data-testid="my-ticket"]').first().innerText()); }
  log("step5", "confirmed view", { afterMs: Date.now() - tBuy, ticket: row }); await shot(pP, "s05-meus-ingressos-confirmed");
  S.C1 = row.split(" ").pop(); save();
  // Step 6
  const r6 = await api("POST", `/api/partner/events/${S.E1}/purchases`, { buyerEmail: "t2@example.com", cardNumber: "4000000000000004" });
  const t6 = Date.now(); S.t6 = t6; log("step6", "T2 purchase", r6); S.T2 = r6.body.ticketId; S.C2 = r6.body.code; save();
  log("step6", "listing E1", (await listing()).find((e) => e.id === S.E1));
  // Step 7
  const r7 = await api("POST", `/api/partner/events/${S.E1}/purchases`, { buyerEmail: "t7@example.com", cardNumber: "4000000000000001" });
  log("step7", "purchase while full", { ...r7, secondsSinceStep6: (Date.now() - t6) / 1000 });
  await pP.goto(WEB); await pP.waitForLoadState("networkidle");
  log("step7", "participant storefront E1 item", { text: norm(await pP.locator(`li[data-event-id="${S.E1}"]`).innerText()), secondsSinceStep6: (Date.now() - t6) / 1000 });
  await shot(pP, "s07-storefront-esgotados");
  // Step 8
  const wait = t6 + 45000 - Date.now(); log("step8", `waiting ${wait} ms`); await sleep(wait);
  log("step8", "T2 after 45s", { t2: await ticket(S.T2), secondsSinceStep6: (Date.now() - t6) / 1000 });
  log("step8", "listing E1", (await listing()).find((e) => e.id === S.E1));
  const r8 = await api("POST", `/api/partner/events/${S.E1}/purchases`, { buyerEmail: "t3@example.com", cardNumber: "4000000000000001" });
  log("step8", "T3 purchase", r8); S.T3 = r8.body.ticketId; save();
  await pollTicket(S.T3, "confirmed", 10000, "step8");
  // Step 9
  await pA.goto(`${WEB}/organizador/eventos/${S.E1}`); await pA.waitForLoadState("networkidle");
  await pA.fill('input[name="capacity"]', "1"); await pA.click('button:has-text("Salvar alterações")'); await sleep(2000);
  log("step9", "capacity 1", { alerts: await pA.locator('[role="alert"]').allInnerTexts() }); await shot(pA, "s09-capacity1-rejected");
  await pA.reload(); await pA.waitForLoadState("networkidle");
  log("step9", "capacity input after reload", await pA.inputValue('input[name="capacity"]'));
  await pA.fill('input[name="price"]', "150,00"); await pA.fill('input[name="capacity"]', "3"); await pA.click('button:has-text("Salvar alterações")'); await sleep(2000);
  log("step9", "price 150 cap 3", { alerts: await pA.locator('[role="alert"]').allInnerTexts(), header: norm(await pA.locator("main p").first().innerText()) }); await shot(pA, "s09-price-capacity-saved");
  const r9 = await api("POST", `/api/partner/events/${S.E1}/purchases`, { buyerEmail: "t4@example.com", cardNumber: "4000000000000001" });
  log("step9", "T4 purchase", r9); S.T4 = r9.body.ticketId; save();
  await pollTicket(S.T4, "confirmed", 10000, "step9");
  await pA.reload(); await pA.waitForLoadState("networkidle");
  log("step9", "dashboard E1", await dashboard(pA)); await shot(pA, "s09-dashboard");
}

if (phase === "B") {
  const ctxA = await ctxFor("orgA"); const pA = await ctxA.newPage();
  await pA.goto(`${WEB}/organizador/eventos/${S.E1}`); await pA.waitForLoadState("networkidle");
  for (const [label, code] of [["C1", S.C1], ["C1 again", S.C1], ["C2", S.C2], ["ZZZZZZZZ", "ZZZZZZZZ"]]) {
    log("step10", `check-in ${label} (${code})`, await checkIn(pA, code));
  }
  await shot(pA, "s10-checkin-last");
  await pA.reload(); await pA.waitForLoadState("networkidle");
  log("step10", "dashboard E1", await dashboard(pA)); await shot(pA, "s10-dashboard");
  S.E1url = pA.url(); log("step10", "copied URL", S.E1url); save();
  // Step 11
  const ctxB = await ctxFor("orgB"); const pB = await ctxB.newPage();
  await login(pB, "organizador.b@catraca.test", "organizador-b"); await persist(ctxB, "orgB");
  await pB.goto(`${WEB}/organizador/eventos`); await pB.waitForLoadState("networkidle");
  const bl = await text(pB); log("step11", "B list", { containsE1: bl.includes(S.E1name), text: bl }); await shot(pB, "s11-B-list");
  const e1Markers = (t) => ({ name: t.includes(S.E1name), checkin: t.includes("Check-in"), painel: t.includes("Painel"), revenue: t.includes("350,00"), price: t.includes("150,00"), C1: t.includes(S.C1), C2: t.includes(S.C2), porao: t.includes("Porao") });
  const visit = async (p, who, file) => {
    await p.goto(S.E1url); await p.waitForLoadState("networkidle"); await sleep(1500);
    const t = await text(p); log("step11", `${who} opens copied URL`, { finalUrl: p.url(), markers: e1Markers(t), text: t }); await shot(p, file);
  };
  await visit(pB, "orgB", "s11-B-E1url");
  S.E2name = `E2 Meetup B F08v2 ${tag}`;
  const e2 = await createAndWait(pB, { name: S.E2name, startsAt: nextMonth, location: "Sala B", capacity: "1", price: "20,00" });
  await publish(pB); await shot(pB, "s11-E2-published");
  const l = await listing(); const e2l = l.find((e) => e.name === S.E2name); log("step11", "E2 in listing", e2l); S.E2 = e2l.id;
  const r = await api("POST", `/api/partner/events/${S.E2}/purchases`, { buyerEmail: "c3@example.com", cardNumber: "4000000000000001" });
  log("step11", "E2 purchase", r); S.C3 = r.body.code; save();
  const ctxS = await ctxFor("seedpart"); const pS = await ctxS.newPage();
  await login(pS, "participante@catraca.test", "participante-1");
  await visit(pS, "seed participant", "s11-seedpart-E1url");
  const ctxV = await browser.newContext(); const pV = await ctxV.newPage();
  await visit(pV, "visitor", "s11-visitor-E1url");
  await pA.goto(S.E1url); await pA.waitForLoadState("networkidle");
  log("step11", `A check-in C3 (${S.C3}) at E1`, await checkIn(pA, S.C3)); await shot(pA, "s11-A-checkin-C3");
}

if (phase === "C") {
  const ctxA = await ctxFor("orgA"); const pA = await ctxA.newPage();
  S.E3name = `E3 Workshop F08v2 ${tag}`;
  S.E3 = await createAndWait(pA, { name: S.E3name, startsAt: nextMonth, location: "Sala 3", capacity: "5", price: "50,00" });
  await publish(pA); log("step12", "E3 published", S.E3); await shot(pA, "s12-E3-published"); save();
  const r5 = await api("POST", `/api/partner/events/${S.E3}/purchases`, { buyerEmail: "t5@example.com", cardNumber: "4000000000000003" });
  const t5 = Date.now(); log("step12", "T5 purchase", r5); S.T5 = r5.body.ticketId;
  const r6 = await api("POST", `/api/partner/events/${S.E3}/purchases`, { buyerEmail: "t6@example.com", cardNumber: "4000000000000001" });
  log("step12", "T6 purchase", r6); S.T6 = r6.body.ticketId; S.C6 = r6.body.code; save();
  await pollTicket(S.T6, "confirmed", 10000, "step12");
  await pA.click('button:has-text("Cancelar evento")');
  const tc = Date.now(); log("step12", "clicked Cancelar evento", { secondsSinceT5: (tc - t5) / 1000 });
  await pA.locator('button:has-text("Cancelar evento")').waitFor({ state: "detached", timeout: 15000 });
  log("step12", "cancel applied", { secondsSinceT5: (Date.now() - t5) / 1000 });
  // Step 13
  const pV = await (await browser.newContext()).newPage(); await pV.goto(WEB); await pV.waitForLoadState("networkidle");
  log("step13", "storefront contains E3?", (await text(pV)).includes(S.E3name)); await shot(pV, "s13-storefront");
  log("step13", "listing contains E3?", (await listing()).some((e) => e.id === S.E3));
  log("step13", "purchase E3", await api("POST", `/api/partner/events/${S.E3}/purchases`, { buyerEmail: "t7@example.com", cardNumber: "4000000000000001" }));
  let a, b;
  while (Date.now() - tc < 12000) { a = await ticket(S.T6); b = await ticket(S.T5); if (a.status === "refunded" && b.status === "cancelled") break; await sleep(250); }
  log("step13", "T6/T5 after cancel", { T6: a, T5: b, secondsSinceCancelClick: (Date.now() - tc) / 1000 });
  await pA.reload(); await pA.waitForLoadState("networkidle");
  const t = await text(pA);
  log("step13", "E3 management page", { inputsName: await pA.locator('input[name="name"]').count(), saveButtons: await pA.locator('button:has-text("Salvar alterações")').count(), publishButtons: await pA.locator('button:has-text("Publicar")').count(), cancelButtons: await pA.locator('button:has-text("Cancelar evento")').count(), text: t });
  await shot(pA, "s13-E3-management");
  // Step 14
  const w = t5 + 45000 - Date.now(); log("step14", `waiting ${w} ms`); await sleep(w);
  log("step14", "T5 after 45s", { T5: await ticket(S.T5), secondsSinceT5: (Date.now() - t5) / 1000 });
  log("step14", `check-in C6 (${S.C6}) at E3`, await checkIn(pA, S.C6)); await shot(pA, "s14-checkin-C6");
  await pA.reload(); await pA.waitForLoadState("networkidle");
  log("step14", "dashboard E3", await dashboard(pA)); await shot(pA, "s14-dashboard");
}

if (phase === "D") {
  const ctxA = await ctxFor("orgA"); const pA = await ctxA.newPage();
  for (const n of ["E4", "E5"]) {
    S[n + "name"] = `${n} Carga F08v2 ${tag}`;
    S[n] = await createAndWait(pA, { name: S[n + "name"], startsAt: nextMonth, location: "Bar", capacity: "5", price: "10,00" });
    await publish(pA); save(); log("step15", `${n} published`, S[n]);
    const cmd = `seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\\n" -X POST "${API}/api/partner/events/${S[n]}/purchases" -H "X-Api-Key: ${KEY}" -H "Content-Type: application/json" -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' | sort | uniq -c`;
    log("step15", `${n} burst command`, cmd);
    const out = execSync(cmd, { shell: "/bin/bash" }).toString(); const tb = Date.now();
    log("step15", `${n} burst output`, out);
    let d;
    while (Date.now() - tb < 10000) { await pA.reload(); await pA.waitForLoadState("networkidle"); d = await dashboard(pA); if (d.confirmed === "5") break; await sleep(500); }
    log("step15", `${n} dashboard`, { ...d, secondsAfterBurst: (Date.now() - tb) / 1000 }); await shot(pA, `s15-${n}-dashboard`);
  }
}
save();
await browser.close();
