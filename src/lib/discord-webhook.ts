import { markWebhookPosted } from "@/lib/submission-guard";

/** Posts straight to a Discord webhook URL — no bot/token needed. Used by
 *  every self-service Loker 8 / bahan webhook (each user's own URL) and the
 *  shared Loker 8 daily recap webhook alike.
 *
 *  `username`/`avatarUrl` override the webhook's default display name/avatar
 *  for just this message. On centralized webhooks (shared by every BOA Only
 *  member), posting everything under the same default identity makes
 *  Discord visually merge back-to-back messages into one connected block
 *  with no per-message header. Passing the actor's name (and avatar, when
 *  known) gives each post its own header, so consecutive messages from
 *  different people never look "nyambung" and still look like they came
 *  from that person specifically. */
export async function postToDiscordWebhook(webhookUrl: string, content: string, username?: string, avatarUrl?: string) {
  let res: Response;
  try {
    res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content,
        ...(username ? { username } : {}),
        ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
      }),
    });
  } catch {
    throw new Error("Gagal menghubungi webhook Discord-nya. Cek URL-nya bener atau tidak.");
  }
  if (!res.ok) {
    throw new Error(`Discord menolak webhook-nya (${res.status}). Cek URL webhook-nya masih valid.`);
  }
  markWebhookPosted();
}
