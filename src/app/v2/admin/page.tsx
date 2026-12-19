import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { ArrowRight, Shirt, Wallet, Package, CalendarDays, Pill } from "lucide-react";
import { countDuplicateMemberGroups, getVestWithdrawQuantity, getMemberNames, getVestDistributionsForWeek, getVestReimbursementForWeek } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import { setMemberDrugFlag } from "@/app/actions/member";
import DuplicateBanner from "../components/duplicate-banner";
import PageHeader from "../components/page-header";
import { Inset, StatTile, Avatar } from "../components/kit/section";
import AdminSettingsShell, { type SettingsTab } from "../components/admin-settings-shell";
import AdminDrugFlagTable from "../components/admin-drug-flag-table";
import VestSettingsPanel from "../components/vest-settings-panel";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Pengaturan Admin - Party Strap",
};

function formatRupiah(amount: number) {
  return `$${amount.toLocaleString("id-ID")}`;
}

function formatTime(iso: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export default async function V2AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  const role = (session.user as any)?.role;
  if (!isPartyStrapAdmin(role)) redirect("/v2");
  const { tab } = await searchParams;

  const [vestWithdrawQuantity, allMembers, vestWeek, vestReimburse, duplicateCount] = await Promise.all([
    getVestWithdrawQuantity(),
    getMemberNames(),
    getVestDistributionsForWeek(),
    getVestReimbursementForWeek(),
    countDuplicateMemberGroups(),
  ]);

  const drugCount = allMembers.filter((m: any) => m.isDrugMember).length;

  const tabs: SettingsTab[] = [
    {
      id: "minggu",
      label: "Minggu Ini",
      summary: `${vestWeek.distributions.length} vest · ${vestReimburse.sellers.length} penjual`,
      icon: <CalendarDays />,
      description: `Siapa yang sudah dapat vest dan reimburse per penjual — ${vestWeek.weekLabel}.`,
      panel: (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <Inset
            title="Siapa yang udah dapat"
            aside={
              <Link href="/v2/jualan/vest-terjual?scope=semua" className="v2-accent-fg inline-flex cursor-pointer items-center gap-1 text-xs font-semibold hover:underline">
                Semua minggu <ArrowRight className="h-3 w-3" />
              </Link>
            }
          >
            {vestWeek.distributions.length === 0 ? (
              <div className="v2-empty">Belum ada yang dapat vest minggu ini.</div>
            ) : (
              <div className="v2-rowlist v2-scroll max-h-80 overflow-y-auto pr-1">
                {vestWeek.distributions.map((d: any) => (
                  <div key={d._id} className="v2-rowitem">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={d.buyerName} size={32} />
                      <span className="truncate text-sm font-semibold">{d.buyerName}</span>
                    </span>
                    <span className="v2-muted-fg shrink-0 text-right text-xs">
                      {d.sellerName}
                      <br />
                      {formatTime(d.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Inset>

          <Inset
            title="Reimburse per orang"
            aside={
              <Link href="/v2/admin/vest-reimburse" className="v2-accent-fg inline-flex cursor-pointer items-center gap-1 text-xs font-semibold hover:underline">
                Rekap lengkap <ArrowRight className="h-3 w-3" />
              </Link>
            }
          >
            {vestReimburse.sellers.length === 0 ? (
              <div className="v2-empty">Belum ada yang perlu direimburse.</div>
            ) : (
              <div className="v2-rowlist v2-scroll max-h-80 overflow-y-auto pr-1">
                {vestReimburse.sellers.map((sl: any) => (
                  <div key={sl.discordId} className="v2-rowitem">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={sl.sellerName} size={32} />
                      <span className="truncate text-sm font-semibold">{sl.sellerName}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="v2-chipline">
                        ×<b>{sl.quantity}</b>
                      </span>
                      <span className="v2-mono text-sm font-bold">{formatRupiah(sl.total)}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Inset>
        </div>
      ),
    },
    {
      id: "drug",
      label: "Anak Drug",
      summary: `${drugCount} dari ${allMembers.length} nama`,
      icon: <Pill />,
      description: "Cuma nama yang ditandai di sini yang dapat Vest Biru gratis + direimburse. Sisanya bayar penuh dan gak masuk rekap reimburse.",
      panel: <AdminDrugFlagTable members={allMembers} onSave={setMemberDrugFlag} />,
    },
    {
      id: "vest",
      label: "Pengaturan Vest",
      summary: `${vestWithdrawQuantity} pcs per withdraw`,
      icon: <Shirt />,
      description: "Berlaku untuk semua penjualan Vest Biru berikutnya.",
      panel: <VestSettingsPanel quantity={vestWithdrawQuantity} />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Vest & Reimburse" description={`Cek vest & reimburse minggu ini — ${vestWeek.weekLabel}.`} />

      <DuplicateBanner count={duplicateCount} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile label="Vest terjual" icon={Shirt} tone="ocean" value={vestWeek.distributions.length} sub={vestWeek.weekLabel} />
        <StatTile label="Total reimburse" icon={Wallet} tone="mint" value={formatRupiah(vestReimburse.grandTotal)} sub={`${vestReimburse.sellers.length} penjual`} />
        <StatTile label="Jumlah per withdraw" icon={Package} tone="lemon" value={`${vestWithdrawQuantity} pcs`} sub="Vest Biru per pembeli" />
      </div>

      <AdminSettingsShell tabs={tabs} initial={tab} />
    </div>
  );
}
