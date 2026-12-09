import { chromium } from "playwright";
const b = await chromium.launch();
for (const [email, pw] of [["organizador.a@catraca.test","organizador-a"],["participante@catraca.test","participante-1"]]) {
  const p = await (await b.newContext()).newPage();
  await p.goto("http://localhost:3000/entrar"); await p.waitForLoadState("networkidle");
  await p.fill("input[name=email]", email); await p.fill("input[name=password]", pw);
  await p.click("button[type=submit]");
  await p.waitForURL((u) => !u.pathname.startsWith("/entrar"), { timeout: 15000 }); await p.waitForLoadState("networkidle");
  await p.locator("button:has-text(\"Sair\")").waitFor({ timeout: 15000 });
  const t = (await p.locator("body").innerText()).replace(/\s+/g, " ");
  console.log(new Date().toISOString(), email, "->", p.url(), "|", t.slice(0, 160));
  await p.screenshot({ path: `/w/ev/s17-relogin-${email.split("@")[0]}.png`, fullPage: true });
}
await b.close();
