import { NextResponse } from "next/server";
import type { DayAvailability } from "@/lib/availability";
import { checkPin, getAvailability, setAvailability } from "@/lib/repo";
import { lockedMessage, lockedMinutes, recordPinResult } from "@/lib/pinGuard";
import { bad, body, currentVenue } from "@/lib/server";

export const dynamic = "force-dynamic";

// Staff save their weekly availability with name + PIN. Body: { staffId, pin, days: DayAvailability[] }
export async function PUT(req: Request) {
  const input = await body<{ staffId: string; pin: string; days: DayAvailability[] }>(req);
  if (!input?.staffId || typeof input.pin !== "string" || !Array.isArray(input.days)) {
    return bad("Expected { staffId, pin, days }");
  }
  const locked = lockedMinutes(input.staffId);
  if (locked) return bad(lockedMessage(locked), 429);
  const { db, venue } = currentVenue();
  const ok = checkPin(db, input.staffId, input.pin);
  recordPinResult(input.staffId, ok);
  if (!ok) return bad("Wrong PIN", 401);
  try {
    setAvailability(db, venue.id, input.staffId, input.days);
    return NextResponse.json({ availability: getAvailability(db, input.staffId) });
  } catch (e) {
    return bad((e as Error).message);
  }
}
