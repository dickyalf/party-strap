import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

/** True for "admin" (full access) and "boss_strap" (Party Strap's own
 *  admin — same power, but scoped to Party Strap only). Used everywhere
 *  a Party Strap feature needs an admin-level check: the v1/v2 switches,
 *  stock corrections, seeing everyone's reports/registry, vest settings,
 *  recipe/material management. */
export function isPartyStrapAdmin(role: unknown) {
  return role === "admin" || role === "boss_strap";
}

/** Server-action guard mirroring isPartyStrapAdmin — throws if the caller
 *  is neither "admin" nor "boss_strap". */
export async function requirePartyStrapAdmin() {
  const session = await getServerSession(authOptions);
  if (!isPartyStrapAdmin((session?.user as any)?.role)) throw new Error("Unauthorized");
  return session;
}
