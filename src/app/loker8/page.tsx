import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { Title, Text } from "rizzui/typography";
import { PiGearSixDuotone } from "react-icons/pi";
import { getCraftingItems, getMemberByDiscordId, getLoker8Settings, getPartyStrapActivity } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import Loker8Tabs from "../loker8-tabs";
import WebhookSettings from "../webhook-settings";
import { updateOwnLoker8Webhook } from "@/app/actions/member";
import PartyStrapShell from "../theme-shell";
import PartyStrapNav from "../party-strap-nav";
import SignOutButton from "../pending/sign-out-button";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Loker 8 - Party Strap",
};

export default async function Loker8Page() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const role = (session.user as any)?.role;
  const isBoaOnly = !!(session.user as any)?.isBoaOnly;
  const discordId = (session.user as any)?.id as string | undefined;

  const canManage = isPartyStrapAdmin(role);

  // Same access rule as the Crafting page — BOA Only (or admin/boss
  // strap) only.
  if (role !== "party_strap" && !canManage) {
    redirect("/pending");
  }
  if (!isBoaOnly && !canManage) {
    redirect("/");
  }

  const [items, member, loker8Settings, activity] = await Promise.all([
    getCraftingItems(),
    discordId ? getMemberByDiscordId(discordId) : Promise.resolve(null),
    getLoker8Settings(),
    // Personal by default — admin/boss strap sees everyone's, same pattern
    // as Laporan Jualan/Registry Senjata.
    getPartyStrapActivity("loker8", canManage ? undefined : discordId),
  ]);

  return (
    <PartyStrapShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <div className="mb-1 flex items-center gap-2">
              <Title as="h1" className="!mb-0">
                Party Strap
              </Title>
              <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">
                Loker 8
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  loker8Settings.version === "v2" ? "bg-primary/10 text-primary" : "bg-gray-100 text-gray-500"
                }`}
              >
                {loker8Settings.version === "v2" ? "Stok Terpusat (v2)" : "Stok Manual (v1)"}
              </span>
            </div>
            <Text className="text-gray-500">
              {loker8Settings.version === "v2"
                ? "Deposit & tarik pribadi/custom — stok tersinkron otomatis, hasilnya terkirim ke webhook terpusat. Mau jual ke pembeli? Buka Jualan."
                : "Deposit & tarik pribadi/custom di Loker 8 — hasilnya otomatis terkirim ke webhook Discord kamu. Mau jual ke pembeli? Buka Jualan."}
            </Text>
          </div>
          <div className="flex items-center gap-2">
            {canManage && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
              >
                <PiGearSixDuotone className="h-4 w-4" /> Pengaturan Admin
              </Link>
            )}
            <div className="w-28">
              <SignOutButton />
            </div>
          </div>
        </div>

        <PartyStrapNav showCrafting={isBoaOnly || canManage} />

        <Loker8Tabs
          version={loker8Settings.version}
          items={items}
          personalStock={member?.personalStock || {}}
          activity={activity}
          activityScopeLabel={canManage ? "Semua Orang" : "Kamu"}
        />

        {loker8Settings.version === "v1" && (
          <WebhookSettings
            currentUrl={member?.loker8WebhookUrl || ""}
            onSave={updateOwnLoker8Webhook}
            title="Webhook Discord Loker 8 Kamu"
            description='URL pribadi kamu untuk Loker 8 — beda dari webhook Crafting. Hasil setiap "Catat & Kirim ke Webhook" (Deposit, Tarik, dan Jualan) dikirim ke sini.'
          />
        )}
      </div>
    </PartyStrapShell>
  );
}
