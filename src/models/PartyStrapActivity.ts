import { Schema, model, models, type InferSchemaType } from "mongoose";

// One row per Deposit/Withdraw/Craft action, Crafting and Loker 8, v1 and
// v2 alike — a permanent in-app record so activity survives even when a
// webhook was never set, failed to send, or the Discord message itself
// gets deleted/lost. The webhook post is still what the crew actually SEES
// in real time; this is the durable backup/audit trail behind it.
const PartyStrapActivitySchema = new Schema(
  {
    discordId: { type: String, required: true },
    // Snapshot, not a live join — so history still reads correctly even if
    // the member's name changes later.
    actorName: { type: String, required: true, trim: true },
    feature: { type: String, enum: ["loker8", "crafting"], required: true },
    action: { type: String, enum: ["deposit", "withdraw", "craft"], required: true },
    version: { type: String, enum: ["v1", "v2"], required: true },
    // The exact text posted to Discord (or that WOULD have been posted, for
    // an all-personal-items withdraw that produces no Discord message) —
    // kept as the audit-trail fallback, but `items`/`keterangan` below are
    // what the Riwayat tab actually renders now instead of this raw blob.
    message: { type: String, required: true },
    // Structured line items — ingredients consumed for a craft, barang/
    // bahan moved for a deposit/withdraw. Quantity is always a positive
    // count; direction (added vs. removed) is implied by `action`. before/
    // after are the same stock figures already shown in the Discord
    // message (manually-typed for v1, real centralStock for v2) — kept
    // here too so Riwayat can show them without parsing the raw message.
    items: {
      type: [{ name: String, quantity: Number, before: Number, after: Number }],
      default: [],
    },
    // Loker 8 Withdraw only: the SAME items again, but kept apart per
    // reason-group (one per buyer / "pemakaian pribadi" / custom reason),
    // since one submission can sell to several people at once. `items`
    // above is the flat sum and `keterangan` the joined labels, so on their
    // own they can't say who took what. Records from before this field
    // existed get theirs rebuilt from `message` (see v2/lib/activity-groups).
    groups: {
      type: [
        new Schema(
          {
            label: { type: String, required: true },
            items: {
              type: [
                new Schema(
                  {
                    name: String,
                    quantity: Number,
                    // Absent for personal items (Vest Biru) — they never
                    // touch Loker 8 stock, so there's no before/after.
                    before: Number,
                    after: Number,
                    serials: { type: [String], default: undefined },
                    // Sell price per unit at the time — only for priced,
                    // non-personal items.
                    price: Number,
                    personal: Boolean,
                  },
                  { _id: false },
                ),
              ],
              default: [],
            },
          },
          { _id: false },
        ),
      ],
      default: undefined,
    },
    // Free-text note — Deposit's Keterangan, Withdraw's reason(s), or
    // Craft's "Crafting X x N" summary. Optional since not every action
    // has one worth showing.
    keterangan: { type: String, trim: true },
    // Optional proof photo (receipt, screenshot, etc.) — uploaded via the
    // same ImageUploadField/uploadImage path as recipe/material images.
    photoUrl: { type: String, trim: true },
  },
  { timestamps: true },
);

export type PartyStrapActivityDoc = InferSchemaType<typeof PartyStrapActivitySchema>;

export const PartyStrapActivity = models.PartyStrapActivity || model("PartyStrapActivity", PartyStrapActivitySchema);
