"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { Input, Text } from "rizzui";
import { PiMagnifyingGlassBold, PiPackageDuotone, PiClockDuotone } from "react-icons/pi";
import { CRAFT_TIME_SECONDS } from "@/lib/constants";

type CraftingItemView = {
  _id: string;
  name: string;
  imageUrl?: string;
  batchYield: number;
  weightPerUnit?: number;
  ingredients: { material: string; quantity: number }[];
};

type MaterialView = { name: string; imageUrl?: string; weightPerUnit?: number };

function formatDuration(totalSeconds: number): string {
  if (totalSeconds < 60) return `${totalSeconds} detik`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes < 60) return seconds === 0 ? `${minutes} menit` : `${minutes} menit ${seconds} detik`;
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  return restMinutes === 0 ? `${hours} jam` : `${hours} jam ${restMinutes} menit`;
}

// Small square image-or-placeholder thumbnail, reused for both the crafted
// item and each raw material — no dark: classes needed here at all: the
// gray-* scale is wired to CSS variables that already flip value under
// [data-theme="dark"] (gray-50 ~ white in light, ~black in dark, and so on
// down the scale), so a plain "border-gray-200 bg-gray-50" already renders
// correctly in both themes on its own.
function Thumb({ imageUrl, alt, size }: { imageUrl?: string; alt: string; size: number }) {
  if (imageUrl) {
    return (
      <Image
        src={imageUrl}
        alt={alt}
        width={size}
        height={size}
        unoptimized
        className="rounded-lg border border-gray-200 object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  // No image set yet (admin hasn't added one) — a plain icon placeholder
  // instead of a broken image, easy to swap later once real art exists.
  return (
    <div
      className="flex items-center justify-center rounded-lg border border-gray-200 bg-gray-50 text-gray-300"
      style={{ width: size, height: size }}
    >
      <PiPackageDuotone size={size * 0.55} />
    </div>
  );
}

export default function CraftingCalculator({
  items,
  materials,
}: {
  items: CraftingItemView[];
  materials: MaterialView[];
}) {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(items[0]?._id ?? null);
  const [craftCount, setCraftCount] = useState<number>(1);

  const materialByName = useMemo(() => {
    const map = new Map<string, MaterialView>();
    for (const m of materials) map.set(m.name, m);
    return map;
  }, [materials]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => item.name.toLowerCase().includes(q));
  }, [items, query]);

  const selected = items.find((item) => item._id === selectedId) ?? null;

  function handleSelect(item: CraftingItemView) {
    setSelectedId(item._id);
    setCraftCount(1);
  }

  const totalOutput = selected ? craftCount * selected.batchYield : 0;
  const totalSeconds = craftCount * CRAFT_TIME_SECONDS;

  // Only sums materials that actually have a weight set — leaving weight
  // unset for the rest just means they're excluded, not treated as 0kg (no
  // silent under-count that looks like a real total).
  const totalMaterialWeight = selected
    ? selected.ingredients.reduce((sum, ing) => {
        const weight = materialByName.get(ing.material)?.weightPerUnit;
        if (weight == null) return sum;
        return sum + weight * ing.quantity * craftCount;
      }, 0)
    : 0;
  const hasAnyMaterialWeight = selected?.ingredients.some(
    (ing) => materialByName.get(ing.material)?.weightPerUnit != null,
  );

  const totalOutputWeight = selected?.weightPerUnit != null ? selected.weightPerUnit * totalOutput : null;

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-gray-300 bg-gray-0 p-10 text-center">
        <Text className="text-gray-500">
          Belum ada resep crafting yang ditambahkan. Minta admin isi lewat panel di bawah.
        </Text>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      {/* Item picker — search box + scrollable grid of cards */}
      <div className="lg:col-span-2">
        <Input
          prefix={<PiMagnifyingGlassBold className="h-4 w-4 text-gray-400" />}
          placeholder="Cari barang..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="mb-3"
        />
        <div className="grid max-h-[560px] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
          {filtered.map((item) => (
            <button
              key={item._id}
              type="button"
              onClick={() => handleSelect(item)}
              className={`flex flex-col items-center gap-2 rounded-xl border p-3 text-center transition ${
                selectedId === item._id
                  ? "border-primary bg-primary/5 ring-1 ring-primary"
                  : "border-gray-200 bg-gray-0 hover:border-gray-300 hover:bg-gray-50"
              }`}
            >
              <Thumb imageUrl={item.imageUrl} alt={item.name} size={56} />
              <Text className="line-clamp-2 text-xs font-medium">{item.name}</Text>
            </button>
          ))}
          {filtered.length === 0 && (
            <Text className="col-span-full py-6 text-center text-sm text-gray-400">
              Tidak ada barang yang cocok.
            </Text>
          )}
        </div>
      </div>

      {/* Calculator panel for whatever's selected */}
      <div className="lg:col-span-3">
        {!selected ? (
          <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-gray-300 bg-gray-0 p-10">
            <Text className="text-gray-400">Pilih barang di sebelah kiri.</Text>
          </div>
        ) : (
          <div className="rounded-xl border border-gray-200 bg-gray-0 p-5">
            <div className="flex items-center gap-4">
              <Thumb imageUrl={selected.imageUrl} alt={selected.name} size={72} />
              <div>
                <Text className="text-lg font-semibold">{selected.name}</Text>
                <Text className="text-sm text-gray-500">1x craft menghasilkan {selected.batchYield} item</Text>
              </div>
            </div>

            <div className="mt-5">
              <Input
                type="number"
                label="Mau craft berapa kali?"
                min={1}
                value={craftCount}
                onChange={(e) => setCraftCount(Math.max(1, Number(e.target.value) || 1))}
              />
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-primary">
                Hasil: {totalOutput} item
              </span>
              <span className="flex items-center gap-1 rounded-full bg-gray-100 px-3 py-1 text-sm font-medium text-gray-600">
                <PiClockDuotone className="h-3.5 w-3.5" /> {formatDuration(totalSeconds)}
              </span>
              {hasAnyMaterialWeight && (
                <span className="rounded-full bg-gray-100 px-3 py-1 text-sm font-medium text-gray-600">
                  Berat bahan: {totalMaterialWeight.toFixed(2)} kg
                </span>
              )}
              {totalOutputWeight != null && (
                <span className="rounded-full bg-gray-100 px-3 py-1 text-sm font-medium text-gray-600">
                  Berat hasil: {totalOutputWeight.toFixed(2)} kg
                </span>
              )}
            </div>

            <div className="mt-5">
              <Text className="mb-2 text-sm font-medium text-gray-700">Total bahan yang dibutuhkan:</Text>
              <div className="divide-y divide-gray-100 overflow-hidden rounded-lg border border-gray-100">
                {selected.ingredients.map((ing) => (
                  <div key={ing.material} className="flex items-center gap-3 px-3 py-2">
                    <Thumb imageUrl={materialByName.get(ing.material)?.imageUrl} alt={ing.material} size={32} />
                    <Text className="flex-1 text-sm">{ing.material}</Text>
                    <Text className="text-sm font-semibold">{ing.quantity * craftCount}</Text>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
