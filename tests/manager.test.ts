import { beforeEach, describe, expect, it } from "vitest";
import { DEMO_VENUE, openDb, seedDemo, type DB } from "../src/lib/db";
import { COOKIE, makeToken, managerFor, readToken, signIn } from "../src/lib/managerAuth";

let db: DB;
beforeEach(() => {
  db = openDb(":memory:");
  seedDemo(db);
  (globalThis as { rondoFails?: Map<string, unknown> }).rondoFails?.clear();
});

const req = (cookie?: string) => new Request("http://x/api/payroll", { headers: cookie ? { cookie } : {} });

describe("manager sign-in", () => {
  it("lets a manager in with the right PIN and gives a working cookie", () => {
    const r = signIn(db, DEMO_VENUE, "staff-ava", "1234");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(managerFor(db, DEMO_VENUE, req(`${COOKIE}=${encodeURIComponent(r.token)}`))?.name).toBe("Ava Chen");
  });

  it("refuses staff who aren't managers, and wrong PINs", () => {
    expect(signIn(db, DEMO_VENUE, "staff-maria", "1234")).toMatchObject({ ok: false, status: 403 });
    expect(signIn(db, DEMO_VENUE, "staff-ava", "0000")).toMatchObject({ ok: false, status: 401 });
    expect(managerFor(db, DEMO_VENUE, req())).toBeNull();
  });

  it("locks after 5 wrong PINs, then unlocks after 15 minutes", () => {
    const t0 = Date.parse("2026-12-07T12:00:00Z");
    for (let i = 0; i < 5; i++) signIn(db, DEMO_VENUE, "staff-ava", "9999", t0);
    expect(signIn(db, DEMO_VENUE, "staff-ava", "1234", t0 + 60_000)).toMatchObject({ ok: false, status: 429 });
    expect(signIn(db, DEMO_VENUE, "staff-ava", "1234", t0 + 16 * 60_000).ok).toBe(true);
  });

  it("rejects edited, forged and expired cookies", () => {
    const now = Date.parse("2026-12-07T12:00:00Z");
    const t = makeToken("staff-ava", now);
    expect(readToken(t, now)).toBe("staff-ava");
    const [, exp, sig] = t.split(".");
    expect(readToken(`staff-maria.${exp}.${sig}`, now)).toBeNull();     // someone else's id
    expect(readToken(`staff-ava.${Number(exp) + 1}.${sig}`, now)).toBeNull(); // longer expiry
    expect(readToken("staff-ava.99999999999999.abc", now)).toBeNull();
    expect(readToken(t, now + 13 * 3600_000)).toBeNull();               // past 12 hours
    expect(readToken(undefined)).toBeNull();
  });

  it("a cookie for a staff member who is no longer a manager stops working", () => {
    const t = makeToken("staff-maria");
    expect(managerFor(db, DEMO_VENUE, req(`${COOKIE}=${encodeURIComponent(t)}`))).toBeNull();
  });
});
