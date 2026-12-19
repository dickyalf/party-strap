"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { Input, Text } from "rizzui";
import { PiMagnifyingGlassBold, PiPackageDuotone } from "react-icons/pi";

type CraftingItemView = {
  _id: string;
  name: string;
  imageUrl?: string;
  price?: number;
  isWeapon?: boolean;
  centralStock?: number;
};
type MaterialView = { _id: string; name: string; imageUrl?: string; centralStock?: number };

function formatRupiah(amount: number) {
  return `$${amount.toLocaleString("id-ID")}`;
}

function StockBadge({
  version,
  stock,
  manualHint = "Stok dicatat manual — cek Loker 8",
}: {
  version: "v1" | "v2";
  stock: number;
  manualHint?: string;
}) {
  if (version === "v1") {
    return <Text className="text-xs text-gray-400">{manualHint}</Text>;
  }
  const color = stock <= 0 ? "text-red-600" : stock < 10 ? "text-amber-600" : "text-green-600";
  return (
    <Text className={`text-2xl font-bold ${color}`}>
      {stock} <span className="text-sm font-medium text-gray-400">pcs</span>
    </Text>
  );
}

/** Big-picture, plain-language stock catalog — every party_strap member
 *  gets to see this, not just BOA Only, since "berapa stok X sekarang"
 *  is something anyone might want to check before asking around. Read-only:
 *  no editing happens here, that's still Deposit/Withdraw on Loker 8 (for
 *  barang) or Crafting (for bahan). Bahan gets its own tab since it's a
 *  separate catalog (Material, not CraftingItem) tracked by Crafting's own
 *  v1/v2 toggle, not Loker 8's. */
export default function StokGrid({
  items,
  version,
  materials,
  materialsVersion,
}: {
  items: CraftingItemView[];
  version: "v1" | "v2";
  materials: MaterialView[];
  materialsVersion: "v1" | "v2";
}) {
  const [tab, setTab] = useState<"barang" | "bahan">("barang");
  const [query, setQuery] = useState("");

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => item.name.toLowerCase().includes(q));
  }, [items, query]);

  const filteredMaterials = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return materials;
    return materials.filter((m) => m.name.toLowerCase().includes(q));
  }, [materials, query]);

  return (
    <div className="space-y-4">
      <div className="inline-flex flex-wrap rounded-lg border border-gray-200 bg-gray-50 p-1">
        {(
          [
            { value: "barang" as const, label: "Barang (Loker 8)" },
            { value: "bahan" as const, label: "Bahan (Crafting)" },
          ]
        ).map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setTab(opt.value)}
            className={`rounded-md px-4 py-1.5 text-sm font-medium transition ${
              tab === opt.value ? "bg-gray-0 text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <Input
        prefix={<PiMagnifyingGlassBold className="h-4 w-4 text-gray-400" />}
        placeholder={tab === "barang" ? "Cari barang..." : "Cari bahan..."}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="max-w-sm"
      />

      {tab === "barang" &&
        (filteredItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 bg-gray-0 p-10 text-center">
            <Text className="text-gray-500">Tidak ada barang yang cocok.</Text>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {filteredItems.map((item) => (
              <div
                key={item._id}
                className="flex flex-col items-center gap-3 rounded-xl border border-gray-200 bg-gray-0 p-4 text-center"
              >
                {item.imageUrl ? (
                  <Image
                    src={item.imageUrl}
                    alt={item.name}
                    width={96}
                    height={96}
                    unoptimized
                    className="h-24 w-24 rounded-lg border border-gray-100 object-cover"
                  />
                ) : (
                  <div className="flex h-24 w-24 items-center justify-center rounded-lg border border-gray-100 bg-gray-50 text-gray-300">
                    <PiPackageDuotone size={40} />
                  </div>
                )}
                <div>
                  <Text className="font-semibold text-gray-900">{item.name}</Text>
                  {item.isWeapon && (
                    <Text className="text-[10px] font-medium uppercase tracking-wide text-gray-400">Senjata</Text>
                  )}
                </div>
                <StockBadge version={version} stock={item.centralStock ?? 0} />
                {item.price != null && (
                  <Text className="text-xs text-gray-400">Harga jual: {formatRupiah(item.price)}</Text>
                )}
              </div>
            ))}
          </div>
        ))}

      {tab === "bahan" &&
        (filteredMaterials.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 bg-gray-0 p-10 text-center">
            <Text className="text-gray-500">Tidak ada bahan yang cocok.</Text>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {filteredMaterials.map((material) => (
              <div
                key={material._id}
                className="flex flex-col items-center gap-3 rounded-xl border border-gray-200 bg-gray-0 p-4 text-center"
              >
                {material.imageUrl ? (
                  <Image
                    src={material.imageUrl}
                    alt={material.name}
                    width={96}
                    height={96}
                    unoptimized
                    className="h-24 w-24 rounded-lg border border-gray-100 object-cover"
                  />
                ) : (
                  <div className="flex h-24 w-24 items-center justify-center rounded-lg border border-gray-100 bg-gray-50 text-gray-300">
                    <PiPackageDuotone size={40} />
                  </div>
                )}
                <Text className="font-semibold text-gray-900">{material.name}</Text>
                <StockBadge
                  version={materialsVersion}
                  stock={material.centralStock ?? 0}
                  manualHint="Stok dicatat manual — cek Crafting"
                />
              </div>
            ))}
          </div>
        ))}
    </div>
  );
}
