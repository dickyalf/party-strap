/** Where to send someone after Discord login.
 *
 *  The app now lives under /v2, but the middleware hands the login page the
 *  address the person originally asked for — usually the bare root ("/"),
 *  which is the old (v1) calculator. So:
 *   - the root, or nothing at all, lands in /v2;
 *   - the old pages that have a /v2 counterpart (/crafting, /loker8,
 *     /jualan, /stok, /admin, vest-terjual, vest-reimburse) land on it;
 *   - anything else that's on this site (a v2 deep link, say) is kept as-is;
 *   - an address on another site is never followed. */
const V1_TO_V2 = new Set([
  "/crafting",
  "/loker8",
  "/jualan",
  "/stok",
  "/admin",
  "/jualan/vest-terjual",
  "/jualan/vest-terjual/semua",
  "/admin/vest-reimburse",
]);

export function landingFor(callbackUrl: string | null | undefined, origin: string): string {
  const fallback = "/v2";
  if (!callbackUrl) return fallback;

  let url: URL;
  try {
    url = new URL(callbackUrl, origin);
  } catch {
    return fallback;
  }
  if (url.origin !== origin) return fallback;

  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (path === "/" || path === "/login" || path === "/pending") return fallback;

  if (V1_TO_V2.has(path)) return `/v2${path}${url.search}${url.hash}`;

  return `${path}${url.search}${url.hash}`;
}
