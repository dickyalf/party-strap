"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { dbConnect } from "@/lib/mongodb";
import { AppSetting } from "@/models/AppSetting";
import { Material } from "@/models/Material";
import { requirePartyStrapAdmin } from "@/lib/party-strap-auth";

/** The global v1/v2 cutover switch for Crafting (bahan) — independent from
 *  Loker 8's own switch, admin/boss_strap only, affects the WHOLE crew at
 *  once. */
export async function setCraftingVersion(version: unknown) {
  await requirePartyStrapAdmin();
  const parsed = z.enum(["v1", "v2"]).parse(version);

  await dbConnect();
  await AppSetting.findOneAndUpdate({ key: "global" }, { craftingVersion: parsed }, { upsert: true });

  revalidatePath("/crafting");
  revalidatePath("/admin");
}

const webhookUrlSchema = z
  .string()
  .trim()
  .refine(
    (v) => v === "" || v.startsWith("https://discord.com/api/webhooks/") || v.startsWith("https://discordapp.com/api/webhooks/"),
    { message: "Harus URL webhook Discord yang valid (https://discord.com/api/webhooks/...)" },
  );

/** The single shared v2 Crafting webhook — admin/boss_strap only, unlike
 *  v1's per-member self-service ones. */
export async function updateCraftingV2Webhook(url: unknown) {
  await requirePartyStrapAdmin();
  const parsed = webhookUrlSchema.parse(url);

  await dbConnect();
  await AppSetting.findOneAndUpdate({ key: "global" }, { craftingV2WebhookUrl: parsed }, { upsert: true });

  revalidatePath("/crafting");
  revalidatePath("/admin");
}

/** Direct override for v2's Material.centralStock — for when a craft got
 *  recorded wrong, or to set the starting stock in the first place (there's
 *  no "deposit materials" action, only crafting consumes them).
 *
 *  Takes plain (id, value) args, not an object, so it can be passed
 *  DIRECTLY as AdminStockTable's onSave prop from a Server Component —
 *  Next.js can only send a real Server Action reference across that
 *  boundary, not an inline arrow function wrapping one. */
export async function correctMaterialCentralStock(materialId: string, centralStock: unknown) {
  await requirePartyStrapAdmin();
  const parsedStock = z.coerce.number().int().min(0, "Stok tidak boleh negatif").parse(centralStock);

  await dbConnect();
  const updated = await Material.findByIdAndUpdate(materialId, { centralStock: parsedStock });
  if (!updated) throw new Error("Bahan tidak ditemukan.");

  revalidatePath("/crafting");
  revalidatePath("/admin");
}
