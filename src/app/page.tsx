import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { Title, Text } from "rizzui/typography";
import { getCraftingItems, getMaterials } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import CraftingCalculator from "./crafting-calculator";
import RecipeManager from "./recipe-manager";
import PartyStrapShell from "./theme-shell";
import PartyStrapNav from "./party-strap-nav";
import SignOutButton from "./pending/sign-out-button";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Party Strap",
};

export default async function PartyStrapPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const role = (session.user as any)?.role;
  const isBoaOnly = !!(session.user as any)?.isBoaOnly;
  const isAdmin = isPartyStrapAdmin(role);
  // Admin/Boss Strap can drop in to manage recipes even without the
  // party_strap role themselves — everyone else needs to actually be
  // party_strap, or gets sent to pending instead.
  if (role !== "party_strap" && !isAdmin) {
    redirect("/pending");
  }

  const [items, materials] = await Promise.all([getCraftingItems(), getMaterials()]);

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
                Crafting Calculator
              </span>
            </div>
            <Text className="text-gray-500">
              Cari barang, masukin jumlah yang mau di-craft, dan lihat total bahan + waktu yang dibutuhkan.
            </Text>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-28">
              <SignOutButton />
            </div>
          </div>
        </div>

        <PartyStrapNav showCrafting={isBoaOnly || isAdmin} />

        <CraftingCalculator items={items} materials={materials} />

        {isAdmin && <RecipeManager items={items} materials={materials} />}
      </div>
    </PartyStrapShell>
  );
}
