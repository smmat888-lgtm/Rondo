// Province labour rules. Every number the pay engine uses lives here, so a
// rule change (or a new province like Quebec) is a config edit, not a rewrite.
//
// Nova Scotia source: Labour Standards Code and the Minimum Wage Order.
// Re-check novascotia.ca/lae/employmentrights before each pilot; the minimum
// wage changes most years (usually April 1 and/or October 1).

export type ProvinceRules = {
  province: string;
  minWageCents: number; // general minimum wage, per hour
  overtimeAfterMinutes: number; // per work week
  overtimeMultiplier: number; // applied to the employee's regular rate
  breakAfterMinutes: number; // no more than this many minutes in a row without a break
  breakMinutes: number; // length of the required break
  callInMinimumMinutes: number; // minimum paid time when someone reports for work
  overtimeWarnAtMinutes: number; // schedule warning before the overtime line
  weeklyRestMinutes: number; // consecutive time off each week (verify exemptions with a lawyer)
  callInPaidAt: "minWage" | "regularRate"; // NS: at minimum wage; QC: at the person's usual rate
  tippedMinWageCents?: number; // lower minimum for staff who customarily get tips, where the province has one
  source: string; // where to re-check these numbers
};

export const NOVA_SCOTIA: ProvinceRules = {
  province: "NS",
  minWageCents: 1700,
  overtimeAfterMinutes: 48 * 60,
  overtimeMultiplier: 1.5,
  breakAfterMinutes: 5 * 60,
  breakMinutes: 30,
  callInMinimumMinutes: 3 * 60,
  overtimeWarnAtMinutes: 44 * 60,
  weeklyRestMinutes: 24 * 60,
  callInPaidAt: "minWage",
  source: "novascotia.ca/lae/employmentrights (Labour Standards Code, Minimum Wage Order (General))",
};

// Quebec, Act respecting labour standards (checked Dec 2026 on cnesst.gouv.qc.ca):
// - general minimum wage $16.60 and tipped minimum $13.30 since May 1, 2026
//   (changes every May 1; the tipped rate is for staff who customarily get tips, e.g. servers, bartenders)
// - overtime at time and a half after a 40-hour standard week (s. 52, 55)
// - 30-minute meal break after 5 hours in a row, unpaid unless they must stay at their station (s. 79)
// - reporting pay: sent home before 3 hours in a row -> 3 hours at their usual hourly rate (s. 58)
export const QUEBEC: ProvinceRules = {
  province: "QC",
  minWageCents: 1660,
  tippedMinWageCents: 1330,
  overtimeAfterMinutes: 40 * 60,
  overtimeMultiplier: 1.5,
  breakAfterMinutes: 5 * 60,
  breakMinutes: 30,
  callInMinimumMinutes: 3 * 60,
  overtimeWarnAtMinutes: 36 * 60,
  weeklyRestMinutes: 32 * 60, // s. 78: at least 32 consecutive hours off each week
  callInPaidAt: "regularRate",
  source: "cnesst.gouv.qc.ca (Act respecting labour standards)",
};

export function rulesFor(province: string): ProvinceRules {
  if (province === "NS") return NOVA_SCOTIA;
  if (province === "QC") return QUEBEC;
  throw new Error(`No labour rules configured for province ${province}`);
}
