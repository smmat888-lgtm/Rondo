import { describe, expect, it } from "vitest";
import { backup } from "../src/lib/backup";
import { DEMO_VENUE, openDb, seedDemo } from "../src/lib/db";
import { seedDemoActivity } from "../src/lib/demo";
import * as repo from "../src/lib/repo";

describe("backup", () => {
  it("has every table for the venue, with no PIN hashes", () => {
    const db = openDb(":memory:");
    seedDemo(db);
    seedDemoActivity(db);
    repo.requestTimeOff(db, repo.getVenue(db, DEMO_VENUE), "staff-maria", "2099-01-01", "trip");
    const b = backup(db, DEMO_VENUE);
    expect(Object.keys(b.tables).sort()).toEqual(
      ["availability", "punches", "shifts", "staff", "swaps", "time_off", "tip_pools", "tip_shares", "venues"].sort(),
    );
    expect(b.tables.staff.length).toBe(repo.listStaff(db, DEMO_VENUE).length);
    expect(JSON.stringify(b)).not.toContain("pin_hash");
    expect(b.tables.punches.length).toBeGreaterThan(0);
    expect(b.tables.time_off).toHaveLength(1);
  });
});
