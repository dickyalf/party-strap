"use client";

import { useMemo, useState, useTransition } from "react";
import Image from "next/image";
import { Input, Text, Button, RadioGroup, Radio } from "rizzui";
import {
  PiMagnifyingGlassBold,
  PiPackageDuotone,
  PiPaperPlaneTiltBold,
  PiCheckCircleDuotone,
  PiClockDuotone,
} from "react-icons/pi";
import { recordCraftAndNotify } from "@/app/actions/crafting";
import { CRAFT_TIME_SECONDS } from "@/lib/constants";
import ImageUploadField from "./image-upload-field";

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

// No dark: classes — BOA's gray-* scale already flips value under
// [data-theme="dark"] (see theme-shell.tsx), so plain classes adapt on
// their own in both themes.
function Thumb({ imageUrl, alt, size = 40 }: { imageUrl?: string; alt: string; size?: number }) {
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
  return (
    <div
      className="flex items-center justify-center rounded-lg border border-gray-200 bg-gray-50 text-gray-300"
      style={{ width: size, height: size }}
    >
      <PiPackageDuotone size={size * 0.55} />
    </div>
  );
}

export default function CraftingLog({
  items,
  materials,
}: {
  items: CraftingItemView[];
  materials: MaterialView[];
}) {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(items[0]?._id ?? null);
  const [craftCount, setCraftCount] = useState(1);
  const [mode, setMode] = useState<"sebelum" | "sesudah">("sesudah");
  const [stocks, setStocks] = useState<Record<string, number>>({});
  const [keterangan, setKeterangan] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [isPending, startTransition] = useTransition();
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

  function handleSelect(item: CraftingItemView) {
    setSelectedId(item._id);
    setCraftCount(1);
    setStocks({});
    setKeterangan("");
    setPhotoUrl("");
    setSentMessage(null);
    setError("");
  }

  function handleSubmit() {
    if (!selected) return;
    setError("");
    setSentMessage(null);
    startTransition(async () => {
      try {
        const result = await recordCraftAndNotify({
          itemId: selected._id,
          craftCount: craftCount || 1,
          mode,
          stocks,
          keterangan: keterangan.trim() || undefined,
          photoUrl: photoUrl || undefined,
        });
        setSentMessage(result.message);
        setKeterangan("");
        setPhotoUrl("");
      } catch (err: any) {
        setError(err?.message || "Gagal mencatat & mengirim webhook.");
      }
    });
  }

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-gray-300 bg-gray-0 p-10 text-center">
        <Text className="text-gray-500">Belum ada resep crafting yang ditambahkan.</Text>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      {/* Item picker — same search + card grid as the Calculator page */}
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

      <div className="lg:col-span-3">
        {!selected ? (
          <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-gray-300 bg-gray-0 p-10">
            <Text className="text-gray-400">Pilih barang di sebelah kiri.</Text>
          </div>
        ) : (
          <div className="space-y-5 rounded-xl border border-gray-200 bg-gray-0 p-5">
            <div className="flex items-center gap-4">
              <Thumb imageUrl={selected.imageUrl} alt={selected.name} size={64} />
              <div>
                <Text className="text-lg font-semibold">{selected.name}</Text>
                <Text className="text-sm text-gray-500">1x craft menghasilkan {selected.batchYield} item</Text>
              </div>
            </div>

            <Input
              type="number"
              label="Mau craft berapa kali?"
              min={1}
              value={craftCount === 0 ? "" : craftCount}
              onChange={(e) => {
                const v = e.target.value;
                setCraftCount(v === "" ? 0 : Math.max(0, Number(v) || 0));
              }}
            />

            <div className="flex flex-wrap items-center gap-2">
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

            <div>
              <Text className="mb-1 text-sm font-medium text-gray-700">Stok yang kamu isi nanti dihitung dari:</Text>
              <RadioGroup value={mode} setValue={(v) => setMode(v as "sebelum" | "sesudah")} className="flex gap-6">
                <Radio label="Sebelum diambil" value="sebelum" />
                <Radio label="Sesudah diambil" value="sesudah" />
              </RadioGroup>
              <Text className="mt-1 text-xs text-gray-400">
                {mode === "sebelum"
                  ? "Isi stok saat ini (sebelum diambil) — sistem otomatis kurangin sesuai yang kepakai."
                  : "Isi stok setelah kamu ambil bahannya — angkanya dipakai langsung apa adanya."}
              </Text>
            </div>

            <div>
              <Text className="mb-2 text-sm font-medium text-gray-700">Bahan & stok di brankas kamu:</Text>
              <div className="overflow-hidden rounded-lg border border-gray-100">
                <table className="w-full text-left text-sm">
                  <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="px-3 py-2">Bahan</th>
                      <th className="px-3 py-2 text-right">Terpakai</th>
                      <th className="px-3 py-2">Stok Kamu</th>
                      <th className="px-3 py-2 text-right">Sisa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.ingredients.map((ing) => {
                      const consumed = ing.quantity * craftCount;
                      const stockInput = stocks[ing.material] ?? 0;
                      const remaining = mode === "sesudah" ? stockInput : stockInput - consumed;
                      return (
                        <tr key={ing.material} className="border-t border-gray-50">
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2">
                              <Thumb imageUrl={materialByName.get(ing.material)?.imageUrl} alt={ing.material} size={28} />
                              <Text className="text-sm">{ing.material}</Text>
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right text-gray-500">-{consumed}</td>
                          <td className="px-3 py-2">
                            <Input
                              type="number"
                              placeholder="0"
                              value={stocks[ing.material] ?? ""}
                              onChange={(e) =>
                                setStocks((s) => ({ ...s, [ing.material]: Number(e.target.value) || 0 }))
                              }
                              inputClassName="text-right"
                              className="w-28"
                            />
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-semibold ${
                              remaining < 0 ? "text-red-600" : "text-gray-900"
                            }`}
                          >
                            {remaining}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <Input
              label="Keterangan (opsional)"
              placeholder="Misal: buat stok jualan"
              value={keterangan}
              onChange={(e) => setKeterangan(e.target.value)}
            />

            <ImageUploadField label="Foto (opsional)" value={photoUrl} onChange={setPhotoUrl} previewSize={240} />

            <Button className="w-full" onClick={handleSubmit} isLoading={isPending}>
              <PiPaperPlaneTiltBold className="me-1.5 h-4 w-4" /> Catat & Kirim ke Webhook
            </Button>

            {error && <Text className="text-sm text-red-600">{error}</Text>}

            {sentMessage && (
              <div className="rounded-lg border border-green-200 bg-green-50 p-3">
                <div className="mb-1.5 flex items-center gap-1.5 text-green-700">
                  <PiCheckCircleDuotone className="h-4 w-4" />
                  <Text className="text-xs font-medium text-green-700">Terkirim ke webhook</Text>
                </div>
                <pre className="whitespace-pre-wrap rounded-md bg-gray-900 p-3 font-mono text-xs text-gray-100">
                  {sentMessage}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
