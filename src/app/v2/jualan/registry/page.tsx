import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { Settings, Crosshair, Users, Layers, ListChecks } from "lucide-react";
import {
  getCraftingItems,
  getMemberNames,
  getWeaponRegistry,
  getIncompleteWeaponSales,
  getLoker8Settings,
  getWeaponRegistrars,
} from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import WeaponSnBackfill from "../../components/weapon-sn-backfill";
import PageHeader from "../../components/page-header";
import { Card } from "../../components/ui/card";
import { StatTile } from "../../components/kit/section";
import { normalizeName } from "@/lib/member-names";
import { Button } from "../../components/ui/button";
import WeaponRegistryTable from "../../components/weapon-registry-table";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Registry Senjata - Party Strap",
};

export default async function V2JualanRegistryPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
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

  const { q } = await searchParams;
  const [items, memberNames, registryEntries, incompleteSales, loker8Settings, registrars] = await Promise.all([
    getCraftingItems(),
    getMemberNames(),
    getWeaponRegistry(canManage ? undefined : discordId),
    getIncompleteWeaponSales(),
    getLoker8Settings(),
    canManage ? getWeaponRegistrars() : Promise.resolve([]),
  ]);
  const weapons = items.filter((i: { isWeapon?: boolean }) => i.isWeapon);
  const memberNameList = memberNames.map((m: { name: string }) => m.name);

  const owners = new Set(registryEntries.map((e: { ownerName: string }) => normalizeName(e.ownerName))).size;
  const kinds = new Set(registryEntries.map((e: { itemName: string }) => e.itemName)).size;
  const missingSn = incompleteSales.reduce(
    (n: number, s: { quantity: number; serials?: string[] }) => n + Math.max(0, s.quantity - (s.serials?.length ?? 0)),
    0,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Registry Senjata"
        badges={[
          { label: "Jualan (BOA Only)" },
          { label: loker8Settings.version === "v2" ? "Stok Terpusat (v2)" : "Stok Manual (v1)", tone: loker8Settings.version === "v2" ? "accent" : "default" },
        ]}
        description="Registry senjata dan serial number penjualan."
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

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Senjata terdaftar" icon={Crosshair} tone="ocean" value={registryEntries.length} sub={canManage ? "Semua registrar" : "Yang kamu daftarkan"} />
        <StatTile label="Pemilik" icon={Users} tone="sky" value={owners} sub="Nama berbeda" />
        <StatTile label="Jenis senjata" icon={Layers} tone="mint" value={`${kinds}/${weapons.length}`} sub="Sudah punya unit" />
        <StatTile
          label="SN belum lengkap"
          icon={ListChecks}
          tone={missingSn > 0 ? "lemon" : "mint"}
          value={missingSn}
          sub={missingSn > 0 ? "Perlu diisi" : "Semua lengkap"}
        />
      </div>

      <WeaponSnBackfill sales={incompleteSales} />

      <Card className="space-y-4 p-4 sm:p-5">
        <WeaponRegistryTable
          weapons={weapons}
          initialEntries={registryEntries}
          memberNames={memberNameList}
          isAdmin={canManage}
          registrars={registrars}
          initialQuery={(q ?? "").slice(0, 80)}
        />
      </Card>
    </div>
  );
}
