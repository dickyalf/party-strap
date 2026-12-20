import { Schema, model, models } from "mongoose";

// One row per form submission that was accepted for processing — the _id IS
// the client-generated submission id, so inserting the same id twice fails
// atomically (duplicate key). Auto-expires after a day; it only exists to
// stop a retry/double-send of the SAME entry from being recorded twice.
const SubmissionClaimSchema = new Schema({
  _id: { type: String, required: true },
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 },
});

export const SubmissionClaim = models.SubmissionClaim || model("SubmissionClaim", SubmissionClaimSchema);
