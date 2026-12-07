import { NextResponse } from "next/server";
import { copyWeek } from "@/lib/repo";
import { bad, body, currentVenue, needManager } from "@/lib/server";

export const dynamic = "force-dynamic";

// Managers only: { from: "YYYY-MM-DD", to: "YYYY-MM-DD" } (any day in each week)
export async function POST(req: Request) {
  const denied = needManager(req);
  if (denied) return denied;
  const { db, venue } = currentVenue();
  const input = await body<{ from: string; to: string }>(req);
  const day = /^\d{4}-\d{2}-\d{2}$/;
  if (!input || !day.test(input.from) || !day.test(input.to)) return bad("Expected { from, to } as YYYY-MM-DD");
  try {
    return NextResponse.json(copyWeek(db, venue, input.from, input.to));
  } catch (e) {
    return bad((e as Error).message);
  }
}
