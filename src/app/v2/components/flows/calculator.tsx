"use client";

import { useMemo, useState } from "react";
import { Clock, Package, Scale, Search, Sparkles, Weight } from "lucide-react";
import { CRAFT_TIME_SECONDS } from "@/lib/constants";
import { Card, TileCard } from "../ui/card";
import { Input } from "../ui/input";
import { Thumb } from "../kit/thumb";
import { PickerGrid, PickerTile } from "../kit/picker";
import { QtyStepper } from "../kit/stepper";
import { EmptyState, FieldLabel } from "../kit/states";

type CraftingItemView = {
  _id: string;
  name: string;
  imageUrl?: string;
  batchYield: number;
  weightPerUnit?: number;
  ingredients: { material: string; quantity: number }[];
};
type MaterialView = { name: string; imageUrl?: string; weightPerUnit?: number };

export function formatDuration(totalSeconds: number): string {
  if (totalSeconds < 60) return `${totalSeconds} detik`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes < 60) return seconds === 0 ? `${minutes} menit` : `${minutes} menit ${seconds} detik`;
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  return restMinutes === 0 ? `${hours} jam` : `${hours} jam ${restMinutes} menit`;
}

/** Crafting calculator: pick an item, set how many crafts, read off the
 *  total output, time, weight and every ingredient quantity. */
export default function Calculator({ items, materials }: { items: CraftingItemView[]; materials: MaterialView[] }) {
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
  const count = Math.max(1, craftCount || 1);

  function handleSelect(item: CraftingItemView) {
    setSelectedId(item._id);
    setCraftCount(1);
  }

  const totalOutput = selected ? count * selected.batchYield : 0;
  const totalSeconds = count * CRAFT_TIME_SECONDS;

  // Only sums materials that actually have a weight set — leaving weight
  // unset for the rest just means they're excluded, not treated as 0kg (no
  // silent under-count that looks like a real total).
  const totalMaterialWeight = selected
    ? selected.ingredients.reduce((sum, ing) => {
        const weight = materialByName.get(ing.material)?.weightPerUnit;
        if (weight == null) return sum;
        return sum + weight * ing.quantity * count;
      }, 0)
    : 0;
  const hasAnyMaterialWeight = selected?.ingredients.some((ing) => materialByName.get(ing.material)?.weightPerUnit != null);
  const totalOutputWeight = selected?.weightPerUnit != null ? selected.weightPerUnit * totalOutput : null;

  if (items.length === 0) {
    return <EmptyState icon={<Package className="h-6 w-6" />}>Belum ada resep crafting yang ditambahkan. Minta admin isi lewat panel di bawah.</EmptyState>;
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      <Card className="v2-sticky p-4 lg:col-span-2">
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 v2-faint-fg" />
          <Input className="pl-10" placeholder="Cari barang..." value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="v2-scroll v2-pickscroll">
          <PickerGrid>
            {filtered.map((item) => (
              <PickerTile key={item._id} selected={selectedId === item._id} onClick={() => handleSelect(item)} imageUrl={item.imageUrl} name={item.name} />
            ))}
          </PickerGrid>
          {filtered.length === 0 && <p className="v2-muted-fg py-6 text-center text-sm">Tidak ada barang yang cocok.</p>}
        </div>
      </Card>

      <div className="space-y-4 lg:col-span-3">
        {!selected ? (
          <EmptyState>Pilih barang di sebelah kiri.</EmptyState>
        ) : (
          <div key={selected._id} className="space-y-4 v2-up">
            <Card className="p-5">
              <div className="flex flex-wrap items-center gap-4">
                <Thumb imageUrl={selected.imageUrl} alt={selected.name} size={72} />
                <div className="min-w-0 flex-1">
                  <h3 className="text-xl font-semibold">{selected.name}</h3>
                  <p className="v2-muted-fg text-sm">1x craft menghasilkan {selected.batchYield} item</p>
                </div>
                <div>
                  <FieldLabel>Craft berapa kali?</FieldLabel>
                  <QtyStepper value={craftCount} onChange={setCraftCount} min={1} label="Jumlah craft" />
                </div>
              </div>
            </Card>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <TileCard tone="mint" className="v2-kpi !gap-2 !p-4">
                <p className="v2-kpi-label">
                  <Sparkles className="h-3.5 w-3.5" /> Hasil
                </p>
                <p className="v2-mono v2-kpi-val !text-[22px]" key={totalOutput}>
                  {totalOutput}
                </p>
                <p className="v2-kpi-dl !mt-0">item</p>
              </TileCard>
              <TileCard tone="sky" className="v2-kpi !gap-2 !p-4">
                <p className="v2-kpi-label">
                  <Clock className="h-3.5 w-3.5" /> Waktu
                </p>
                <p className="v2-mono v2-kpi-val !whitespace-normal !text-[17px] !leading-tight">{formatDuration(totalSeconds)}</p>
                <p className="v2-kpi-dl !mt-0">total craft</p>
              </TileCard>
              {hasAnyMaterialWeight && (
                <TileCard tone="lemon" className="v2-kpi !gap-2 !p-4">
                  <p className="v2-kpi-label">
                    <Weight className="h-3.5 w-3.5" /> Berat bahan
                  </p>
                  <p className="v2-mono v2-kpi-val !text-[22px]">{totalMaterialWeight.toFixed(2)}</p>
                  <p className="v2-kpi-dl !mt-0">kg</p>
                </TileCard>
              )}
              {totalOutputWeight != null && (
                <TileCard tone="coral" className="v2-kpi !gap-2 !p-4">
                  <p className="v2-kpi-label">
                    <Scale className="h-3.5 w-3.5" /> Berat hasil
                  </p>
                  <p className="v2-mono v2-kpi-val !text-[22px]">{totalOutputWeight.toFixed(2)}</p>
                  <p className="v2-kpi-dl !mt-0">kg</p>
                </TileCard>
              )}
            </div>

            <Card className="space-y-2 p-5">
              <h4 className="v2-label mb-1">Total bahan yang dibutuhkan</h4>
              {selected.ingredients.map((ing) => (
                <div key={ing.material} className="v2-line">
                  <Thumb imageUrl={materialByName.get(ing.material)?.imageUrl} alt={ing.material} size={36} />
                  <span className="flex-1 text-sm font-semibold">{ing.material}</span>
                  <span className="v2-mono v2-tag is-primary text-sm" key={ing.quantity * count}>
                    ×{ing.quantity * count}
                  </span>
                </div>
              ))}
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
