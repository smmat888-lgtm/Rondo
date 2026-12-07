// Browser check: copy last week (twice, no doubles) and the printed schedule. Same setup as offline-clock-check.mjs.
import { chromium } from "playwright";
const base = process.env.RONDO_URL ?? "http://localhost:3000";
const b = await chromium.launch(); const page = await (await b.newContext({ locale: "en-CA" })).newPage();
const errs = []; page.on("pageerror", e => errs.push(e.message));
await page.goto(base + "/schedule"); await page.waitForSelector("text=Managers sign in");
await page.fill("input[type=password]", "1234"); await page.click("button[type=submit]"); await page.waitForSelector("text=Signed in as");
await page.click("text=Next week"); await page.waitForTimeout(900); await page.click("text=Next week"); await page.waitForTimeout(900);
const chipsBefore = await page.locator(".chip").count();
await page.click("text=Copy last week into this week"); await page.waitForTimeout(1000);
console.log("notice:", await page.locator(".banner.ok").innerText());
console.log("chips next week:", chipsBefore, "->", await page.locator(".chip").count());
await page.click("text=Copy last week into this week"); await page.waitForTimeout(1000);
console.log("again:", await page.locator(".banner.ok").innerText());
await page.emulateMedia({ media: "print" });
await page.pdf({ path: "schedule-print-check.pdf", landscape: true, printBackground: true });
console.log("visible in print: buttons", await page.locator("button:visible").count(), "| grid", await page.locator(".grid:visible").count());
console.log("errors:", errs.length ? errs : "none");
await b.close();
