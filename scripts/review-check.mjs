// Browser check of the manager "Needs a look" list. Same setup as offline-clock-check.mjs.
import { chromium } from "playwright";
const base = process.env.RONDO_URL ?? "http://localhost:3000";
const b = await chromium.launch(); const page = await (await b.newContext({ locale: "en-CA" })).newPage();
const errs = []; page.on("pageerror", e => errs.push(e.message));
let r = await page.request.get(base + "/api/review"); console.log("signed out:", r.status());
await page.goto(base + "/schedule"); await page.waitForSelector("text=Managers sign in");
console.log("panel signed out:", await page.locator("text=Needs a look").count());
await page.fill("input[type=password]", "1234"); await page.click("button[type=submit]"); await page.waitForSelector("text=Needs a look");
console.log("this week:", (await page.locator(".card:has-text('Needs a look')").innerText()).replace(/\n+/g, " | ").slice(0, 300));
await page.click("text=Previous week"); await page.waitForTimeout(1200);
console.log("last week:", (await page.locator(".card:has-text('Needs a look')").innerText()).replace(/\n+/g, " | ").slice(0, 400));
await page.click("nav button"); await page.waitForTimeout(800);
console.log("french:", (await page.locator(".card:has-text('vérifier')").innerText()).replace(/\n+/g, " | ").slice(0, 300));
console.log("errors:", errs.length ? errs : "none");
await b.close();
