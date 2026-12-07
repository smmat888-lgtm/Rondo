import { NextResponse } from "next/server";
import { COOKIE, SESSION_HOURS, managerFor, signIn } from "@/lib/managerAuth";
import { bad, body, currentVenue } from "@/lib/server";

export const dynamic = "force-dynamic";

// Secure (HTTPS-only) whenever the site is served over HTTPS; plain HTTP on a test laptop still works.
const isHttps = (req: Request) =>
  new URL(req.url).protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
const cookie = (req: Request, value: string, maxAge: number) =>
  `${COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}` +
  (isHttps(req) ? "; Secure" : "");

// Who is signed in as manager on this device.
export function GET(req: Request) {
  const { db, venue } = currentVenue();
  const m = managerFor(db, venue.id, req);
  return NextResponse.json({ manager: m ? { id: m.id, name: m.name } : null });
}

// Sign in: { staffId, pin }
export async function POST(req: Request) {
  const { db, venue } = currentVenue();
  const input = await body<{ staffId: string; pin: string }>(req);
  if (!input?.staffId || typeof input.pin !== "string") return bad("Expected { staffId, pin }");
  const r = signIn(db, venue.id, input.staffId, input.pin);
  if (!r.ok) return bad(r.error, r.status);
  const res = NextResponse.json({ manager: { id: input.staffId, name: r.name } });
  res.headers.set("Set-Cookie", cookie(req, r.token, SESSION_HOURS * 3600));
  return res;
}

// Sign out
export function DELETE(req: Request) {
  const res = NextResponse.json({ manager: null });
  res.headers.set("Set-Cookie", cookie(req, "", 0));
  return res;
}
