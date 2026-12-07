// Weekly availability rules, shared by the server and the schedule screen.

export type DayAvailability = { weekday: number; available: boolean; from: string | null; to: string | null };

// Does a shift (local date + HH:MM start/end) fit someone's weekly availability?
// Returns null when it fits, or a short reason.
export function availabilityProblem(days: DayAvailability[], date: string, start: string, end: string): string | null {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  const d = days[weekday];
  if (!d || (d.available && !d.from && !d.to)) return null;
  if (!d.available) return "Not available that day";
  const overnight = end <= start;
  if (d.from && start < d.from) return `Available from ${d.from}`;
  if (d.to && (overnight || end > d.to)) return `Available until ${d.to}`;
  return null;
}
