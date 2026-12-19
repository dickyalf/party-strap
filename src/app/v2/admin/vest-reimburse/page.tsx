import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { ArrowLeft, Wallet, Users } from "lucide-react";
import { getVestReimbursementForWeek, getVestReimbursementWeeks, getVestDistributionsForWeek } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import PageHeader from "../../components/page-header";
import { Card } from "../../components/ui/card";
import { StatTile } from "../../components/kit/section";
import { Button } from "../../components/ui/button";
import VestReimburseTable from "../../components/vest-reimburse-table";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Reimburse Vest - Party Strap",
};

function formatRupiah(amount: number) {
  return `$${amount.toLocaleString("id-ID")}`;
}

export default async function V2VestReimbursePage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  if (!isPartyStrapAdmin((session.user as any)?.role)) redirect("/v2");

  const { week } = await searchParams;
  const [{ weekKey, weekLabel, sellers, grandTotal, reimbursedBuyerCount }, weeks, vestWeek] = await Promise.all([
    getVestReimbursementForWeek(week),
    getVestReimbursementWeeks(),
    getVestDistributionsForWeek(week),
  ]);
  const buyerCount = vestWeek.distributions.length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reimburse Vest"
        description="Uang yang perlu dibalikin ke tiap orang dari hasil jualan vest."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/v2/admin">
              <ArrowLeft className="h-4 w-4" /> Pengaturan Admin
            </Link>
          </Button>
        }
      />

      {weeks.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {weeks.map((w) => (
            <Link key={w.weekKey} href={`/v2/admin/vest-reimburse?week=${w.weekKey}`}>
              <span className="v2-chip" aria-pressed={w.weekKey === weekKey}>
                {w.weekLabel}
              </span>
            </Link>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile label={`Total reimburse — ${weekLabel}`} icon={Wallet} tone="mint" value={formatRupiah(grandTotal)} />
        <StatTile label="Pembeli anak drug" icon={Users} tone="ocean" value={`${reimbursedBuyerCount} orang`} sub="Yang gratis & direimburse aja." />
        <StatTile label="Semua pembeli" icon={Users} tone="sky" value={`${buyerCount} orang`} sub="Termasuk yang bayar penuh (gak ada flag)." />
      </div>

      <Card className="space-y-3 p-4 sm:p-5">
        <p className="v2-label">Rekap per penjual — {weekLabel}</p>
        <VestReimburseTable data={sellers} />
      </Card>
    </div>
  );
}
