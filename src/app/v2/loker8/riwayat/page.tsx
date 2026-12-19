import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { Settings } from "lucide-react";
import { getLoker8Settings, getPartyStrapActivity } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import ActivityLogTable from "../../components/activity-log-table";
import PageHeader from "../../components/page-header";
import { Button } from "../../components/ui/button";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Riwayat Loker 8 - Party Strap",
};

export default async function V2Loker8RiwayatPage() {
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

  const [loker8Settings, activity] = await Promise.all([
    getLoker8Settings(),
    getPartyStrapActivity("loker8", canManage ? undefined : discordId),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Riwayat Loker 8"
        badges={[
          { label: "Loker 8" },
          { label: loker8Settings.version === "v2" ? "Stok Terpusat (v2)" : "Stok Manual (v1)", tone: loker8Settings.version === "v2" ? "accent" : "default" },
        ]}
        description="Semua Deposit/Withdraw yang pernah dicatat — backup di luar Discord webhook."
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

      <ActivityLogTable entries={activity} scopeLabel={canManage ? "Semua Orang" : "Kamu"} perPerson />
    </div>
  );
}
