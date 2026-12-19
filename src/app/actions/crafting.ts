"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { dbConnect } from "@/lib/mongodb";
import { CraftingItem } from "@/models/CraftingItem";
import { Material } from "@/models/Material";
import { Member } from "@/models/Member";
import { Loker8Sale } from "@/models/Loker8Sale";
import { WeaponRegistry } from "@/models/WeaponRegistry";
import { AppSetting } from "@/models/AppSetting";
import { VestDistribution } from "@/models/VestDistribution";
import { PartyStrapActivity } from "@/models/PartyStrapActivity";
import {
  FREE_VEST_NAME,
  shouldForceVestQuantity,
  isVestRowSubjectToWeeklyLimit,
  isVestSaleReimbursed,
} from "@/lib/vest-rules";
import { formatJakartaDateTime, vestWeekKey, vestWeekLabel } from "@/lib/jakarta-time";
import { postToDiscordWebhook } from "@/lib/discord-webhook";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";

/** This whole file is Party Strap-scoped (recipes/materials/crafting/
 *  Loker 8), so "admin" here means admin OR boss_strap — Party Strap's own
 *  admin should be able to manage recipes/materials too, not just a true
 *  drugs-side Admin. */
async function requireAdmin() {
  const session = await getServerSession(authOptions);
  if (!isPartyStrapAdmin((session?.user as any)?.role)) throw new Error("Unauthorized");
  return session;
}

/** BOA Only is a flag on top of the "party_strap" role, not a role itself —
 *  admin/boss_strap can always use Crafting too, same as every other
 *  flag-gated area in this app. */
async function requireBoaOnly() {
  const session = await getServerSession(authOptions);
  const user = session?.user as any;
  if (!user?.id || (!user?.isBoaOnly && !isPartyStrapAdmin(user?.role))) throw new Error("Unauthorized");
  return session;
}

const ingredientSchema = z.object({
  material: z.string().trim().min(1, "Nama bahan wajib diisi"),
  quantity: z.coerce.number().min(0, "Jumlah tidak boleh negatif"),
});

const itemSchema = z.object({
  name: z.string().trim().min(1, "Nama barang wajib diisi"),
  imageUrl: z.string().trim().optional().or(z.literal("")),
  batchYield: z.coerce.number().int().min(1, "Hasil per craft minimal 1"),
  ingredients: z.array(ingredientSchema).min(1, "Minimal 1 bahan"),
  weightPerUnit: z.coerce.number().min(0).optional(),
});

export async function createCraftingItem(input: unknown) {
  await requireAdmin();
  const data = itemSchema.parse(input);

  await dbConnect();
  const exists = await CraftingItem.findOne({ name: data.name }).lean();
  if (exists) throw new Error(`Resep "${data.name}" sudah ada.`);

  await CraftingItem.create(data);
  revalidatePath("/");
}

export async function updateCraftingItem(id: string, input: unknown) {
  await requireAdmin();
  const data = itemSchema.parse(input);

  await dbConnect();
  const exists = await CraftingItem.findOne({ name: data.name, _id: { $ne: id } }).lean();
  if (exists) throw new Error(`Resep "${data.name}" sudah ada.`);

  const updated = await CraftingItem.findByIdAndUpdate(id, data, { new: true });
  if (!updated) throw new Error("Resep tidak ditemukan.");
  revalidatePath("/");
}

export async function deleteCraftingItem(id: string) {
  await requireAdmin();
  await dbConnect();
  await CraftingItem.findByIdAndDelete(id);
  revalidatePath("/");
}

const materialSchema = z.object({
  name: z.string().trim().min(1),
  imageUrl: z.string().trim().optional().or(z.literal("")),
  weightPerUnit: z.coerce.number().min(0).optional(),
});

/** Upserts by name — the "material catalog" is derived from whatever names
 *  show up in recipes' ingredients, not managed as its own separate list,
 *  so there's no explicit "create a material" step. */
export async function saveMaterial(input: unknown) {
  await requireAdmin();
  const data = materialSchema.parse(input);

  await dbConnect();
  await Material.findOneAndUpdate(
    { name: data.name },
    { name: data.name, imageUrl: data.imageUrl, weightPerUnit: data.weightPerUnit },
    { upsert: true },
  );
  revalidatePath("/");
}

const recordCraftSchema = z.object({
  itemId: z.string().min(1),
  craftCount: z.coerce.number().int().min(1),
  // "sesudah" = user already withdrew the materials and is typing what's
  // left in the vault right now (used as-is). "sebelum" = user is typing
  // what's in the vault before taking anything out (this call subtracts
  // what the craft actually consumes to get what's left).
  mode: z.enum(["sebelum", "sesudah"]),
  // Material name -> whatever stock number the user typed for it. Not
  // trusted for the *consumed* amounts — those come from the recipe itself
  // (looked up server-side below), only the stock figures are user input.
  stocks: z.record(z.string(), z.coerce.number()),
  keterangan: z.string().trim().optional(),
  photoUrl: z.string().trim().optional(),
});

/** Looks up the recipe server-side (never trusts client-supplied consumed
 *  amounts), computes each ingredient's remaining stock per the chosen
 *  mode, builds the Discord message, and posts it to the CALLER'S OWN
 *  webhook (src/models/Member.craftingWebhookUrl) — never a shared/admin
 *  one, since each BOA Only member tracks their own vault. Returns the
 *  message text too, so the UI can show what was actually sent. */
export async function recordCraftAndNotify(input: unknown) {
  const session = await requireBoaOnly();
  const discordId = (session?.user as any)?.id;
  const data = recordCraftSchema.parse(input);

  await dbConnect();
  const [item, member] = await Promise.all([
    CraftingItem.findById(data.itemId).lean<{
      name: string;
      ingredients: { material: string; quantity: number }[];
    } | null>(),
    Member.findOne({ discordId }).lean<{ name?: string; craftingWebhookUrl?: string } | null>(),
  ]);
  if (!item) throw new Error("Resep tidak ditemukan.");
  if (!member?.craftingWebhookUrl) {
    throw new Error("Belum ada webhook Discord kamu yang di-set. Isi dulu di bagian bawah.");
  }

  const rows = item.ingredients.map((ing) => {
    const consumed = ing.quantity * data.craftCount;
    const stockInput = data.stocks[ing.material] ?? 0;
    const remaining = data.mode === "sesudah" ? stockInput : stockInput - consumed;
    return { material: ing.material, consumed, remaining };
  });

  // Discord renders plain message text in a proportional font, so
  // space-padding alone doesn't actually line anything up — everything
  // (header, materials, keterangan) goes in ONE code block so it's all
  // monospace and the columns genuinely line up. Tagged as ```d per request
  // (NOTE: "d" is highlight.js's alias for the D programming language, not
  // "diff" — Discord only colors diff-style +/- lines when the tag is
  // exactly "diff" or "patch", so this does NOT produce red/green lines;
  // it's kept as "d" anyway since that's what was explicitly asked for).
  // Material names keep their real casing (Metal, Boar, RUSTY ARMOR, ...)
  // as stored, not forced lowercase.
  const nameWidth = Math.max(...rows.map((r) => r.material.length));
  const consumedWidth = Math.max(...rows.map((r) => String(r.consumed).length));
  const remainingWidth = Math.max(...rows.map((r) => String(r.remaining).length));
  const lines = rows.map(
    (r) =>
      `${r.material.padEnd(nameWidth)} : -${String(r.consumed).padStart(consumedWidth)} (${String(
        r.remaining,
      ).padStart(remainingWidth)})`,
  );

  const ketSummary = `Crafting ${item.name} x${data.craftCount}${data.keterangan ? ` - ${data.keterangan}` : ""}`;
  const message = [
    "```d",
    `Withdraw (WD) ${formatJakartaDateTime(new Date())}`,
    ...lines,
    "",
    `Ket : ${ketSummary}`,
    "```",
  ].join("\n");

  await postToDiscordWebhook(member.craftingWebhookUrl, message);

  await PartyStrapActivity.create({
    discordId,
    actorName: member.name ?? "Unknown",
    feature: "crafting",
    action: "craft",
    version: "v1",
    message,
    items: rows.map((r) => ({ name: r.material, quantity: r.consumed, before: r.remaining + r.consumed, after: r.remaining })),
    keterangan: ketSummary,
    photoUrl: data.photoUrl || undefined,
  });

  return { message };
}

const depositSchema = z.object({
  // Same "sebelum/sesudah" idea as the bahan (WD) feature — Loker 8's stock
  // isn't synced from the game either, so it's re-typed by hand every time.
  // "sebelum" = stock right now, before this transaction (system applies
  // the +/- for you). "sesudah" = stock already reflects this transaction,
  // used as-is. Applies to every item in the cart at once — it's one trip
  // to the locker, not a separate mode per item.
  mode: z.enum(["sebelum", "sesudah"]),
  keterangan: z.string().trim().min(1, "Keterangan wajib diisi"),
  // A "cart" so multiple barang jadi can be depo'd in one go instead of one
  // Discord message per item.
  items: z
    .array(
      z.object({
        itemId: z.string().min(1),
        quantity: z.coerce.number().int().min(1, "Jumlah minimal 1"),
        currentStock: z.coerce.number().min(0, "Stok tidak boleh negatif"),
      }),
    )
    .min(1, "Minimal 1 barang di cart"),
  photoUrl: z.string().trim().optional(),
});

type Loker8Item = { _id: unknown; name: string; price?: number; isWeapon?: boolean; isPersonal?: boolean };

/** Fetches the CraftingItems referenced by a Loker 8 cart/group; throws if
 *  any item id is bogus. Shared by deposit and withdraw. */
async function loadLoker8Items(itemIds: string[]) {
  await dbConnect();
  const items = await CraftingItem.find({ _id: { $in: itemIds } }).lean<Loker8Item[]>();
  const itemById = new Map(items.map((it) => [String(it._id), it]));
  if (itemIds.some((id) => !itemById.has(id))) {
    throw new Error("Ada barang di cart yang tidak ditemukan.");
  }
  return itemById;
}

async function getLoker8Member(discordId: string) {
  return Member.findOne({ discordId }).lean<{
    name: string;
    loker8WebhookUrl?: string;
    personalStock?: Record<string, number>;
  } | null>();
}

/** Loker 8 deposit of finished goods (barang jadi hasil crafting), as
 *  opposed to recordCraftAndNotify which tracks raw bahan. Same per-caller
 *  webhook, same manually-typed stock (not persisted server side) — just a
 *  different item set (the CraftingItem itself, not its ingredients), a
 *  cart of several items per message, and a different message template.
 *  Personal items (vests) are filtered out of the picker on the client, so
 *  they're never expected here — Deposit is Loker 8's shared stock only. */
export async function recordDepositAndNotify(input: unknown) {
  const session = await requireBoaOnly();
  const discordId = (session?.user as any)?.id;
  const data = depositSchema.parse(input);

  const itemById = await loadLoker8Items(data.items.map((i) => i.itemId));
  const member = await getLoker8Member(discordId);
  if (!member?.loker8WebhookUrl) {
    throw new Error("Belum ada webhook Discord Loker 8 kamu yang di-set. Isi dulu di bagian bawah.");
  }
  const webhookUrl = member.loker8WebhookUrl;

  const rows = data.items.map((i) => {
    const name = itemById.get(i.itemId)!.name;
    const remaining = data.mode === "sesudah" ? i.currentStock : i.currentStock + i.quantity;
    return { name, quantity: i.quantity, remaining };
  });

  const nameWidth = Math.max(...rows.map((r) => r.name.length));
  const quantityWidth = Math.max(...rows.map((r) => String(r.quantity).length));
  const remainingWidth = Math.max(...rows.map((r) => String(r.remaining).length));
  const lines = rows.map(
    (r) =>
      `${r.name.padEnd(nameWidth)} : +${String(r.quantity).padStart(quantityWidth)} (${String(
        r.remaining,
      ).padStart(remainingWidth)})`,
  );

  const message = [
    "```d",
    `Deposit (DP) ${formatJakartaDateTime(new Date())}`,
    "",
    ...lines,
    "",
    `KET: ${data.keterangan}`,
    "```",
  ].join("\n");

  await postToDiscordWebhook(webhookUrl, message);

  await PartyStrapActivity.create({
    discordId,
    actorName: member.name,
    feature: "loker8",
    action: "deposit",
    version: "v1",
    message,
    items: rows.map((r) => ({ name: r.name, quantity: r.quantity, before: r.remaining - r.quantity, after: r.remaining })),
    keterangan: data.keterangan,
    photoUrl: data.photoUrl || undefined,
  });

  return { message };
}

// One of three reasons per withdraw group — matches how the crew actually
// talks about why stuff leaves Loker 8. "dibeli" auto-suffixes " Beli" onto
// whatever name is typed ("Ega" -> "Ega Beli"); "pribadi" always renders as
// the fixed "PEMAKAIAN PRIBADI"; "custom" is used verbatim.
const withdrawReasonSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("pribadi") }),
  z.object({ type: z.literal("dibeli"), name: z.string().trim().min(1, "Nama wajib diisi") }),
  z.object({ type: z.literal("custom"), text: z.string().trim().min(1, "Alasan wajib diisi") }),
]);

const withdrawSchema = z.object({
  mode: z.enum(["sebelum", "sesudah"]),
  // Optional proof photo — only ever sent by the non-sale Withdraw form
  // (Pemakaian Pribadi/Custom); Jualan never passes this.
  photoUrl: z.string().trim().optional(),
  // Several groups per message — one per reason — each with its own items,
  // e.g. one withdraw split across "Ega beli" and "Olsen beli" at once.
  groups: z
    .array(
      z.object({
        reason: withdrawReasonSchema,
        items: z
          .array(
            z.object({
              itemId: z.string().min(1),
              quantity: z.coerce.number().int().min(1, "Jumlah minimal 1"),
              currentStock: z.coerce.number().min(0, "Stok tidak boleh negatif"),
              // One serial number per unit — only actually required (checked
              // below) for weapon items in a "dibeli" group.
              serials: z.array(z.string().trim().min(1)).optional(),
              // Vest Biru only: "Extend" past this week's already-used free
              // slot — always a real paid sale at a freely chosen quantity,
              // regardless of the buyer's "anak drug" flag, and skips the
              // once-a-week check entirely (see recordWithdrawAndNotify).
              isVestExtend: z.boolean().optional(),
            }),
          )
          .min(1, "Minimal 1 barang per grup"),
      }),
    )
    .min(1, "Minimal 1 grup"),
});

/** Capitalizes the first letter of every word — "ega" -> "Ega", so a
 *  lazily-typed lowercase name still reads properly in the "X Beli" KET
 *  line, per the "tulisannya proper" preference from the bahan feature. */
function toTitleCase(value: string) {
  return value
    .split(" ")
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : word))
    .join(" ");
}

function reasonToKet(reason: z.infer<typeof withdrawReasonSchema>) {
  switch (reason.type) {
    case "pribadi":
      return "PEMAKAIAN PRIBADI";
    case "dibeli":
      return `${toTitleCase(reason.name)} Beli`;
    case "custom":
      return reason.text;
  }
}

/** Loker 8 withdraw — same cart idea as deposit, but a single message can
 *  bundle several independent groups (different reasons) at once, each
 *  block separated by a "-----------" divider so it's still readable as
 *  distinct withdrawals in one Discord post. Stock is typed by hand per
 *  group/item — nothing carries over automatically between groups even if
 *  the same item shows up in more than one.
 *
 *  Personal items (vests) are the exception: they're not Loker 8 stock at
 *  all, so their line never appears in the Discord message (or counts
 *  toward that group's Total) no matter the reason — instead they silently
 *  decrement the caller's own persisted Member.personalStock. A group made
 *  up ENTIRELY of personal items produces no printable block at all; if
 *  every group turns out that way, nothing gets posted to Discord (but the
 *  personal stock still gets updated) and no webhook needs to be set. */
export async function recordWithdrawAndNotify(input: unknown) {
  const session = await requireBoaOnly();
  const discordId = (session?.user as any)?.id;
  const data = withdrawSchema.parse(input);

  const allIds = data.groups.flatMap((g) => g.items.map((i) => i.itemId));
  const itemById = await loadLoker8Items(allIds);
  const member = await getLoker8Member(discordId);
  const isVestBiru = (item: { name: string }) => item.name === FREE_VEST_NAME;
  const isDibeli = (group: (typeof data.groups)[number]) => group.reason.type === "dibeli";
  // A "normal" vest row is the once-a-week free/reimbursed slot; an Extend
  // row is a plain paid sale at whatever quantity was typed in, bypassing
  // the forced-quantity and once-a-week rules entirely (see
  // src/lib/vest-rules.ts, shared with v2's loker8-v2.ts).
  const isNormalVestRow = (i: (typeof data.groups)[number]["items"][number]) =>
    isVestBiru(itemById.get(i.itemId)!) && isVestRowSubjectToWeeklyLimit(i.isVestExtend);

  // Whether a given buyer name is "anak drug" — only they get Vest Biru
  // free + reimbursed to the seller (and forced to the fixed quantity);
  // everyone else pays full price, isn't reimbursed, and can have the
  // seller type whatever quantity was actually agreed on. Extend is always
  // paid at a freely-typed quantity regardless of this flag. Looked up
  // early since the forced-quantity loop right below needs it per buyer.
  await dbConnect();
  const drugFlagDocs = await Member.find({}, "name isDrugMember").lean<{ name: string; isDrugMember?: boolean }[]>();
  const isDrugMemberByName = new Map(drugFlagDocs.map((m) => [m.name.trim().toLowerCase(), !!m.isDrugMember]));

  // Vest Biru sold via "Dibeli" (not an Extend) to an "anak drug" buyer is
  // a fixed giveaway, not a stock withdrawal: force the configured amount
  // regardless of what was typed, and enforce one buyer per week (see the
  // duplicate check below) instead of touching personalStock at all. Sold
  // to anyone else, it's a real paid sale at whatever quantity was typed.
  const vestSetting = await AppSetting.findOne({ key: "global" }).lean<{ vestWithdrawQuantity?: number } | null>();
  const vestQuantity = vestSetting?.vestWithdrawQuantity ?? 30;
  for (const group of data.groups) {
    if (!isDibeli(group) || group.reason.type !== "dibeli") continue;
    const buyerIsDrugMember = isDrugMemberByName.get(toTitleCase(group.reason.name).toLowerCase()) ?? false;
    for (const i of group.items) {
      if (isVestBiru(itemById.get(i.itemId)!) && shouldForceVestQuantity(i.isVestExtend, buyerIsDrugMember)) {
        i.quantity = vestQuantity;
      }
    }
  }

  // Any weapon leaving Loker 8 needs exactly one serial number per unit,
  // no matter WHY it's leaving (dibeli/pribadi/custom) — this is the
  // server-side backstop for what the cart UI already enforces.
  for (const group of data.groups) {
    for (const i of group.items) {
      const item = itemById.get(i.itemId)!;
      if (item.isWeapon && (i.serials?.length ?? 0) !== i.quantity) {
        throw new Error(`Serial number ${item.name} belum lengkap (butuh ${i.quantity}).`);
      }
    }
  }

  // One buyer, one Vest Biru, per week — no matter which BOA Only member
  // processes it. Checked both within this submission (two groups can't
  // both target the same buyer) and against past weeks' records. Extend
  // rows are exempt — that's the whole point of Extend.
  const vestWeekKeyNow = vestWeekKey(new Date());
  const vestBuyerNames = new Set<string>();
  for (const group of data.groups) {
    if (!isDibeli(group) || group.reason.type !== "dibeli") continue;
    const hasVest = group.items.some(isNormalVestRow);
    if (!hasVest) continue;
    const buyerName = toTitleCase(group.reason.name);
    if (vestBuyerNames.has(buyerName)) {
      throw new Error(`${buyerName} cuma bisa dikasih Vest Biru sekali per minggu.`);
    }
    vestBuyerNames.add(buyerName);
  }
  if (vestBuyerNames.size > 0) {
    await dbConnect();
    const existing = await VestDistribution.findOne({
      buyerName: { $in: Array.from(vestBuyerNames) },
      weekKey: vestWeekKeyNow,
    }).lean<{ buyerName: string } | null>();
    if (existing) {
      throw new Error(
        `${existing.buyerName} udah dapat Vest Biru minggu ini (${vestWeekLabel(vestWeekKeyNow)}). Coba lagi minggu depan.`,
      );
    }
  }

  // Any personal item withdrawn, in any group regardless of reason, comes
  // straight out of the caller's own persisted stock — accumulated here so
  // it's a single DB write at the end instead of one per item. Vest Biru
  // is the exception: it never touches personalStock at all (see above).
  const personalDeltas = new Map<string, number>();
  for (const group of data.groups) {
    for (const i of group.items) {
      const item = itemById.get(i.itemId)!;
      if (!item.isPersonal || isVestBiru(item)) continue;
      personalDeltas.set(i.itemId, (personalDeltas.get(i.itemId) ?? 0) - i.quantity);
    }
  }

  // One row per Vest Biru group sold — the actual "who got a free vest
  // this week" ledger, inserted alongside the sale/money record below.
  // Extend rows never touch this ledger (they don't use up a weekly slot).
  const vestDistributionRecords = data.groups
    .filter((group) => isDibeli(group) && group.reason.type === "dibeli")
    .flatMap((group) => {
      if (group.reason.type !== "dibeli") return [];
      const vestRow = group.items.find(isNormalVestRow);
      if (!vestRow) return [];
      const item = itemById.get(vestRow.itemId)!;
      return [
        {
          buyerName: toTitleCase(group.reason.name),
          weekKey: vestWeekKeyNow,
          discordId,
          sellerName: member?.name ?? "Unknown",
          itemId: item._id,
          itemName: item.name,
          quantity: vestRow.quantity,
        },
      ];
    });

  // Sales-report rows (src/app/loker8/laporan) — every priced item across
  // every "Dibeli" group, INCLUDING personal items (vests): this is about
  // real money made, unlike the Discord message which is Loker 8's own
  // shared-stock ledger and deliberately skips vests.
  const dibeliGroups = data.groups.filter(isDibeli);
  const saleRecords = dibeliGroups.flatMap((group) => {
    if (group.reason.type !== "dibeli") return [];
    const buyerNameTitled = toTitleCase(group.reason.name);
    const buyerIsDrugMember = isDrugMemberByName.get(buyerNameTitled.toLowerCase()) ?? false;
    return group.items
      .map((i) => ({ i, item: itemById.get(i.itemId)! }))
      .filter(({ item }) => item.price != null)
      .map(({ i, item }) => ({
        discordId,
        sellerName: member?.name ?? "Unknown",
        itemId: item._id,
        itemName: item.name,
        quantity: i.quantity,
        unitPrice: item.price!,
        total: item.price! * i.quantity,
        buyerLabel: reasonToKet(group.reason),
        buyerName: buyerNameTitled,
        isPersonal: !!item.isPersonal,
        isWeapon: !!item.isWeapon,
        // Free-to-buyer + owed back to the seller only for a NORMAL Vest
        // Biru row sold to an "anak drug" buyer — an Extend, or a sale to
        // anyone without the flag, is a real paid sale (not reimbursed).
        reimbursed: isVestBiru(item) && isVestSaleReimbursed(i.isVestExtend, buyerIsDrugMember),
        serials: item.isWeapon && i.serials?.length ? i.serials : undefined,
      }));
  });

  // Whoever actually ends up with the gun, per reason — a buyer for
  // "dibeli", the withdrawer themselves for "pribadi", and the reason text
  // itself for "custom" (there's no single named person to credit there).
  function registryOwnerName(group: (typeof data.groups)[number]) {
    if (group.reason.type === "dibeli") return toTitleCase(group.reason.name);
    if (group.reason.type === "pribadi") return member?.name ?? "Unknown";
    return group.reason.text;
  }

  // One WeaponRegistry row per serial (i.e. per physical unit) — the actual
  // "who owns which gun" record, separate from the sale/money log above.
  // Every reason counts, not just "dibeli" — a weapon taken for personal
  // use still needs its serial tracked to whoever took it.
  const weaponRegistryRecords = data.groups.flatMap((group) => {
    const ownerName = registryOwnerName(group);
    return group.items
      .map((i) => ({ i, item: itemById.get(i.itemId)! }))
      .filter(({ item, i }) => item.isWeapon && i.serials?.length)
      .flatMap(({ i, item }) =>
        i.serials!.map((serialNumber) => ({
          itemName: item.name,
          serialNumber,
          ownerName,
          source: "withdraw" as const,
          registeredBy: discordId,
        })),
      );
  });

  const groupBlocks = data.groups
    .map((group) => {
      // Personal items never show up in the Discord report — only the
      // Loker 8 (non-personal) rows of this group get printed.
      const rows = group.items
        .filter((i) => !itemById.get(i.itemId)!.isPersonal)
        .map((i) => {
          const item = itemById.get(i.itemId)!;
          const remaining = data.mode === "sesudah" ? i.currentStock : i.currentStock - i.quantity;
          return { item, quantity: i.quantity, remaining, serials: i.serials ?? [] };
        });
      if (rows.length === 0) return null;

      const nameWidth = Math.max(...rows.map((r) => r.item.name.length));
      const quantityWidth = Math.max(...rows.map((r) => String(r.quantity).length));
      const remainingWidth = Math.max(...rows.map((r) => String(r.remaining).length));

      // Discord never gets Harga/Total (that stays web-only, see Laporan
      // Jualan) — but SN shows here for every reason, "dibeli" (Jualan)
      // included, so this Withdraw webhook message reads the same no
      // matter which flow produced it. (The daily recap webhook is a
      // separate, unrelated flow — see loker8-recap.ts — and never had SN
      // in it to begin with.)
      const lines = rows.flatMap((r, idx) => {
        const line = `${r.item.name.padEnd(nameWidth)} : -${String(r.quantity).padStart(quantityWidth)} (${String(
          r.remaining,
        ).padStart(remainingWidth)})`;
        const showSn = r.item.isWeapon && r.serials.length > 0;
        if (!showSn) return [line];
        // One SN per line (not comma-joined on a single line) — with more
        // than a couple of serials, a joined line wraps unpredictably
        // inside Discord's fixed-width code block and turns into a messy
        // staggered mess that's hard to scan or copy from. A blank line
        // after the block (except the very last row, which already gets
        // one before "Ket") keeps multiple weapons from blurring together
        // when each one has a wall of serials under it.
        const snLines = r.serials.map((sn, i) => `  SN ${i + 1} : ${sn}`);
        const isLastRow = idx === rows.length - 1;
        return isLastRow ? [line, ...snLines] : [line, ...snLines, ""];
      });

      return [...lines, "", `Ket : ${reasonToKet(group.reason)}`].join("\n");
    })
    .filter((block): block is string => block !== null);

  let message: string | null = null;
  if (groupBlocks.length > 0) {
    if (!member?.loker8WebhookUrl) {
      throw new Error("Belum ada webhook Discord Loker 8 kamu yang di-set. Isi dulu di bagian bawah.");
    }
    message = [
      "```d",
      `Withdraw (WD) ${formatJakartaDateTime(new Date())}`,
      "",
      groupBlocks.join("\n-----------\n"),
      "```",
    ].join("\n");
    await postToDiscordWebhook(member.loker8WebhookUrl, message);
  }

  if (personalDeltas.size > 0) {
    await dbConnect();
    // $inc on a missing Mixed path just treats it as starting from 0 — no
    // need to read the old value first. Allowed to go negative (no
    // clamping) per how the rest of Loker 8 handles over-withdrawing.
    const inc: Record<string, number> = {};
    personalDeltas.forEach((delta, itemId) => {
      inc[`personalStock.${itemId}`] = delta;
    });
    await Member.findOneAndUpdate({ discordId }, { $inc: inc });
    revalidatePath("/loker8");
  }

  if (saleRecords.length > 0) {
    await dbConnect();
    await Loker8Sale.insertMany(saleRecords);
    revalidatePath("/loker8");
  }

  if (weaponRegistryRecords.length > 0) {
    await dbConnect();
    await WeaponRegistry.insertMany(weaponRegistryRecords);
    revalidatePath("/loker8");
  }

  if (vestDistributionRecords.length > 0) {
    await dbConnect();
    try {
      await VestDistribution.insertMany(vestDistributionRecords);
    } catch (err: any) {
      // Unique-index race — someone else's withdraw for the same buyer
      // landed between the check above and this insert.
      if (err?.code !== 11000) throw err;
    }
    revalidatePath("/loker8");
    revalidatePath("/jualan/vest-terjual");
  }

  // Logged regardless of whether a Discord message actually went out (an
  // all-personal-item withdraw, e.g. a pure vest sale, produces none) — the
  // action itself still happened and belongs in the history either way.
  // items/keterangan are flattened across every group in this submission —
  // Loker8WithdrawPersonal only ever sends one reason-group's worth
  // anyway, but Jualan can send several at once.
  await dbConnect();
  await PartyStrapActivity.create({
    discordId,
    actorName: member?.name ?? "Unknown",
    feature: "loker8",
    action: "withdraw",
    version: "v1",
    message:
      message ??
      data.groups
        .map(
          (g) =>
            `${reasonToKet(g.reason)}: ${g.items
              .map((i) => `${itemById.get(i.itemId)?.name ?? i.itemId} x${i.quantity}`)
              .join(", ")}`,
        )
        .join("\n"),
    items: data.groups.flatMap((g) =>
      g.items
        .filter((i) => !itemById.get(i.itemId)!.isPersonal)
        .map((i) => {
          const after = data.mode === "sesudah" ? i.currentStock : i.currentStock - i.quantity;
          return { name: itemById.get(i.itemId)!.name, quantity: i.quantity, before: after + i.quantity, after };
        }),
    ),
    keterangan: data.groups.map((g) => reasonToKet(g.reason)).join(", "),
    photoUrl: data.photoUrl || undefined,
  });

  return { message };
}

const restockSchema = z.object({
  itemId: z.string().min(1),
  quantity: z.coerce.number().int().min(1, "Jumlah minimal 1"),
});

/** Self-restock for a personal item (vest) — purely a private counter bump,
 *  no Discord message of any kind. Only makes sense for isPersonal items,
 *  but doesn't hard-block on that — there's just no UI path that calls this
 *  for anything else. */
export async function addPersonalStock(input: unknown) {
  const session = await requireBoaOnly();
  const discordId = (session?.user as any)?.id;
  const data = restockSchema.parse(input);

  await dbConnect();
  const exists = await CraftingItem.exists({ _id: data.itemId });
  if (!exists) throw new Error("Barang tidak ditemukan.");

  await Member.findOneAndUpdate(
    { discordId },
    { $inc: { [`personalStock.${data.itemId}`]: data.quantity } },
  );
  revalidatePath("/loker8");
}
