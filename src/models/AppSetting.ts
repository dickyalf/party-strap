import { Schema, model, models, type InferSchemaType } from "mongoose";

// Singleton document (key: "global") for site-wide toggles.
const AppSettingSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "global" },
    // When true, a person can't claim more than 100 bahan total per week,
    // summed across every drug type and every status.
    materialCapEnabled: { type: Boolean, default: true },
    // Pay per 1000 units sold through a Warlok sale (goes to whoever did the
    // selling, not the requester).
    warlokRatePer1000: { type: Number, default: 130 },
    // A Warlok sale still on ON_PROGRESS this many days after it was listed
    // counts as overdue.
    warlokDeadlineDays: { type: Number, default: 2 },
    // Gates the Discord bot's /list command specifically — the web form
    // always stays open regardless of this.
    listingEnabled: { type: Boolean, default: false },
    // ISO week (Monday, as an ISO string) the "listing turned on" announcement
    // last auto-fired for — caps the auto-announce to once per week even if
    // the toggle gets flipped on/off several times within it.
    listingAnnouncedWeek: { type: String },
    // ISO week (Monday, as an ISO string) the automatic weekly Excel report
    // last sent for — caps the auto-send to once per week even if the bot
    // restarts multiple times right around the Sunday 23:00 trigger. A
    // manual /laporan-mingguan re-send bypasses this entirely.
    weeklyReportSentWeek: { type: String },
    // The single Discord message the FiveM "BOA tag" monitor keeps editing
    // in place, so a 15-minute recheck never posts a second message.
    fivemMonitorMessageId: { type: String },
    // "2026-09-08" (Asia/Jakarta) — the day the 23:59 Loker 8 sales recap
    // last auto-sent for, so a restart right around 23:59 can't double-post.
    loker8RecapSentDate: { type: String },
    // Global — admin-controlled — switch for the WHOLE crew at once. "v1"
    // is the original manual-stock-typed Deposit/Withdraw; "v2" is the new
    // centralized/synced-stock version. Kept as a clean cutover switch
    // (not per-user) since v2's whole point is one shared source of truth
    // for stock — mixing v1 and v2 usage at the same time would desync it.
    loker8Version: { type: String, enum: ["v1", "v2"], default: "v1" },
    // Single shared webhook for v2 Deposit/Withdraw — admin-only, unlike
    // v1's per-member self-service webhooks, since v2's whole model is one
    // centralized ledger rather than each person's own channel.
    loker8V2WebhookUrl: { type: String, trim: true },
    // Same global cutover concept as loker8Version, but for the Crafting
    // (bahan) page instead of Loker 8 (finished goods) — independent
    // switches, since the two areas can transition to v2 on their own
    // schedules.
    craftingVersion: { type: String, enum: ["v1", "v2"], default: "v1" },
    // Single shared webhook for v2 Crafting — admin-only, same idea as
    // loker8V2WebhookUrl.
    craftingV2WebhookUrl: { type: String, trim: true },
    // Vest Biru sold via Withdraw (reason "Dibeli") always gets this exact
    // quantity — not typed in per transaction. Admin/boss_strap only.
    vestWithdrawQuantity: { type: Number, default: 30 },
    // Single shared webhook for every BOA Only member's 23:59 daily sales
    // recap — admin-only, same centralized-webhook idea as loker8V2WebhookUrl.
    // Each seller's recap is still personal (their own sales only); the
    // per-message Discord username/avatar override is what makes one shared
    // webhook look like it's posting as each seller individually, instead of
    // needing a new webhook URL added by hand every time a new BOA Only
    // member joins.
    boaOnlyRecapWebhookUrl: { type: String, trim: true },
  },
  { timestamps: true },
);

export type AppSettingDoc = InferSchemaType<typeof AppSettingSchema>;

export const AppSetting = models.AppSetting || model("AppSetting", AppSettingSchema);
