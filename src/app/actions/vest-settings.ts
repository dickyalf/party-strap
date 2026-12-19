"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { dbConnect } from "@/lib/mongodb";
import { AppSetting } from "@/models/AppSetting";
import { requirePartyStrapAdmin } from "@/lib/party-strap-auth";

const quantitySchema = z.coerce.number().int().min(1, "Jumlah minimal 1");

/** Admin/boss_strap only — how many Vest Biru a "Dibeli" Withdraw always
 *  gives, regardless of what's typed in the form. Vest Biru's price
 *  (reimburse rate) is set from the general Harga Barang table instead
 *  (setItemPrice in loker8-admin.ts) — same field, same table, one place. */
export async function setVestWithdrawQuantity(quantity: unknown) {
  await requirePartyStrapAdmin();
  const parsed = quantitySchema.parse(quantity);

  await dbConnect();
  await AppSetting.findOneAndUpdate({ key: "global" }, { vestWithdrawQuantity: parsed }, { upsert: true });

  revalidatePath("/loker8");
  revalidatePath("/admin");
}
