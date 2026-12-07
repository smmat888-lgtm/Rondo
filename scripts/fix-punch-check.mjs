// Browser check: a forgotten clock-out shows in Needs a look, the manager adds it, the staff member sees it. Same setup as offline-clock-check.mjs.
import { chromium } from "playwright";
const base = process.env.RONDO_URL ?? "http://localhost:3000";
const b = await chromium.launch(); const page = await (await b.newContext({ locale: "en-CA" })).newPage();
const errs = []; page.on("pageerror", e => errs.push(e.message));
// Sophie clocks in 20 hours ago and never clocks out
const t = new Date(Date.now() - 20 * 3600e3).toISOString();
await page.request.post(base + "/api/punches", { data: { id: "fix-test-1", staffId: "staff-sophie", type: "in", clientTime: t, pin: "1234" } });
let r = await page.request.post(base + "/api/punches/manager", { data: { staffId: "staff-sophie", type: "out", date: "2026-12-06", time: "23:00" } });
console.log("manager punch signed out:", r.status());
await page.goto(base + "/schedule"); await page.waitForSelector("text=Managers sign in");
await page.fill("input[type=password]", "1234"); await page.click("button[type=submit]"); await page.waitForSelector("text=Needs a look");
const card = page.locator(".card:has-text('Needs a look')");
if (!(await card.innerText()).includes("Sophie")) { await page.click("text=Previous week"); await page.waitForTimeout(1000); }
console.log("before:", (await card.innerText()).replace(/\n+/g, " | ").slice(0, 260));
await card.locator("tr:has-text('Sophie') button:has-text('Add punch')").first().click();
console.log("form type preset:", await card.locator("select").inputValue());
const local = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Halifax", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(Date.parse(t) + 6 * 3600e3));
await card.locator("input[type=time]").fill(local); await card.locator("button:has-text('Add')").first().click(); await page.waitForTimeout(1200);
console.log("notice:", await page.locator(".banner.ok").innerText());
console.log("after:", (await card.innerText()).replace(/\n+/g, " | ").slice(0, 260));
// Sophie sees it on My hours
await page.goto(base + "/me"); await page.waitForTimeout(700);
await page.selectOption("select", "staff-sophie"); await page.fill("input[type=password]", "1234"); await page.click("form button.btn");
await page.waitForSelector("text=Punch receipts"); if (!(await page.locator("text=Added by manager").count())) { await page.click("text=Previous week"); await page.waitForTimeout(800); }
console.log("Sophie sees:", await page.locator(".warn:has-text('Added by manager')").first().innerText());
console.log("errors:", errs.length ? errs : "none");
await b.close();
