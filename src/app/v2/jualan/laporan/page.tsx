import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { Settings } from "lucide-react";
import { getLoker8SalesByDay, getLoker8Settings, getLoker8Sellers } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import PageHeader from "../../components/page-header";
import { Button } from "../../components/ui/button";
import Loker8ReportView from "../../components/loker8-report-view";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Laporan Jualan - Party Strap",
};

export default async function V2JualanLaporanPage() {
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

  const [salesByDay, loker8Settings, sellers] = await Promise.all([
    getLoker8SalesByDay(60, canManage ? undefined : discordId),
    getLoker8Settings(),
    canManage ? getLoker8Sellers() : Promise.resolve([]),
  ]);
  const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

  return (
    <div className="space-y-6">
      <PageHeader
        title="Laporan Jualan"
        badges={[
          { label: "Jualan (BOA Only)" },
          { label: loker8Settings.version === "v2" ? "Stok Terpusat (v2)" : "Stok Manual (v1)", tone: loker8Settings.version === "v2" ? "accent" : "default" },
        ]}
        description="Cek jualan harian — total, barang yang paling laku, dan siapa pembelinya."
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

      <Loker8ReportView initialDays={salesByDay} todayKey={todayKey} isAdmin={canManage} sellers={sellers} />
    </div>
  );
}
