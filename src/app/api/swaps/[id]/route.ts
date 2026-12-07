import { NextResponse } from "next/server";
import { managerFor } from "@/lib/managerAuth";
import { bad, body, currentVenue, needManager } from "@/lib/server";
import { decideSwap } from "@/lib/swaps";

export const dynamic = "force-dynamic";

// Managers only: { approve: true | false } on a taken swap.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = needManager(req);
  if (denied) return denied;
  const { db, venue } = currentVenue();
  const mgr = managerFor(db, venue.id, req)!;
  const input = await body<{ approve: boolean }>(req);
  if (typeof input?.approve !== "boolean") return bad("Expected { approve: true | false }");
  try {
    return NextResponse.json(decideSwap(db, venue.id, mgr.name, (await ctx.params).id, input.approve));
  } catch (e) {
    return bad((e as Error).message);
  }
}
