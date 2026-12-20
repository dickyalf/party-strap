import Link from "next/link";
import { History, PackageMinus, PackagePlus, Settings } from "lucide-react";
import { getCraftingItems, getMemberByDiscordId, getLoker8Settings } from "@/lib/data";
import { updateOwnLoker8Webhook } from "@/app/actions/member";
import { requireMemberPage } from "../lib/gate";
import PageHeader from "../components/page-header";
import WebhookSettings from "../components/webhook-settings";
import ActivityPanel from "../components/activity-panel";
import { PageTabs, type TabDef } from "../components/kit/page-tabs";
import { Card, CardContent } from "../components/ui/card";
import { Button } from "../components/ui/button";
import WithdrawGroupsFlow from "../components/flows/withdraw-groups";
import { Loker8DepositFlow, Loker8ManualDepositFlow } from "../components/flows/stock-flows";

const FREE_VEST_NAME = "Vest Biru";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Loker 8 - Party Strap",
};

/** Deposit · Withdraw · Riwayat on ONE page; tabs switch client-side. */
export default async function V2Loker8Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { canManage, discordId } = await requireMemberPage();
  const { tab } = await searchParams;

  const [items, member, loker8Settings] = await Promise.all([
    getCraftingItems(),
    discordId ? getMemberByDiscordId(discordId) : Promise.resolve(null),
    getLoker8Settings(),
  ]);
  const isV2 = loker8Settings.version === "v2";

  // Tarik Pribadi/Custom never deals with Vest Biru — it can only ever come
  // out via Jualan. v1 still supports other personal items (tracked via
  // personalStock); v2 doesn't support any personal item yet except Vest
  // Biru (Jualan-only), so those never show up here.
  const withdrawItemsV1 = items.filter((i: { name: string }) => i.name !== FREE_VEST_NAME);
  const withdrawItemsV2 = items.filter((i: { isPersonal?: boolean }) => !i.isPersonal);

  const tabs: TabDef[] = [
    {
      id: "deposit",
      label: "Deposit",
      icon: <PackagePlus />,
      hint: "Deposit barang jadi ke Loker 8 — stok tersinkron otomatis. Mau jual ke pembeli? Buka Jualan.",
      content: (
        <>
          {isV2 ? <Loker8DepositFlow items={items} /> : <Loker8ManualDepositFlow items={items} />}
          {!isV2 && (
            <Card>
              <CardContent className="pt-5">
                <WebhookSettings
                  currentUrl={member?.loker8WebhookUrl || ""}
                  onSave={updateOwnLoker8Webhook}
                  title="Webhook Discord Loker 8 Kamu"
                  description='URL pribadi kamu untuk Loker 8 — beda dari webhook Crafting. Hasil setiap "Catat & Kirim ke Webhook" (Deposit, Tarik, dan Jualan) dikirim ke sini.'
                />
              </CardContent>
            </Card>
          )}
        </>
      ),
    },
    {
      id: "withdraw",
      label: "Withdraw",
      icon: <PackageMinus />,
      hint: "Tarik barang pribadi/custom dari Loker 8.",
      content: isV2 ? (
        <WithdrawGroupsFlow items={withdrawItemsV2} />
      ) : (
        <WithdrawGroupsFlow items={withdrawItemsV1} manual={{ personalStock: member?.personalStock || {} }} />
      ),
    },
    {
      id: "riwayat",
      label: "Riwayat",
      icon: <History />,
      hint: "Semua Deposit/Withdraw yang pernah dicatat — backup di luar Discord webhook.",
      content: <ActivityPanel feature="loker8" perPerson />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Loker 8"
        badges={[{ label: "Loker 8" }, { label: isV2 ? "Stok Terpusat (v2)" : "Stok Manual (v1)", tone: isV2 ? "accent" : "default" }]}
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

      <PageTabs label="Loker 8" tabs={tabs} initial={tab} />
    </div>
  );
}
