import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { ArrowRight, Settings, Shirt } from "lucide-react";
import {
  getCraftingItems,
  getMemberNames,
  getLoker8Settings,
  getVestWithdrawQuantity,
  getVestDistributionsForWeek,
} from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import PageHeader from "../../components/page-header";
import { Card, CardContent } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import SellFlow from "../../components/flows/sell-flow";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Jual ke Pembeli - Party Strap",
};

export default async function V2JualanJualPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const role = (session.user as any)?.role;
  const isBoaOnly = !!(session.user as any)?.isBoaOnly;
  const canManage = isPartyStrapAdmin(role);

  if (role !== "party_strap" && !canManage) {
    redirect("/pending");
  }
  if (!isBoaOnly && !canManage) {
    redirect("/v2");
  }

  const [items, memberNames, loker8Settings, vestWithdrawQuantity, vestWeek] = await Promise.all([
    getCraftingItems(),
    getMemberNames(),
    getLoker8Settings(),
    getVestWithdrawQuantity(),
    getVestDistributionsForWeek(),
  ]);
  const claimedVestBuyers = vestWeek.distributions.map((d: any) => d.buyerName as string);
  const drugMemberNames = memberNames.filter((m: { isDrugMember?: boolean }) => m.isDrugMember).map((m: { name: string }) => m.name);
  const memberNameList = memberNames.map((m: { name: string }) => m.name);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Jual ke Pembeli"
        badges={[
          { label: "Jualan (BOA Only)" },
          { label: loker8Settings.version === "v2" ? "Stok Terpusat (v2)" : "Stok Manual (v1)", tone: loker8Settings.version === "v2" ? "accent" : "default" },
        ]}
        description="Jual barang ke pembeli."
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
        manual={loker8Settings.version !== "v2"}
        items={items}
        memberNames={memberNameList}
        vestWithdrawQuantity={vestWithdrawQuantity}
        claimedVestBuyers={claimedVestBuyers}
        drugMemberNames={drugMemberNames}
      />
    </div>
  );
}
