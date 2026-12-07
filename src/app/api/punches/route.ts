import { NextResponse } from "next/server";
import type { PunchType } from "@/lib/hours";
import { recordPunch } from "@/lib/repo";
import { bad, body, currentVenue } from "@/lib/server";
import { lockedMessage, lockedMinutes, recordPinResult } from "@/lib/pinGuard";

// Safe to call more than once with the same punch id: the punch is stored once.
export async function POST(req: Request) {
  const { db, venue } = currentVenue();
  const input = await body<{ id: string; staffId: string; type: PunchType; clientTime: string; pin: string }>(req);
  if (!input) return bad("Expected JSON");
  // During a PIN lock the punch is refused with 429, so the device keeps it and retries later.
  const locked = input.staffId ? lockedMinutes(input.staffId) : 0;
  if (locked) return bad(lockedMessage(locked), 429);
  const result = recordPunch(db, venue.id, input);
  if (result.status === "saved") recordPinResult(input.staffId, true);
  if (result.status === "rejected" && result.reason === "Wrong PIN") recordPinResult(input.staffId, false);
  return NextResponse.json(result, { status: result.status === "rejected" ? 422 : 200 });
}
