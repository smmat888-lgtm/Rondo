// Shift swaps. A staff member offers a shift they can't work; a coworker takes
// it; a manager approves (the shift moves to the coworker) or declines (it
// stays with the first person). Until a manager approves, nothing on the
// schedule changes, so nobody is ever left uncovered by a swap.
//
//   open      offered, nobody has taken it yet
//   taken     a coworker said they'll work it, waiting for the manager
//   approved  manager said yes: the shift now belongs to the coworker
//   declined  manager said no: the shift stays with the person who offered it
//   cancelled the person who offered it took it back (only before approval)

import { randomUUID } from "node:crypto";
import type { DB } from "./db";
import { listStaff } from "./repo";

export type SwapStatus = "open" | "taken" | "approved" | "declined" | "cancelled";

export type Swap = {
  id: string;
  shiftId: string;
  fromStaffId: string;
  fromName: string;
  toStaffId: string | null;
  toName: string | null;
  status: SwapStatus;
  startAt: string;
  endAt: string;
  role: string;
  decidedBy: string | null;
};

type Row = Record<string, unknown>;
const s = (v: unknown) => (v == null ? null : String(v));

function names(db: DB, venueId: string) {
  return new Map(listStaff(db, venueId).map((x) => [x.id, x.name]));
}

function toSwap(r: Row, n: Map<string, string>): Swap {
  return {
    id: String(r.id),
    shiftId: String(r.shift_id),
    fromStaffId: String(r.from_staff),
    fromName: n.get(String(r.from_staff)) ?? "",
    toStaffId: s(r.to_staff),
    toName: r.to_staff == null ? null : n.get(String(r.to_staff)) ?? "",
    status: String(r.status) as SwapStatus,
    startAt: String(r.start_at),
    endAt: String(r.end_at),
    role: String(r.role),
    decidedBy: s(r.decided_by),
  };
}

const SELECT = `SELECT w.*, sh.start_at, sh.end_at, sh.role FROM swaps w JOIN shifts sh ON sh.id = w.shift_id`;

// Swaps still in play (open or taken) whose shift hasn't started.
export function activeSwaps(db: DB, venueId: string, now = new Date()): Swap[] {
  const rows = db
    .prepare(`${SELECT} WHERE w.venue_id = ? AND w.status IN ('open','taken') AND sh.start_at > ? ORDER BY sh.start_at`)
    .all(venueId, now.toISOString()) as Row[];
  const n = names(db, venueId);
  return rows.map((r) => toSwap(r, n));
}

function getSwap(db: DB, venueId: string, id: string): Swap | null {
  const r = db.prepare(`${SELECT} WHERE w.venue_id = ? AND w.id = ?`).get(venueId, id) as Row | undefined;
  return r ? toSwap(r, names(db, venueId)) : null;
}

export function offerShift(db: DB, venueId: string, staffId: string, shiftId: string, now = new Date()): Swap {
  const shift = db.prepare("SELECT * FROM shifts WHERE id = ? AND venue_id = ?").get(shiftId, venueId) as Row | undefined;
  if (!shift) throw new Error("Unknown shift");
  if (String(shift.staff_id) !== staffId) throw new Error("You can only offer your own shifts");
  if (String(shift.start_at) <= now.toISOString()) throw new Error("That shift has already started");
  const busy = db.prepare("SELECT 1 FROM swaps WHERE shift_id = ? AND status IN ('open','taken')").get(shiftId);
  if (busy) throw new Error("That shift is already offered");
  const id = randomUUID();
  db.prepare("INSERT INTO swaps (id, venue_id, shift_id, from_staff, status, created_at) VALUES (?, ?, ?, ?, 'open', ?)").run(
    id,
    venueId,
    shiftId,
    staffId,
    now.toISOString(),
  );
  return getSwap(db, venueId, id)!;
}

export function takeShift(db: DB, venueId: string, staffId: string, swapId: string, now = new Date()): Swap {
  const w = getSwap(db, venueId, swapId);
  if (!w || w.status !== "open") throw new Error("That shift is no longer up for grabs");
  if (w.fromStaffId === staffId) throw new Error("You can't take your own shift");
  if (w.startAt <= now.toISOString()) throw new Error("That shift has already started");
  if (!listStaff(db, venueId).some((x) => x.id === staffId)) throw new Error("Unknown staff member");
  const overlap = db
    .prepare("SELECT 1 FROM shifts WHERE venue_id = ? AND staff_id = ? AND start_at < ? AND end_at > ?")
    .get(venueId, staffId, w.endAt, w.startAt);
  if (overlap) throw new Error("You already work during that shift");
  db.prepare("UPDATE swaps SET status = 'taken', to_staff = ? WHERE id = ? AND status = 'open'").run(staffId, swapId);
  return getSwap(db, venueId, swapId)!;
}

export function cancelSwap(db: DB, venueId: string, staffId: string, swapId: string): Swap {
  const w = getSwap(db, venueId, swapId);
  if (!w || (w.status !== "open" && w.status !== "taken")) throw new Error("That swap can't be cancelled now");
  if (w.fromStaffId !== staffId) throw new Error("Only the person who offered the shift can cancel");
  db.prepare("UPDATE swaps SET status = 'cancelled' WHERE id = ?").run(swapId);
  return getSwap(db, venueId, swapId)!;
}

// Manager's decision on a taken swap. Approving moves the shift to the coworker.
export function decideSwap(db: DB, venueId: string, managerName: string, swapId: string, approve: boolean): Swap {
  const w = getSwap(db, venueId, swapId);
  if (!w || w.status !== "taken") throw new Error("Only a taken swap can be approved or declined");
  db.exec("BEGIN");
  try {
    if (approve) db.prepare("UPDATE shifts SET staff_id = ? WHERE id = ?").run(w.toStaffId, w.shiftId);
    db.prepare("UPDATE swaps SET status = ?, decided_by = ? WHERE id = ?").run(approve ? "approved" : "declined", managerName, swapId);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return getSwap(db, venueId, swapId)!;
}
