import { beforeEach, describe, expect, it } from "vitest";
import { DEMO_VENUE, openDb, seedDemo, type DB } from "../src/lib/db";
import { seedDemoActivity } from "../src/lib/demo";
import { csvCell, payrollCsv, payrollWeek } from "../src/lib/payroll";
import * as repo from "../src/lib/repo";

let db: DB;
beforeEach(() => {
  db = openDb(":memory:");
  seedDemo(db);
  seedDemoActivity(db);
});

describe("payroll export", () => {
  it("matches each person's My hours numbers and adds up", () => {
    const venue = repo.getVenue(db, DEMO_VENUE);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: venue.timezone }).format(new Date());
    const p = payrollWeek(db, venue, today);
    expect(p.rows.length).toBe(repo.listStaff(db, venue.id).length);
    for (const r of p.rows) {
      const w = repo.myWeek(db, venue, r.staffId, p.weekStart);
      expect(r.grossCents).toBe(w.pay.grossCents);
      expect(r.tipsCents).toBe(w.tipsCents);
      expect(r.grossCents).toBe(r.regularPayCents + r.overtimePayCents + r.callInTopUpCents);
    }
    expect(p.totals.grossCents).toBe(p.rows.reduce((t, r) => t + r.grossCents, 0));
    expect(p.totals.tipsCents).toBe(p.rows.reduce((t, r) => t + r.tipsCents, 0));
  });

  it("writes a CSV with a header, one line per person and a total", () => {
    const venue = repo.getVenue(db, DEMO_VENUE);
    const p = payrollWeek(db, venue, "2026-12-07");
    const lines = payrollCsv(p).trimEnd().split("\r\n");
    expect(lines[1]).toMatch(/^Name,Role,Hourly rate/);
    expect(lines.length).toBe(1 + 1 + p.rows.length + 1);
    expect(lines.at(-1)).toMatch(/^TOTAL,/);
    expect(lines.at(-1)).toContain((p.totals.grossCents / 100).toFixed(2));
  });

  it("quotes commas and quotes, and blocks spreadsheet formulas in names", () => {
    expect(csvCell('Smith, "Jo"')).toBe('"Smith, ""Jo"""');
    expect(csvCell("=HYPERLINK(\"http://x\")")).toBe("\"'=HYPERLINK(\"\"http://x\"\")\"");
    expect(csvCell("@cmd")).toBe("'@cmd");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell(12.5)).toBe("12.5");
  });
});
