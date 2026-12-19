import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { Title, Text } from "rizzui/typography";
import { PiArrowLeftBold, PiArrowRightBold } from "react-icons/pi";
import { getVestDistributionsForWeek, getVestDistributionWeeks, getMemberNames } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import PartyStrapShell from "../../theme-shell";
import SignOutButton from "../../pending/sign-out-button";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Vest Terjual (Anak Drug) - Party Strap",
};

function formatTime(iso: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** Every BOA Only can see who's already gotten a vest this week — not just
 *  Boss/admin — since the once-a-buyer-per-week limit is something anyone
 *  selling vests needs to check before they try. Reimburse money (Boss's
 *  own concern) stays admin-only at /admin/vest-reimburse.
 *
 *  Filtered to "anak drug" buyers only — VestDistribution itself has every
 *  buyer who claimed a slot, flagged or not (the weekly limit applies to
 *  both), but this page's URL predates the non-drug quantity change and
 *  people already have it bookmarked/linked expecting the free-giveaway
 *  list, so it stays here and /semua is the new one with everyone. */
export default async function VestTerjualPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  const role = (session.user as any)?.role;
  const isBoaOnly = !!(session.user as any)?.isBoaOnly;
  const canManage = isPartyStrapAdmin(role);
  if (!isBoaOnly && !canManage) redirect("/");

  const { week } = await searchParams;
  const [{ weekKey, weekLabel, distributions: allDistributions }, weeks, memberNames] = await Promise.all([
    getVestDistributionsForWeek(week),
    getVestDistributionWeeks(),
    getMemberNames(),
  ]);
  const drugNamesSet = new Set(
    memberNames
      .filter((m: { isDrugMember?: boolean }) => m.isDrugMember)
      .map((m: { name: string }) => m.name.trim().toLowerCase()),
  );
  const distributions = allDistributions.filter((d: any) => drugNamesSet.has(d.buyerName.trim().toLowerCase()));

  return (
    <PartyStrapShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <Title as="h1" className="!mb-1">
              Vest Terjual
              <span className="ml-2 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary align-middle">
                Anak Drug
              </span>
            </Title>
            <Text className="text-gray-500">
              Siapa anak drug yang udah dapat Vest Biru gratis minggu ini, dan siapa yang jual.
            </Text>
          </div>
          <Link
            href="/jualan"
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
          >
            <PiArrowLeftBold className="h-4 w-4" /> Jualan
          </Link>
        </div>

        <Link
          href={`/jualan/vest-terjual/semua${week ? `?week=${week}` : ""}`}
          className="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-0 px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
        >
          <span>Lihat semua pembeli (termasuk yang bukan anak drug)</span>
          <PiArrowRightBold className="h-3.5 w-3.5 text-gray-400" />
        </Link>

        {weeks.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {weeks.map((w) => (
              <Link
                key={w.weekKey}
                href={`/jualan/vest-terjual?week=${w.weekKey}`}
                className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                  w.weekKey === weekKey
                    ? "border-primary bg-primary/5 text-primary"
                    : "border-gray-200 text-gray-600 hover:bg-gray-50"
                }`}
              >
                {w.weekLabel}
              </Link>
            ))}
          </div>
        )}

        <div className="rounded-xl border border-gray-200 bg-gray-0 p-5">
          <div className="mb-3 flex items-center justify-between">
            <Text className="font-medium">{weekLabel}</Text>
            <Text className="text-sm text-gray-500">{distributions.length} vest terjual (anak drug)</Text>
          </div>

          {distributions.length === 0 ? (
            <Text className="py-6 text-center text-sm text-gray-400">
              Belum ada vest yang terjual ke anak drug minggu ini.
            </Text>
          ) : (
            <div className="overflow-hidden rounded-lg border border-gray-100">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-3 py-2">Pembeli</th>
                    <th className="px-3 py-2">Barang</th>
                    <th className="px-3 py-2 text-right">Jumlah</th>
                    <th className="px-3 py-2">Dijual Oleh</th>
                    <th className="px-3 py-2">Waktu</th>
                  </tr>
                </thead>
                <tbody>
                  {distributions.map((d: any) => (
                    <tr key={d._id} className="border-t border-gray-50">
                      <td className="px-3 py-2">{d.buyerName}</td>
                      <td className="px-3 py-2">{d.itemName}</td>
                      <td className="px-3 py-2 text-right">{d.quantity}</td>
                      <td className="px-3 py-2 text-gray-500">{d.sellerName}</td>
                      <td className="px-3 py-2 text-gray-500">{formatTime(d.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="w-28">
          <SignOutButton />
        </div>
      </div>
    </PartyStrapShell>
  );
}
