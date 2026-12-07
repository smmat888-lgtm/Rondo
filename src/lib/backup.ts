// Everything a venue has in Rondo, as one JSON file the manager can keep
// (staff, shifts, every punch with its receipt, tips, days off, availability,
// swaps). PIN hashes are left out. Read-only: making a backup changes nothing.

import type { DB } from "./db";

const TABLES: { name: string; where: string; drop?: string[] }[] = [
  { name: "venues", where: "id = ?" },
  { name: "staff", where: "venue_id = ?", drop: ["pin_hash"] },
  { name: "shifts", where: "venue_id = ?" },
  { name: "punches", where: "venue_id = ?" },
  { name: "tip_pools", where: "venue_id = ?" },
  { name: "tip_shares", where: "pool_id IN (SELECT id FROM tip_pools WHERE venue_id = ?)" },
  { name: "time_off", where: "venue_id = ?" },
  { name: "availability", where: "staff_id IN (SELECT id FROM staff WHERE venue_id = ?)" },
  { name: "swaps", where: "venue_id = ?" },
];

export function backup(db: DB, venueId: string, now = new Date()) {
  const existing = new Set(
    (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name),
  );
  const data: Record<string, unknown[]> = {};
  for (const t of TABLES) {
    if (!existing.has(t.name)) continue;
    const rows = db.prepare(`SELECT * FROM ${t.name} WHERE ${t.where}`).all(venueId) as Record<string, unknown>[];
    data[t.name] = rows.map((r) => {
      const copy = { ...r };
      for (const d of t.drop ?? []) delete copy[d];
      return copy;
    });
  }
  return { app: "Rondo", madeAt: now.toISOString(), venueId, note: "PINs are not included.", tables: data };
}
