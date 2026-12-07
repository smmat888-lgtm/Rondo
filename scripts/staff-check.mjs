// Browser check of the Staff page: add, change rate, last-manager guard, new person clocks in, remove. Same setup as offline-clock-check.mjs.
import { chromium } from "playwright";
const base = process.env.RONDO_URL ?? "http://localhost:3000";
const b = await chromium.launch(); const page = await (await b.newContext({ locale: "en-CA" })).newPage();
const errs = []; page.on("pageerror", e => errs.push(e.message));
let r = await page.request.get(base + "/api/staff/manage"); console.log("signed out:", r.status());
await page.goto(base + "/staff"); await page.waitForSelector("text=Managers sign in");
console.log("signed out text:", await page.locator("text=Sign in as a manager to see").count());
await page.fill("form.row input[type=password]", "1234"); await page.click("form.row button[type=submit]"); await page.waitForSelector("text=Add a person");
console.log("rows:", await page.locator("tbody tr").count());
// add Noor
const add = page.locator("form:has(button:text-is('Add'))");
await add.locator("label:has-text('Name') input").fill("Noor Haddad");
await add.locator("label:has-text('Role') input").fill("Barback");
await add.locator("label:has-text('Hourly') input").fill("17.25");
await add.locator("input[type=password]").fill("4321"); await add.locator("button:text-is('Add')").click(); await page.waitForTimeout(800);
console.log("added:", await page.locator(".banner").innerText(), "| rows:", await page.locator("tbody tr").count());
// change Maria's rate
const maria = page.locator("tbody tr:has(input[value='Maria Lopez'])");
await maria.locator("input[aria-label^='Hourly']").fill("19.50"); await maria.locator("button:text-is('Save')").click(); await page.waitForTimeout(700);
console.log("rate saved:", await page.locator(".banner").innerText(), await page.locator("tbody tr:has(input[value='Maria Lopez']) input[aria-label^='Hourly']").inputValue());
// try to remove the only manager
const ava = page.locator("tbody tr:has(input[value='Ava Chen'])");
await ava.locator("button:text-is('Remove')").click(); await ava.locator("button:has-text('Tap again')").click(); await page.waitForTimeout(700);
console.log("remove last manager:", await page.locator(".banner").innerText());
// Noor clocks in with her PIN
await page.goto(base + "/clock"); await page.waitForSelector(".staff-pick button");
await page.locator(".staff-pick button:has-text('Noor')").click();
for (const d of "4321") await page.getByRole("button", { name: d, exact: true }).click();
await page.locator("button.btn.big").first().click(); await page.waitForTimeout(800);
console.log("Noor punch:", await page.locator(".receipt .banner").innerText().catch(() => "no receipt"));
// remove Noor
await page.goto(base + "/staff"); await page.waitForSelector("text=Add a person");
const noor = page.locator("tbody tr:has(input[value='Noor Haddad'])");
await noor.locator("button:text-is('Remove')").click(); await noor.locator("button:has-text('Tap again')").click(); await page.waitForTimeout(700);
console.log("removed:", await page.locator(".banner").innerText(), "| rows:", await page.locator("tbody tr").count());
console.log("errors:", errs.length ? errs : "none");
await b.close();
