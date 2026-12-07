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

describe("manager adds a forgotten punch", () => {
  it("closes the open session, is labelled with the manager's name and leaves the list", () => {
    const venue = repo.getVenue(db, DEMO_VENUE);
    punch("m1", "staff-maria", "in", "2026-12-08T20:00:00Z", "2026-12-08T20:00:00Z");
    const now = new Date("2026-12-10T15:00:00Z");
    expect(reviewWeek(db, venue, "2026-12-07", now).some((i) => i.staffId === "staff-maria")).toBe(true);
    // 20:00 UTC = 16:00 Halifax; clock-out at 23:30 Halifax
    const r = repo.addManagerPunch(db, venue, "Ava Chen", { staffId: "staff-maria", type: "out", date: "2026-12-08", time: "23:30" }, now);
    expect(r.receiptCode).toMatch(/^[2-9A-Z]{4}-[2-9A-Z]{4}$/);
    const w = repo.myWeek(db, venue, "staff-maria", "2026-12-07");
    expect(w.sessions[0].end).toBe("2026-12-09T03:30:00.000Z");
    expect(w.sessions[0].paidMinutes).toBe(450);
    expect(w.punches.at(-1)?.flag).toBe("Added by manager Ava Chen");
    expect(reviewWeek(db, venue, "2026-12-07", now).filter((i) => i.staffId === "staff-maria").map((i) => i.text))
      .toEqual(["Worked 7.5h in a row without a 30-min break"]);
  });

  it("refuses times in the future and bad input", () => {
    const venue = repo.getVenue(db, DEMO_VENUE);
    const now = new Date("2026-12-10T15:00:00Z");
    expect(() => repo.addManagerPunch(db, venue, "Ava", { staffId: "staff-maria", type: "out", date: "2026-12-11", time: "10:00" }, now)).toThrow(/future/);
    expect(() => repo.addManagerPunch(db, venue, "Ava", { staffId: "staff-maria", type: "lunch" as never, date: "2026-12-09", time: "10:00" }, now)).toThrow(/type/);
    expect(() => repo.addManagerPunch(db, venue, "Ava", { staffId: "x", type: "out", date: "2026-12-09", time: "10:00" }, now)).toThrow(/Unknown staff/);
  });
});
