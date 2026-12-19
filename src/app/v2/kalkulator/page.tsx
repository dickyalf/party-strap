import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { getCraftingItems, getMaterials } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import PageHeader from "../components/page-header";
import RecipeManager from "../components/recipe-manager";
import Calculator from "../components/flows/calculator";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Kalkulator Crafting - Party Strap",
};

export default async function V2KalkulatorPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const role = (session.user as any)?.role;
  const isAdmin = isPartyStrapAdmin(role);
  if (role !== "party_strap" && !isAdmin) {
    redirect("/pending");
  }

  const [items, materials] = await Promise.all([getCraftingItems(), getMaterials()]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kalkulator Crafting"
        badges={[{ label: "Calculator" }]}
        description="Cari barang, masukin jumlah yang mau di-craft, dan lihat total bahan + waktu yang dibutuhkan."
      />

      <Calculator items={items} materials={materials} />

      {isAdmin && <RecipeManager items={items} materials={materials} />}
    </div>
  );
}
