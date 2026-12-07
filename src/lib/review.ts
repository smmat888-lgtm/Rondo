// "Needs a look": everything odd in a week's punches, for the manager, in one
// list. Rondo never throws a punch away; this is where the odd ones surface
// so a person can fix them before payroll.

import type { DB } from "./db";
import { MANAGER_FLAG, listStaff, myWeek, weekRange, type Venue } from "./repo";

export type ReviewItem = { staffId: string; name: string; when: string | null; text: string };

const OPEN_TOO_LONG_MS = 16 * 3600_000;

export function reviewWeek(db: DB, venue: Venue, anyDate: string, now = new Date()): ReviewItem[] {
  const range = weekRange(venue, anyDate);
  const items: ReviewItem[] = [];
  for (const s of listStaff(db, venue.id)) {
    const w = myWeek(db, venue, s.id, range.start);
    const add = (when: string | null, text: string) => items.push({ staffId: s.id, name: s.name, when, text });
    const fromSessions = new Set<string>();
    for (const se of w.sessions) {
      for (const f of se.flags) {
        add(se.start, f);
        fromSessions.add(f);
      }
      if (se.end === null && now.getTime() - Date.parse(se.start) > OPEN_TOO_LONG_MS) {
        add(se.start, "Still clocked in after 16 hours: probably forgot to clock out");
      }
    }
    for (const p of w.punches) if (p.flag && !p.flag.startsWith(MANAGER_FLAG)) add(p.clientTime, p.flag);
    // Pay warnings not already listed above (minimum wage, missed breaks).
    for (const warn of new Set(w.pay.warnings)) if (!fromSessions.has(warn)) add(null, warn);
  }
  return items.sort((a, b) => (a.when ?? "").localeCompare(b.when ?? "") || a.name.localeCompare(b.name));
}
