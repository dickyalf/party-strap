import { Schema, model, models, type InferSchemaType } from "mongoose";

// One document per BOA-tagged FiveM player name per 10-minute check window
// they were seen online — bot-boa's "Ticket v2" weekly/monthly accumulation
// feature's durable log, since its own in-memory playtime counter
// (boa-playtime.ts) resets on every bot restart. windowStart is the aligned
// 10-minute boundary (:00/:10/:20/...) the check belongs to, not the exact
// check timestamp — paired with the unique index below, a real scheduled
// check and a manual "Update Now" click landing in the same window collapse
// into one credited window instead of double-counting.
const PlayerActivityLogSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    windowStart: { type: Date, required: true },
  },
  { timestamps: true },
);

PlayerActivityLogSchema.index({ name: 1, windowStart: 1 }, { unique: true });
// Supports the "top main" weekly/monthly read, which filters on windowStart
// alone — the compound index above can't be used for that without a name
// prefix, so it was falling back to a full collection scan as this grew.
PlayerActivityLogSchema.index({ windowStart: 1 });

export type PlayerActivityLogDoc = InferSchemaType<typeof PlayerActivityLogSchema>;

export const PlayerActivityLog = models.PlayerActivityLog || model("PlayerActivityLog", PlayerActivityLogSchema);
