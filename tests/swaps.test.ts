import { beforeEach, describe, expect, it } from "vitest";
import { DEMO_VENUE, openDb, seedDemo, type DB } from "../src/lib/db";
import * as repo from "../src/lib/repo";
import { activeSwaps, cancelSwap, decideSwap, offerShift, takeShift } from "../src/lib/swaps";

let db: DB;
let shiftId: string;
const now = new Date("2026-12-07T15:00:00Z");
beforeEach(() => {
  db = openDb(":memory:");
  seedDemo(db);
  const venue = repo.getVenue(db, DEMO_VENUE);
  shiftId = repo.createShift(db, venue, { staffId: "staff-maria", date: "2026-12-12", start: "17:00", end: "23:00" }).id;
});
const owner = (id: string) => (db.prepare("SELECT staff_id FROM shifts WHERE id = ?").get(id) as { staff_id: string }).staff_id;

describe("shift swaps", () => {
  it("offer, take, approve: the shift moves to the coworker", () => {
    const w = offerShift(db, DEMO_VENUE, "staff-maria", shiftId, now);
    expect(activeSwaps(db, DEMO_VENUE, now).map((x) => x.status)).toEqual(["open"]);
    takeShift(db, DEMO_VENUE, "staff-sophie", w.id, now);
    expect(owner(shiftId)).toBe("staff-maria"); // nothing changes before the manager says yes
    const done = decideSwap(db, DEMO_VENUE, "Ava Chen", w.id, true);
    expect(done).toMatchObject({ status: "approved", toName: "Sophie Tremblay", decidedBy: "Ava Chen" });
    expect(owner(shiftId)).toBe("staff-sophie");
    expect(activeSwaps(db, DEMO_VENUE, now)).toEqual([]);
  });

  it("declined: the shift stays with the person who offered it", () => {
    const w = offerShift(db, DEMO_VENUE, "staff-maria", shiftId, now);
    takeShift(db, DEMO_VENUE, "staff-sophie", w.id, now);
    expect(decideSwap(db, DEMO_VENUE, "Ava Chen", w.id, false).status).toBe("declined");
    expect(owner(shiftId)).toBe("staff-maria");
  });

  it("refuses the wrong moves", () => {
    expect(() => offerShift(db, DEMO_VENUE, "staff-sophie", shiftId, now)).toThrow(/own shifts/);
    const w = offerShift(db, DEMO_VENUE, "staff-maria", shiftId, now);
    expect(() => offerShift(db, DEMO_VENUE, "staff-maria", shiftId, now)).toThrow(/already offered/);
    expect(() => takeShift(db, DEMO_VENUE, "staff-maria", w.id, now)).toThrow(/your own/);
    expect(() => decideSwap(db, DEMO_VENUE, "Ava", w.id, true)).toThrow(/taken swap/);
    expect(() => cancelSwap(db, DEMO_VENUE, "staff-sophie", w.id)).toThrow(/Only the person/);
    expect(() => offerShift(db, DEMO_VENUE, "staff-maria", shiftId, new Date("2026-12-13T00:00:00Z"))).toThrow();
  });

  it("can't take a shift that clashes with one you already work", () => {
    const venue = repo.getVenue(db, DEMO_VENUE);
    repo.createShift(db, venue, { staffId: "staff-sophie", date: "2026-12-12", start: "20:00", end: "02:00" });
    const w = offerShift(db, DEMO_VENUE, "staff-maria", shiftId, now);
    expect(() => takeShift(db, DEMO_VENUE, "staff-sophie", w.id, now)).toThrow(/already work/);
  });

  it("the offerer can cancel before approval, and deleting the shift ends the swap", () => {
    const w = offerShift(db, DEMO_VENUE, "staff-maria", shiftId, now);
    expect(cancelSwap(db, DEMO_VENUE, "staff-maria", w.id).status).toBe("cancelled");
    const w2 = offerShift(db, DEMO_VENUE, "staff-maria", shiftId, now);
    repo.deleteShift(db, DEMO_VENUE, shiftId);
    expect(activeSwaps(db, DEMO_VENUE, now).some((x) => x.id === w2.id)).toBe(false);
  });
});
