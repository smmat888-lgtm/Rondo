// Limits PIN guessing. PINs are 4 digits (10,000 options), so without a limit
// someone could try them all against the time clock, My hours or manager
// sign-in. After 5 wrong PINs in a row for one person, PIN checks for that
// person are refused for 15 minutes. Shared by every screen that takes a PIN.
//
// A punch refused during a lock is not lost: the clock keeps it on the device
// and sends it again later (the server answers 429, which the queue retries).
// Kept in memory: a server restart clears the counts.

export const MAX_WRONG = 5;
export const LOCK_MINUTES = 15;

type Count = { n: number; until: number };
const g = globalThis as unknown as { rondoPinFails?: Map<string, Count> };
const fails = () => (g.rondoPinFails ??= new Map());

// Minutes left on a lock for this person, or 0 when they may try.
export function lockedMinutes(staffId: string, now = Date.now()): number {
  const f = fails().get(staffId);
  return f && f.until > now ? Math.ceil((f.until - now) / 60000) : 0;
}

export function recordPinResult(staffId: string, ok: boolean, now = Date.now()) {
  if (ok) {
    fails().delete(staffId);
    return;
  }
  const f = fails().get(staffId);
  const lockOver = !!f && f.until !== 0 && f.until <= now;   // served a lock already: start counting again
  const n = (f && !lockOver ? f.n : 0) + 1;
  fails().set(staffId, { n, until: n >= MAX_WRONG ? now + LOCK_MINUTES * 60_000 : 0 });
}

export const lockedMessage = (min: number) => `Too many wrong PINs. Try again in ${min} min.`;

export function resetPinGuard() {
  fails().clear();
}
