import { NextResponse } from "next/server";
import { payrollCsv, payrollWeek } from "@/lib/payroll";
import { bad, currentVenue, needManager, todayIn } from "@/lib/server";

export const dynamic = "force-dynamic";

// GET /api/payroll?week=YYYY-MM-DD           -> JSON for the week containing that date
// GET /api/payroll?week=YYYY-MM-DD&format=csv -> spreadsheet download
// Managers only: it shows everyone's pay.
export function GET(req: Request) {
  const denied = needManager(req);
  if (denied) return denied;
  const { db, venue } = currentVenue();
  const url = new URL(req.url);
  const week = url.searchParams.get("week") ?? todayIn(venue.timezone);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) return bad("week must be YYYY-MM-DD");
  const p = payrollWeek(db, venue, week);
  if (url.searchParams.get("format") !== "csv") return NextResponse.json(p);
  return new NextResponse("﻿" + payrollCsv(p), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rondo-payroll-${p.weekStart}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
