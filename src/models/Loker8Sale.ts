import { Schema, model, models, type InferSchemaType } from "mongoose";

// One row per (item, group) sold via a Withdraw with reason "Dibeli" — used
// purely for the sales report page (total jualan per hari). Independent of
// the Discord message itself: this records EVERY priced item sold,
// including personal items (vests), even though vests never show up in the
// Discord webhook — the report is about real money made, not Loker 8's
// shared-stock ledger.
const Loker8SaleSchema = new Schema(
  {
    discordId: { type: String, required: true },
    // Snapshot, not a live join — so the report still reads correctly even
    // if the member's name changes later.
    sellerName: { type: String, required: true, trim: true },
    itemId: { type: Schema.Types.ObjectId, ref: "CraftingItem" },
    itemName: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
    // The group's "Ket" text — "Ega Beli", "PEMAKAIAN PRIBADI", or a custom
    // reason — kept as-is for the report's detail rows.
    buyerLabel: { type: String, required: true, trim: true },
    // Just the bare buyer name ("Ega"), no " Beli" suffix — used by the
    // 23:59 daily recap's plain "30 Vest Biru (Ega)" line format. Empty for
    // non-"dibeli" reasons (pribadi/custom), though those never actually
    // produce a Loker8Sale row in the first place.
    buyerName: { type: String, trim: true },
    isPersonal: { type: Boolean, default: false },
    // Vest Biru only: true when this specific sale was free-to-buyer and
    // owed back to the seller (buyer had the "anak drug" flag at sale
    // time, and it wasn't an Extend). Everything else — non-flagged
    // buyers, and any Extend regardless of flag — is a real paid sale and
    // stays false, so it's excluded from the reimburse recap.
    reimbursed: { type: Boolean, default: false },
    // Snapshot, so a sale made back when this item wasn't yet flagged as a
    // weapon (or vice versa) still reads correctly later. Used to find
    // sales with missing/incomplete `serials` for manual backfill.
    isWeapon: { type: Boolean, default: false },
    // One entry per unit sold, only present for weapon items — each one
    // also gets its own WeaponRegistry row. May be shorter than `quantity`
    // (or absent) for weapon sales recorded before serials were tracked —
    // fill the rest in via the "SN Belum Lengkap" backfill list.
    serials: { type: [String], default: undefined },
  },
  { timestamps: true },
);

export type Loker8SaleDoc = InferSchemaType<typeof Loker8SaleSchema>;

export const Loker8Sale = models.Loker8Sale || model("Loker8Sale", Loker8SaleSchema);
