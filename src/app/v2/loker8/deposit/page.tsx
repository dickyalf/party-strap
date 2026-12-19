import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { Settings } from "lucide-react";
import { getCraftingItems, getMemberByDiscordId, getLoker8Settings } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import { Loker8DepositFlow, Loker8ManualDepositFlow } from "../../components/flows/stock-flows";
import { updateOwnLoker8Webhook } from "@/app/actions/member";
import PageHeader from "../../components/page-header";
import WebhookSettings from "../../components/webhook-settings";
import { Card, CardContent } from "../../components/ui/card";
import { Button } from "../../components/ui/button";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Deposit Loker 8 - Party Strap",
};

export default async function V2Loker8DepositPage() {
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

  const [items, member, loker8Settings] = await Promise.all([
    getCraftingItems(),
    discordId ? getMemberByDiscordId(discordId) : Promise.resolve(null),
    getLoker8Settings(),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Deposit"
        badges={[
          { label: "Loker 8" },
          { label: loker8Settings.version === "v2" ? "Stok Terpusat (v2)" : "Stok Manual (v1)", tone: loker8Settings.version === "v2" ? "accent" : "default" },
        ]}
        description="Deposit barang jadi ke Loker 8 — stok tersinkron otomatis. Mau jual ke pembeli? Buka Jualan."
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

      {loker8Settings.version === "v2" ? <Loker8DepositFlow items={items} /> : <Loker8ManualDepositFlow items={items} />}

      {loker8Settings.version === "v1" && (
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
    </div>
  );
}
