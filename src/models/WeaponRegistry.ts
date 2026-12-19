import { Schema, model, models, type InferSchemaType } from "mongoose";

// One row per PHYSICAL weapon unit (not per transaction) — itemName +
// serialNumber + who owns it. Populated two ways:
//   - "withdraw": automatically, one row per serial, when a weapon is sold
//     via Loker 8 Withdraw with reason "Dibeli" (see recordWithdrawAndNotify).
//   - "manual": entered by hand on the Registry Senjata page, for
//     backfilling ownership history that used to live in a spreadsheet.
// No unique index on serialNumber — real entry mistakes happen and
// shouldn't hard-block saving, just a plain index for fast search.
const WeaponRegistrySchema = new Schema(
  {
    itemName: { type: String, required: true, trim: true },
    serialNumber: { type: String, required: true, trim: true },
    ownerName: { type: String, required: true, trim: true },
    source: { type: String, enum: ["withdraw", "manual"], required: true },
    // Who recorded this row (discordId) — the seller for "withdraw" rows,
    // whoever filled the manual form otherwise.
    registeredBy: { type: String, trim: true },
  },
  { timestamps: true },
);

WeaponRegistrySchema.index({ serialNumber: 1 });
WeaponRegistrySchema.index({ ownerName: 1 });

export type WeaponRegistryDoc = InferSchemaType<typeof WeaponRegistrySchema>;

export const WeaponRegistry = models.WeaponRegistry || model("WeaponRegistry", WeaponRegistrySchema);
