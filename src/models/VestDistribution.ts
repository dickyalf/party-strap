import { Schema, model, models, type InferSchemaType } from "mongoose";

// One row per Vest Biru sold via Withdraw (reason "Dibeli") — the
// {buyerName, weekKey} pair is how "this buyer already got a vest this
// week" gets checked, so it's a one-per-buyer-per-week ledger, keyed by
// the RECIPIENT, not the BOA Only member who processed the withdraw.
const VestDistributionSchema = new Schema(
  {
    buyerName: { type: String, required: true, trim: true },
    weekKey: { type: String, required: true },
    discordId: { type: String, required: true }, // the BOA Only seller
    sellerName: { type: String, required: true, trim: true },
    itemId: { type: Schema.Types.ObjectId, ref: "CraftingItem" },
    itemName: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
  },
  { timestamps: true },
);

VestDistributionSchema.index({ buyerName: 1, weekKey: 1 }, { unique: true });

export type VestDistributionDoc = InferSchemaType<typeof VestDistributionSchema>;

export const VestDistribution = models.VestDistribution || model("VestDistribution", VestDistributionSchema);
