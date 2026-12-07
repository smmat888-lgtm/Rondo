import { NextResponse } from "next/server";
import { getAvailability, offersFor } from "@/lib/automation";
import { listNotifications } from "@/lib/notify";
import { checkPin, myWeek } from "@/lib/repo";
import { rulesFor } from "@/lib/rules";
import { lockedMessage, lockedMinutes, recordPinResult } from "@/lib/pinGuard";
import { bad, body, currentVenue, runAutomation, todayIn } from "@/lib/server";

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
  await runAutomation(db, venue);
  return NextResponse.json({
    timezone: venue.timezone,
    overtimeAfterHours: rulesFor(venue.province).overtimeAfterMinutes / 60,
    ...myWeek(db, venue, input.staffId, input.week ?? todayIn(venue.timezone)),
    offers: offersFor(db, venue, input.staffId),
    notifications: listNotifications(db, venue.id, input.staffId, 10),
    availability: getAvailability(db, input.staffId),
  });
}
