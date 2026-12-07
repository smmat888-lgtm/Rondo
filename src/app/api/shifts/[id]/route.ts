import { NextResponse } from "next/server";
import { deleteShift } from "@/lib/repo";
import { bad, currentVenue, needManager } from "@/lib/server";

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = needManager(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  const { db, venue } = currentVenue();
  return deleteShift(db, venue.id, id) ? NextResponse.json({ ok: true }) : bad("Shift not found", 404);
}
