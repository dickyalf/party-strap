"use server";

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getPartyStrapActivity } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";

/** Riwayat for one feature, fetched on demand when its tab is opened (so the
 *  Crafting/Loker 8 pages don't query the activity log on every visit).
 *  Same scoping as the old Riwayat pages: admins see everyone, members only
 *  their own actions. */
export async function fetchActivity(feature: "crafting" | "loker8") {
  if (feature !== "crafting" && feature !== "loker8") throw new Error("Fitur tidak dikenal.");
  const session = await getServerSession(authOptions);
  const user = session?.user as any;
  const canManage = isPartyStrapAdmin(user?.role);
  if (!user?.id || (user.role !== "party_strap" && !canManage) || (!user.isBoaOnly && !canManage)) {
    throw new Error("Unauthorized");
  }
  const entries = await getPartyStrapActivity(feature, canManage ? undefined : user.id);
  return { entries, scopeLabel: canManage ? "Semua Orang" : "Kamu" };
}
