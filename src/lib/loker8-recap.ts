import { dbConnect } from "@/lib/mongodb";
import { Loker8Sale } from "@/models/Loker8Sale";
import { AppSetting } from "@/models/AppSetting";
import { Member } from "@/models/Member";
import { postToDiscordWebhook } from "@/lib/discord-webhook";
import { jakartaDateKey, jakartaDateLabel, jakartaDayRangeUtc, jakartaNowHourMinute } from "@/lib/jakarta-time";

/** Personal, like every other Loker 8/Crafting webhook — each seller only
 *  ever sees their OWN sales, never anyone else's. Plain "{qty} {barang}
 *  ({pembeli})" per sale, in the order they actually happened that day,
 *  deliberately NOT merged/aggregated (unlike the Laporan Jualan page's
 *  item→buyer grouping) — this is a simple end-of-day personal log.
 *  Returns null if that seller had no sales that day. */
export async function buildLoker8RecapMessageForSeller(dateKey: string, discordId: string) {
  await dbConnect();
  const { start, end } = jakartaDayRangeUtc(dateKey);
  const sales = await Loker8Sale.find({ discordId, createdAt: { $gte: start, $lt: end } })
    .sort({ createdAt: 1 })
    .lean<{ sellerName: string; quantity: number; itemName: string; buyerName?: string; buyerLabel: string }[]>();

  if (sales.length === 0) return null;

  const lines = sales.map((s) => `${s.quantity} ${s.itemName} (${s.buyerName || s.buyerLabel})`);

  return [
    "```d",
    `Rekap Jualan ${sales[0].sellerName}`,
    jakartaDateLabel(start),
    "",
    ...lines,
    "```",
  ].join("\n");
}

/** Sends each BOA Only seller's OWN recap to the single shared
 *  boaOnlyRecapWebhookUrl — not a combined crew-wide summary. Each post
 *  overrides the webhook's username/avatar to that seller's own, so it
 *  still reads as personal even though every seller shares one webhook URL
 *  (no more adding a new URL by hand every time a new BOA Only member
 *  joins). Only members flagged isBoaOnly get a recap — a non-BOA-Only
 *  seller's sales aren't part of this feature. One failed post doesn't stop
 *  the rest from getting theirs. Silently no-ops (returns sent: false) if
 *  nobody sold anything that day, or if the shared webhook isn't configured
 *  yet, so the 23:59 scheduler never crashes over it. */
export async function sendLoker8Recap(dateKey: string) {
  await dbConnect();
  const { start, end } = jakartaDayRangeUtc(dateKey);
  const sellerIds: string[] = await Loker8Sale.distinct("discordId", { createdAt: { $gte: start, $lt: end } });
  if (sellerIds.length === 0) {
    return { sent: false, reason: "no-sales" as const };
  }

  const setting = await AppSetting.findOne({ key: "global" }).lean<{ boaOnlyRecapWebhookUrl?: string }>();
  const webhookUrl = setting?.boaOnlyRecapWebhookUrl;
  if (!webhookUrl) {
    return { sent: false, reason: "no-webhook" as const, totalSellers: sellerIds.length };
  }

  const boaOnlyMembers = await Member.find({ discordId: { $in: sellerIds }, isBoaOnly: true }).lean<
    { discordId: string; name: string; avatar?: string }[]
  >();

  let sentCount = 0;
  for (const member of boaOnlyMembers) {
    const message = await buildLoker8RecapMessageForSeller(dateKey, member.discordId);
    if (!message) continue;

    try {
      await postToDiscordWebhook(webhookUrl, message, member.name, member.avatar);
      sentCount++;
    } catch (err) {
      console.error(`Loker 8 recap failed for seller ${member.discordId}:`, err);
    }
  }

  if (sentCount === 0) {
    return { sent: false, reason: "no-boa-only-sellers" as const, totalSellers: sellerIds.length };
  }
  return { sent: true as const, sentCount, totalSellers: sellerIds.length };
}

/** Runs once a minute (see instrumentation.ts) — fires the recap the first
 *  time it observes 23:59 WIB for a given day, tracked via
 *  AppSetting.loker8RecapSentDate so a process restart right around then
 *  can't double-send. */
export async function checkAndSendLoker8Recap(now: Date = new Date()) {
  const { hour, minute } = jakartaNowHourMinute(now);
  if (hour !== 23 || minute !== 59) return;

  const dateKey = jakartaDateKey(now);
  await dbConnect();
  const setting = await AppSetting.findOne({ key: "global" }).lean<{ loker8RecapSentDate?: string }>();
  if (setting?.loker8RecapSentDate === dateKey) return;

  await AppSetting.findOneAndUpdate({ key: "global" }, { loker8RecapSentDate: dateKey }, { upsert: true });
  try {
    await sendLoker8Recap(dateKey);
  } catch (err) {
    console.error("Loker 8 recap send failed:", err);
  }
}
