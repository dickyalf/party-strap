import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { Title, Text } from "rizzui/typography";
import { PiArrowLeftBold } from "react-icons/pi";
import { getVestDistributionsForWeek, getVestDistributionWeeks } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import PartyStrapShell from "../../../theme-shell";
import SignOutButton from "../../../pending/sign-out-button";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Vest Terjual (Semua) - Party Strap",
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

/** Same list as /jualan/vest-terjual, minus the anak-drug
 *  filter — every buyer who claimed their weekly slot, paid or free, since
 *  the once-a-buyer-per-week limit applies to everyone regardless of the
 *  flag. Split out so the original URL could keep meaning "anak drug
 *  only" without breaking existing bookmarks/links to it. */
export default async function VestTerjualSemuaPage({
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
  const [{ weekKey, weekLabel, distributions }, weeks] = await Promise.all([
    getVestDistributionsForWeek(week),
    getVestDistributionWeeks(),
  ]);

  return (
    <PartyStrapShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <Title as="h1" className="!mb-1">
              Vest Terjual
              <span className="ml-2 rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600 align-middle">
                Semua
              </span>
            </Title>
            <Text className="text-gray-500">
              Siapa aja yang udah dapat Vest Biru minggu ini — anak drug maupun bukan.
            </Text>
          </div>
          <Link
            href="/jualan/vest-terjual"
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
          >
            <PiArrowLeftBold className="h-4 w-4" /> Anak Drug Doang
          </Link>
        </div>

        {weeks.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {weeks.map((w) => (
              <Link
                key={w.weekKey}
                href={`/jualan/vest-terjual/semua?week=${w.weekKey}`}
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
            <Text className="text-sm text-gray-500">{distributions.length} vest terjual</Text>
          </div>

          {distributions.length === 0 ? (
            <Text className="py-6 text-center text-sm text-gray-400">Belum ada vest yang terjual minggu ini.</Text>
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
