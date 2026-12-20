/** Why this exists: in a production build Next.js strips the message of any
 *  error THROWN from a server action (the browser only gets an opaque
 *  digest), so "Serial number belum lengkap" or "Cuma bisa dikasih Vest Biru
 *  sekali per minggu" never reached the user — they saw a generic Next error.
 *  Values that are RETURNED arrive intact. So the new-UI actions return
 *  failures instead of throwing, and the client turns them back into an
 *  Error with the real message. Plain module: used on both sides. */

export type ActionFailure = { __actionError: string };

/** Server side: run `fn`; a thrown error comes back as a value. */
export async function catching<T>(fn: () => Promise<T>): Promise<T | ActionFailure> {
  try {
    return await fn();
  } catch (err: any) {
    // Let Next's own control-flow errors (redirect/notFound) through.
    if (typeof err?.digest === "string" && err.digest.startsWith("NEXT_")) throw err;
    console.error("[action]", err);
    return { __actionError: err?.message || "Terjadi kesalahan di server." };
  }
}

/** Client side: hand back the value, or throw the real server message. */
export function unwrap<T>(result: T | ActionFailure): T {
  if (result && typeof result === "object" && "__actionError" in result) {
    throw new Error((result as ActionFailure).__actionError);
  }
  return result as T;
}

const MASKED = /server components render|omitted in production/i;

/** Message for the UI: the real one when we have it, otherwise `fallback`
 *  (a masked production error says nothing useful, so don't show it). */
export function friendlyError(err: unknown, fallback: string) {
  const message = (err as { message?: string } | null)?.message;
  if (!message || MASKED.test(message)) return fallback;
  return message;
}
