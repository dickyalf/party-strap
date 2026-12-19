"use server";

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getLoker8SalesByDay } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";

/** Personal by default — a BOA Only member always gets their OWN sales
 *  only, no matter what `sellerId` is passed in. Only admin/boss_strap can
 *  actually request someone else's (or everyone's, by passing nothing). */
export async function fetchLoker8Report(sellerId?: string) {
  const session = await getServerSession(authOptions);
  const user = session?.user as any;
  const canManage = isPartyStrapAdmin(user?.role);
  if (!user?.id || (!user?.isBoaOnly && !canManage)) throw new Error("Unauthorized");

  const scopedSellerId = canManage ? sellerId : user.id;
  return getLoker8SalesByDay(60, scopedSellerId);
}
