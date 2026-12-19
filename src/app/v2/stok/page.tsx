import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { getCraftingItems, getMaterials, getLoker8Settings, getCraftingSettings } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import StokGrid from "../components/stok-grid";
import PageHeader from "../components/page-header";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Stok Loker 8 - Party Strap",
};

export default async function V2StokPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const role = (session.user as any)?.role;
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
    <div className="space-y-6">
      <PageHeader
        title="Stok Loker 8"
        description={
          loker8Settings.version === "v2"
            ? "Stok yang beneran ada sekarang di Loker 8 — angkanya sinkron otomatis."
            : "Loker 8 masih pakai stok manual, jadi angka di sini belum bisa real-time — tetap cek Discord/Deposit-Withdraw buat yang pasti."
        }
      />

      <StokGrid items={loker8Items} version={loker8Settings.version} materials={materials} materialsVersion={craftingSettings.version} />
    </div>
  );
}
