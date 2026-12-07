import { beforeEach, describe, expect, it } from "vitest";
import { availabilityProblem } from "../src/lib/availability";
import { DEMO_VENUE, openDb, seedDemo, type DB } from "../src/lib/db";
import * as repo from "../src/lib/repo";

let db: DB;
beforeEach(() => {
  db = openDb(":memory:");
  seedDemo(db);
});

describe("weekly availability", () => {
  it("defaults to any time, saves per weekday and updates in place", () => {
    expect(repo.getAvailability(db, "staff-maria").every((d) => d.available && !d.from && !d.to)).toBe(true);
    repo.setAvailability(db, DEMO_VENUE, "staff-maria", [
      { weekday: 2, available: false, from: "09:00", to: "10:00" }, // times dropped when not available
      { weekday: 5, available: true, from: "17:00", to: null },
    ]);
    repo.setAvailability(db, DEMO_VENUE, "staff-maria", [{ weekday: 5, available: true, from: "18:00", to: null }]);
    const a = repo.getAvailability(db, "staff-maria");
    expect(a[2]).toEqual({ weekday: 2, available: false, from: null, to: null });
    expect(a[5]).toEqual({ weekday: 5, available: true, from: "18:00", to: null });
    expect(a[1].available).toBe(true);
  });

  it("refuses bad input", () => {
    expect(() => repo.setAvailability(db, DEMO_VENUE, "staff-maria", [{ weekday: 7, available: true, from: null, to: null }])).toThrow(/Weekday/);
    expect(() => repo.setAvailability(db, DEMO_VENUE, "staff-maria", [{ weekday: 1, available: true, from: "5pm", to: null }])).toThrow(/HH:MM/);
    expect(() => repo.setAvailability(db, DEMO_VENUE, "nobody", [])).toThrow(/Unknown/);
  });

  it("says when a shift falls outside someone's availability", () => {
    const days = repo.getAvailability(db, "staff-maria").map((d) =>
      d.weekday === 2 ? { ...d, available: false } : d.weekday === 5 ? { ...d, from: "17:00", to: "23:00" } : d,
    );
    // 2026-12-08 is a Tuesday, 2026-12-11 a Friday, 2026-12-07 a Monday
    expect(availabilityProblem(days, "2026-12-08", "17:00", "23:00")).toBe("Not available that day");
    expect(availabilityProblem(days, "2026-12-11", "16:00", "22:00")).toBe("Available from 17:00");
    expect(availabilityProblem(days, "2026-12-11", "18:00", "23:30")).toBe("Available until 23:00");
    expect(availabilityProblem(days, "2026-12-11", "18:00", "02:00")).toBe("Available until 23:00"); // past midnight
    expect(availabilityProblem(days, "2026-12-11", "17:00", "23:00")).toBeNull();
    expect(availabilityProblem(days, "2026-12-07", "06:00", "14:00")).toBeNull();
  });
});
