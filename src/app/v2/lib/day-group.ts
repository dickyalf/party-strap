/** Small date helpers shared by the "feed" style pages (Vest Terjual,
 *  Laporan Jualan, Riwayat). Everything is pinned to Asia/Jakarta so a
 *  server render and a browser in another timezone group rows identically. */

const TZ = "Asia/Jakarta";

/** "2026-12-19" for the Jakarta calendar day containing `iso`. */
export const dayKeyOf = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(iso));

/** "Sabtu, 19 Des" — heading above a group of rows. */
export const dayHeading = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { timeZone: TZ, weekday: "long", day: "2-digit", month: "short" }).format(new Date(iso));

/** "20:00" */
export const timeOf = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(iso)).replace(".", ":");

/** "Sabtu, 19 Desember 2026" from a plain date key (no timezone shift). */
export const labelForDateKey = (key: string) =>
  new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", weekday: "long", day: "2-digit", month: "long", year: "numeric" }).format(
    new Date(`${key}T00:00:00Z`),
  );

/** "Sab" — short weekday for a date key. */
export const weekdayShort = (key: string) =>
  new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", weekday: "short" }).format(new Date(`${key}T00:00:00Z`));

/** `key` moved by `days` calendar days. */
export function shiftDateKey(key: string, days: number) {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export type DayGroup<T> = { key: string; label: string; items: T[] };

/** Groups an already-sorted list into consecutive same-day runs. */
export function groupByDay<T>(list: T[], getIso: (t: T) => string): DayGroup<T>[] {
  const out: DayGroup<T>[] = [];
  for (const t of list) {
    const iso = getIso(t);
    const key = dayKeyOf(iso);
    const last = out[out.length - 1];
    if (last && last.key === key) last.items.push(t);
    else out.push({ key, label: dayHeading(iso), items: [t] });
  }
  return out;
}
