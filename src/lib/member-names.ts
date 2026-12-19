/** One canonical form for comparing member names: the app has always matched
 *  names case-insensitively (ensureRosterMember, the anak-drug lookup, …), so
 *  "Eric", "eric " and "ERIC" are the same person as far as the data goes. */
export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Drops names that normalize to something already seen (first spelling wins). */
export function uniqueNames(names: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const n of names) {
    const k = normalizeName(n);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(n);
  }
  return out;
}

/** Picks the roster entry a first-time Discord login should attach to: the
 *  oldest candidate whose name matches (case/whitespace-insensitive). Pure so
 *  it can be checked without a database. */
export function pickRosterMatch<T extends { name: string; createdAt?: Date | string }>(candidates: T[], name: string): T | null {
  const key = normalizeName(name);
  if (!key) return null;
  const matches = candidates.filter((c) => normalizeName(c.name) === key);
  if (matches.length === 0) return null;
  const at = (c: T) => (c.createdAt ? new Date(c.createdAt).getTime() : 0);
  return matches.reduce((oldest, c) => (at(c) < at(oldest) ? c : oldest));
}
