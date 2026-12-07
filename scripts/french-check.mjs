// Browser check of the French screens (fr-CA browser). Same setup as offline-clock-check.mjs; makes a real punch.
import { chromium } from "playwright";
const base = process.env.RONDO_URL ?? "http://localhost:3000";
const b = await chromium.launch(); const ctx = await b.newContext({ locale: "fr-CA" }); const page = await ctx.newPage();
const errors = []; page.on("pageerror", e => errors.push(e.message)); page.on("console", m => m.type() === "error" && errors.push(m.text()));
for (const path of ["/clock", "/me", "/schedule", "/tips"]) {
  await page.goto(base + path); await page.waitForTimeout(1200);
  const h1 = await page.locator("h1").innerText(); const nav = await page.locator("nav").innerText();
  console.log(path, "| h1:", h1, "| nav:", nav.replace(/\n/g, " · "), "| lang:", await page.evaluate(() => document.documentElement.lang));
}
await page.goto(base + "/clock"); await page.waitForSelector(".staff-pick button");
console.log("clock button:", (await page.locator(".staff-pick button").first().innerText()).replace(/\n/g, " "));
await page.locator(".staff-pick button").nth(3).click();
console.log("pin title:", await page.locator("h2").innerText());
for (const d of "1234") await page.getByRole("button", { name: d, exact: true }).click();
console.log("action:", await page.locator("button.btn.big").first().innerText());
await page.locator("button.btn.big").first().click(); await page.waitForTimeout(800);
console.log("receipt:", (await page.locator(".receipt .muted").first().innerText()), "|", await page.locator(".receipt .banner").innerText());
await page.goto(base + "/me"); await page.waitForTimeout(800);
await page.selectOption("select", { index: 1 }); await page.fill("input[type=password]", "9999"); await page.click("form button.btn");
await page.waitForTimeout(600); console.log("wrong pin on me:", await page.locator(".banner.bad").innerText());
await page.fill("input[type=password]", "1234"); await page.click("form button.btn"); await page.waitForTimeout(800);
console.log("me stats:", (await page.locator(".cards").innerText()).replace(/\n/g, " | "));
await page.click("nav button"); await page.waitForTimeout(400);
console.log("after switch:", await page.locator("nav").innerText().then(s => s.replace(/\n/g, " · ")), "| h1 still:", await page.locator("h1").innerText());
await page.goto(base + "/schedule"); await page.waitForTimeout(1000); console.log("reload keeps choice:", await page.locator("h1").innerText());
console.log("page errors:", errors.length ? errors : "none");
await b.close();
