// Browser check of days off (ask on My hours, see on Schedule, warning when booking, cancel). Same setup as offline-clock-check.mjs.
import { chromium } from "playwright";
const base = process.env.RONDO_URL ?? "http://localhost:3000";
const b = await chromium.launch(); const ctx = await b.newContext({ locale: "en-CA" }); const page = await ctx.newPage();
const errs = []; page.on("pageerror", e => errs.push(e.message));
const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Halifax" }).format(new Date(Date.now() + 86400000));
await page.goto(base + "/me"); await page.waitForTimeout(800);
await page.selectOption("select", "staff-maria"); await page.fill("input[type=password]", "1234"); await page.click("form button.btn");
await page.waitForSelector("text=Days off");
await page.fill("input[type=date]", tomorrow); await page.fill("input[placeholder^=Reason]", "dentist");
await page.click("text=Ask for this day off"); await page.waitForTimeout(800);
console.log("My hours days off:", (await page.locator("h2:has-text('Days off') + p + table").innerText().catch(() => "none")).replace(/\s+/g, " "));
await page.goto(base + "/schedule"); await page.waitForTimeout(1000);
console.log("schedule tags signed out:", await page.locator(".tag.late:has-text('Day off')").count());
await page.fill("input[type=password]", "1234"); await page.click("button[type=submit]"); await page.waitForSelector("text=Signed in as");
// click + on Maria's cell for tomorrow (cell with the Day off tag)
const cell = page.locator(".cell:has(.tag.late:has-text('Day off'))").first();
await cell.locator("button.add").click(); await page.waitForTimeout(300);
console.log("warning when adding:", await page.locator(".card .banner").innerText());
await page.goto(base + "/me"); await page.waitForTimeout(800);
await page.selectOption("select", "staff-maria"); await page.fill("input[type=password]", "1234"); await page.click("form button.btn");
await page.waitForSelector("text=Days off"); await page.click("table button:has-text('Cancel')"); await page.waitForTimeout(800);
console.log("after cancel:", await page.locator("text=No days off asked for").count() ? "none left" : "still there");
console.log("errors:", errs.length ? errs : "none");
await b.close();
