"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { dbConnect } from "@/lib/mongodb";
import { CraftingItem } from "@/models/CraftingItem";
import { Member } from "@/models/Member";
import { AppSetting } from "@/models/AppSetting";
import { Loker8Sale } from "@/models/Loker8Sale";
import { WeaponRegistry } from "@/models/WeaponRegistry";
import { VestDistribution } from "@/models/VestDistribution";
import { PartyStrapActivity } from "@/models/PartyStrapActivity";
import { formatJakartaDateTime, vestWeekKey, vestWeekLabel } from "@/lib/jakarta-time";
import { postToDiscordWebhook } from "@/lib/discord-webhook";
import { withSubmissionGuard } from "@/lib/submission-guard";
import { catching } from "@/lib/action-result";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import {
  FREE_VEST_NAME,
  shouldForceVestQuantity,
  isVestRowSubjectToWeeklyLimit,
  isVestSaleReimbursed,
} from "@/lib/vest-rules";

/** Deliberately duplicated from src/app/actions/crafting.ts rather than
 *  shared — v1 must keep working completely untouched while v2 exists
 *  alongside it (the crew isn't sure yet when they'll fully cut over), so
 *  v2 gets its own self-contained copy of the small pieces it needs
 *  instead of risking a shared-core refactor breaking v1. */
async function requireBoaOnly() {
  const session = await getServerSession(authOptions);
  const user = session?.user as any;
  if (!user?.id || (!user?.isBoaOnly && !isPartyStrapAdmin(user?.role))) throw new Error("Unauthorized");
  return session;
}

function toTitleCase(value: string) {
  return value
    .split(" ")
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : word))
    .join(" ");
}

type V2Item = { _id: unknown; name: string; price?: number; isWeapon?: boolean; isPersonal?: boolean; centralStock?: number };

const isVestBiru = (item: { name: string }) => item.name === FREE_VEST_NAME;

/** Vest Biru is the one "personal" item allowed through even in v2 — it
 *  never had real stock to begin with (see recordV2WithdrawAndNotify), so
 *  it doesn't need the centralStock system v2 exists for. Every other
 *  personal item (Vest Merah/Kuning) stays v1-only until they get their
 *  own v2 treatment. */
async function loadV2Items(itemIds: string[]) {
  await dbConnect();
  const items = await CraftingItem.find({ _id: { $in: itemIds } }).lean<V2Item[]>();
  const itemById = new Map(items.map((it) => [String(it._id), it]));
  if (itemIds.some((id) => !itemById.has(id))) {
    throw new Error("Ada barang di cart yang tidak ditemukan.");
  }
  if (itemIds.some((id) => itemById.get(id)!.isPersonal && !isVestBiru(itemById.get(id)!))) {
    throw new Error("Barang pribadi (vest selain Vest Biru) belum didukung di Loker 8 v2.");
  }
  return itemById;
}

async function getV2WebhookUrl() {
  await dbConnect();
  const setting = await AppSetting.findOne({ key: "global" }).lean<{ loker8V2WebhookUrl?: string } | null>();
  if (!setting?.loker8V2WebhookUrl) {
    throw new Error("Webhook Loker 8 v2 belum di-set admin. Minta admin isi dulu di panel v2.");
  }
  return setting.loker8V2WebhookUrl;
}

const depositSchema = z.object({
  keterangan: z.string().trim().min(1, "Keterangan wajib diisi"),
  items: z
    .array(
      z.object({
        itemId: z.string().min(1),
        quantity: z.coerce.number().int().min(1, "Jumlah minimal 1"),
      }),
    )
    .min(1, "Minimal 1 barang di cart"),
  photoUrl: z.string().trim().optional(),
});

/** Loker 8 v2 deposit — same cart idea as v1, but stock is the real,
 *  centralized CraftingItem.centralStock instead of something re-typed by
 *  hand every time: no "stok kamu" input, the "(remaining)" figure is
 *  computed from the actual persisted value and applied atomically. */
export async function recordV2DepositAndNotify(input: unknown) {
  return withSubmissionGuard(input, () => recordV2DepositAndNotifyInner(input));
}

async function recordV2DepositAndNotifyInner(input: unknown) {
  const session = await requireBoaOnly();
  const discordId = (session?.user as any)?.id;
  const data = depositSchema.parse(input);

  const itemById = await loadV2Items(data.items.map((i) => i.itemId));
  const webhookUrl = await getV2WebhookUrl();
  await dbConnect();
  const member = await Member.findOne({ discordId }).lean<{ name?: string } | null>();

  const rows = data.items.map((i) => {
    const item = itemById.get(i.itemId)!;
    const newStock = (item.centralStock ?? 0) + i.quantity;
    return { name: item.name, quantity: i.quantity, newStock };
  });

  const nameWidth = Math.max(...rows.map((r) => r.name.length));
  const quantityWidth = Math.max(...rows.map((r) => String(r.quantity).length));
  const stockWidth = Math.max(...rows.map((r) => String(r.newStock).length));
  const lines = rows.map(
    (r) =>
      `${r.name.padEnd(nameWidth)} : +${String(r.quantity).padStart(quantityWidth)} (${String(
        r.newStock,
      ).padStart(stockWidth)})`,
  );

  // Oleh (actor) is spelled out here — unlike v1's per-member webhooks,
  // this ONE centralized channel gets every BOA Only member's Deposit, so
  // the message needs to say who did it. Kept OUTSIDE the ``` block (as
  // Discord's "## " h2-style heading) so it's both easy to read at a
  // glance and actually matchable by Discord search (search doesn't
  // reliably index text inside code blocks).
  const actorName = member?.name ?? "Unknown";
  const message = [
    `## Oleh : ${actorName}`,
    "```d",
    `Deposit (DP) ${formatJakartaDateTime(new Date())}`,
    "",
    ...lines,
    "",
    `KET: ${data.keterangan}`,
    "```",
  ].join("\n");

  // username override: stops Discord from visually merging this post into
  // the previous one when a different person posted last.
  await postToDiscordWebhook(webhookUrl, message, actorName);

  await Promise.all(
    data.items.map((i) => CraftingItem.updateOne({ _id: i.itemId }, { $inc: { centralStock: i.quantity } })),
  );

  await PartyStrapActivity.create({
    discordId,
    actorName: member?.name ?? "Unknown",
    feature: "loker8",
    action: "deposit",
    version: "v2",
    message,
    items: rows.map((r) => ({ name: r.name, quantity: r.quantity, before: r.newStock - r.quantity, after: r.newStock })),
    keterangan: data.keterangan,
    photoUrl: data.photoUrl || undefined,
  });

  revalidatePath("/loker8");
  return { message };
}

const reasonSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("pribadi") }),
  z.object({ type: z.literal("dibeli"), name: z.string().trim().min(1, "Nama wajib diisi") }),
  z.object({ type: z.literal("custom"), text: z.string().trim().min(1, "Alasan wajib diisi") }),
]);

function reasonToKet(reason: z.infer<typeof reasonSchema>) {
  switch (reason.type) {
    case "pribadi":
      return "PEMAKAIAN PRIBADI";
    case "dibeli":
      return `${toTitleCase(reason.name)} Beli`;
    case "custom":
      return reason.text;
  }
}

const withdrawSchema = z.object({
  // Optional proof photo — only ever sent by the non-sale Withdraw form
  // (Pemakaian Pribadi/Custom); Jualan never passes this.
  photoUrl: z.string().trim().optional(),
  groups: z
    .array(
      z.object({
        reason: reasonSchema,
        items: z
          .array(
            z.object({
              itemId: z.string().min(1),
              quantity: z.coerce.number().int().min(1, "Jumlah minimal 1"),
              serials: z.array(z.string().trim().min(1)).optional(),
              // Vest Biru only: "Extend" past this week's already-used free
              // slot — same rule as v1 (see crafting.ts).
              isVestExtend: z.boolean().optional(),
            }),
          )
          .min(1, "Minimal 1 barang per grup"),
      }),
    )
    .min(1, "Minimal 1 grup"),
});

/** Loker 8 v2 withdraw — same reason-group idea as v1 (Dibeli/Pribadi/
 *  Custom, buyer name, weapon serials, price shown on "Dibeli") but stock
 *  is read from and written straight to CraftingItem.centralStock instead
 *  of a manually-typed figure. Multiple groups touching the SAME item in
 *  one submission cascade correctly against each other (each group's
 *  starting point is the running total after the groups before it), then
 *  the final total per item is applied as one atomic $inc. */
export async function recordV2WithdrawAndNotify(input: unknown) {
  return withSubmissionGuard(input, () => recordV2WithdrawAndNotifyInner(input));
}

async function recordV2WithdrawAndNotifyInner(input: unknown) {
  const session = await requireBoaOnly();
  const discordId = (session?.user as any)?.id;
  const data = withdrawSchema.parse(input);

  const allIds = data.groups.flatMap((g) => g.items.map((i) => i.itemId));
  const itemById = await loadV2Items(allIds);
  const webhookUrl = await getV2WebhookUrl();

  await dbConnect();
  const member = await Member.findOne({ discordId }).lean<{ name: string } | null>();

  const isDibeli = (group: (typeof data.groups)[number]) => group.reason.type === "dibeli";
  // A "normal" vest row is the once-a-week free/reimbursed slot; an Extend
  // row is a plain paid sale at whatever quantity was typed in (see
  // src/lib/vest-rules.ts, shared with v1's crafting.ts).
  const isNormalVestRow = (i: (typeof data.groups)[number]["items"][number]) =>
    isVestBiru(itemById.get(i.itemId)!) && isVestRowSubjectToWeeklyLimit(i.isVestExtend);

  // Whether a given buyer name is "anak drug" — only they get Vest Biru
  // free + reimbursed to the seller (and forced to the fixed quantity);
  // everyone else pays full price, isn't reimbursed, and can have the
  // seller type whatever quantity was actually agreed on. Extend is always
  // paid at a freely-typed quantity regardless of this flag. Looked up
  // early since the forced-quantity loop right below needs it per buyer.
  const drugFlagDocs = await Member.find({}, "name isDrugMember").lean<{ name: string; isDrugMember?: boolean }[]>();
  const isDrugMemberByName = new Map(drugFlagDocs.map((m) => [m.name.trim().toLowerCase(), !!m.isDrugMember]));

  // Vest Biru sold via "Dibeli" (not an Extend) to an "anak drug" buyer is
  // a fixed giveaway, not a stock withdrawal — same rule as v1 (see
  // crafting.ts): force the configured amount, and enforce one buyer per
  // week via VestDistribution instead of touching any stock number. Sold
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

  // Any weapon leaving needs one serial per unit, regardless of reason.
  for (const group of data.groups) {
    for (const i of group.items) {
      const item = itemById.get(i.itemId)!;
      if (item.isWeapon && (i.serials?.length ?? 0) !== i.quantity) {
        throw new Error(`Serial number ${item.name} belum lengkap (butuh ${i.quantity}).`);
      }
    }
  }

  // One buyer, one Vest Biru, per week — same check as v1. Extend rows are
  // exempt.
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

  // One row per Vest Biru group sold — same ledger v1 writes to. Extend
  // rows never touch this ledger (they don't use up a weekly slot).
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

  // Running cumulative delta per item across every group in this
  // submission, so group 2's "before" reflects group 1's withdrawal too.
  // Vest Biru never touches centralStock at all (see above), so it's
  // never added here.
  const stockDeltas = new Map<string, number>();
  function predictedStock(itemId: string) {
    const base = itemById.get(itemId)!.centralStock ?? 0;
    return base + (stockDeltas.get(itemId) ?? 0);
  }

  const dibeliGroups = data.groups.filter(isDibeli);

  // Sales-report rows — every priced item across every "Dibeli" group,
  // INCLUDING Vest Biru (isPersonal true, same as v1) so it feeds the
  // reimbursement recap; Discord's own message still skips it below.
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
        reimbursed: isVestBiru(item) && isVestSaleReimbursed(i.isVestExtend, buyerIsDrugMember),
        serials: item.isWeapon && i.serials?.length ? i.serials : undefined,
      }));
  });

  function registryOwnerName(group: (typeof data.groups)[number]) {
    if (group.reason.type === "dibeli") return toTitleCase(group.reason.name);
    if (group.reason.type === "pribadi") return member?.name ?? "Unknown";
    return group.reason.text;
  }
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

  // Captured alongside groupBlocks below (same before/remaining already
  // being computed per row, respecting the cascading stockDeltas across
  // groups) — fed into PartyStrapActivity's structured items instead of
  // recomputing afterward.
  const activityItems: { name: string; quantity: number; before: number; after: number }[] = [];
  // Same rows again but kept per reason-group (who took what), incl. the
  // Vest Biru rows that never reach stock or the Discord message.
  const activityGroups: {
    label: string;
    items: {
      name: string;
      quantity: number;
      before?: number;
      after?: number;
      serials?: string[];
      price?: number;
      personal?: boolean;
    }[];
  }[] = [];

  // Vest Biru never shows up in the Discord message or counts toward
  // centralStock — same as v1, it has its own paper trail (Vest Terjual /
  // reimburse recap) instead.
  const groupBlocks = data.groups
    .map((group) => {
      const rows = group.items
        .filter((i) => !isVestBiru(itemById.get(i.itemId)!))
        .map((i) => {
          const item = itemById.get(i.itemId)!;
          const before = predictedStock(i.itemId);
          const remaining = before - i.quantity;
          stockDeltas.set(i.itemId, (stockDeltas.get(i.itemId) ?? 0) - i.quantity);
          activityItems.push({ name: item.name, quantity: i.quantity, before, after: remaining });
          return { item, quantity: i.quantity, remaining, serials: i.serials ?? [] };
        });
      activityGroups.push({
        label: reasonToKet(group.reason),
        items: [
          ...rows.map((r) => ({
            name: r.item.name,
            quantity: r.quantity,
            before: r.remaining + r.quantity,
            after: r.remaining,
            serials: r.item.isWeapon && r.serials.length > 0 ? r.serials : undefined,
            price: r.item.price ?? undefined,
          })),
          ...group.items
            .filter((i) => isVestBiru(itemById.get(i.itemId)!))
            .map((i) => ({ name: itemById.get(i.itemId)!.name, quantity: i.quantity, personal: true })),
        ],
      });
      if (rows.length === 0) return null;

      const nameWidth = Math.max(...rows.map((r) => r.item.name.length));
      const quantityWidth = Math.max(...rows.map((r) => String(r.quantity).length));
      const remainingWidth = Math.max(...rows.map((r) => String(r.remaining).length));

      // SN shows for every reason, "dibeli" (Jualan) included, so this
      // Withdraw webhook message reads the same no matter which flow
      // produced it. (The daily recap webhook is a separate, unrelated
      // flow — see loker8-recap.ts — and never had SN in it to begin with.)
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

  // Oleh (actor) is spelled out here — unlike v1's per-member webhooks,
  // this ONE centralized channel gets every BOA Only member's Withdraw, so
  // the message needs to say who did it. Kept OUTSIDE the ``` block (as
  // Discord's "## " h2-style heading) so it's both easy to read at a
  // glance and actually matchable by Discord search (search doesn't
  // reliably index text inside code blocks).
  let message: string | null = null;
  if (groupBlocks.length > 0) {
    const actorName = member?.name ?? "Unknown";
    message = [
      `## Oleh : ${actorName}`,
      "```d",
      `Withdraw (WD) ${formatJakartaDateTime(new Date())}`,
      "",
      groupBlocks.join("\n-----------\n"),
      "```",
    ].join("\n");
    // username override: stops Discord from visually merging this post
    // into the previous one when a different person posted last.
    await postToDiscordWebhook(webhookUrl, message, actorName);
  }

  await Promise.all(
    Array.from(stockDeltas.entries()).map(([itemId, delta]) =>
      CraftingItem.updateOne({ _id: itemId }, { $inc: { centralStock: delta } }),
    ),
  );

  if (saleRecords.length > 0) {
    await Loker8Sale.insertMany(saleRecords);
  }
  if (weaponRegistryRecords.length > 0) {
    await WeaponRegistry.insertMany(weaponRegistryRecords);
  }
  if (vestDistributionRecords.length > 0) {
    try {
      await VestDistribution.insertMany(vestDistributionRecords);
    } catch (err: any) {
      if (err?.code !== 11000) throw err; // unique-index race, ignore
    }
  }

  // Logged regardless of whether a Discord message actually went out (an
  // all-Vest-Biru withdraw produces none) — the action itself still
  // happened and belongs in the history either way.
  await PartyStrapActivity.create({
    discordId,
    actorName: member?.name ?? "Unknown",
    feature: "loker8",
    action: "withdraw",
    version: "v2",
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
    items: activityItems,
    groups: activityGroups,
    keterangan: data.groups.map((g) => reasonToKet(g.reason)).join(", "),
    photoUrl: data.photoUrl || undefined,
  });

  revalidatePath("/loker8");
  return { message };
}

/** Same as recordV2DepositAndNotify, but a failure is RETURNED (not thrown) so its message
 *  survives a production build — see lib/action-result.ts. Used by the v2 UI. */
export async function recordV2DepositResult(input: unknown) {
  return catching(() => recordV2DepositAndNotify(input));
}

/** Same as recordV2WithdrawAndNotify, but a failure is RETURNED (not thrown) so its message
 *  survives a production build — see lib/action-result.ts. Used by the v2 UI. */
export async function recordV2WithdrawResult(input: unknown) {
  return catching(() => recordV2WithdrawAndNotify(input));
}
