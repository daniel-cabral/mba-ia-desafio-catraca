import { chromium } from "playwright";
const b = await chromium.launch();
for (const [e, pw] of [["organizador.a@catraca.test","organizador-a"],["participante@catraca.test","participante-1"]]) {
  const c = await b.newContext(); const p = await c.newPage();
  await p.goto("http://localhost:3000/entrar", { waitUntil: "networkidle" });
  await p.fill("input[name=email]", e); await p.fill("input[name=password]", pw);
  await Promise.all([p.waitForURL(u => !u.pathname.startsWith("/entrar")), p.click("main button[type=submit]")]);
  await p.waitForLoadState("networkidle"); await p.getByText("Sair").first().waitFor({ timeout: 10000 }).catch(() => console.log("no Sair"));
  if (e.startsWith("organizador")) await p.goto("http://localhost:3000/organizador/eventos", { waitUntil: "networkidle" });
  const t = (await p.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 400);
  console.log(new Date().toISOString(), e, "->", p.url(), "|", t);
  await p.screenshot({ path: `/work/out/shots/s17-relogin-${e.split("@")[0]}.png`, fullPage: true });
  await c.close();
}
await b.close();
