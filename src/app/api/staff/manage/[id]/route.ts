import { NextResponse } from "next/server";
import { removeStaff, resetPin, updateStaff } from "@/lib/repo";
import { bad, body, currentVenue, needManager } from "@/lib/server";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

// Managers only.
//   PATCH  { name?, role?, hourlyRateCents?, tipEligible? }   change details
//   POST   { pin }                                          set a new PIN (forgotten PIN)
//   DELETE                                                  remove (history is kept)
async function run(req: Request, fn: (db: ReturnType<typeof currentVenue>["db"], venueId: string) => unknown) {
  const denied = needManager(req);
  if (denied) return denied;
  const { db, venue } = currentVenue();
  try {
    return NextResponse.json(fn(db, venue.id) ?? { ok: true });
  } catch (e) {
    return bad((e as Error).message);
  }
}

export async function PATCH(req: Request, ctx: Ctx) {
  const id = (await ctx.params).id;
  const input = (await body<{ name?: string; role?: string; hourlyRateCents?: number; tipEligible?: boolean }>(req)) ?? {};
  return run(req, (db, venueId) => updateStaff(db, venueId, id, input));
}

export async function POST(req: Request, ctx: Ctx) {
  const id = (await ctx.params).id;
  const input = await body<{ pin: string }>(req);
  return run(req, (db, venueId) => resetPin(db, venueId, id, String(input?.pin ?? "")));
}

export async function DELETE(req: Request, ctx: Ctx) {
  const id = (await ctx.params).id;
  return run(req, (db, venueId) => removeStaff(db, venueId, id));
}
