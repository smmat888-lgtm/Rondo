import { beforeEach, describe, expect, it } from "vitest";
import { DEMO_VENUE, openDb, seedDemo, type DB } from "../src/lib/db";
import * as repo from "../src/lib/repo";
import { reviewWeek } from "../src/lib/review";

let db: DB;
beforeEach(() => {
  db = openDb(":memory:");
  seedDemo(db);
});
const punch = (id: string, staffId: string, type: "in" | "out" | "break_start" | "break_end", t: string, now: string) =>
  repo.recordPunch(db, DEMO_VENUE, { id, staffId, type, clientTime: t, pin: "1234" }, new Date(now));

describe("needs a look (manager review)", () => {
  it("lists a forgotten clock-out, a punch with no clock-in and a missed break, and nothing for clean weeks", () => {
    const venue = repo.getVenue(db, DEMO_VENUE);
    // Maria: clocked in Tue and never out (now is Thu)
    punch("m1", "staff-maria", "in", "2026-12-08T20:00:00Z", "2026-12-08T20:00:00Z");
    // Jamal: clock-out with no clock-in
    punch("j1", "staff-jamal", "out", "2026-12-08T23:00:00Z", "2026-12-08T23:00:00Z");
    // Liam: 7 hours straight, no break
    punch("l1", "staff-liam", "in", "2026-12-09T15:00:00Z", "2026-12-09T15:00:00Z");
    punch("l2", "staff-liam", "out", "2026-12-09T22:00:00Z", "2026-12-09T22:00:00Z");
    const items = reviewWeek(db, venue, "2026-12-07", new Date("2026-12-10T15:00:00Z"));
    const by = (id: string) => items.filter((i) => i.staffId === id).map((i) => i.text);
    expect(by("staff-maria")).toContain("Still clocked in after 16 hours: probably forgot to clock out");
    expect(by("staff-jamal").join()).toMatch(/with no clock-in/);
    expect(by("staff-liam").join()).toMatch(/without a 30-min break/);
    expect(by("staff-sophie")).toEqual([]);
  });

  it("does not list the same session flag twice", () => {
    const venue = repo.getVenue(db, DEMO_VENUE);
    punch("a", "staff-maria", "in", "2026-12-08T20:00:00Z", "2026-12-08T20:00:00Z");
    punch("b", "staff-maria", "in", "2026-12-09T20:00:00Z", "2026-12-09T20:00:00Z");
    punch("c", "staff-maria", "out", "2026-12-09T23:00:00Z", "2026-12-09T23:00:00Z");
    const texts = reviewWeek(db, venue, "2026-12-07", new Date("2026-12-10T15:00:00Z")).map((i) => i.text);
    expect(texts.filter((t) => t === "Missing clock-out")).toHaveLength(1);
  });
});
