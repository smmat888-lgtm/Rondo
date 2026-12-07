import { NextResponse } from "next/server";
import type { PunchType } from "@/lib/hours";
import { managerFor } from "@/lib/managerAuth";
import { addManagerPunch } from "@/lib/repo";
import { bad, body, currentVenue, needManager } from "@/lib/server";

export const dynamic = "force-dynamic";

// Managers only: add a punch someone forgot. Body: { staffId, type, date: "YYYY-MM-DD", time: "HH:MM" } (venue time)
export async function POST(req: Request) {
  const denied = needManager(req);
  if (denied) return denied;
  const { db, venue } = currentVenue();
  const mgr = managerFor(db, venue.id, req)!;
  const input = await body<{ staffId: string; type: PunchType; date: string; time: string }>(req);
  if (!input) return bad("Expected { staffId, type, date, time }");
  try {
    return NextResponse.json(addManagerPunch(db, venue, mgr.name, input), { status: 201 });
  } catch (e) {
    return bad((e as Error).message);
  }
}
