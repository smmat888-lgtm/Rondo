import { NextResponse } from "next/server";
import { checkPin, getAvailability, myWeek } from "@/lib/repo";
import { rulesFor } from "@/lib/rules";
import { activeSwaps } from "@/lib/swaps";
import { lockedMessage, lockedMinutes, recordPinResult } from "@/lib/pinGuard";
import { bad, body, currentVenue, todayIn } from "@/lib/server";

// POST, not GET, so the PIN never ends up in a URL or server log.
export async function POST(req: Request) {
  const { db, venue } = currentVenue();
  const input = await body<{ staffId: string; pin: string; week?: string }>(req);
  if (!input) return bad("Expected JSON");
  const locked = lockedMinutes(input.staffId);
  if (locked) return bad(lockedMessage(locked), 429);
  const ok = checkPin(db, input.staffId, input.pin);
  recordPinResult(input.staffId, ok);
  if (!ok) return bad("Wrong PIN", 401);
  return NextResponse.json({
    timezone: venue.timezone,
    overtimeAfterHours: rulesFor(venue.province).overtimeAfterMinutes / 60,
    availability: getAvailability(db, input.staffId),
    swaps: activeSwaps(db, venue.id),
    ...myWeek(db, venue, input.staffId, input.week ?? todayIn(venue.timezone)),
  });
}
