import { NextResponse } from "next/server";
import { listOpenShifts, weekStatus } from "@/lib/automation";
import { managerFor } from "@/lib/managerAuth";
import { listNotifications } from "@/lib/notify";
import { createShift, listShifts, listTimeOff, weekRange } from "@/lib/repo";
import { addDays } from "@/lib/time";
import { bad, body, currentVenue, needManager, runAutomation, todayIn } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { db, venue } = currentVenue();
  const date = new URL(req.url).searchParams.get("week") ?? todayIn(venue.timezone);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return bad("week must be YYYY-MM-DD");
  await runAutomation(db, venue);
  const range = weekRange(venue, date);
  return NextResponse.json({
    weekStart: range.start,
    days: range.days,
    publishedAt: weekStatus(db, venue, date).publishedAt,
    shifts: listShifts(db, venue.id, range.fromUtc, range.toUtc),
    timeOff: listTimeOff(db, venue.id, range.start, addDays(range.start, 7)),
    openShifts: listOpenShifts(db, venue, date),
    // The managers' inbox is only sent to a signed-in manager.
    inbox: managerFor(db, venue.id, req) ? listNotifications(db, venue.id, null, 12) : [],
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
