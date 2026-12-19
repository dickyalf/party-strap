"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { dbConnect } from "@/lib/mongodb";
import { AppSetting } from "@/models/AppSetting";
import { CraftingItem } from "@/models/CraftingItem";
import { requirePartyStrapAdmin } from "@/lib/party-strap-auth";

/** The global v1/v2 cutover switch — admin/boss_strap only, affects the
 *  WHOLE crew at once (see AppSetting.loker8Version for why this isn't
 *  per-user). */
export async function setLoker8Version(version: unknown) {
  await requirePartyStrapAdmin();
  const parsed = z.enum(["v1", "v2"]).parse(version);

  await dbConnect();
  await AppSetting.findOneAndUpdate({ key: "global" }, { loker8Version: parsed }, { upsert: true });

  revalidatePath("/loker8");
  revalidatePath("/admin");
}

const webhookUrlSchema = z
  .string()
  .trim()
  .refine(
    (v) => v === "" || v.startsWith("https://discord.com/api/webhooks/") || v.startsWith("https://discordapp.com/api/webhooks/"),
    { message: "Harus URL webhook Discord yang valid (https://discord.com/api/webhooks/...)" },
  );

/** The single shared v2 Deposit/Withdraw webhook — admin/boss_strap only,
 *  unlike v1's per-member self-service ones. */
export async function updateLoker8V2Webhook(url: unknown) {
  await requirePartyStrapAdmin();
  const parsed = webhookUrlSchema.parse(url);

  await dbConnect();
  await AppSetting.findOneAndUpdate({ key: "global" }, { loker8V2WebhookUrl: parsed }, { upsert: true });

  revalidatePath("/loker8");
  revalidatePath("/admin");
}

/** Direct override for v2's centralStock — for when a Deposit/Withdraw got
 *  recorded wrong and the number needs fixing by hand, not another
 *  transaction on top of the mistake.
 *
 *  Takes plain (id, value) args, not an object, so it can be passed
 *  DIRECTLY as AdminStockTable's onSave prop from a Server Component —
 *  Next.js can only send a real Server Action reference across that
 *  boundary, not an inline arrow function wrapping one. */
export async function correctLoker8CentralStock(itemId: string, centralStock: unknown) {
  await requirePartyStrapAdmin();
  const parsedStock = z.coerce.number().int().min(0, "Stok tidak boleh negatif").parse(centralStock);

  await dbConnect();
  const updated = await CraftingItem.findByIdAndUpdate(itemId, { centralStock: parsedStock });
  if (!updated) throw new Error("Barang tidak ditemukan.");

  revalidatePath("/loker8");
  revalidatePath("/admin");
}

/** Every barang sold at "Dibeli" gets its price set here — including Vest
 *  Biru, whose price doubles as the reimburse rate BOA Only gets paid back.
 *  Same (id, value) shape as correctLoker8CentralStock, for the same
 *  direct-Server-Action-prop reason. */
export async function setItemPrice(itemId: string, price: unknown) {
  await requirePartyStrapAdmin();
  const parsedPrice = z.coerce.number().min(0, "Harga tidak boleh negatif").parse(price);

  await dbConnect();
  const updated = await CraftingItem.findByIdAndUpdate(itemId, { price: parsedPrice });
  if (!updated) throw new Error("Barang tidak ditemukan.");

  revalidatePath("/loker8");
  revalidatePath("/admin");
}

/** The single shared webhook every BOA Only member's 23:59 daily recap
 *  posts to — admin/boss_strap only, same centralized-webhook idea as
 *  updateLoker8V2Webhook. Each seller's recap message still overrides its
 *  own username/avatar, so it reads as personal despite the shared URL. */
export async function updateBoaOnlyRecapWebhook(url: unknown) {
  await requirePartyStrapAdmin();
  const parsed = webhookUrlSchema.parse(url);

  await dbConnect();
  await AppSetting.findOneAndUpdate({ key: "global" }, { boaOnlyRecapWebhookUrl: parsed }, { upsert: true });

  revalidatePath("/loker8");
  revalidatePath("/admin");
}
