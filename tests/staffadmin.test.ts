import { beforeEach, describe, expect, it } from "vitest";
import { DEMO_VENUE, openDb, seedDemo, type DB } from "../src/lib/db";
import * as repo from "../src/lib/repo";

let db: DB;
beforeEach(() => {
  db = openDb(":memory:");
  seedDemo(db);
});

describe("staff management", () => {
  it("adds a person who can then use their PIN", () => {
    const p = repo.addStaff(db, DEMO_VENUE, { name: "  Noor Haddad ", role: "Barback", hourlyRateCents: 1700, tipEligible: true, pin: "4321" });
    expect(p).toMatchObject({ name: "Noor Haddad", role: "Barback", hourlyRateCents: 1700, tipEligible: true });
    expect(repo.checkPin(db, p.id, "4321")).toBe(true);
    expect(() => repo.addStaff(db, DEMO_VENUE, { name: "X", role: "Server", hourlyRateCents: 1700, tipEligible: true, pin: "12" })).toThrow(/4 digits/);
    expect(() => repo.addStaff(db, DEMO_VENUE, { name: " ", role: "Server", hourlyRateCents: 1700, tipEligible: true, pin: "1234" })).toThrow(/Name/);
  });

  it("changes details and resets a forgotten PIN", () => {
    const p = repo.updateStaff(db, DEMO_VENUE, "staff-maria", { hourlyRateCents: 1950, tipEligible: false });
    expect(p).toMatchObject({ name: "Maria Lopez", hourlyRateCents: 1950, tipEligible: false });
    repo.resetPin(db, DEMO_VENUE, "staff-maria", "8080");
    expect(repo.checkPin(db, "staff-maria", "1234")).toBe(false);
    expect(repo.checkPin(db, "staff-maria", "8080")).toBe(true);
    expect(() => repo.updateStaff(db, DEMO_VENUE, "staff-maria", { hourlyRateCents: -1 })).toThrow(/between/);
  });

  it("removing someone keeps their past, drops their future shifts, and they can't punch", () => {
    const venue = repo.getVenue(db, DEMO_VENUE);
    const future = repo.createShift(db, venue, { staffId: "staff-jamal", date: "2026-12-20", start: "17:00", end: "23:00" });
    repo.removeStaff(db, DEMO_VENUE, "staff-jamal", new Date("2026-12-07T15:00:00Z"));
    expect(repo.listStaff(db, DEMO_VENUE).some((s) => s.id === "staff-jamal")).toBe(false);
    expect(db.prepare("SELECT 1 FROM shifts WHERE id = ?").get(future.id)).toBeUndefined();
    const r = repo.recordPunch(db, DEMO_VENUE, { id: "p1", staffId: "staff-jamal", type: "in", clientTime: "2026-12-07T15:00:00Z", pin: "1234" });
    expect(r.status).toBe("rejected");
  });

  it("never removes or demotes the last manager", () => {
    expect(() => repo.removeStaff(db, DEMO_VENUE, "staff-ava")).toThrow(/at least one manager/);
    expect(() => repo.updateStaff(db, DEMO_VENUE, "staff-ava", { role: "Server" })).toThrow(/at least one manager/);
    repo.addStaff(db, DEMO_VENUE, { name: "Second Boss", role: "Manager", hourlyRateCents: 2500, tipEligible: false, pin: "1111" });
    repo.removeStaff(db, DEMO_VENUE, "staff-ava");
    expect(repo.listStaff(db, DEMO_VENUE).some((s) => s.id === "staff-ava")).toBe(false);
  });
});
