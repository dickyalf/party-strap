import { Schema, model, models, type InferSchemaType } from "mongoose";
import { ACCESS_BLOCKS, MEMBER_ROLES } from "@/lib/constants";

const MemberSchema = new Schema(
  {
    // Canonical claim/display name — always present. Set from the Discord
    // username on first login, or picked by whoever adds a roster-only
    // entry (someone who hasn't logged in yet).
    name: { type: String, required: true, trim: true },
    // Absent for roster-only entries that haven't logged in with Discord.
    discordId: { type: String, unique: true, sparse: true },
    username: { type: String, trim: true },
    avatar: { type: String, trim: true },
    role: { type: String, enum: MEMBER_ROLES, default: "pending" },
    // Access switched off by an admin (see ACCESS_BLOCKS). Left unset for a
    // normal account; the role above is kept as-is so re-enabling restores it.
    accessStatus: { type: String, enum: ACCESS_BLOCKS },
    // Additional permission on top of role — lets this member withdraw
    // peluru for themselves or anyone else, independent of admin/member.
    isBrangkas: { type: Boolean, default: false },
    // Additional flag on top of the "party_strap" role — gets an extra
    // "Crafting" menu (src/app/party-strap/crafting) alongside the plain
    // Calculator, for logging actual craft actions with a webhook notice.
    isBoaOnly: { type: Boolean, default: false },
    // Set by admin/boss_strap only — whether this person (as a Vest Biru
    // BUYER, looked up by name) is "anak drug" and therefore gets Vest Biru
    // free + reimbursed to the seller. Everyone else pays full price and
    // isn't reimbursed (see recordWithdrawAndNotify/recordV2WithdrawAndNotify).
    isDrugMember: { type: Boolean, default: false },
    // Where this member's own "Crafting" log notices get posted — each
    // BOA Only member manages their own, not a single shared channel.
    craftingWebhookUrl: { type: String, trim: true },
    // Separate from craftingWebhookUrl — Loker 8 deposit/withdraw notices go
    // to a different channel than bahan (WD) notices, so each BOA Only
    // member sets this one independently.
    loker8WebhookUrl: { type: String, trim: true },
    // Personal stock for "isPersonal" CraftingItems (vests) — keyed by
    // CraftingItem _id (string) -> quantity this member has on hand.
    // Unlike everything else in Loker 8, this IS persisted server-side
    // (restocked via a plain "+ Tambah" action, decremented automatically
    // on withdraw) since vests are each member's own item, not something
    // re-typed by hand every transaction.
    personalStock: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true },
);

export type MemberDoc = InferSchemaType<typeof MemberSchema>;

export const Member = models.Member || model("Member", MemberSchema);
