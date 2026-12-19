import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { ArrowLeft } from "lucide-react";
import { getVestDistributionsForWeek, getVestDistributionWeeks, getMemberNames } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import { vestWeekKey, vestWeekLabel } from "@/lib/jakarta-time";
import { normalizeName, uniqueNames } from "@/lib/member-names";
import PageHeader from "../../components/page-header";
import { Button } from "../../components/ui/button";
import VestTerjualView from "../../components/vest-terjual-view";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Vest Terjual - Party Strap",
};

const WEEK_KEY = /^\d{4}-\d{2}-\d{2}$/;

export default async function V2VestTerjualPage({ searchParams }: { searchParams: Promise<{ week?: string; scope?: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  const role = (session.user as any)?.role;
  const isBoaOnly = !!(session.user as any)?.isBoaOnly;
  const canManage = isPartyStrapAdmin(role);
  if (!isBoaOnly && !canManage) redirect("/v2");

  const { week, scope } = await searchParams;
  const [{ weekKey, weekLabel, distributions }, knownWeeks, memberNames] = await Promise.all([
    getVestDistributionsForWeek(week && WEEK_KEY.test(week) ? week : undefined),
    getVestDistributionWeeks(),
    getMemberNames(),
  ]);

  const currentWeekKey = vestWeekKey(new Date());

  // Weeks that have sales, plus this week and the one being viewed even when
  // they're empty — so the stepper always has somewhere to stand.
  const byKey = new Map<string, { weekKey: string; weekLabel: string }>(knownWeeks.map((w) => [w.weekKey, w]));
  for (const k of [currentWeekKey, weekKey]) if (!byKey.has(k)) byKey.set(k, { weekKey: k, weekLabel: vestWeekLabel(k) });
  const weeks = Array.from(byKey.values()).sort((a, b) => b.weekKey.localeCompare(a.weekKey));

  const drugNames = uniqueNames(memberNames.filter((m: { isDrugMember?: boolean }) => m.isDrugMember).map((m: { name: string }) => m.name));
  const drugSet = new Set(drugNames.map(normalizeName));
  const rows = distributions.map((d: any) => ({
    _id: String(d._id),
    buyerName: d.buyerName as string,
    itemName: d.itemName as string,
    quantity: d.quantity as number,
    sellerName: d.sellerName as string,
    createdAt: d.createdAt as string,
    isDrug: drugSet.has(normalizeName(d.buyerName)),
  }));
  const claimed = new Set(rows.map((r: { buyerName: string }) => normalizeName(r.buyerName)));
  const pending = drugNames.filter((n) => !claimed.has(normalizeName(n)));

  return (
    <div className="space-y-2">
      <PageHeader
        title="Vest Terjual"
        description="Siapa yang sudah dapat Vest Biru gratis minggu ini, siapa yang belum, dan siapa yang memprosesnya."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/v2/jualan">
              <ArrowLeft className="h-4 w-4" /> Jualan
            </Link>
          </Button>
        }
      />
      <VestTerjualView
        weekKey={weekKey}
        weekLabel={weekLabel}
        currentWeekKey={currentWeekKey}
        weeks={weeks}
        rows={rows}
        pending={pending}
        drugTotal={drugNames.length}
        initialScope={scope === "semua" ? "semua" : "drug"}
      />
    </div>
  );
}
