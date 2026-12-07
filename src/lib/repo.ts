// All reads and writes the screens need, in one place.

import { randomUUID } from "node:crypto";
import type { DayAvailability } from "./availability";
import { hashPin, type DB } from "./db";
import { buildSessions, clockState, type Punch, type PunchType, type Session } from "./hours";
import { weekPay, type WeekPay } from "./pay";
import { receiptCode } from "./receipt";
import { rulesFor } from "./rules";
import { splitTips } from "./tips";
import { addDays, localParts, startOfWeek, weekDates, zonedToUtc } from "./time";

export type Venue = { id: string; name: string; province: string; timezone: string; weekStart: number };
export type Staff = {
  id: string;
  name: string;
  role: string;
  hourlyRateCents: number;
  tipEligible: boolean;
};
export type Shift = { id: string; staffId: string; role: string; startAt: string; endAt: string; note: string | null };

// SQLite rows come back as loose objects; these mappers give them proper types.
type Row = Record<string, unknown>;
const str = (v: unknown) => String(v);

export function getVenue(db: DB, venueId: string): Venue {
  const r = db.prepare("SELECT * FROM venues WHERE id = ?").get(venueId) as Row | undefined;
  if (!r) throw new Error("Venue not found");
  return { id: str(r.id), name: str(r.name), province: str(r.province), timezone: str(r.timezone), weekStart: Number(r.week_start) };
}

export function listStaff(db: DB, venueId: string): Staff[] {
  const rows = db
    .prepare("SELECT * FROM staff WHERE venue_id = ? AND active = 1 ORDER BY name")
    .all(venueId) as Row[];
  return rows.map((r) => ({
    id: str(r.id),
    name: str(r.name),
    role: str(r.role),
    hourlyRateCents: Number(r.hourly_rate_cents),
    tipEligible: Number(r.tip_eligible) === 1,
  }));
}

// ---------- Staff management (managers) ----------
// Managers add people, change role, pay rate and tips, reset a forgotten PIN,
// and remove people who left. Removing only hides them: their punches, shifts
// and pay history stay for the records. The last manager can't be removed or
// changed to another role, so nobody gets locked out.

const PIN_RE = /^\d{4}$/;
const isManagerRole = (role: string) => role.trim().toLowerCase() === "manager";

function cleanStaffInput(input: { name?: string; role?: string; hourlyRateCents?: number }) {
  if (input.name !== undefined && !input.name.trim()) throw new Error("Name is required");
  if (input.role !== undefined && !input.role.trim()) throw new Error("Role is required");
  if (input.hourlyRateCents !== undefined && (!Number.isInteger(input.hourlyRateCents) || input.hourlyRateCents < 0 || input.hourlyRateCents > 50000)) {
    throw new Error("Hourly rate must be between $0 and $500");
  }
}

function activeManagers(db: DB, venueId: string) {
  return listStaff(db, venueId).filter((s) => isManagerRole(s.role));
}

export function addStaff(
  db: DB,
  venueId: string,
  input: { name: string; role: string; hourlyRateCents: number; tipEligible: boolean; pin: string },
): Staff {
  cleanStaffInput(input);
  if (!PIN_RE.test(input.pin)) throw new Error("PIN must be 4 digits");
  const id = `staff-${randomUUID().slice(0, 8)}`;
  db.prepare(
    "INSERT INTO staff (id, venue_id, name, role, hourly_rate_cents, pin_hash, tip_eligible, active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)",
  ).run(id, venueId, input.name.trim(), input.role.trim(), input.hourlyRateCents, hashPin(id, input.pin), input.tipEligible ? 1 : 0);
  return listStaff(db, venueId).find((s) => s.id === id)!;
}

export function updateStaff(
  db: DB,
  venueId: string,
  staffId: string,
  input: { name?: string; role?: string; hourlyRateCents?: number; tipEligible?: boolean },
): Staff {
  const cur = listStaff(db, venueId).find((s) => s.id === staffId);
  if (!cur) throw new Error("Unknown staff member");
  cleanStaffInput(input);
  if (input.role !== undefined && isManagerRole(cur.role) && !isManagerRole(input.role) && activeManagers(db, venueId).length <= 1) {
    throw new Error("Keep at least one manager");
  }
  db.prepare("UPDATE staff SET name = ?, role = ?, hourly_rate_cents = ?, tip_eligible = ? WHERE id = ? AND venue_id = ?").run(
    input.name?.trim() ?? cur.name,
    input.role?.trim() ?? cur.role,
    input.hourlyRateCents ?? cur.hourlyRateCents,
    (input.tipEligible ?? cur.tipEligible) ? 1 : 0,
    staffId,
    venueId,
  );
  return listStaff(db, venueId).find((s) => s.id === staffId)!;
}

export function resetPin(db: DB, venueId: string, staffId: string, pin: string) {
  if (!listStaff(db, venueId).some((s) => s.id === staffId)) throw new Error("Unknown staff member");
  if (!PIN_RE.test(pin)) throw new Error("PIN must be 4 digits");
  db.prepare("UPDATE staff SET pin_hash = ? WHERE id = ?").run(hashPin(staffId, pin), staffId);
}

export function removeStaff(db: DB, venueId: string, staffId: string, now = new Date()) {
  const cur = listStaff(db, venueId).find((s) => s.id === staffId);
  if (!cur) throw new Error("Unknown staff member");
  if (isManagerRole(cur.role) && activeManagers(db, venueId).length <= 1) throw new Error("Keep at least one manager");
  db.prepare("UPDATE staff SET active = 0 WHERE id = ?").run(staffId);
  // Their future shifts come off the schedule; past ones stay for the records.
  db.prepare("UPDATE swaps SET status = 'cancelled' WHERE status IN ('open','taken') AND (from_staff = ? OR to_staff = ?)").run(staffId, staffId);
  db.prepare("DELETE FROM shifts WHERE staff_id = ? AND venue_id = ? AND start_at > ?").run(staffId, venueId, now.toISOString());
}

export function checkPin(db: DB, staffId: string, pin: string): boolean {
  const r = db.prepare("SELECT pin_hash FROM staff WHERE id = ?").get(staffId) as Row | undefined;
  return !!r && r.pin_hash === hashPin(staffId, pin);
}

// ---------- Schedule ----------

export function weekRange(venue: Venue, anyDate: string) {
  const start = startOfWeek(anyDate, venue.weekStart);
  return {
    start,
    days: weekDates(start),
    fromUtc: zonedToUtc(start, "00:00", venue.timezone),
    toUtc: zonedToUtc(addDays(start, 7), "00:00", venue.timezone),
  };
}

export function listShifts(db: DB, venueId: string, fromUtc: string, toUtc: string): Shift[] {
  const rows = db
    .prepare("SELECT * FROM shifts WHERE venue_id = ? AND start_at >= ? AND start_at < ? ORDER BY start_at")
    .all(venueId, fromUtc, toUtc) as Row[];
  return rows.map((r) => ({
    id: str(r.id),
    staffId: str(r.staff_id),
    role: str(r.role),
    startAt: str(r.start_at),
    endAt: str(r.end_at),
    note: r.note == null ? null : str(r.note),
  }));
}

// Times are local to the venue. An end time earlier than the start means the
// shift runs past midnight (e.g. 18:00 to 02:00).
export function createShift(
  db: DB,
  venue: Venue,
  input: { staffId: string; date: string; start: string; end: string; role?: string; note?: string },
): Shift {
  const staff = listStaff(db, venue.id).find((s) => s.id === input.staffId);
  if (!staff) throw new Error("Unknown staff member");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !/^\d{2}:\d{2}$/.test(input.start) || !/^\d{2}:\d{2}$/.test(input.end)) {
    throw new Error("Date must be YYYY-MM-DD and times HH:MM");
  }
  if (input.start === input.end) throw new Error("Shift needs a length");
  const endDate = input.end < input.start ? addDays(input.date, 1) : input.date;
  const shift: Shift = {
    id: randomUUID(),
    staffId: staff.id,
    role: input.role || staff.role,
    startAt: zonedToUtc(input.date, input.start, venue.timezone),
    endAt: zonedToUtc(endDate, input.end, venue.timezone),
    note: input.note || null,
  };
  db.prepare("INSERT INTO shifts (id, venue_id, staff_id, role, start_at, end_at, note) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
    shift.id,
    venue.id,
    shift.staffId,
    shift.role,
    shift.startAt,
    shift.endAt,
    shift.note,
  );
  return shift;
}

// Copies every shift from one week into another (same people, same days, same
// local times, so it stays right across a daylight-saving change). A shift is
// skipped when that person already has an overlapping shift in the new week,
// so copying twice never doubles anything.
export function copyWeek(db: DB, venue: Venue, fromWeekStart: string, toWeekStart: string): { copied: number; skipped: number } {
  const from = weekRange(venue, fromWeekStart);
  const to = weekRange(venue, toWeekStart);
  if (from.start === to.start) throw new Error("Pick a different week to copy into");
  const shift = (Date.parse(`${to.start}T12:00:00Z`) - Date.parse(`${from.start}T12:00:00Z`)) / 86400000;
  let copied = 0;
  let skipped = 0;
  db.exec("BEGIN");
  try {
    for (const sh of listShifts(db, venue.id, from.fromUtc, from.toUtc)) {
      const a = localParts(sh.startAt, venue.timezone);
      const b = localParts(sh.endAt, venue.timezone);
      const date = addDays(a.date, shift);
      const startAt = zonedToUtc(date, a.time, venue.timezone);
      const endAt = zonedToUtc(addDays(b.date, shift), b.time, venue.timezone);
      const clash = db
        .prepare("SELECT 1 FROM shifts WHERE venue_id = ? AND staff_id = ? AND start_at < ? AND end_at > ?")
        .get(venue.id, sh.staffId, endAt, startAt);
      if (clash || !listStaff(db, venue.id).some((x) => x.id === sh.staffId)) {
        skipped++;
        continue;
      }
      db.prepare("INSERT INTO shifts (id, venue_id, staff_id, role, start_at, end_at, note) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
        randomUUID(),
        venue.id,
        sh.staffId,
        sh.role,
        startAt,
        endAt,
        sh.note,
      );
      copied++;
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return { copied, skipped };
}

export function deleteShift(db: DB, venueId: string, shiftId: string): boolean {
  // Any swap on the shift ends with it.
  db.prepare("UPDATE swaps SET status = 'cancelled' WHERE shift_id = ? AND status IN ('open','taken')").run(shiftId);
  return Number(db.prepare("DELETE FROM shifts WHERE id = ? AND venue_id = ?").run(shiftId, venueId).changes) > 0;
}

// ---------- Weekly availability ----------
// Each person says, per weekday, whether they can work: any time, not at all,
// or only between two times (e.g. Fridays from 17:00). Days with no row mean
// "any time". The schedule shows it and warns before booking outside it.


export function getAvailability(db: DB, staffId: string): DayAvailability[] {
  const rows = db.prepare("SELECT * FROM availability WHERE staff_id = ?").all(staffId) as Row[];
  const byDay = new Map(rows.map((r) => [Number(r.weekday), r]));
  return [0, 1, 2, 3, 4, 5, 6].map((d) => {
    const r = byDay.get(d);
    return r
      ? { weekday: d, available: Number(r.available) === 1, from: r.from_time == null ? null : str(r.from_time), to: r.to_time == null ? null : str(r.to_time) }
      : { weekday: d, available: true, from: null, to: null };
  });
}

export function setAvailability(db: DB, venueId: string, staffId: string, days: DayAvailability[]) {
  if (!listStaff(db, venueId).some((s) => s.id === staffId)) throw new Error("Unknown staff member");
  const time = /^\d{2}:\d{2}$/;
  for (const d of days) {
    if (!Number.isInteger(d.weekday) || d.weekday < 0 || d.weekday > 6) throw new Error("Weekday must be 0 (Sunday) to 6");
    if ((d.from && !time.test(d.from)) || (d.to && !time.test(d.to))) throw new Error("Times must be HH:MM");
  }
  const put = db.prepare(
    `INSERT INTO availability (staff_id, weekday, available, from_time, to_time) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (staff_id, weekday) DO UPDATE SET available = excluded.available, from_time = excluded.from_time, to_time = excluded.to_time`,
  );
  for (const d of days) put.run(staffId, d.weekday, d.available ? 1 : 0, d.available ? d.from || null : null, d.available ? d.to || null : null);
}

// ---------- Days off ----------
// Staff ask for a day off on My hours; the schedule shows it and warns the
// manager before booking that person that day. A request, not a hard block:
// the manager can still schedule them (e.g. after talking it over).

export type TimeOff = { staffId: string; date: string; note: string | null };

export function listTimeOff(db: DB, venueId: string, fromDate: string, toDate: string): TimeOff[] {
  const rows = db
    .prepare("SELECT * FROM time_off WHERE venue_id = ? AND date >= ? AND date < ? ORDER BY date")
    .all(venueId, fromDate, toDate) as Row[];
  return rows.map((r) => ({ staffId: str(r.staff_id), date: str(r.date), note: r.note == null ? null : str(r.note) }));
}

export function requestTimeOff(db: DB, venue: Venue, staffId: string, date: string, note?: string, now = new Date()) {
  if (!listStaff(db, venue.id).some((s) => s.id === staffId)) throw new Error("Unknown staff member");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Date must be YYYY-MM-DD");
  if (date < localParts(now.toISOString(), venue.timezone).date) throw new Error("That day has already passed");
  const clean = (note ?? "").trim().slice(0, 200) || null;
  db.prepare(
    `INSERT INTO time_off (staff_id, venue_id, date, note, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (staff_id, date) DO UPDATE SET note = excluded.note`,
  ).run(staffId, venue.id, date, clean, now.toISOString());
}

export function cancelTimeOff(db: DB, venueId: string, staffId: string, date: string): boolean {
  return Number(db.prepare("DELETE FROM time_off WHERE venue_id = ? AND staff_id = ? AND date = ?").run(venueId, staffId, date).changes) > 0;
}

// ---------- Time clock ----------

export type PunchResult =
  | { status: "saved" | "duplicate"; receiptCode: string; syncedLate: boolean; flag: string | null }
  | { status: "rejected"; reason: string };

const LATE_SYNC_MS = 2 * 60 * 1000;
const VALID_TYPES: PunchType[] = ["in", "break_start", "break_end", "out"];

// Saves a punch exactly once. The device makes the id, so a punch sent twice
// (retry after a dropped connection) is stored once and gets the same receipt.
export function recordPunch(
  db: DB,
  venueId: string,
  input: { id: string; staffId: string; type: PunchType; clientTime: string; pin: string },
  now = new Date(),
): PunchResult {
  if (!input.id || !VALID_TYPES.includes(input.type) || Number.isNaN(Date.parse(input.clientTime))) {
    return { status: "rejected", reason: "Malformed punch" };
  }
  const existing = db.prepare("SELECT receipt_code, synced_late, flag FROM punches WHERE id = ?").get(input.id) as Row | undefined;
  if (existing) {
    return {
      status: "duplicate",
      receiptCode: str(existing.receipt_code),
      syncedLate: Number(existing.synced_late) === 1,
      flag: existing.flag == null ? null : str(existing.flag),
    };
  }
  const staff = listStaff(db, venueId).find((s) => s.id === input.staffId);
  if (!staff) return { status: "rejected", reason: "Unknown staff member" };
  if (!checkPin(db, input.staffId, input.pin)) return { status: "rejected", reason: "Wrong PIN" };

  const clientTime = new Date(input.clientTime).toISOString();
  const syncedLate = now.getTime() - Date.parse(clientTime) > LATE_SYNC_MS;
  // Device clocks can be wrong. Keep the punch, but flag big gaps for the manager.
  let flag: string | null = null;
  if (Date.parse(clientTime) - now.getTime() > LATE_SYNC_MS) flag = "Device clock is ahead of server time";
  else if (now.getTime() - Date.parse(clientTime) > 24 * 60 * 60 * 1000) flag = "Synced more than a day late";

  const code = receiptCode({ id: input.id, staffId: input.staffId, type: input.type, clientTime: input.clientTime });
  db.prepare(
    "INSERT INTO punches (id, venue_id, staff_id, type, client_time, received_at, receipt_code, synced_late, flag) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(input.id, venueId, input.staffId, input.type, clientTime, now.toISOString(), code, syncedLate ? 1 : 0, flag);
  return { status: "saved", receiptCode: code, syncedLate, flag };
}

// A manager adds a punch someone forgot (most often a clock-out). It is kept
// with a note saying which manager added it, so the staff member sees it on
// My hours and nothing is changed silently. Original punches are never edited.
export const MANAGER_FLAG = "Added by manager";

export function addManagerPunch(
  db: DB,
  venue: Venue,
  managerName: string,
  input: { staffId: string; type: PunchType; date: string; time: string },
  now = new Date(),
): { receiptCode: string; clientTime: string } {
  if (!listStaff(db, venue.id).some((s) => s.id === input.staffId)) throw new Error("Unknown staff member");
  if (!VALID_TYPES.includes(input.type)) throw new Error("Unknown punch type");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !/^\d{2}:\d{2}$/.test(input.time)) {
    throw new Error("Date must be YYYY-MM-DD and times HH:MM");
  }
  const clientTime = zonedToUtc(input.date, input.time, venue.timezone);
  if (Date.parse(clientTime) > now.getTime() + 5 * 60_000) throw new Error("That time is in the future");
  const id = `mgr-${randomUUID()}`;
  const code = receiptCode({ id, staffId: input.staffId, type: input.type, clientTime });
  db.prepare(
    "INSERT INTO punches (id, venue_id, staff_id, type, client_time, received_at, receipt_code, synced_late, flag) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)",
  ).run(id, venue.id, input.staffId, input.type, clientTime, now.toISOString(), code, `${MANAGER_FLAG} ${managerName}`);
  return { receiptCode: code, clientTime };
}

export type StoredPunch = Punch & { receiptCode: string; syncedLate: boolean; flag: string | null; receivedAt: string };

export function listPunches(db: DB, staffId: string, fromUtc: string, toUtc: string): StoredPunch[] {
  const rows = db
    .prepare("SELECT * FROM punches WHERE staff_id = ? AND client_time >= ? AND client_time < ? ORDER BY client_time")
    .all(staffId, fromUtc, toUtc) as Row[];
  return rows.map((r) => ({
    id: str(r.id),
    staffId: str(r.staff_id),
    type: str(r.type) as PunchType,
    clientTime: str(r.client_time),
    receivedAt: str(r.received_at),
    receiptCode: str(r.receipt_code),
    syncedLate: Number(r.synced_late) === 1,
    flag: r.flag == null ? null : str(r.flag),
  }));
}

export function currentClockStates(db: DB, venueId: string, now = new Date()): Record<string, "off" | "on" | "break"> {
  const from = new Date(now.getTime() - 36 * 3600 * 1000).toISOString();
  const to = new Date(now.getTime() + 3600 * 1000).toISOString();
  const out: Record<string, "off" | "on" | "break"> = {};
  for (const s of listStaff(db, venueId)) out[s.id] = clockState(listPunches(db, s.id, from, to));
  return out;
}

// Sessions that start inside [fromUtc, toUtc). Punches are read with a day of
// padding on each side so a shift crossing midnight isn't cut in half.
export function sessionsFor(db: DB, staffId: string, fromUtc: string, toUtc: string): Session[] {
  const pad = 24 * 3600 * 1000;
  const punches = listPunches(
    db,
    staffId,
    new Date(Date.parse(fromUtc) - pad).toISOString(),
    new Date(Date.parse(toUtc) + pad).toISOString(),
  );
  return buildSessions(punches).filter((s) => s.start >= fromUtc && s.start < toUtc);
}

// ---------- My hours ----------

export type MyWeek = {
  staff: Staff;
  week: string[];
  shifts: Shift[];
  sessions: Session[];
  punches: StoredPunch[];
  pay: WeekPay;
  tipsCents: number;
  timeOff: TimeOff[];
};

export function myWeek(db: DB, venue: Venue, staffId: string, anyDate: string): MyWeek {
  const staff = listStaff(db, venue.id).find((s) => s.id === staffId);
  if (!staff) throw new Error("Unknown staff member");
  const range = weekRange(venue, anyDate);
  const sessions = sessionsFor(db, staffId, range.fromUtc, range.toUtc);
  const tips = db
    .prepare(
      `SELECT COALESCE(SUM(ts.amount_cents), 0) AS total FROM tip_shares ts
       JOIN tip_pools tp ON tp.id = ts.pool_id
       WHERE ts.staff_id = ? AND tp.venue_id = ? AND tp.business_date >= ? AND tp.business_date < ?`,
    )
    .get(staffId, venue.id, range.start, addDays(range.start, 7)) as Row;
  return {
    staff,
    week: range.days,
    shifts: listShifts(db, venue.id, range.fromUtc, range.toUtc).filter((s) => s.staffId === staffId),
    sessions,
    punches: listPunches(db, staffId, range.fromUtc, range.toUtc),
    pay: weekPay(sessions, staff.hourlyRateCents, rulesFor(venue.province), { tipped: staff.tipEligible }),
    tipsCents: Number(tips.total),
    timeOff: listTimeOff(db, venue.id, range.start, addDays(range.start, 28)).filter((t) => t.staffId === staffId),
  };
}

// ---------- Tips ----------

export type TipDay = {
  date: string;
  poolCents: number | null;
  shares: { staffId: string; name: string; minutes: number; amountCents: number }[];
};

function workedMinutesOn(db: DB, venue: Venue, date: string) {
  const from = zonedToUtc(date, "00:00", venue.timezone);
  const to = zonedToUtc(addDays(date, 1), "00:00", venue.timezone);
  return listStaff(db, venue.id)
    .filter((s) => s.tipEligible)
    .map((s) => ({
      staffId: s.id,
      name: s.name,
      minutes: sessionsFor(db, s.id, from, to).reduce((t, x) => t + x.paidMinutes, 0),
    }));
}

export function getTipDay(db: DB, venue: Venue, date: string): TipDay {
  const pool = db.prepare("SELECT * FROM tip_pools WHERE venue_id = ? AND business_date = ?").get(venue.id, date) as
    | Row
    | undefined;
  const names = new Map(listStaff(db, venue.id).map((s) => [s.id, s.name]));
  if (pool) {
    const rows = db.prepare("SELECT * FROM tip_shares WHERE pool_id = ? ORDER BY amount_cents DESC").all(str(pool.id)) as Row[];
    return {
      date,
      poolCents: Number(pool.amount_cents),
      shares: rows.map((r) => ({
        staffId: str(r.staff_id),
        name: names.get(str(r.staff_id)) ?? "Former staff",
        minutes: Number(r.minutes),
        amountCents: Number(r.amount_cents),
      })),
    };
  }
  // No pool saved yet: show who worked, so the manager sees the split before saving.
  return { date, poolCents: null, shares: workedMinutesOn(db, venue, date).map((w) => ({ ...w, amountCents: 0 })) };
}

// Saving again for the same day replaces the earlier split (e.g. a late cash count).
export function saveTipPool(db: DB, venue: Venue, date: string, amountCents: number): TipDay {
  if (!Number.isInteger(amountCents) || amountCents < 0) throw new Error("Tip amount must be zero or more");
  const workers = workedMinutesOn(db, venue, date);
  const shares = splitTips(amountCents, workers);
  const id = randomUUID();
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM tip_pools WHERE venue_id = ? AND business_date = ?").run(venue.id, date);
    db.prepare("INSERT INTO tip_pools (id, venue_id, business_date, amount_cents, created_at) VALUES (?, ?, ?, ?, ?)").run(
      id,
      venue.id,
      date,
      amountCents,
      new Date().toISOString(),
    );
    const ins = db.prepare("INSERT INTO tip_shares (pool_id, staff_id, minutes, amount_cents) VALUES (?, ?, ?, ?)");
    for (const s of shares) if (s.minutes > 0) ins.run(id, s.staffId, s.minutes, s.amountCents);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return getTipDay(db, venue, date);
}

export function localDateOf(venue: Venue, iso: string): string {
  return localParts(iso, venue.timezone).date;
}
