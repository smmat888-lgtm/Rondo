import { beforeEach, describe, expect, it } from "vitest";
import { DEMO_VENUE, openDb, seedDemo, type DB } from "../src/lib/db";
import * as repo from "../src/lib/repo";
import { localParts } from "../src/lib/time";

let db: DB;
beforeEach(() => {
  db = openDb(":memory:");
  seedDemo(db);
});

describe("copy last week", () => {
  it("copies shifts to the same days and local times, across a daylight-saving change", () => {
    const venue = repo.getVenue(db, DEMO_VENUE);
    // Halifax clocks go back on Sun Nov 1, 2026. Week of Oct 26 -> week of Nov 2.
    repo.createShift(db, venue, { staffId: "staff-maria", date: "2026-10-29", start: "17:00", end: "01:00" });
    const before = repo.weekRange(venue, "2026-11-02");
    const r = repo.copyWeek(db, venue, "2026-10-26", "2026-11-02");
    expect(r.copied).toBeGreaterThanOrEqual(1);
    const copied = repo.listShifts(db, venue.id, before.fromUtc, before.toUtc).find((s) => s.staffId === "staff-maria")!;
    expect(localParts(copied.startAt, venue.timezone)).toEqual({ date: "2026-11-05", time: "17:00" });
    expect(localParts(copied.endAt, venue.timezone)).toEqual({ date: "2026-11-06", time: "01:00" });
  });

  it("copying twice doesn't double anything", () => {
    const venue = repo.getVenue(db, DEMO_VENUE);
    repo.createShift(db, venue, { staffId: "staff-liam", date: "2026-11-24", start: "09:00", end: "15:00" });
    const first = repo.copyWeek(db, venue, "2026-11-23", "2026-11-30");
    const second = repo.copyWeek(db, venue, "2026-11-23", "2026-11-30");
    expect(second.copied).toBe(0);
    expect(second.skipped).toBe(first.copied + first.skipped);
  });

  it("refuses copying a week into itself", () => {
    const venue = repo.getVenue(db, DEMO_VENUE);
    expect(() => repo.copyWeek(db, venue, "2026-12-07", "2026-12-09")).toThrow(/different week/);
  });
});
