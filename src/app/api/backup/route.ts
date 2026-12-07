import { NextResponse } from "next/server";
import { backup } from "@/lib/backup";
import { currentVenue, needManager, todayIn } from "@/lib/server";

export const dynamic = "force-dynamic";

// Managers only: download everything for this venue as one JSON file (no PINs).
export function GET(req: Request) {
  const denied = needManager(req);
  if (denied) return denied;
  const { db, venue } = currentVenue();
  return new NextResponse(JSON.stringify(backup(db, venue.id), null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="rondo-backup-${todayIn(venue.timezone)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
