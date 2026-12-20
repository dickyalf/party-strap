import Link from "next/link";
import { Hammer, History, PackageMinus, PackagePlus, Scroll, Settings } from "lucide-react";
import { getCraftingItems, getMaterials, getMemberByDiscordId, getCraftingSettings } from "@/lib/data";
import { updateOwnCraftingWebhook } from "@/app/actions/member";
import { requireMemberPage } from "../lib/gate";
import PageHeader from "../components/page-header";
import WebhookSettings from "../components/webhook-settings";
import ActivityPanel from "../components/activity-panel";
import { PageTabs, type TabDef } from "../components/kit/page-tabs";
import { Card, CardContent } from "../components/ui/card";
import { Button } from "../components/ui/button";
import CraftFlow from "../components/flows/craft-flow";
import { MaterialDepositFlow, MaterialWithdrawFlow } from "../components/flows/stock-flows";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Crafting - Party Strap",
};

/** Craft · Deposit Bahan · Withdraw Bahan · Riwayat on ONE page — everything
 *  is loaded once here and the tabs switch client-side (see PageTabs), so
 *  hopping between them costs nothing. */
export default async function V2CraftingPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { canManage, discordId } = await requireMemberPage();
  const { tab } = await searchParams;

  const [items, materials, member, craftingSettings] = await Promise.all([
    getCraftingItems(),
    getMaterials(),
    discordId ? getMemberByDiscordId(discordId) : Promise.resolve(null),
    getCraftingSettings(),
  ]);
  const isV2 = craftingSettings.version === "v2";

  const tabs: TabDef[] = [
    {
      id: "craft",
      label: "Craft",
      icon: <Hammer />,
      hint: isV2
        ? "Catat crafting yang beneran kamu kerjakan — stok bahan tersinkron otomatis, hasilnya terkirim ke webhook terpusat."
        : "Catat crafting yang beneran kamu kerjakan — hasilnya otomatis terkirim ke webhook Discord kamu.",
      content: (
        <>
          <CraftFlow items={items} materials={materials} manual={!isV2} />
          {!isV2 && (
            <Card>
              <CardContent className="pt-5">
                <WebhookSettings currentUrl={member?.craftingWebhookUrl || ""} onSave={updateOwnCraftingWebhook} />
              </CardContent>
            </Card>
          )}
        </>
      ),
    },
    ...(isV2
      ? ([
          {
            id: "deposit",
            label: "Deposit Bahan",
            icon: <PackagePlus />,
            hint: "Catat bahan (hasil tambang dll) yang kamu masukin ke stok terpusat.",
            content: <MaterialDepositFlow materials={materials} />,
          },
          {
            id: "withdraw",
            label: "Withdraw Bahan",
            icon: <PackageMinus />,
            hint: "Ambil bahan dari stok terpusat tanpa nge-craft apa-apa (rusak, dipakai di luar crafting, dll).",
            content: <MaterialWithdrawFlow materials={materials} />,
          },
        ] satisfies TabDef[])
      : []),
    {
      id: "riwayat",
      label: "Riwayat",
      icon: <History />,
      hint: "Semua Deposit/Withdraw/Craft yang pernah dicatat — backup di luar Discord webhook.",
      content: <ActivityPanel feature="crafting" />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Crafting"
        badges={[{ label: "Crafting" }, { label: isV2 ? "Stok Terpusat (v2)" : "Stok Manual (v1)", tone: isV2 ? "accent" : "default" }]}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/v2/kalkulator">
                <Scroll className="h-4 w-4" /> {canManage ? "Calculator & Resep" : "Calculator"}
              </Link>
            </Button>
            {canManage && (
              <Button asChild variant="outline" size="sm">
                <Link href="/v2/admin">
                  <Settings className="h-4 w-4" /> Pengaturan Admin
                </Link>
              </Button>
            )}
          </>
        }
      />

      <PageTabs label="Crafting" tabs={tabs} initial={tab} />
    </div>
  );
}
