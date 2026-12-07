import { beforeEach, describe, expect, it } from "vitest";
import { DEMO_VENUE, openDb, seedDemo, type DB } from "../src/lib/db";
import * as repo from "../src/lib/repo";

let db: DB;
beforeEach(() => {
  db = openDb(":memory:");
  seedDemo(db);
});
const now = new Date("2026-12-07T15:00:00Z"); // Monday morning in Halifax

describe("days off", () => {
  it("a staff member asks for a day off; it shows for that week and on My hours", () => {
    const venue = repo.getVenue(db, DEMO_VENUE);
    repo.requestTimeOff(db, venue, "staff-maria", "2026-12-10", "  dentist  ", now);
    expect(repo.listTimeOff(db, venue.id, "2026-12-07", "2026-12-14")).toEqual([
      { staffId: "staff-maria", date: "2026-12-10", note: "dentist" },
    ]);
    expect(repo.myWeek(db, venue, "staff-maria", "2026-12-07").timeOff.map((o) => o.date)).toEqual(["2026-12-10"]);
    expect(repo.myWeek(db, venue, "staff-jamal", "2026-12-07").timeOff).toEqual([]);
  });

  it("asking twice for the same day updates the note instead of adding a second one", () => {
    const venue = repo.getVenue(db, DEMO_VENUE);
    repo.requestTimeOff(db, venue, "staff-maria", "2026-12-10", "a", now);
    repo.requestTimeOff(db, venue, "staff-maria", "2026-12-10", "b", now);
    expect(repo.listTimeOff(db, venue.id, "2026-12-01", "2027-01-01")).toHaveLength(1);
    expect(repo.listTimeOff(db, venue.id, "2026-12-01", "2027-01-01")[0].note).toBe("b");
  });

  it("refuses past days and bad dates, and cancel removes it", () => {
    const venue = repo.getVenue(db, DEMO_VENUE);
    expect(() => repo.requestTimeOff(db, venue, "staff-maria", "2026-12-06", undefined, now)).toThrow(/already passed/);
    expect(() => repo.requestTimeOff(db, venue, "staff-maria", "12/10/2026", undefined, now)).toThrow(/YYYY-MM-DD/);
    expect(() => repo.requestTimeOff(db, venue, "nobody", "2026-12-10", undefined, now)).toThrow(/Unknown/);
    repo.requestTimeOff(db, venue, "staff-maria", "2026-12-07", undefined, now); // today is fine
    expect(repo.cancelTimeOff(db, venue.id, "staff-maria", "2026-12-07")).toBe(true);
    expect(repo.cancelTimeOff(db, venue.id, "staff-maria", "2026-12-07")).toBe(false);
  });
});
