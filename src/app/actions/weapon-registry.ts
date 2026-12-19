"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { dbConnect } from "@/lib/mongodb";
import { CraftingItem } from "@/models/CraftingItem";
import { WeaponRegistry } from "@/models/WeaponRegistry";
import { Loker8Sale } from "@/models/Loker8Sale";
import { getWeaponRegistry, searchWeaponRegistry } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";

/** Same gate as the rest of Loker 8 — BOA Only (or admin/boss_strap).
 *  Manual entries are for backfilling weapon/serial/owner history that
 *  used to live in a spreadsheet, not a per-user self-service thing, but
 *  there's no reason to restrict it any tighter than the page itself
 *  already is. */
async function requireBoaOnly() {
  const session = await getServerSession(authOptions);
  const user = session?.user as any;
  if (!user?.id || (!user?.isBoaOnly && !isPartyStrapAdmin(user?.role))) throw new Error("Unauthorized");
  return session;
}

const manualEntrySchema = z.object({
  itemId: z.string().min(1),
  serialNumber: z.string().trim().min(1, "Serial number wajib diisi"),
  ownerName: z.string().trim().min(1, "Nama pemilik wajib diisi"),
});

/** Manual backfill — one entry at a time, for catching up the historical
 *  Excel data (weapon + serial + owner) that predates this app tracking
 *  anything. Automatic entries from an actual Withdraw ("dibeli") get
 *  source: "withdraw" instead, written by recordWithdrawAndNotify. */
export async function addWeaponRegistryEntry(input: unknown) {
  const session = await requireBoaOnly();
  const discordId = (session?.user as any)?.id;
  const data = manualEntrySchema.parse(input);

  await dbConnect();
  const item = await CraftingItem.findById(data.itemId).lean<{ name: string; isWeapon?: boolean } | null>();
  if (!item) throw new Error("Barang tidak ditemukan.");
  if (!item.isWeapon) throw new Error("Barang ini bukan senjata.");

  await WeaponRegistry.create({
    itemName: item.name,
    serialNumber: data.serialNumber,
    ownerName: data.ownerName,
    source: "manual",
    registeredBy: discordId,
  });

  revalidatePath("/loker8");
}

export async function deleteWeaponRegistryEntry(id: string) {
  await requireBoaOnly();
  await dbConnect();
  await WeaponRegistry.findByIdAndDelete(id);
  revalidatePath("/loker8");
}

/** Personal by default — a BOA Only member always sees only entries THEY
 *  registered, no matter what `registeredById` is passed. Only
 *  admin/boss_strap can actually request someone else's (or everyone's, by
 *  passing nothing). */
export async function fetchWeaponRegistry(registeredById?: string) {
  const session = await requireBoaOnly();
  const user = session?.user as any;
  const canManage = isPartyStrapAdmin(user.role);
  const scopedId = canManage ? registeredById : user.id;
  return getWeaponRegistry(scopedId);
}

/** Unrestricted — any BOA Only member can search the FULL registry (not
 *  just their own entries), since finding who owns a given serial is the
 *  whole point of a search tool. */
export async function searchWeaponRegistryAction(query: string) {
  await requireBoaOnly();
  return searchWeaponRegistry(query);
}

const fillSerialsSchema = z.object({
  saleId: z.string().min(1),
  serials: z.array(z.string().trim().min(1)).min(1),
});

/** Backfills serials on a PAST "dibeli" sale that went through before SN
 *  tracking existed (or was somehow left incomplete) — appends to whatever
 *  serials are already on it, and creates a matching WeaponRegistry row for
 *  each newly-added one, credited to that sale's buyer. */
export async function fillLoker8SaleSerials(input: unknown) {
  const session = await requireBoaOnly();
  const discordId = (session?.user as any)?.id;
  const data = fillSerialsSchema.parse(input);

  await dbConnect();
  const sale = await Loker8Sale.findById(data.saleId).lean<{
    itemName: string;
    quantity: number;
    serials?: string[];
    buyerName?: string;
    buyerLabel: string;
    isWeapon?: boolean;
  } | null>();
  if (!sale) throw new Error("Data penjualan tidak ditemukan.");
  if (!sale.isWeapon) throw new Error("Barang ini bukan senjata.");

  const existing = sale.serials ?? [];
  const combined = [...existing, ...data.serials];
  if (combined.length > sale.quantity) {
    throw new Error(`Total serial number (${combined.length}) melebihi jumlah barang (${sale.quantity}).`);
  }

  await Loker8Sale.updateOne({ _id: data.saleId }, { $set: { serials: combined } });

  await WeaponRegistry.insertMany(
    data.serials.map((serialNumber) => ({
      itemName: sale.itemName,
      serialNumber,
      ownerName: sale.buyerName || sale.buyerLabel,
      source: "manual" as const,
      registeredBy: discordId,
    })),
  );

  revalidatePath("/loker8");
}
