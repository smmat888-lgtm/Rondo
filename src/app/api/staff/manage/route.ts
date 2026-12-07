import { NextResponse } from "next/server";
import { addStaff, listStaff } from "@/lib/repo";
import { bad, body, currentVenue, needManager } from "@/lib/server";

export const dynamic = "force-dynamic";

// Managers only. GET: everyone with pay rates. POST: add a person
// { name, role, hourlyRateCents, tipEligible, pin }.
export function GET(req: Request) {
  const denied = needManager(req);
  if (denied) return denied;
  const { db, venue } = currentVenue();
  return NextResponse.json({ staff: listStaff(db, venue.id) });
}

export async function POST(req: Request) {
  const denied = needManager(req);
  if (denied) return denied;
  const { db, venue } = currentVenue();
  const input = await body<{ name: string; role: string; hourlyRateCents: number; tipEligible: boolean; pin: string }>(req);
  if (!input) return bad("Expected { name, role, hourlyRateCents, tipEligible, pin }");
  try {
    return NextResponse.json(addStaff(db, venue.id, { ...input, tipEligible: !!input.tipEligible }), { status: 201 });
  } catch (e) {
    return bad((e as Error).message);
  }
}
