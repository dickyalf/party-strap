/** Shared Asia/Jakarta date/time helpers — the crew's local time regardless
 *  of where the server itself actually runs (VPS is UTC). Used by every
 *  Loker 8 / bahan Discord message and the sales report/recap. */

/** "2026-09-08" — "en-CA" is just a locale that happens to format dates as
 *  YYYY-MM-DD, handy as a sortable/comparable day key. */
export function jakartaDateKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(date);
}

/** "Selasa, 08 September 2026" */
export function jakartaDateLabel(date: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

/** "08 September 2026 23:59" */
export function formatJakartaDateTime(date: Date) {
  const tanggal = date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
  const jam = date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
    hour12: false,
  });
  return `${tanggal} ${jam}`;
}

/** UTC instants for the start/end of a given Jakarta calendar day
 *  ("2026-09-08") — Jakarta (WIB) is a fixed UTC+7 with no DST, so this is
 *  just a string-offset parse, no timezone library needed. Handy for a
 *  precise `createdAt` range query instead of fetching everything and
 *  filtering in JS. */
export function jakartaDayRangeUtc(dateKey: string) {
  const start = new Date(`${dateKey}T00:00:00+07:00`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { start, end };
}

/** The Monday date-key ("2026-09-07") that starts the vest-claim week
 *  containing `date` — weeks run Monday 00:00 WIB to the following Monday
 *  00:00 WIB. Parsing the Jakarta day-key as a UTC calendar date (not an
 *  instant) keeps the weekday math simple and DST-free. */
export function vestWeekKey(date: Date) {
  const dayAsUtcMidnight = new Date(`${jakartaDateKey(date)}T00:00:00Z`);
  const daysSinceMonday = (dayAsUtcMidnight.getUTCDay() + 6) % 7; // Mon=0 ... Sun=6
  const monday = new Date(dayAsUtcMidnight.getTime() - daysSinceMonday * 24 * 60 * 60 * 1000);
  return monday.toISOString().slice(0, 10);
}

/** UTC instants for the start (Monday 00:00 WIB) and end (next Monday
 *  00:00 WIB) of the vest-claim week identified by `weekKey`. */
export function vestWeekRangeUtc(weekKey: string) {
  const { start } = jakartaDayRangeUtc(weekKey);
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
  return { start, end };
}

/** "08 - 14 September 2026" */
export function vestWeekLabel(weekKey: string) {
  const { start } = jakartaDayRangeUtc(weekKey);
  const end = new Date(start.getTime() + 6 * 24 * 60 * 60 * 1000);
  const startDay = start.toLocaleDateString("id-ID", { day: "2-digit", timeZone: "Asia/Jakarta" });
  const endLabel = end.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
  return `${startDay} - ${endLabel}`;
}

/** The 1st-of-month date-key ("2026-10-01") for the Jakarta calendar month
 *  containing `date` — mirrors vestWeekKey's shape but for a calendar month
 *  instead of a Monday-aligned week. */
export function jakartaMonthKey(date: Date) {
  return `${jakartaDateKey(date).slice(0, 7)}-01`;
}

/** UTC instants for the start (1st 00:00 WIB) and end (1st of next month
 *  00:00 WIB) of the month identified by `monthKey`. */
export function jakartaMonthRangeUtc(monthKey: string) {
  const { start } = jakartaDayRangeUtc(monthKey);
  const [year, month] = monthKey.split("-").map(Number);
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const end = new Date(`${nextYear}-${String(nextMonth).padStart(2, "0")}-01T00:00:00+07:00`);
  return { start, end };
}

/** Current time's hour/minute in Asia/Jakarta, for the 23:59 recap check. */
export function jakartaNowHourMinute(date: Date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return { hour, minute };
}
