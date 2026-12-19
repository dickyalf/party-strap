import { dbConnect } from "@/lib/mongodb";
import { Loker8Sale } from "@/models/Loker8Sale";
import { PartyStrapActivity } from "@/models/PartyStrapActivity";
import { Member } from "@/models/Member";
import {
  getCraftingItems,
  getCraftingSettings,
  getLoker8Settings,
  getMaterials,
  getMemberNames,
  getVestDistributionsForWeek,
} from "@/lib/data";
import { normalizeName, uniqueNames } from "@/lib/member-names";
import { jakartaDateKey, jakartaDayRangeUtc } from "@/lib/jakarta-time";

/** Stock below this counts as "menipis" — same line Stok Loker 8 draws. */
export const LOW_STOCK = 10;
const SALES_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export type SalesDay = { dateKey: string; total: number; units: number; count: number };
export type TopItem = { itemName: string; quantity: number; total: number };
export type StockRow = { name: string; imageUrl?: string; stock: number; kind: "barang" | "bahan" };
export type ActivityRow = {
  _id: string;
  actorName: string;
  feature: "loker8" | "crafting";
  action: "deposit" | "withdraw" | "craft";
  items: { name: string; quantity: number }[];
  keterangan?: string;
  createdAt: string;
};

export type DashboardData = {
  todayKey: string;
  /** null when the viewer has no access to sales (not a BOA Only member) */
  sales: { days: SalesDay[]; top: TopItem[] } | null;
  stock: { live: boolean; out: number; low: number; attention: StockRow[] };
  activity: ActivityRow[];
  vest: { weekLabel: string; claimed: number; total: number; waiting: string[]; sold: number } | null;
  /** only for admins — logins still waiting for approval */
  pendingAccounts: number | null;
};

const shiftKey = (key: string, days: number) => new Date(new Date(`${key}T00:00:00Z`).getTime() + days * DAY_MS).toISOString().slice(0, 10);

/** Everything the Beranda page shows, in one round of parallel queries.
 *
 *  Scope follows the other pages: an admin / Boss Strap sees everyone's sales
 *  and activity, anyone else only their own (`discordId`). `boaAccess` is the
 *  same "BOA Only or admin" gate the sales / registry / vest pages use. */
export async function getDashboardData(opts: { discordId?: string; canManage: boolean; boaAccess: boolean }): Promise<DashboardData> {
  const { discordId, canManage, boaAccess } = opts;
  await dbConnect();

  const todayKey = jakartaDateKey(new Date());
  const todayStart = jakartaDayRangeUtc(todayKey).start;
  const windowStart = new Date(todayStart.getTime() - (SALES_DAYS - 1) * DAY_MS);
  const sellerScope = canManage ? {} : { discordId: discordId ?? "__none__" };

  const [salesByDay, topToday, items, materials, loker8Settings, craftingSettings, activityDocs, vestWeek, memberNames, pending] = await Promise.all([
    boaAccess
      ? Loker8Sale.aggregate<{ _id: string; total: number; units: number; count: number }>([
          { $match: { createdAt: { $gte: windowStart }, ...sellerScope } },
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Jakarta" } },
              total: { $sum: "$total" },
              units: { $sum: "$quantity" },
              count: { $sum: 1 },
            },
          },
        ])
      : Promise.resolve([]),
    boaAccess
      ? Loker8Sale.aggregate<{ _id: string; total: number; quantity: number }>([
          { $match: { createdAt: { $gte: todayStart }, ...sellerScope } },
          { $group: { _id: "$itemName", total: { $sum: "$total" }, quantity: { $sum: "$quantity" } } },
          { $sort: { total: -1, quantity: -1 } },
          { $limit: 4 },
        ])
      : Promise.resolve([]),
    getCraftingItems(),
    getMaterials(),
    getLoker8Settings(),
    getCraftingSettings(),
    boaAccess
      ? PartyStrapActivity.find(canManage ? {} : { discordId: discordId ?? "__none__" }, "actorName feature action items keterangan createdAt")
          .sort({ createdAt: -1 })
          .limit(6)
          .lean<any[]>()
      : Promise.resolve([]),
    boaAccess ? getVestDistributionsForWeek() : Promise.resolve(null),
    boaAccess ? getMemberNames() : Promise.resolve([]),
    // rejected sign-ups are decided, so they are not "waiting" any more
    canManage ? Member.countDocuments({ discordId: { $exists: true, $ne: null }, role: "pending", accessStatus: { $nin: ["rejected", "disabled"] } }) : Promise.resolve(null),
  ]);

  // ---- sales: the last 7 Jakarta days, empty days filled with zeros --------
  const byKey = new Map(salesByDay.map((d) => [d._id, d]));
  const days: SalesDay[] = Array.from({ length: SALES_DAYS }, (_, i) => {
    const dateKey = shiftKey(todayKey, i - (SALES_DAYS - 1));
    const d = byKey.get(dateKey);
    return { dateKey, total: d?.total ?? 0, units: d?.units ?? 0, count: d?.count ?? 0 };
  });

  // ---- stock: only what is actually tracked live -----------------------------
  const rows: StockRow[] = [];
  if (loker8Settings.version === "v2") {
    for (const i of items) {
      if (i.isPersonal) continue;
      rows.push({ name: i.name, imageUrl: i.imageUrl, stock: i.centralStock ?? 0, kind: "barang" });
    }
  }
  if (craftingSettings.version === "v2") {
    for (const m of materials) rows.push({ name: m.name, imageUrl: m.imageUrl, stock: m.centralStock ?? 0, kind: "bahan" });
  }
  const needs = rows.filter((r) => r.stock < LOW_STOCK).sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name));

  // ---- vest: who of the "anak drug" list still hasn't claimed this week -----
  let vest: DashboardData["vest"] = null;
  if (vestWeek) {
    const drugNames = uniqueNames(memberNames.filter((m: { isDrugMember?: boolean }) => m.isDrugMember).map((m: { name: string }) => m.name));
    const claimed = new Set(vestWeek.distributions.map((d: { buyerName: string }) => normalizeName(d.buyerName)));
    const waiting = drugNames.filter((n) => !claimed.has(normalizeName(n)));
    vest = {
      weekLabel: vestWeek.weekLabel,
      claimed: drugNames.length - waiting.length,
      total: drugNames.length,
      waiting,
      sold: vestWeek.distributions.length,
    };
  }

  return {
    todayKey,
    sales: boaAccess
      ? { days, top: topToday.map((t) => ({ itemName: t._id, quantity: t.quantity, total: t.total })) }
      : null,
    stock: {
      live: rows.length > 0 || loker8Settings.version === "v2" || craftingSettings.version === "v2",
      out: needs.filter((r) => r.stock <= 0).length,
      low: needs.filter((r) => r.stock > 0).length,
      attention: needs.slice(0, 6),
    },
    activity: activityDocs.map((a) => ({
      _id: String(a._id),
      actorName: a.actorName,
      feature: a.feature,
      action: a.action,
      items: (a.items ?? []).slice(0, 3).map((i: { name: string; quantity: number }) => ({ name: i.name, quantity: i.quantity })),
      keterangan: a.keterangan || undefined,
      createdAt: new Date(a.createdAt).toISOString(),
    })),
    vest,
    pendingAccounts: pending,
  };
}
