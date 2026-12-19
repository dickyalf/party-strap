import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { Scroll, Settings } from "lucide-react";
import { getCraftingItems, getMaterials, getMemberByDiscordId, getCraftingSettings } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import { updateOwnCraftingWebhook } from "@/app/actions/member";
import PageHeader from "../../components/page-header";
import WebhookSettings from "../../components/webhook-settings";
import { Card, CardContent } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import CraftFlow from "../../components/flows/craft-flow";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Craft - Party Strap",
};

export default async function V2CraftingCraftPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const role = (session.user as any)?.role;
  const isBoaOnly = !!(session.user as any)?.isBoaOnly;
  const discordId = (session.user as any)?.id as string | undefined;
  const canManage = isPartyStrapAdmin(role);

  if (role !== "party_strap" && !canManage) {
    redirect("/pending");
  }
  if (!isBoaOnly && !canManage) {
    redirect("/v2");
  }

  const [items, materials, member, craftingSettings] = await Promise.all([
    getCraftingItems(),
    getMaterials(),
    discordId ? getMemberByDiscordId(discordId) : Promise.resolve(null),
    getCraftingSettings(),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Craft"
        badges={[
          { label: "Crafting" },
          { label: craftingSettings.version === "v2" ? "Stok Terpusat (v2)" : "Stok Manual (v1)", tone: craftingSettings.version === "v2" ? "accent" : "default" },
        ]}
        description={
          craftingSettings.version === "v2"
            ? "Catat crafting yang beneran kamu kerjakan — stok bahan tersinkron otomatis, hasilnya terkirim ke webhook terpusat."
            : "Catat crafting yang beneran kamu kerjakan — hasilnya otomatis terkirim ke webhook Discord kamu."
        }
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

      <CraftFlow items={items} materials={materials} manual={craftingSettings.version !== "v2"} />

      {craftingSettings.version === "v1" && (
        <Card>
          <CardContent className="pt-5">
            <WebhookSettings currentUrl={member?.craftingWebhookUrl || ""} onSave={updateOwnCraftingWebhook} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
