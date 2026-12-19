import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { Title, Text } from "rizzui/typography";
import { PiGearSixDuotone, PiScrollDuotone } from "react-icons/pi";
import {
  getCraftingItems,
  getMaterials,
  getMemberByDiscordId,
  getCraftingSettings,
  getPartyStrapActivity,
} from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import CraftingTabs from "../crafting-tabs";
import WebhookSettings from "../webhook-settings";
import { updateOwnCraftingWebhook } from "@/app/actions/member";
import PartyStrapShell from "../theme-shell";
import PartyStrapNav from "../party-strap-nav";
import SignOutButton from "../pending/sign-out-button";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Crafting - Party Strap",
};

export default async function CraftingPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const role = (session.user as any)?.role;
  const isBoaOnly = !!(session.user as any)?.isBoaOnly;
  const discordId = (session.user as any)?.id as string | undefined;
  const canManage = isPartyStrapAdmin(role);

  // Same access rule as the home page itself, plus the BOA Only flag on top —
  // a plain party_strap member without the flag gets sent back to the
  // calculator instead of here.
  if (role !== "party_strap" && !canManage) {
    redirect("/pending");
  }
  if (!isBoaOnly && !canManage) {
    redirect("/");
  }

  const [items, materials, member, craftingSettings, activity] = await Promise.all([
    getCraftingItems(),
    getMaterials(),
    discordId ? getMemberByDiscordId(discordId) : Promise.resolve(null),
    getCraftingSettings(),
    // Personal by default — admin/boss strap sees everyone's, same pattern
    // as Laporan Jualan/Registry Senjata.
    getPartyStrapActivity("crafting", canManage ? undefined : discordId),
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
                Crafting
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  craftingSettings.version === "v2" ? "bg-primary/10 text-primary" : "bg-gray-100 text-gray-500"
                }`}
              >
                {craftingSettings.version === "v2" ? "Stok Terpusat (v2)" : "Stok Manual (v1)"}
              </span>
            </div>
            <Text className="text-gray-500">
              {craftingSettings.version === "v2"
                ? "Catat crafting yang beneran kamu kerjakan — stok bahan tersinkron otomatis, hasilnya terkirim ke webhook terpusat."
                : "Catat crafting yang beneran kamu kerjakan — hasilnya otomatis terkirim ke webhook Discord kamu."}
            </Text>
          </div>
          <div className="flex items-center gap-2">
            {canManage && (
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
              >
                <PiScrollDuotone className="h-4 w-4" /> Kelola Resep
              </Link>
            )}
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

        <CraftingTabs
          version={craftingSettings.version}
          items={items}
          materials={materials}
          activity={activity}
          activityScopeLabel={canManage ? "Semua Orang" : "Kamu"}
        />

        {craftingSettings.version === "v1" && (
          <WebhookSettings currentUrl={member?.craftingWebhookUrl || ""} onSave={updateOwnCraftingWebhook} />
        )}
      </div>
    </PartyStrapShell>
  );
}
