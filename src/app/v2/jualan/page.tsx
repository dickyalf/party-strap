import Link from "next/link";
import { ArrowRight, FileBarChart, Settings, Shirt, ShoppingBag } from "lucide-react";
import {
  getCraftingItems,
  getMemberNames,
  getLoker8Settings,
  getVestWithdrawQuantity,
  getVestDistributionsForWeek,
} from "@/lib/data";
import { requireMemberPage } from "../lib/gate";
import PageHeader from "../components/page-header";
import ReportPanel from "../components/report-panel";
import { PageTabs, type TabDef } from "../components/kit/page-tabs";
import { Card, CardContent } from "../components/ui/card";
import { Button } from "../components/ui/button";
import SellFlow from "../components/flows/sell-flow";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Jualan - Party Strap",
};

/** Jual ke Pembeli + Laporan Jualan on ONE page; tabs switch client-side.
 *  Laporan loads its own data when opened. */
export default async function V2JualanPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { canManage } = await requireMemberPage();
  const { tab } = await searchParams;

  const [items, memberNames, loker8Settings, vestWithdrawQuantity, vestWeek] = await Promise.all([
    getCraftingItems(),
    getMemberNames(),
    getLoker8Settings(),
    getVestWithdrawQuantity(),
    getVestDistributionsForWeek(),
  ]);
  const isV2 = loker8Settings.version === "v2";
  const claimedVestBuyers = vestWeek.distributions.map((d: any) => d.buyerName as string);
  const drugMemberNames = memberNames.filter((m: { isDrugMember?: boolean }) => m.isDrugMember).map((m: { name: string }) => m.name);
  const memberNameList = memberNames.map((m: { name: string }) => m.name);

  const tabs: TabDef[] = [
    {
      id: "jual",
      label: "Jual ke Pembeli",
      icon: <ShoppingBag />,
      hint: "Jual barang ke pembeli.",
      content: (
        <>
          <Link href="/v2/jualan/vest-terjual?scope=semua">
            <Card className="v2-card-link">
              <CardContent className="flex items-center justify-between gap-3 p-4">
                <span className="flex items-center gap-2 text-sm font-medium">
                  <Shirt className="v2-accent-fg h-4 w-4" /> Cek siapa yang udah dapat Vest Biru minggu ini (semua)
                </span>
                <ArrowRight className="v2-accent-fg h-3.5 w-3.5" />
              </CardContent>
            </Card>
          </Link>
          <SellFlow
            manual={!isV2}
            items={items}
            memberNames={memberNameList}
            vestWithdrawQuantity={vestWithdrawQuantity}
            claimedVestBuyers={claimedVestBuyers}
            drugMemberNames={drugMemberNames}
          />
        </>
      ),
    },
    {
      id: "laporan",
      label: "Laporan Jualan",
      icon: <FileBarChart />,
      hint: "Cek jualan harian — total, barang yang paling laku, dan siapa pembelinya.",
      content: <ReportPanel />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Jualan"
        badges={[{ label: "Jualan (BOA Only)" }, { label: isV2 ? "Stok Terpusat (v2)" : "Stok Manual (v1)", tone: isV2 ? "accent" : "default" }]}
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

      <PageTabs label="Jualan" tabs={tabs} initial={tab} />
    </div>
  );
}
