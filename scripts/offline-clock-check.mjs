// Browser check that the time clock works with no connection (service worker + offline queue).
// Needs a production server and Playwright:  npm i -D playwright && npx playwright install chromium
//   npm run build && npm start   (other terminal)   node scripts/offline-clock-check.mjs
// Run against a throwaway database (RONDO_DB=/tmp/test.db npm start): it makes a real punch.
import { chromium } from "playwright";
const base = process.env.RONDO_URL ?? "http://localhost:3000";
const browser = await chromium.launch();
const ctx = await browser.newContext();
const page = await ctx.newPage();
const log = (...a) => console.log(...a);
await page.goto(base + "/clock");
await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 20000 });
log("1. online: service worker controls the page");
const names = await page.locator(".staff-pick button").count();
log("   staff buttons online:", names);
await ctx.setOffline(true);
await page.reload();
await page.waitForSelector(".staff-pick button", { timeout: 10000 });
log("2. offline reload: staff buttons:", await page.locator(".staff-pick button").count());
log("   status line:", (await page.locator(".status").innerText()).trim());
// punch offline: tap a name, PIN 1234, first action
await page.locator(".staff-pick button").first().click();
for (const d of "1234") await page.getByRole("button", { name: d, exact: true }).click();
const action = page.locator("button.btn.big").first();
log("   action offered:", (await action.innerText()).trim());
await action.click();
await page.waitForTimeout(800);
log("   after punch:", (await page.locator("main").innerText()).split("\n").slice(0, 6).join(" | "));
// reload offline again: queued punch should change that person's state
await page.reload();
await page.waitForSelector(".staff-pick button");
log("3. offline reload after punch:", (await page.locator(".staff-pick button").first().innerText()).replace(/\n/g, " "), "|", (await page.locator(".status").innerText()).trim());
await ctx.setOffline(false);
await page.reload();
await page.waitForTimeout(2500);
log("4. back online:", (await page.locator(".status").innerText()).trim(), "|", (await page.locator(".staff-pick button").first().innerText()).replace(/\n/g, " "));
await browser.close();
