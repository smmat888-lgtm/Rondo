// Small helpers for the browser screens.

export type StaffLite = { id: string; name: string; role: string; state: "off" | "on" | "break" };

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
  return data as T;
}

export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const DAY_NAMES_FR = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];

export function dayLabel(date: string, lang: "en" | "fr" = "en"): string {
  const d = new Date(`${date}T12:00:00Z`);
  return `${(lang === "fr" ? DAY_NAMES_FR : DAY_NAMES)[d.getUTCDay()]} ${d.getUTCDate()}`;
}

export function timeIn(iso: string, tz: string, lang: "en" | "fr" = "en"): string {
  return new Intl.DateTimeFormat(lang === "fr" ? "fr-CA" : "en-CA", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(
    new Date(iso),
  );
}

export function dateIn(iso: string, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(iso));
}
