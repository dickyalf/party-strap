import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";

/** Role gate shared by the working pages (Crafting / Loker 8): signed-in,
 *  approved Party Strap member who is BOA Only — or an admin/boss. Anything
 *  else is redirected away, so callers can simply await it. */
export async function requireMemberPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const user = session.user as any;
  const role = user?.role;
  const canManage = isPartyStrapAdmin(role);
  if (role !== "party_strap" && !canManage) redirect("/pending");
  if (!user?.isBoaOnly && !canManage) redirect("/v2");

  return { discordId: user?.id as string | undefined, canManage };
}
