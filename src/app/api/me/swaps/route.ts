import { NextResponse } from "next/server";
import { checkPin } from "@/lib/repo";
import { lockedMessage, lockedMinutes, recordPinResult } from "@/lib/pinGuard";
import { bad, body, currentVenue } from "@/lib/server";
import { cancelSwap, offerShift, takeShift } from "@/lib/swaps";

export const dynamic = "force-dynamic";

// Staff, with name + PIN:
//   { staffId, pin, action: "offer", shiftId }   put one of my shifts up for grabs
//   { staffId, pin, action: "take", swapId }     I'll work a coworker's shift (manager still approves)
//   { staffId, pin, action: "cancel", swapId }   take back a shift I offered
export async function POST(req: Request) {
  const input = await body<{ staffId: string; pin: string; action: string; shiftId?: string; swapId?: string }>(req);
  if (!input?.staffId || typeof input.pin !== "string" || !input.action) return bad("Expected { staffId, pin, action }");
  const locked = lockedMinutes(input.staffId);
  if (locked) return bad(lockedMessage(locked), 429);
  const { db, venue } = currentVenue();
  const ok = checkPin(db, input.staffId, input.pin);
  recordPinResult(input.staffId, ok);
  if (!ok) return bad("Wrong PIN", 401);
  try {
    if (input.action === "offer" && input.shiftId) return NextResponse.json(offerShift(db, venue.id, input.staffId, input.shiftId));
    if (input.action === "take" && input.swapId) return NextResponse.json(takeShift(db, venue.id, input.staffId, input.swapId));
    if (input.action === "cancel" && input.swapId) return NextResponse.json(cancelSwap(db, venue.id, input.staffId, input.swapId));
    return bad("Unknown action");
  } catch (e) {
    return bad((e as Error).message);
  }
}
