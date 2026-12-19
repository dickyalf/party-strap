/** Tiny CSV writer for the "Ekspor CSV" buttons.
 *
 *  - Plain RFC 4180: comma separated, CRLF line ends, a cell is quoted only
 *    when it has to be (comma, quote, line break, or edge spaces).
 *  - A UTF-8 BOM is put in front so Excel reads "Rp"/accents/names properly
 *    instead of guessing a legacy code page.
 *  - Numbers stay numbers (no thousands separators) so a spreadsheet can sum
 *    them. Text that starts with = + - @ (or a tab/CR) is prefixed with an
 *    apostrophe: names, serials and reasons are typed in by crew, and a cell
 *    like `=HYPERLINK(...)` would otherwise run as a formula when the file is
 *    opened ("CSV injection"). */

export type Cell = string | number | boolean | null | undefined;

const FORMULA_START = /^[=+\-@\t\r]/;
const NEEDS_QUOTES = /[",\r\n]|^\s|\s$/;

export function csvCell(value: Cell): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "ya" : "tidak";
  const text = FORMULA_START.test(value) ? `'${value}` : value;
  return NEEDS_QUOTES.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: Cell[][]): string {
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

/** `2026-12-19` for today in Jakarta — the date stamped into file names. */
export function todayStamp(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(now);
}

/** `2026-12-19 20:15` (Jakarta) from an ISO timestamp, for a "Waktu" column. */
export function stampCell(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
}

/** "Laporan Jualan — Semua penjual" → "laporan-jualan-semua-penjual" */
export function slug(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Hands the browser a CSV file to save. Client-side only. */
export function downloadCsv(filename: string, rows: Cell[][]) {
  const blob = new Blob(["\uFEFF", toCsv(rows), "\r\n"], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoke on a later tick — some browsers cancel the save if it happens at once.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
