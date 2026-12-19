import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { Settings } from "lucide-react";
import { getCraftingItems, getMemberByDiscordId, getLoker8Settings } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import PageHeader from "../../components/page-header";
import { Card, CardContent } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import WithdrawGroupsFlow from "../../components/flows/withdraw-groups";

const FREE_VEST_NAME = "Vest Biru";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Withdraw Loker 8 - Party Strap",
};

export default async function V2Loker8WithdrawPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const role = (session.user as any)?.role;
  const isBoaOnly = !!(session.user as any)?.isBoaOnly;
  const discordId = (session.user as any)?.id as string | undefined;
  const canManage = isPartyStrapAdmin(role);

  if (role !== "party_strap" && !canManage) {
    redirect("/pending");
  }
  if (!isBoaOnly && !canManage) {
    redirect("/v2");
  }

  const [items, member, loker8Settings] = await Promise.all([
    getCraftingItems(),
    discordId ? getMemberByDiscordId(discordId) : Promise.resolve(null),
    getLoker8Settings(),
  ]);

  // Tarik Pribadi/Custom never deals with Vest Biru — it can only ever come
  // out via Jualan. v1 still supports other personal items (tracked via
  // personalStock); v2 doesn't support any personal item yet except Vest
  // Biru (Jualan-only), so those never show up here.
  const personalWithdrawItemsV1 = items.filter((i: { name: string }) => i.name !== FREE_VEST_NAME);
  const personalWithdrawItemsV2 = items.filter((i: { isPersonal?: boolean }) => !i.isPersonal);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Withdraw"
        badges={[
          { label: "Loker 8" },
          { label: loker8Settings.version === "v2" ? "Stok Terpusat (v2)" : "Stok Manual (v1)", tone: loker8Settings.version === "v2" ? "accent" : "default" },
        ]}
        description="Tarik barang pribadi/custom dari Loker 8."
        actions={
          canManage && (
            <Button asChild variant="outline" size="sm">
              <Link href="/v2/admin">
                <Settings className="h-4 w-4" /> Pengaturan Admin
              </Link>
            </Button>
          )
        }
      />

      {loker8Settings.version === "v2" ? (
        <WithdrawGroupsFlow items={personalWithdrawItemsV2} />
      ) : (
        <WithdrawGroupsFlow items={personalWithdrawItemsV1} manual={{ personalStock: member?.personalStock || {} }} />
      )}
    </div>
  );
}
