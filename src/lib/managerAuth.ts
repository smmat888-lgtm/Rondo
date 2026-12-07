// Manager sign-in. Only staff whose role is "Manager" can change the schedule,
// save a tip pool or download payroll. They sign in with their name + PIN (the
// same PIN as the time clock) and get a signed cookie for 12 hours.
//
// The cookie holds "staffId.expiry.signature" (HMAC-SHA256 with RONDO_SECRET),
// so it can't be forged or edited. Set RONDO_SECRET on a real server; without
// it a random secret is made at start, which signs everyone out on restart.
//
// PINs are only 4 digits, so wrong guesses are limited: 5 wrong PINs for one
// person locks their manager sign-in for 15 minutes (the clock still works).

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { checkPin, listStaff } from "./repo";
import type { DB } from "./db";

export const COOKIE = "rondo_mgr";
export const SESSION_HOURS = 12;
const MAX_FAILS = 5;
const LOCK_MINUTES = 15;

const g = globalThis as unknown as { rondoSecret?: string; rondoFails?: Map<string, { n: number; until: number }> };

function secret(): string {
  if (process.env.RONDO_SECRET) return process.env.RONDO_SECRET;
  if (!g.rondoSecret) g.rondoSecret = randomBytes(32).toString("hex");
  return g.rondoSecret;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export function makeToken(staffId: string, now = Date.now()): string {
  const exp = now + SESSION_HOURS * 3600_000;
  const payload = `${staffId}.${exp}`;
  return `${payload}.${sign(payload)}`;
}

// Returns the staff id inside a valid, unexpired token, else null.
export function readToken(token: string | undefined | null, now = Date.now()): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [staffId, exp, sig] = parts;
  const want = Buffer.from(sign(`${staffId}.${exp}`));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  if (!/^\d+$/.test(exp) || Number(exp) < now) return null;
  return staffId;
}

export function isManager(db: DB, venueId: string, staffId: string) {
  return listStaff(db, venueId).find((s) => s.id === staffId && s.role.toLowerCase() === "manager") ?? null;
}

export type SignIn = { ok: true; name: string; token: string } | { ok: false; error: string; status: number };

export function signIn(db: DB, venueId: string, staffId: string, pin: string, now = Date.now()): SignIn {
  const fails = (g.rondoFails ??= new Map());
  const f = fails.get(staffId);
  if (f && f.until > now) {
    return { ok: false, status: 429, error: `Too many wrong PINs. Try again in ${Math.ceil((f.until - now) / 60000)} min.` };
  }
  const mgr = isManager(db, venueId, staffId);
  if (!mgr) return { ok: false, status: 403, error: "Only managers can sign in here" };
  if (!/^\d{4}$/.test(pin) || !checkPin(db, staffId, pin)) {
    const lockOver = !!f && f.until !== 0 && f.until <= now;   // served a lock already: start counting again
    const n = (f && !lockOver ? f.n : 0) + 1;
    fails.set(staffId, { n, until: n >= MAX_FAILS ? now + LOCK_MINUTES * 60_000 : 0 });
    return { ok: false, status: 401, error: "That PIN didn't match" };
  }
  fails.delete(staffId);
  return { ok: true, name: mgr.name, token: makeToken(staffId, now) };
}

// Reads the cookie from a request's Cookie header.
export function cookieFrom(req: Request): string | null {
  const raw = req.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === COOKIE) return decodeURIComponent(v.join("="));
  }
  return null;
}

// The signed-in manager for this request, or null.
export function managerFor(db: DB, venueId: string, req: Request, now = Date.now()) {
  const id = readToken(cookieFrom(req), now);
  return id ? isManager(db, venueId, id) : null;
}
