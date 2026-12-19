import { dbConnect } from "@/lib/mongodb";
import { Member } from "@/models/Member";
import { AppSetting } from "@/models/AppSetting";
import { CraftingItem } from "@/models/CraftingItem";
import { Material } from "@/models/Material";
import { Loker8Sale } from "@/models/Loker8Sale";
import { WeaponRegistry } from "@/models/WeaponRegistry";
import { VestDistribution } from "@/models/VestDistribution";
import { PartyStrapActivity } from "@/models/PartyStrapActivity";
import { normalizeName } from "@/lib/member-names";
import { isBoaOnlyFor } from "@/lib/constants";
import { jakartaDateKey, jakartaDateLabel, vestWeekKey, vestWeekLabel, vestWeekRangeUtc } from "@/lib/jakarta-time";

function serialize<T>(doc: any): T {
  return JSON.parse(JSON.stringify(doc));
}

export async function getMemberByDiscordId(discordId: string) {
  await dbConnect();
  const doc = await Member.findOne({ discordId }).lean<{
    craftingWebhookUrl?: string;
    loker8WebhookUrl?: string;
    personalStock?: Record<string, number>;
  } | null>();
  return serialize<{
    craftingWebhookUrl?: string;
    loker8WebhookUrl?: string;
    personalStock?: Record<string, number>;
  } | null>(doc);
}

/** Lightweight roster names for the searchable Nama picker — also carries
 *  isDrugMember (see Member.isDrugMember) so the vest-sell screens can look
 *  up whether a given buyer name gets Vest Biru free+reimbursed, and so the
 *  admin "Anak Drug" table has something to list and toggle. */
export async function getMemberNames() {
  await dbConnect();
  const docs = await Member.find({}, "name isDrugMember")
    .sort({ name: 1 })
    .lean<{ _id: string; name: string; isDrugMember?: boolean }[]>();
  return serialize<{ _id: string; name: string; isDrugMember?: boolean }[]>(docs);
}

/** Discord-login members only (has discordId) — for the admin "Role
 *  Pengguna" page, which approves pending logins and assigns
 *  party_strap/boss_strap + isBoaOnly. Roster-only entries (no discordId,
 *  created via ensureRosterMember) have no login to manage here. */
export async function getDiscordMembers() {
  await dbConnect();
  type Row = { _id: string; name: string; username?: string; avatar?: string; discordId: string; role: string; isBoaOnly?: boolean; accessStatus?: "disabled" | "rejected" };
  const docs = await Member.find({ discordId: { $exists: true, $ne: null } }, "name username avatar discordId role isBoaOnly accessStatus")
    .sort({ name: 1 })
    .lean<Row[]>();
  const rows = serialize<Row[]>(docs);
  // Party Strap implies BOA Only (see isBoaOnlyFor), whatever the stored flag says.
  return rows.map((m) => ({ ...m, isBoaOnly: isBoaOnlyFor(m.role, m.isBoaOnly) }));
}

export type DuplicateMemberRow = {
  _id: string;
  name: string;
  username?: string;
  avatar?: string;
  discordId?: string;
  role: string;
  isBoaOnly: boolean;
  isDrugMember: boolean;
  isBrangkas: boolean;
  hasWebhook: boolean;
  personalItemCount: number;
  activityCount: number;
  createdAt: string;
};
export type DuplicateMemberGroup = { key: string; name: string; members: DuplicateMemberRow[] };

/** Members that share a name once case/whitespace are ignored — e.g. a
 *  roster entry ("+ Tambah anggota baru") and a Discord login whose username
 *  is the same. Names are what everything else matches on (anak-drug lookup,
 *  buyer/owner text on sales, vest distributions, weapon registry), so two
 *  docs with one name make those lookups ambiguous. */
export async function getDuplicateMemberGroups(): Promise<DuplicateMemberGroup[]> {
  await dbConnect();
  const docs = await Member.find(
    {},
    "name username avatar discordId role isBoaOnly isDrugMember isBrangkas craftingWebhookUrl loker8WebhookUrl personalStock createdAt",
  ).lean<any[]>();

  const byKey = new Map<string, any[]>();
  for (const d of docs) {
    const k = normalizeName(String(d.name ?? ""));
    if (!k) continue;
    byKey.set(k, [...(byKey.get(k) ?? []), d]);
  }

  const groups: DuplicateMemberGroup[] = [];
  for (const [key, list] of Array.from(byKey.entries())) {
    if (list.length < 2) continue;
    const members: DuplicateMemberRow[] = await Promise.all(
      list.map(async (d: any) => ({
        _id: String(d._id),
        name: d.name,
        username: d.username || undefined,
        avatar: d.avatar || undefined,
        discordId: d.discordId || undefined,
        role: d.role ?? "pending",
        isBoaOnly: isBoaOnlyFor(d.role, d.isBoaOnly),
        isDrugMember: !!d.isDrugMember,
        isBrangkas: !!d.isBrangkas,
        hasWebhook: !!(d.craftingWebhookUrl || d.loker8WebhookUrl),
        personalItemCount: Object.values(d.personalStock ?? {}).filter((v) => Number(v) > 0).length,
        activityCount: d.discordId ? await PartyStrapActivity.countDocuments({ discordId: d.discordId }) : 0,
        createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : "",
      })),
    );
    // Discord accounts first (the "real" one), then oldest first.
    members.sort((a, b) => Number(!!b.discordId) - Number(!!a.discordId) || a.createdAt.localeCompare(b.createdAt));
    groups.push({ key, name: members[0].name, members });
  }
  return groups.sort((a, b) => a.name.localeCompare(b.name));
}

/** Just how many duplicate-name groups exist — for the warning banners. */
export async function countDuplicateMemberGroups(): Promise<number> {
  await dbConnect();
  const docs = await Member.find({}, "name").lean<{ name: string }[]>();
  const seen = new Map<string, number>();
  for (const d of docs) {
    const k = normalizeName(String(d.name ?? ""));
    if (k) seen.set(k, (seen.get(k) ?? 0) + 1);
  }
  let n = 0;
  Array.from(seen.values()).forEach((c) => {
    if (c > 1) n++;
  });
  return n;
}

export async function getCraftingItems() {
  await dbConnect();
  const docs = await CraftingItem.find({}).sort({ name: 1 }).lean();
  return serialize<any[]>(docs);
}

export async function getMaterials() {
  await dbConnect();
  const docs = await Material.find({}).sort({ name: 1 }).lean();
  return serialize<any[]>(docs);
}

/** Loker 8 sales report — every priced "Dibeli" line item (recorded by
 *  recordWithdrawAndNotify), grouped by day in Asia/Jakarta (newest first),
 *  then by item (combined across every buyer/transaction that day — "KVR
 *  12, Vest Biru 55"), then by buyer within each item ("Ega 35, Bambang
 *  20") for the drill-down. `days` caps how many distinct days come back
 *  (default ~2 months), not how many raw sale rows are read. `sellerId`
 *  scopes to one seller's own sales only — access control (personal vs
 *  admin-sees-everyone) is enforced by the caller (src/app/actions/
 *  loker8-report.ts), not here. */
export async function getLoker8SalesByDay(days = 60, sellerId?: string) {
  await dbConnect();
  const docs = await Loker8Sale.find(sellerId ? { discordId: sellerId } : {})
    .sort({ createdAt: 1 })
    .lean<
    {
      _id: unknown;
      itemName: string;
      quantity: number;
      total: number;
      buyerLabel: string;
      isPersonal?: boolean;
      serials?: string[];
      createdAt: Date;
    }[]
  >();

  type ItemBucket = {
    itemName: string;
    isPersonal: boolean;
    quantity: number;
    total: number;
    buyers: Map<string, { buyerLabel: string; quantity: number; total: number; serials: string[] }>;
  };
  type DayBucket = { dateKey: string; dateLabel: string; total: number; items: Map<string, ItemBucket> };

  const byDay = new Map<string, DayBucket>();
  for (const doc of docs) {
    const dateKey = jakartaDateKey(doc.createdAt);
    if (!byDay.has(dateKey)) {
      byDay.set(dateKey, { dateKey, dateLabel: jakartaDateLabel(doc.createdAt), total: 0, items: new Map() });
    }
    const day = byDay.get(dateKey)!;
    day.total += doc.total;

    if (!day.items.has(doc.itemName)) {
      day.items.set(doc.itemName, {
        itemName: doc.itemName,
        isPersonal: !!doc.isPersonal,
        quantity: 0,
        total: 0,
        buyers: new Map(),
      });
    }
    const item = day.items.get(doc.itemName)!;
    item.quantity += doc.quantity;
    item.total += doc.total;

    if (!item.buyers.has(doc.buyerLabel)) {
      item.buyers.set(doc.buyerLabel, { buyerLabel: doc.buyerLabel, quantity: 0, total: 0, serials: [] });
    }
    const buyer = item.buyers.get(doc.buyerLabel)!;
    buyer.quantity += doc.quantity;
    buyer.total += doc.total;
    if (doc.serials?.length) buyer.serials.push(...doc.serials);
  }

  const result = Array.from(byDay.values())
    .sort((a, b) => (a.dateKey < b.dateKey ? 1 : -1))
    .slice(0, days)
    .map((day) => ({
      dateKey: day.dateKey,
      dateLabel: day.dateLabel,
      total: day.total,
      items: Array.from(day.items.values())
        .sort((a, b) => b.total - a.total)
        .map((item) => ({
          itemName: item.itemName,
          isPersonal: item.isPersonal,
          quantity: item.quantity,
          total: item.total,
          buyers: Array.from(item.buyers.values()).sort((a, b) => b.quantity - a.quantity),
        })),
    }));

  return serialize<typeof result>(result);
}

/** Weapon/serial/owner records, newest first. `registeredById` scopes to
 *  entries that specific person registered (personal view) — access
 *  control (personal vs admin-sees-everyone) is enforced by the caller
 *  (src/app/actions/weapon-registry.ts), not here. Search against the FULL
 *  registry goes through searchWeaponRegistry instead, unrestricted. */
export async function getWeaponRegistry(registeredById?: string) {
  await dbConnect();
  const docs = await WeaponRegistry.find(registeredById ? { registeredBy: registeredById } : {})
    .sort({ createdAt: -1 })
    .lean();
  return serialize<any[]>(docs);
}

/** Distinct sellers who've made at least one Loker 8 sale — for the admin
 *  "filter by seller" dropdown on Laporan Jualan. */
export async function getLoker8Sellers() {
  await dbConnect();
  const rows = await Loker8Sale.aggregate([
    { $sort: { createdAt: -1 } },
    { $group: { _id: "$discordId", name: { $first: "$sellerName" } } },
    { $sort: { name: 1 } },
  ]);
  return serialize<{ _id: string; name: string }[]>(rows);
}

/** Distinct people who've registered at least one WeaponRegistry entry —
 *  for the admin "filter by registrar" dropdown on Registry Senjata. */
export async function getWeaponRegistrars() {
  await dbConnect();
  const rows = await WeaponRegistry.aggregate([
    { $match: { registeredBy: { $ne: null } } },
    { $group: { _id: "$registeredBy" } },
  ]);
  const discordIds = rows.map((r) => r._id).filter(Boolean);
  const members = await Member.find({ discordId: { $in: discordIds } }, "discordId name").lean<
    { discordId: string; name: string }[]
  >();
  const nameById = new Map(members.map((m) => [m.discordId, m.name]));
  const result = discordIds
    .map((id) => ({ discordId: id as string, name: nameById.get(id as string) ?? id }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return serialize<{ discordId: string; name: string }[]>(result);
}

/** Cross-cutting lookup across the WHOLE registry regardless of who
 *  registered what — search is intentionally unrestricted even when the
 *  default list view is scoped to "your own" (finding out who owns a given
 *  serial is the entire point of a search tool). Capped at 50 results. */
export async function searchWeaponRegistry(query: string) {
  await dbConnect();
  const q = query.trim();
  if (!q) return [];
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(escaped, "i");
  const docs = await WeaponRegistry.find({
    $or: [{ serialNumber: regex }, { ownerName: regex }, { itemName: regex }],
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  return serialize<any[]>(docs);
}

/** Past "dibeli" weapon sales still missing one or more serial numbers —
 *  e.g. anything sold before SN tracking existed. $expr compares the
 *  serials array's length against quantity directly in the query. */
export async function getIncompleteWeaponSales() {
  await dbConnect();
  const docs = await Loker8Sale.find({
    isWeapon: true,
    $expr: { $lt: [{ $size: { $ifNull: ["$serials", []] } }, "$quantity"] },
  })
    .sort({ createdAt: -1 })
    .lean();
  return serialize<any[]>(docs);
}

/** The global v1/v2 cutover switch + v2's single centralized webhook. */
export async function getLoker8Settings() {
  await dbConnect();
  const setting = await AppSetting.findOne({ key: "global" }).lean<{
    loker8Version?: "v1" | "v2";
    loker8V2WebhookUrl?: string;
  } | null>();
  return {
    version: setting?.loker8Version ?? "v1",
    v2WebhookUrl: setting?.loker8V2WebhookUrl ?? "",
  };
}

/** Same idea as getLoker8Settings, but for the Crafting (bahan) page's own
 *  independent v1/v2 switch. */
export async function getCraftingSettings() {
  await dbConnect();
  const setting = await AppSetting.findOne({ key: "global" }).lean<{
    craftingVersion?: "v1" | "v2";
    craftingV2WebhookUrl?: string;
  } | null>();
  return {
    version: setting?.craftingVersion ?? "v1",
    v2WebhookUrl: setting?.craftingV2WebhookUrl ?? "",
  };
}

export async function getVestWithdrawQuantity() {
  await dbConnect();
  const setting = await AppSetting.findOne({ key: "global" }).lean<{ vestWithdrawQuantity?: number } | null>();
  return setting?.vestWithdrawQuantity ?? 30;
}

/** Every vest sold (Withdraw, reason "Dibeli"), for a given week (defaults
 *  to current) — the Boss Strap "siapa yang udah dikasih vest" list, keyed
 *  by BUYER since that's who the once-a-week limit applies to. */
export async function getVestDistributionsForWeek(weekKey?: string) {
  await dbConnect();
  const key = weekKey ?? vestWeekKey(new Date());
  const docs = await VestDistribution.find({ weekKey: key }).sort({ createdAt: 1 }).lean();
  return { weekKey: key, weekLabel: vestWeekLabel(key), distributions: serialize<any[]>(docs) };
}

/** Every week that has at least one vest sold, newest first — populates
 *  the history picker on the vest-sold list page. */
export async function getVestDistributionWeeks() {
  await dbConnect();
  const weeks: string[] = await VestDistribution.distinct("weekKey");
  return weeks.sort().reverse().map((weekKey) => ({ weekKey, weekLabel: vestWeekLabel(weekKey) }));
}

/** Per-seller vest revenue for a given week (defaults to current) — what
 *  Boss owes each person back. Scoped to `reimbursed: true` sales only —
 *  a non-"anak drug" buyer's vest (or any Extend) was paid for outright,
 *  so it's real Loker8Sale revenue like any other item, not something
 *  Boss owes the seller back for. */
export async function getVestReimbursementForWeek(weekKey?: string) {
  await dbConnect();
  const key = weekKey ?? vestWeekKey(new Date());
  const { start, end } = vestWeekRangeUtc(key);
  const docs = await Loker8Sale.find({ isPersonal: true, reimbursed: true, createdAt: { $gte: start, $lt: end } })
    .sort({ createdAt: 1 })
    .lean<
      { discordId: string; sellerName: string; buyerName?: string; itemName: string; quantity: number; total: number }[]
    >();

  const bySeller = new Map<string, { discordId: string; sellerName: string; quantity: number; total: number }>();
  const reimbursedBuyers = new Set<string>();
  for (const doc of docs) {
    if (!bySeller.has(doc.discordId)) {
      bySeller.set(doc.discordId, { discordId: doc.discordId, sellerName: doc.sellerName, quantity: 0, total: 0 });
    }
    const bucket = bySeller.get(doc.discordId)!;
    bucket.quantity += doc.quantity;
    bucket.total += doc.total;
    if (doc.buyerName) reimbursedBuyers.add(doc.buyerName.trim().toLowerCase());
  }

  const sellers = Array.from(bySeller.values()).sort((a, b) => b.total - a.total);
  return {
    weekKey: key,
    weekLabel: vestWeekLabel(key),
    sellers: serialize<any[]>(sellers),
    grandTotal: sellers.reduce((sum, s) => sum + s.total, 0),
    // Distinct buyers whose vest was free+reimbursed this week — the "anak
    // drug" subset of everyone in getVestDistributionsForWeek (which counts
    // EVERY buyer who claimed their weekly slot, flagged or not).
    reimbursedBuyerCount: reimbursedBuyers.size,
  };
}

/** The single shared webhook every BOA Only member's 23:59 daily recap
 *  posts to (see AppSetting.boaOnlyRecapWebhookUrl). */
export async function getBoaOnlyRecapWebhookUrl() {
  await dbConnect();
  const setting = await AppSetting.findOne({ key: "global" }).lean<{ boaOnlyRecapWebhookUrl?: string } | null>();
  return setting?.boaOnlyRecapWebhookUrl ?? "";
}

/** Every week that has at least one REIMBURSABLE vest sale, newest first. */
export async function getVestReimbursementWeeks() {
  await dbConnect();
  const docs = await Loker8Sale.find({ isPersonal: true, reimbursed: true }, "createdAt").lean<{ createdAt: Date }[]>();
  const weeks = new Set(docs.map((d) => vestWeekKey(d.createdAt)));
  return Array.from(weeks)
    .sort()
    .reverse()
    .map((weekKey) => ({ weekKey, weekLabel: vestWeekLabel(weekKey) }));
}

/** Riwayat Deposit/Withdraw/Craft, newest first — the durable backup
 *  behind the webhook post itself (see PartyStrapActivity). Personal by
 *  default (only your own actions); pass discordId undefined to see
 *  everyone's, same personal-vs-admin pattern as Laporan Jualan/Registry. */
export async function getPartyStrapActivity(feature: "loker8" | "crafting", discordId?: string, limit = 100) {
  await dbConnect();
  const match: Record<string, unknown> = { feature };
  if (discordId) match.discordId = discordId;
  const docs = await PartyStrapActivity.find(match).sort({ createdAt: -1 }).limit(limit).lean();
  return serialize<any[]>(docs);
}
