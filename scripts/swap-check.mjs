// Browser check of shift swaps: offer, take, manager approves, shift moves. Same setup as offline-clock-check.mjs.
import { chromium } from "playwright";
const base = process.env.RONDO_URL ?? "http://localhost:3000";
const b = await chromium.launch(); const page = await (await b.newContext({ locale: "en-CA" })).newPage();
const errs = []; page.on("pageerror", e => errs.push(e.message));
const signInMe = async (id) => { await page.goto(base + "/me"); await page.waitForTimeout(600); await page.selectOption("select", id); await page.fill("input[type=password]", "1234"); await page.click("form button.btn"); await page.waitForSelector("text=Shifts up for grabs"); };
// find a staff member with a future shift this week or next
let who = null;
for (const id of ["staff-maria", "staff-jamal", "staff-liam", "staff-sophie"]) {
  await signInMe(id);
  for (let w = 0; w < 2 && !who; w++) {
    if (await page.locator("button:has-text('Offer this shift')").count()) who = id; else if (w === 0) { await page.click("text=Next week"); await page.waitForTimeout(800); }
  }
  if (who) break;
}
console.log("offering as:", who);
await page.locator("button:has-text('Offer this shift')").first().click(); await page.waitForTimeout(800);
console.log("after offer:", (await page.locator(".tag.late").first().innerText()));
const taker = who === "staff-sophie" ? "staff-maria" : "staff-sophie";
await signInMe(taker);
let rows = await page.locator("h2:has-text('Shifts up for grabs') + p + table tr").count();
console.log("taker sees grabs:", rows);
await page.locator("button:has-text(\"I'll take it\")").first().click(); await page.waitForTimeout(800);
const took = await page.locator("text=You'll take it").count();
if (!took) console.log("error banner:", await page.locator(".banner.bad").innerText().catch(() => "none"));
console.log("taker status:", took ? "waiting for manager" : "not taken");
await page.goto(base + "/schedule"); await page.waitForTimeout(800);
await page.fill("input[type=password]", "1234"); await page.click("button[type=submit]"); await page.waitForSelector("text=Signed in as");
await page.waitForSelector("text=Swap requests");
console.log("manager panel:", (await page.locator(".card:has-text('Swap requests')").innerText()).replace(/\n+/g, " | ").slice(0, 200));
await page.locator(".card:has-text('Swap requests') button:has-text('Approve')").first().click(); await page.waitForTimeout(1000);
console.log("panel after approve:", await page.locator("text=Swap requests").count() ? "still shown" : "gone");
await signInMe(taker);
for (let w = 0; w < 2; w++) { const has = await page.locator("h2:has-text('Scheduled') + table").innerText().catch(() => ""); if (has) { console.log("taker's schedule now:", has.replace(/\n+/g, " | ").slice(0, 160)); break; } }
console.log("errors:", errs.length ? errs : "none");
await b.close();
