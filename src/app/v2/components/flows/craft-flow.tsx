"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { ArrowRight, Clock, Package, Scale, Search, Send, Sparkles, Weight } from "lucide-react";
import { recordV2CraftResult } from "@/app/actions/crafting-v2";
import { friendlyError, unwrap } from "@/lib/action-result";
import { recordCraftAndNotify } from "@/app/actions/crafting";
import { CRAFT_TIME_SECONDS } from "@/lib/constants";
import { Card, TileCard } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Thumb } from "../kit/thumb";
import { PickerGrid, PickerTile } from "../kit/picker";
import { QtyStepper } from "../kit/stepper";
import { EmptyState, FieldLabel, InlineError } from "../kit/states";
import { Receipt } from "../kit/receipt";
import { isAlreadySentError, useSubmissionId } from "../kit/submission-id";
import { PhotoField } from "../kit/photo-field";
import { StockInput, StockModeSelect, manualRemaining, type StockMode } from "../kit/manual-stock";
import { formatDuration } from "./calculator";
import { cn } from "../../lib/utils";

type CraftingItemView = {
  _id: string;
  name: string;
  imageUrl?: string;
  batchYield: number;
  weightPerUnit?: number;
  ingredients: { material: string; quantity: number }[];
};
type MaterialView = { name: string; imageUrl?: string; centralStock?: number; weightPerUnit?: number };

/** Craft log (stok terpusat): pick an item, set how many crafts, see exactly
 *  what each material goes from -> to, then record. "Sisa" comes straight
 *  from the real central stock and the server applies the craft atomically;
 *  it posts to the ONE shared crafting webhook. */
export default function CraftFlow({
  items,
  materials,
  manual = false,
}: {
  items: CraftingItemView[];
  materials: MaterialView[];
  /** v1 "stok manual": the member types their own bahan stock (and whether
   *  it's counted before/after), and the result goes to their own webhook. */
  manual?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(items[0]?._id ?? null);
  const [craftCount, setCraftCount] = useState(1);
  const [keterangan, setKeterangan] = useState("");
  const [stockMode, setStockMode] = useState<StockMode>("sesudah");
  const [stocks, setStocks] = useState<Record<string, number | "">>({});
  const [photoUrl, setPhotoUrl] = useState("");
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const sid = useSubmissionId();
  const [error, setError] = useState("");
  const [sentMessage, setSentMessage] = useState<string | null>(null);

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
  const count = craftCount || 0;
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

  const remainingOf = (material: string, quantity: number) =>
    manual
      ? manualRemaining(stockMode, stocks[material] ?? "", quantity * count, "out")
      : (materialByName.get(material)?.centralStock ?? 0) - quantity * count;
  const shortages = selected ? selected.ingredients.filter((ing) => remainingOf(ing.material, ing.quantity) < 0) : [];

  function handleSelect(item: CraftingItemView) {
    setSelectedId(item._id);
    setCraftCount(1);
    setKeterangan("");
    setStocks({});
    setPhotoUrl("");
    setError("");
  }

  function handleSubmit() {
    if (!selected || count < 1) return;
    setError("");
    setSentMessage(null);
    startTransition(async () => {
      try {
        const common = {
          itemId: selected._id,
          craftCount: count,
          keterangan: keterangan.trim() || undefined,
          photoUrl: photoUrl || undefined,
        };
        const result = manual
          ? await recordCraftAndNotify({
              ...common,
              mode: stockMode,
              stocks: Object.fromEntries(Object.entries(stocks).map(([k, v]) => [k, v === "" ? 0 : v])),
            })
          : unwrap(await recordV2CraftResult({ ...common, submissionId: sid.get() }));
        setSentMessage(result.message);
        sid.renew();
        setCraftCount(1);
        setKeterangan("");
        setStocks({});
        setPhotoUrl("");
        router.refresh(); // fresh stock numbers for the other tabs
      } catch (err: any) {
        if (isAlreadySentError(err)) sid.renew();
        setError(friendlyError(err, "Gagal mencatat & mengirim webhook. Cek isian lalu coba lagi — kalau tetap gagal, kabari admin."));
      }
    });
  }

  if (items.length === 0) {
    return <EmptyState icon={<Package className="h-6 w-6" />}>Belum ada resep crafting yang ditambahkan.</EmptyState>;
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
        <Receipt message={sentMessage} onDismiss={() => setSentMessage(null)} />
        {!selected ? (
          <EmptyState>Pilih barang di sebelah kiri.</EmptyState>
        ) : (
          <div key={selected._id} className="v2-up space-y-4">
            <Card className="p-5">
              <div className="flex flex-wrap items-center gap-4">
                <Thumb imageUrl={selected.imageUrl} alt={selected.name} size={72} />
                <div className="min-w-0 flex-1">
                  <h3 className="text-xl font-semibold">{selected.name}</h3>
                  <p className="v2-muted-fg text-sm">1x craft menghasilkan {selected.batchYield} item</p>
                </div>
                <div>
                  <FieldLabel>Mau craft berapa kali?</FieldLabel>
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

            <Card className="space-y-3 p-5">
              <h4 className="v2-label">{manual ? "Bahan & stok di brankas kamu" : "Bahan terpakai (stok terpusat)"}</h4>
              {manual && <StockModeSelect value={stockMode} onChange={setStockMode} verb="diambil" />}
              <div className="space-y-2">
                {selected.ingredients.map((ing) => {
                  const mat = materialByName.get(ing.material);
                  const consumed = ing.quantity * count;
                  const stock = mat?.centralStock ?? 0;
                  const remaining = remainingOf(ing.material, ing.quantity);
                  const bad = remaining < 0;
                  return (
                    <div key={ing.material} className={cn("v2-line", bad && "is-bad")}>
                      <Thumb imageUrl={mat?.imageUrl} alt={ing.material} size={36} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{ing.material}</p>
                        <p className={cn("v2-flow v2-mono", bad && "is-neg")}>
                          {manual ? (
                            <>
                              Sisa <b>{remaining}</b>
                            </>
                          ) : (
                            <>
                              {stock} <ArrowRight className="inline h-3 w-3" /> <b>{remaining}</b>
                            </>
                          )}
                          {bad && " (stok kurang!)"}
                        </p>
                      </div>
                      <span className="v2-mono v2-tag" key={consumed}>
                        −{consumed}
                      </span>
                      {manual && (
                        <StockInput
                          value={stocks[ing.material] ?? ""}
                          onChange={(v) => setStocks((st) => ({ ...st, [ing.material]: v }))}
                          label={`Stok ${ing.material}`}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card className="space-y-4 p-5">
              <div>
                <FieldLabel>Keterangan (opsional)</FieldLabel>
                <Input placeholder="Misal: buat stok jualan" value={keterangan} onChange={(e) => setKeterangan(e.target.value)} />
              </div>
              <PhotoField label="Foto (opsional)" value={photoUrl} onChange={setPhotoUrl} />
              <div className="space-y-2">
                <Button key={count > 0 ? "ready" : "idle"} className={cn("w-full", count > 0 && "v2-ready")} size="lg" onClick={handleSubmit} loading={isPending} disabled={count < 1}>
                  {!isPending && <Send />} {manual ? "Catat & Kirim ke Webhook" : "Catat & Kirim ke Webhook Terpusat"}
                </Button>
                {shortages.length > 0 && (
                  <p className="text-center text-xs font-medium text-[var(--v2-down)]">
                    Stok {shortages.map((s) => s.material).join(", ")} kurang — hasilnya bakal minus kalau tetap dikirim.
                  </p>
                )}
              </div>
              <InlineError>{error}</InlineError>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
