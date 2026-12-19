import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { Title, Text } from "rizzui/typography";
import { getCraftingItems, getMaterials, getLoker8Settings, getCraftingSettings } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import StokGrid from "../stok-grid";
import PartyStrapShell from "../theme-shell";
import PartyStrapNav from "../party-strap-nav";
import SignOutButton from "../pending/sign-out-button";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Stok Loker 8 - Party Strap",
};

/** Read-only stock catalog — every party_strap member gets this, not just
 *  BOA Only, unlike Crafting/Loker 8/Jualan which stay gated behind that
 *  flag. Personal items (vest) are excluded since they're not Loker 8's
 *  shared stock — they belong to whichever member holds them. */
export default async function StokPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const role = (session.user as any)?.role;
  const isBoaOnly = !!(session.user as any)?.isBoaOnly;
  const canManage = isPartyStrapAdmin(role);

  if (role !== "party_strap" && !canManage) {
    redirect("/pending");
  }

  const [items, materials, loker8Settings, craftingSettings] = await Promise.all([
    getCraftingItems(),
    getMaterials(),
    getLoker8Settings(),
    getCraftingSettings(),
  ]);
  const loker8Items = items.filter((i: any) => !i.isPersonal);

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
                Stok Loker 8
              </span>
            </div>
            <Text className="text-gray-500">
              {loker8Settings.version === "v2"
                ? "Stok yang beneran ada sekarang di Loker 8 — angkanya sinkron otomatis."
                : "Loker 8 masih pakai stok manual, jadi angka di sini belum bisa real-time — tetap cek Discord/Deposit-Withdraw buat yang pasti."}
            </Text>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-28">
              <SignOutButton />
            </div>
          </div>
        </div>

        <PartyStrapNav showCrafting={isBoaOnly || canManage} />

        <StokGrid
          items={loker8Items}
          version={loker8Settings.version}
          materials={materials}
          materialsVersion={craftingSettings.version}
        />
      </div>
    </PartyStrapShell>
  );
}
