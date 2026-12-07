import { NextResponse } from "next/server";
import { cancelTimeOff, checkPin, requestTimeOff } from "@/lib/repo";
import { lockedMessage, lockedMinutes, recordPinResult } from "@/lib/pinGuard";
import { bad, body, currentVenue } from "@/lib/server";

export const dynamic = "force-dynamic";

// Staff ask for (POST) or cancel (DELETE) a day off with their name + PIN.
// Body: { staffId, pin, date: "YYYY-MM-DD", note? }
async function withPin(req: Request) {
  const input = await body<{ staffId: string; pin: string; date: string; note?: string }>(req);
  if (!input?.staffId || typeof input.pin !== "string" || !input.date) return { error: bad("Expected { staffId, pin, date }") };
  const locked = lockedMinutes(input.staffId);
  if (locked) return { error: bad(lockedMessage(locked), 429) };
  const { db, venue } = currentVenue();
  const ok = checkPin(db, input.staffId, input.pin);
  recordPinResult(input.staffId, ok);
  if (!ok) return { error: bad("Wrong PIN", 401) };
  return { input, db, venue };
}

export async function POST(req: Request) {
  const r = await withPin(req);
  if ("error" in r) return r.error;
  try {
    requestTimeOff(r.db, r.venue, r.input.staffId, r.input.date, r.input.note);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return bad((e as Error).message);
  }
}

export async function DELETE(req: Request) {
  const r = await withPin(req);
  if ("error" in r) return r.error;
  return cancelTimeOff(r.db, r.venue.id, r.input.staffId, r.input.date)
    ? NextResponse.json({ ok: true })
    : bad("No day off on that date", 404);
}
