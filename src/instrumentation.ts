/** Runs once when the Next.js server process boots (see Next's
 *  instrumentation docs) — used here to start an in-process minute-by-minute
 *  timer that fires the Loker 8 daily sales recap at 23:59 WIB. No system
 *  cron or separate bot process needed since `next start` under PM2 already
 *  keeps this process running continuously.
 *
 *  Skipped outside production so `npm run dev` (and `next build`, which
 *  also calls register()) never fires a real Discord webhook post while
 *  developing/building locally. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NODE_ENV !== "production") return;

  const { checkAndSendLoker8Recap } = await import("@/lib/loker8-recap");
  setInterval(
    () => {
      checkAndSendLoker8Recap().catch((err) => console.error("Loker 8 recap check failed:", err));
    },
    60 * 1000,
  );
}
