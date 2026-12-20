import { AsyncLocalStorage } from "async_hooks";
import { dbConnect } from "@/lib/mongodb";
import { SubmissionClaim } from "@/models/SubmissionClaim";

/** Stops one form entry from being recorded twice when the browser retries
 *  it — a dropped connection after the server already finished, a second
 *  tab, a click-happy retry after an error.
 *
 *  The client sends a `submissionId` (made once per entry, renewed only
 *  after a success). The server "claims" that id before doing anything;
 *  a second attempt with the same id is refused instead of re-posting to
 *  Discord and re-applying stock.
 *
 *  If the attempt fails BEFORE the Discord message went out (validation,
 *  bad webhook URL, ...) nothing happened yet, so the claim is released and
 *  the user can simply fix it and press send again. If it fails AFTER the
 *  message went out, the claim stays and the user is told not to resend. */

export type ClaimStore = {
  /** true = this id is new and now ours; false = already claimed */
  claim(id: string): Promise<boolean>;
  release(id: string): Promise<void>;
};

const mongoStore: ClaimStore = {
  async claim(id) {
    await dbConnect();
    try {
      await SubmissionClaim.create({ _id: id });
      return true;
    } catch (err: any) {
      if (err?.code === 11000) return false;
      throw err;
    }
  },
  async release(id) {
    await dbConnect();
    await SubmissionClaim.deleteOne({ _id: id });
  },
};

const als = new AsyncLocalStorage<{ posted: boolean }>();

/** postToDiscordWebhook calls this after a successful post, so the guard
 *  knows the point of no return has passed. */
export function markWebhookPosted() {
  const state = als.getStore();
  if (state) state.posted = true;
}

export async function withSubmissionGuard<T>(input: unknown, run: () => Promise<T>, store: ClaimStore = mongoStore): Promise<T> {
  const id = (input as { submissionId?: unknown } | null)?.submissionId;
  // No (valid) id — an older client or a v1 flow: behave exactly as before.
  if (typeof id !== "string" || id.length < 8 || id.length > 80) return run();

  if (!(await store.claim(id))) {
    throw new Error("Catatan ini sudah pernah terkirim — cek Riwayat dulu, jangan dikirim ulang biar tidak dobel.");
  }

  const state = { posted: false };
  try {
    return await als.run(state, run);
  } catch (err: any) {
    if (!state.posted) {
      await store.release(id).catch(() => {});
      throw err;
    }
    throw new Error(
      `Pesan sudah terkirim ke Discord, tapi pencatatan stok/riwayat belum selesai (${err?.message || "error"}). Jangan kirim ulang — kabari admin untuk dicek.`,
    );
  }
}
