// Weekly payroll export: one row per staff member, ready to hand to a
// bookkeeper or type into a payroll service. Same numbers as "My hours".
// Estimates only (no deductions, vacation pay or stat holidays yet).

import type { DB } from "./db";
import { listStaff, myWeek, weekRange, type Venue } from "./repo";

export type PayrollRow = {
  staffId: string;
  name: string;
  role: string;
  hourlyRateCents: number;
  regularMinutes: number;
  overtimeMinutes: number;
  regularPayCents: number;
  overtimePayCents: number;
  callInTopUpCents: number;
  grossCents: number;
  tipsCents: number;
  warnings: string[];
};

export type PayrollWeek = {
  venue: string;
  weekStart: string;
  weekEnd: string;
  rows: PayrollRow[];
  totals: Omit<PayrollRow, "staffId" | "name" | "role" | "hourlyRateCents" | "warnings">;
};

export function payrollWeek(db: DB, venue: Venue, anyDate: string): PayrollWeek {
  const range = weekRange(venue, anyDate);
  const rows: PayrollRow[] = listStaff(db, venue.id).map((s) => {
    const w = myWeek(db, venue, s.id, range.start);
    return {
      staffId: s.id,
      name: s.name,
      role: s.role,
      hourlyRateCents: s.hourlyRateCents,
      regularMinutes: w.pay.regularMinutes,
      overtimeMinutes: w.pay.overtimeMinutes,
      regularPayCents: w.pay.regularPayCents,
      overtimePayCents: w.pay.overtimePayCents,
      callInTopUpCents: w.pay.callInTopUpCents,
      grossCents: w.pay.grossCents,
      tipsCents: w.tipsCents,
      warnings: [...new Set(w.pay.warnings)],
    };
  });
  const sum = (k: keyof PayrollWeek["totals"]) => rows.reduce((t, r) => t + r[k], 0);
  return {
    venue: venue.name,
    weekStart: range.start,
    weekEnd: range.days[6],
    rows,
    totals: {
      regularMinutes: sum("regularMinutes"),
      overtimeMinutes: sum("overtimeMinutes"),
      regularPayCents: sum("regularPayCents"),
      overtimePayCents: sum("overtimePayCents"),
      callInTopUpCents: sum("callInTopUpCents"),
      grossCents: sum("grossCents"),
      tipsCents: sum("tipsCents"),
    },
  };
}

const money = (c: number) => (c / 100).toFixed(2);
const hours = (m: number) => (m / 60).toFixed(2);

// One CSV cell. Quotes when needed, and stops spreadsheet formula injection:
// a name like "=HYPERLINK(...)" is written as text, not run by Excel.
export function csvCell(v: string | number): string {
  let s = String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function payrollCsv(p: PayrollWeek): string {
  const head = [
    "Name", "Role", "Hourly rate", "Regular hours", "Overtime hours", "Regular pay",
    "Overtime pay", "Call-in top-up", "Gross pay (before tips)", "Tips", "Warnings",
  ];
  const lines = [head];
  for (const r of p.rows) {
    lines.push([
      r.name, r.role, money(r.hourlyRateCents), hours(r.regularMinutes), hours(r.overtimeMinutes),
      money(r.regularPayCents), money(r.overtimePayCents), money(r.callInTopUpCents), money(r.grossCents),
      money(r.tipsCents), r.warnings.join("; "),
    ]);
  }
  const t = p.totals;
  lines.push([
    "TOTAL", "", "", hours(t.regularMinutes), hours(t.overtimeMinutes), money(t.regularPayCents),
    money(t.overtimePayCents), money(t.callInTopUpCents), money(t.grossCents), money(t.tipsCents), "",
  ]);
  const note = `Estimate for payroll prep, week ${p.weekStart} to ${p.weekEnd}. No deductions, vacation pay or stat holidays.`;
  return [csvCell(`${p.venue}: ${note}`), ...lines.map((l) => l.map(csvCell).join(","))].join("\r\n") + "\r\n";
}
