import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { Scroll, Settings } from "lucide-react";
import { getCraftingSettings, getPartyStrapActivity } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import ActivityLogTable from "../../components/activity-log-table";
import PageHeader from "../../components/page-header";
import { Button } from "../../components/ui/button";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Riwayat Crafting - Party Strap",
};

export default async function V2CraftingRiwayatPage() {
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

  const [craftingSettings, activity] = await Promise.all([
    getCraftingSettings(),
    getPartyStrapActivity("crafting", canManage ? undefined : discordId),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Riwayat Crafting"
        badges={[
          { label: "Crafting" },
          { label: craftingSettings.version === "v2" ? "Stok Terpusat (v2)" : "Stok Manual (v1)", tone: craftingSettings.version === "v2" ? "accent" : "default" },
        ]}
        description="Semua Deposit/Withdraw/Craft yang pernah dicatat — backup di luar Discord webhook."
        actions={
          <>
            {canManage && (
              <Button asChild variant="outline" size="sm">
                <Link href="/v2/kalkulator">
                  <Scroll className="h-4 w-4" /> Kelola Resep
                </Link>
              </Button>
            )}
            {canManage && (
              <Button asChild variant="outline" size="sm">
                <Link href="/v2/admin">
                  <Settings className="h-4 w-4" /> Pengaturan Admin
                </Link>
              </Button>
            )}
          </>
        }
      />

      <ActivityLogTable entries={activity} scopeLabel={canManage ? "Semua Orang" : "Kamu"} />
    </div>
  );
}
