import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { Scroll, Settings } from "lucide-react";
import { getMaterials, getCraftingSettings } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import { MaterialWithdrawFlow } from "../../components/flows/stock-flows";
import PageHeader from "../../components/page-header";
import { Button } from "../../components/ui/button";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Withdraw Bahan - Party Strap",
};

export default async function V2CraftingWithdrawPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const role = (session.user as any)?.role;
  const isBoaOnly = !!(session.user as any)?.isBoaOnly;
  const canManage = isPartyStrapAdmin(role);

  if (role !== "party_strap" && !canManage) {
    redirect("/pending");
  }
  if (!isBoaOnly && !canManage) {
    redirect("/v2");
  }

  const [materials, craftingSettings] = await Promise.all([getMaterials(), getCraftingSettings()]);
  if (craftingSettings.version !== "v2") {
    redirect("/v2/crafting/craft");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Withdraw Bahan"
        badges={[{ label: "Crafting" }, { label: "Stok Terpusat (v2)", tone: "accent" }]}
        description="Ambil bahan dari stok terpusat tanpa nge-craft apa-apa (rusak, dipakai di luar crafting, dll)."
        actions={
          <>
            {canManage && (
              <Button asChild variant="outline" size="sm">
                <Link href="/v2/kalkulator">
                  <Scroll className="h-4 w-4" /> Kelola Resep
                </Link>
              </Button>
            )}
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

      <MaterialWithdrawFlow materials={materials} />
    </div>
  );
}
