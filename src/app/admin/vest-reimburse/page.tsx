import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { Title, Text } from "rizzui/typography";
import { PiArrowLeftBold } from "react-icons/pi";
import { getVestReimbursementForWeek, getVestReimbursementWeeks, getVestDistributionsForWeek } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import PartyStrapShell from "../../theme-shell";
import SignOutButton from "../../pending/sign-out-button";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Reimburse Vest - Party Strap",
};

function formatRupiah(amount: number) {
  return `$${amount.toLocaleString("id-ID")}`;
}

export default async function VestReimbursePage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  if (!isPartyStrapAdmin((session.user as any)?.role)) redirect("/");

  const { week } = await searchParams;
  const [{ weekKey, weekLabel, sellers, grandTotal, reimbursedBuyerCount }, weeks, vestWeek] = await Promise.all([
    getVestReimbursementForWeek(week),
    getVestReimbursementWeeks(),
    // One row per unique buyer per week (see VestDistribution's unique
    // index), so the length here is exactly the buyer headcount — not the
    // same thing as total vest QUANTITY, since Vest Biru always goes out
    // vestWithdrawQuantity at a time per buyer. Includes EVERY buyer who
    // claimed their weekly slot, flagged ("anak drug") or not — unlike
    // reimbursedBuyerCount, which is only the flagged/free subset.
    getVestDistributionsForWeek(week),
  ]);
  const buyerCount = vestWeek.distributions.length;

  return (
    <PartyStrapShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <Title as="h1" className="!mb-1">
              Reimburse Vest
            </Title>
            <Text className="text-gray-500">Uang yang perlu dibalikin ke tiap orang dari hasil jualan vest.</Text>
          </div>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
          >
            <PiArrowLeftBold className="h-4 w-4" /> Pengaturan Admin
          </Link>
        </div>

        {weeks.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {weeks.map((w) => (
              <Link
                key={w.weekKey}
                href={`/admin/vest-reimburse?week=${w.weekKey}`}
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-5">
            <Text className="text-sm font-medium text-gray-500">Total Reimburse — {weekLabel}</Text>
            <Text className="text-3xl font-bold text-gray-900">{formatRupiah(grandTotal)}</Text>
          </div>
          <div className="rounded-xl border border-gray-200 bg-gray-0 p-5">
            <Text className="text-sm font-medium text-gray-500">Total Pembeli (Anak Drug) — {weekLabel}</Text>
            <Text className="text-3xl font-bold text-gray-900">{reimbursedBuyerCount} orang</Text>
            <Text className="mt-1 text-xs text-gray-400">Yang gratis & direimburse aja.</Text>
          </div>
          <div className="rounded-xl border border-gray-200 bg-gray-0 p-5">
            <Text className="text-sm font-medium text-gray-500">Total Pembeli (Semua) — {weekLabel}</Text>
            <Text className="text-3xl font-bold text-gray-900">{buyerCount} orang</Text>
            <Text className="mt-1 text-xs text-gray-400">Termasuk yang bayar penuh (gak ada flag).</Text>
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-gray-0 p-5">
          {sellers.length === 0 ? (
            <Text className="py-6 text-center text-sm text-gray-400">Belum ada jualan vest minggu ini.</Text>
          ) : (
            <div className="overflow-hidden rounded-lg border border-gray-100">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-3 py-2">Nama</th>
                    <th className="px-3 py-2 text-right">Vest Terjual</th>
                    <th className="px-3 py-2 text-right">Reimburse</th>
                  </tr>
                </thead>
                <tbody>
                  {sellers.map((s: any) => (
                    <tr key={s.discordId} className="border-t border-gray-50">
                      <td className="px-3 py-2">{s.sellerName}</td>
                      <td className="px-3 py-2 text-right">{s.quantity}</td>
                      <td className="px-3 py-2 text-right font-semibold text-gray-900">
                        {formatRupiah(s.total)}
                      </td>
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
