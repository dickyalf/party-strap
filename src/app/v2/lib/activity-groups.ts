/** Riwayat Loker 8 — who took what, per person.
 *
 *  One Withdraw submission can be split across several reason-groups ("Cecep
 *  Beli", "Mello Beli", "PEMAKAIAN PRIBADI" …). The activity row only keeps a
 *  flat item list and the labels joined into one string, so on its own it
 *  can't say which person got which item. Newer rows carry `groups`
 *  (structured); older ones are rebuilt here from the Discord message that was
 *  logged with them, which is laid out block-per-person:
 *
 *      Withdraw (WD) 19/12/2026 20.00
 *
 *      AK       : -2 (97)
 *        SN 1 : ABX-100
 *        SN 2 : ABX-101
 *
 *      Ket : Cecep Beli
 *      -----------
 *      Medkit   : -3 (47)
 *
 *      Ket : Mello Beli
 *
 *  A withdraw that produced no Discord message (e.g. only Vest Biru) was
 *  logged as `Cecep Beli: Vest Biru x30` lines instead — handled too. */

export type GroupItem = {
  name: string;
  quantity: number;
  before?: number;
  after?: number;
  serials?: string[];
  /** sell price per unit — only known for rows saved with `groups` */
  price?: number;
  /** personal item (Vest Biru): never touches Loker 8 stock */
  personal?: boolean;
};

export type PersonGroup = {
  /** the raw label as logged — "Cecep Beli", "PEMAKAIAN PRIBADI", custom text */
  label: string;
  kind: "buyer" | "pribadi" | "custom";
  /** who/what to put in the heading — "Cecep", "Pemakaian pribadi", custom text */
  person: string;
  items: GroupItem[];
  /** the group existed but none of its items reached the log (only personal
   *  items, which never appear in the Discord message) */
  hidden?: boolean;
};

type StoredGroup = { label: string; items?: GroupItem[] };
type Source = {
  message?: string;
  keterangan?: string;
  groups?: StoredGroup[];
};

const ITEM_LINE = /^(.+?)\s*:\s*-\s*(\d+)\s*\(\s*(-?\d+)\s*\)\s*$/;
const SN_LINE = /^\s*SN\s*\d+\s*:\s*(.+?)\s*$/;
const KET_LINE = /^Ket\s*:\s*(.*?)\s*$/;
const DIVIDER = /^-{5,}\s*$/;

export function classify(label: string): Pick<PersonGroup, "kind" | "person"> {
  const text = label.trim();
  if (/^pemakaian\s+pribadi$/i.test(text)) return { kind: "pribadi", person: "Pemakaian pribadi" };
  const buyer = text.match(/^(.+?)\s+beli$/i);
  if (buyer) return { kind: "buyer", person: buyer[1].trim() };
  return { kind: "custom", person: text };
}

/** Block-per-person Discord message → groups. */
function parseDiscordMessage(message: string): { label: string; items: GroupItem[] }[] {
  const groups: { label: string; items: GroupItem[] }[] = [];
  let items: GroupItem[] = [];
  let label: string | null = null;

  const flush = () => {
    if (label !== null || items.length > 0) groups.push({ label: label ?? "", items });
    items = [];
    label = null;
  };

  for (const raw of message.split("\n")) {
    const line = raw.replace(/\r$/, "");
    if (DIVIDER.test(line.trim())) {
      flush();
      continue;
    }
    const sn = line.match(SN_LINE);
    if (sn && items.length > 0) {
      const last = items[items.length - 1];
      last.serials = [...(last.serials ?? []), sn[1]];
      continue;
    }
    const ket = line.match(KET_LINE);
    if (ket) {
      label = ket[1];
      continue;
    }
    const item = line.match(ITEM_LINE);
    if (item) {
      const quantity = Number(item[2]);
      const after = Number(item[3]);
      items.push({ name: item[1].trim(), quantity, before: after + quantity, after });
    }
  }
  flush();
  return groups.filter((g) => g.label || g.items.length > 0);
}

/** "Cecep Beli: Vest Biru x30, AK x1" lines (no-Discord-message fallback). */
function parseFallbackMessage(message: string): { label: string; items: GroupItem[] }[] {
  const groups: { label: string; items: GroupItem[] }[] = [];
  for (const line of message.split("\n")) {
    const m = line.match(/^(.*?):\s+(.+)$/);
    if (!m) continue;
    const items: GroupItem[] = [];
    for (const part of m[2].split(/,\s+/)) {
      const it = part.match(/^(.*?)\s+x(\d+)$/);
      if (it) items.push({ name: it[1].trim(), quantity: Number(it[2]) });
    }
    if (items.length > 0) groups.push({ label: m[1].trim(), items });
  }
  return groups;
}

/** Per-person groups for a Loker 8 Withdraw. Empty when it can't be split
 *  (the caller then falls back to the flat item list). */
export function groupsOf(entry: Source): PersonGroup[] {
  const finish = (raw: { label: string; items: GroupItem[] }[]): PersonGroup[] => {
    const groups: PersonGroup[] = raw
      .filter((g) => g.label.trim())
      .map((g) => ({ label: g.label.trim(), ...classify(g.label), items: g.items }));

    // A group made up only of personal items (Vest Biru) is left out of the
    // Discord message entirely, so its label only survives in `keterangan`.
    // Strip every label we did find from it; whatever's left was such a group.
    let rest = entry.keterangan ?? "";
    for (const g of groups) rest = rest.replace(g.label, "");
    for (const label of rest.split(",").map((s) => s.trim()).filter(Boolean)) {
      groups.push({ label, ...classify(label), items: [], hidden: true });
    }
    return groups;
  };

  if (entry.groups && entry.groups.length > 0) {
    return entry.groups.map((g) => ({ label: g.label, ...classify(g.label), items: g.items ?? [] }));
  }

  const message = entry.message ?? "";
  if (!message) return [];
  const isDiscord = message.includes("```") || /Withdraw \(WD\)/.test(message);
  const parsed = isDiscord ? parseDiscordMessage(message) : parseFallbackMessage(message);
  return finish(parsed);
}

/** Units taken out of Loker 8 stock — personal items (Vest Biru) are listed
 *  per person but never counted here, they don't come out of that stock. */
export const unitsOf = (g: PersonGroup) => g.items.reduce((n, i) => (i.personal ? n : n + i.quantity), 0);

/** Sum of price × quantity — null unless every sellable row has a known price
 *  (so a total is never shown that silently leaves something out). */
export function totalOf(g: PersonGroup): number | null {
  const sellable = g.items.filter((i) => !i.personal);
  if (sellable.length === 0 || sellable.some((i) => i.price == null)) return null;
  return sellable.reduce((n, i) => n + (i.price ?? 0) * i.quantity, 0);
}
