"use server";

import { z } from "zod";
import { getServerSession } from "next-auth";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/lib/auth";
import { dbConnect } from "@/lib/mongodb";
import { CraftingItem } from "@/models/CraftingItem";
import { Material } from "@/models/Material";
import { Member } from "@/models/Member";
import { AppSetting } from "@/models/AppSetting";
import { PartyStrapActivity } from "@/models/PartyStrapActivity";
import { formatJakartaDateTime } from "@/lib/jakarta-time";
import { postToDiscordWebhook } from "@/lib/discord-webhook";
import { withSubmissionGuard } from "@/lib/submission-guard";
import { catching } from "@/lib/action-result";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";

/** Deliberately duplicated from src/app/actions/crafting.ts rather than
 *  shared — v1 must keep working completely untouched while v2 exists
 *  alongside it. */
async function requireBoaOnly() {
  const session = await getServerSession(authOptions);
  const user = session?.user as any;
  if (!user?.id || (!user?.isBoaOnly && !isPartyStrapAdmin(user?.role))) throw new Error("Unauthorized");
  return session;
}

const recordCraftSchema = z.object({
  itemId: z.string().min(1),
  craftCount: z.coerce.number().int().min(1),
  keterangan: z.string().trim().optional(),
  photoUrl: z.string().trim().optional(),
});

/** Crafting v2 — same "Withdraw (WD) ... Ket : Crafting X x N" message as
 *  v1, but bahan stock is the real, centralized Material.centralStock
 *  instead of something re-typed by hand every time: no "stok kamu" /
 *  sebelum-sesudah input at all, the "(remaining)" figure is computed from
 *  the actual persisted value and applied atomically, and it goes to the
 *  ONE shared craftingV2WebhookUrl instead of the caller's own webhook. */
export async function recordV2CraftAndNotify(input: unknown) {
  return withSubmissionGuard(input, () => recordV2CraftAndNotifyInner(input));
}

async function recordV2CraftAndNotifyInner(input: unknown) {
  const session = await requireBoaOnly();
  const discordId = (session?.user as any)?.id;
  const data = recordCraftSchema.parse(input);

  await dbConnect();
  const [item, setting, member] = await Promise.all([
    CraftingItem.findById(data.itemId).lean<{
      name: string;
      ingredients: { material: string; quantity: number }[];
    } | null>(),
    AppSetting.findOne({ key: "global" }).lean<{ craftingV2WebhookUrl?: string } | null>(),
    Member.findOne({ discordId }).lean<{ name?: string } | null>(),
  ]);
  if (!item) throw new Error("Resep tidak ditemukan.");
  if (!setting?.craftingV2WebhookUrl) {
    throw new Error("Webhook Crafting v2 belum di-set admin. Minta admin isi dulu di halaman Pengaturan Admin.");
  }

  const materialNames = item.ingredients.map((ing) => ing.material);
  const materials = await Material.find({ name: { $in: materialNames } }).lean<
    { name: string; centralStock?: number }[]
  >();
  const stockByName = new Map(materials.map((m) => [m.name, m.centralStock ?? 0]));

  const rows = item.ingredients.map((ing) => {
    const consumed = ing.quantity * data.craftCount;
    const stock = stockByName.get(ing.material) ?? 0;
    const remaining = stock - consumed;
    return { material: ing.material, consumed, remaining };
  });

  const nameWidth = Math.max(...rows.map((r) => r.material.length));
  const consumedWidth = Math.max(...rows.map((r) => String(r.consumed).length));
  const remainingWidth = Math.max(...rows.map((r) => String(r.remaining).length));
  const lines = rows.map(
    (r) =>
      `${r.material.padEnd(nameWidth)} : -${String(r.consumed).padStart(consumedWidth)} (${String(
        r.remaining,
      ).padStart(remainingWidth)})`,
  );

  // Oleh (actor) is spelled out here — unlike v1's per-member webhooks,
  // this ONE centralized channel gets every BOA Only member's Craft, so
  // the message needs to say who did it. Kept OUTSIDE the ``` block (as
  // Discord's "## " h2-style heading) so it's both easy to read at a
  // glance and actually matchable by Discord search (search doesn't
  // reliably index text inside code blocks).
  const actorName = member?.name ?? "Unknown";
  const ketSummary = `Crafting ${item.name} x${data.craftCount}${data.keterangan ? ` - ${data.keterangan}` : ""}`;
  const message = [
    `## Oleh : ${actorName}`,
    "```d",
    `Withdraw (WD) ${formatJakartaDateTime(new Date())}`,
    ...lines,
    "",
    `Ket : ${ketSummary}`,
    "```",
  ].join("\n");

  // username override: stops Discord from visually merging this post into
  // the previous one when a different person posted last (see
  // postToDiscordWebhook's doc comment).
  await postToDiscordWebhook(setting.craftingV2WebhookUrl, message, actorName);

  await Promise.all(
    rows.map((r) => Material.updateOne({ name: r.material }, { $inc: { centralStock: -r.consumed } })),
  );

  await PartyStrapActivity.create({
    discordId,
    actorName: member?.name ?? "Unknown",
    feature: "crafting",
    action: "craft",
    version: "v2",
    message,
    items: rows.map((r) => ({ name: r.material, quantity: r.consumed, before: r.remaining + r.consumed, after: r.remaining })),
    keterangan: ketSummary,
    photoUrl: data.photoUrl || undefined,
  });

  return { message };
}

const materialDepositSchema = z.object({
  keterangan: z.string().trim().min(1, "Keterangan wajib diisi"),
  items: z
    .array(
      z.object({
        materialId: z.string().min(1),
        quantity: z.coerce.number().int().min(1, "Jumlah minimal 1"),
      }),
    )
    .min(1, "Minimal 1 bahan di cart"),
  photoUrl: z.string().trim().optional(),
});

/** Deposit for raw materials (hasil tambang) — the counterpart to Loker 8's
 *  own Deposit, but for bahan instead of barang jadi. Any BOA Only member
 *  can use this (not just admin/boss_strap) — previously the ONLY way to
 *  add material stock was the admin-only manual correction table in
 *  Pengaturan Admin, meant for fixing mistakes, not logging real deposits.
 *  Same centralized webhook + "Oleh" line as Craft. */
export async function recordV2MaterialDepositAndNotify(input: unknown) {
  return withSubmissionGuard(input, () => recordV2MaterialDepositAndNotifyInner(input));
}

async function recordV2MaterialDepositAndNotifyInner(input: unknown) {
  const session = await requireBoaOnly();
  const discordId = (session?.user as any)?.id;
  const data = materialDepositSchema.parse(input);

  await dbConnect();
  const [setting, member, materials] = await Promise.all([
    AppSetting.findOne({ key: "global" }).lean<{ craftingV2WebhookUrl?: string } | null>(),
    Member.findOne({ discordId }).lean<{ name?: string } | null>(),
    Material.find({ _id: { $in: data.items.map((i) => i.materialId) } }).lean<
      { _id: unknown; name: string; centralStock?: number }[]
    >(),
  ]);
  if (!setting?.craftingV2WebhookUrl) {
    throw new Error("Webhook Crafting v2 belum di-set admin. Minta admin isi dulu di halaman Pengaturan Admin.");
  }
  const materialById = new Map(materials.map((m) => [String(m._id), m]));
  if (data.items.some((i) => !materialById.has(i.materialId))) {
    throw new Error("Ada bahan di cart yang tidak ditemukan.");
  }

  const rows = data.items.map((i) => {
    const material = materialById.get(i.materialId)!;
    const newStock = (material.centralStock ?? 0) + i.quantity;
    return { name: material.name, quantity: i.quantity, newStock };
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

  await postToDiscordWebhook(setting.craftingV2WebhookUrl, message, actorName);

  await Promise.all(
    data.items.map((i) => Material.updateOne({ _id: i.materialId }, { $inc: { centralStock: i.quantity } })),
  );

  await PartyStrapActivity.create({
    discordId,
    actorName: member?.name ?? "Unknown",
    feature: "crafting",
    action: "deposit",
    version: "v2",
    message,
    items: rows.map((r) => ({ name: r.name, quantity: r.quantity, before: r.newStock - r.quantity, after: r.newStock })),
    keterangan: data.keterangan,
    photoUrl: data.photoUrl || undefined,
  });

  revalidatePath("/crafting");
  return { message };
}

const materialWithdrawSchema = z.object({
  keterangan: z.string().trim().min(1, "Keterangan wajib diisi"),
  items: z
    .array(
      z.object({
        materialId: z.string().min(1),
        quantity: z.coerce.number().int().min(1, "Jumlah minimal 1"),
      }),
    )
    .min(1, "Minimal 1 bahan di cart"),
  photoUrl: z.string().trim().optional(),
});

/** Withdraw for raw materials one at a time — NOT for crafting (that's
 *  recordV2CraftAndNotify, which consumes bahan via a recipe). This is for
 *  taking bahan out directly (rusak, dipakai di luar crafting, dll), the
 *  mirror of recordV2MaterialDepositAndNotify. Same centralized webhook +
 *  "Oleh" line, Keterangan required same as Deposit. Stock can go negative
 *  same as everywhere else in this app — no hard floor at zero. */
export async function recordV2MaterialWithdrawAndNotify(input: unknown) {
  return withSubmissionGuard(input, () => recordV2MaterialWithdrawAndNotifyInner(input));
}

async function recordV2MaterialWithdrawAndNotifyInner(input: unknown) {
  const session = await requireBoaOnly();
  const discordId = (session?.user as any)?.id;
  const data = materialWithdrawSchema.parse(input);

  await dbConnect();
  const [setting, member, materials] = await Promise.all([
    AppSetting.findOne({ key: "global" }).lean<{ craftingV2WebhookUrl?: string } | null>(),
    Member.findOne({ discordId }).lean<{ name?: string } | null>(),
    Material.find({ _id: { $in: data.items.map((i) => i.materialId) } }).lean<
      { _id: unknown; name: string; centralStock?: number }[]
    >(),
  ]);
  if (!setting?.craftingV2WebhookUrl) {
    throw new Error("Webhook Crafting v2 belum di-set admin. Minta admin isi dulu di halaman Pengaturan Admin.");
  }
  const materialById = new Map(materials.map((m) => [String(m._id), m]));
  if (data.items.some((i) => !materialById.has(i.materialId))) {
    throw new Error("Ada bahan di cart yang tidak ditemukan.");
  }

  const rows = data.items.map((i) => {
    const material = materialById.get(i.materialId)!;
    const newStock = (material.centralStock ?? 0) - i.quantity;
    return { name: material.name, quantity: i.quantity, newStock };
  });

  const nameWidth = Math.max(...rows.map((r) => r.name.length));
  const quantityWidth = Math.max(...rows.map((r) => String(r.quantity).length));
  const stockWidth = Math.max(...rows.map((r) => String(r.newStock).length));
  const lines = rows.map(
    (r) =>
      `${r.name.padEnd(nameWidth)} : -${String(r.quantity).padStart(quantityWidth)} (${String(
        r.newStock,
      ).padStart(stockWidth)})`,
  );

  const actorName = member?.name ?? "Unknown";
  const message = [
    `## Oleh : ${actorName}`,
    "```d",
    `Withdraw (WD) ${formatJakartaDateTime(new Date())}`,
    ...lines,
    "",
    `KET: ${data.keterangan}`,
    "```",
  ].join("\n");

  await postToDiscordWebhook(setting.craftingV2WebhookUrl, message, actorName);

  await Promise.all(
    data.items.map((i) => Material.updateOne({ _id: i.materialId }, { $inc: { centralStock: -i.quantity } })),
  );

  await PartyStrapActivity.create({
    discordId,
    actorName: member?.name ?? "Unknown",
    feature: "crafting",
    action: "withdraw",
    version: "v2",
    message,
    items: rows.map((r) => ({ name: r.name, quantity: r.quantity, before: r.newStock + r.quantity, after: r.newStock })),
    keterangan: data.keterangan,
    photoUrl: data.photoUrl || undefined,
  });

  revalidatePath("/crafting");
  return { message };
}

/** Same as recordV2CraftAndNotify, but a failure is RETURNED (not thrown) so its message
 *  survives a production build — see lib/action-result.ts. Used by the v2 UI. */
export async function recordV2CraftResult(input: unknown) {
  return catching(() => recordV2CraftAndNotify(input));
}

/** Same as recordV2MaterialDepositAndNotify, but a failure is RETURNED (not thrown) so its message
 *  survives a production build — see lib/action-result.ts. Used by the v2 UI. */
export async function recordV2MaterialDepositResult(input: unknown) {
  return catching(() => recordV2MaterialDepositAndNotify(input));
}

/** Same as recordV2MaterialWithdrawAndNotify, but a failure is RETURNED (not thrown) so its message
 *  survives a production build — see lib/action-result.ts. Used by the v2 UI. */
export async function recordV2MaterialWithdrawResult(input: unknown) {
  return catching(() => recordV2MaterialWithdrawAndNotify(input));
}
