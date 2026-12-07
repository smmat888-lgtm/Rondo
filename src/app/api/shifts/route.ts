import { NextResponse } from "next/server";
import { createShift, getAvailability, listShifts, listStaff, listTimeOff, weekRange } from "@/lib/repo";
import { addDays } from "@/lib/time";
import { activeSwaps } from "@/lib/swaps";
import { bad, body, currentVenue, needManager, todayIn } from "@/lib/server";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  const { db, venue } = currentVenue();
  const date = new URL(req.url).searchParams.get("week") ?? todayIn(venue.timezone);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return bad("week must be YYYY-MM-DD");
  const range = weekRange(venue, date);
  return NextResponse.json({
    weekStart: range.start,
    days: range.days,
    shifts: listShifts(db, venue.id, range.fromUtc, range.toUtc),
    timeOff: listTimeOff(db, venue.id, range.start, addDays(range.start, 7)),
    swaps: activeSwaps(db, venue.id),
    availability: Object.fromEntries(listStaff(db, venue.id).map((s) => [s.id, getAvailability(db, s.id)])),
  });
}

export async function POST(req: Request) {
  const denied = needManager(req);
  if (denied) return denied;
  const { db, venue } = currentVenue();
  const input = await body<{ staffId: string; date: string; start: string; end: string; role?: string; note?: string }>(req);
  if (!input) return bad("Expected JSON");
  try {
    return NextResponse.json(createShift(db, venue, input), { status: 201 });
  } catch (e) {
    return bad((e as Error).message);
  }
}
