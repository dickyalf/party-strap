"use client";

import { useMemo, useState, useTransition } from "react";
import Image from "next/image";
import { Input, Text, Button } from "rizzui";
import {
  PiMagnifyingGlassBold,
  PiPackageDuotone,
  PiPaperPlaneTiltBold,
  PiCheckCircleDuotone,
  PiTrashBold,
  PiPlusBold,
  PiCheckBold,
} from "react-icons/pi";
import { recordV2MaterialWithdrawAndNotify } from "@/app/actions/crafting-v2";
import ImageUploadField from "./image-upload-field";

type MaterialView = { _id: string; name: string; imageUrl?: string; centralStock?: number };
type CartRow = { materialId: string; quantity: number };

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

/** Withdraw bahan satu persatu dari stok terpusat — mirror of
 *  CraftingV2MaterialDeposit, but subtracting instead of adding, and NOT
 *  for crafting (that's the Craft tab, which consumes bahan via a recipe).
 *  This is for taking bahan out directly — rusak, dipakai di luar
 *  crafting, dll — so Keterangan is required, same as Deposit. */
export default function CraftingV2MaterialWithdraw({ materials }: { materials: MaterialView[] }) {
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartRow[]>([]);
  const [keterangan, setKeterangan] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  const materialById = useMemo(() => new Map(materials.map((m) => [m._id, m])), [materials]);
  const cartIds = useMemo(() => new Set(cart.map((row) => row.materialId)), [cart]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return materials;
    return materials.filter((m) => m.name.toLowerCase().includes(q));
  }, [materials, query]);

  function addToCart(material: MaterialView) {
    setSentMessage(null);
    setError("");
    setCart((c) =>
      c.some((row) => row.materialId === material._id) ? c : [...c, { materialId: material._id, quantity: 1 }],
    );
  }

  function removeFromCart(materialId: string) {
    setCart((c) => c.filter((row) => row.materialId !== materialId));
  }

  function updateQuantity(materialId: string, quantity: number) {
    setCart((c) => c.map((row) => (row.materialId === materialId ? { ...row, quantity } : row)));
  }

  function handleSubmit() {
    if (cart.length === 0 || !keterangan.trim()) return;
    setError("");
    setSentMessage(null);
    startTransition(async () => {
      try {
        const result = await recordV2MaterialWithdrawAndNotify({
          keterangan: keterangan.trim(),
          items: cart.map((row) => ({ materialId: row.materialId, quantity: row.quantity || 1 })),
          photoUrl: photoUrl || undefined,
        });
        setSentMessage(result.message);
        setCart([]);
        setKeterangan("");
        setPhotoUrl("");
      } catch (err: any) {
        setError(err?.message || "Gagal mencatat & mengirim webhook.");
      }
    });
  }

  if (materials.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-gray-300 bg-gray-0 p-10 text-center">
        <Text className="text-gray-500">Belum ada bahan.</Text>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      <div className="lg:col-span-2">
        <Input
          prefix={<PiMagnifyingGlassBold className="h-4 w-4 text-gray-400" />}
          placeholder="Cari bahan..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="mb-3"
        />
        <div className="grid max-h-[560px] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
          {filtered.map((material) => {
            const inCart = cartIds.has(material._id);
            return (
              <button
                key={material._id}
                type="button"
                onClick={() => addToCart(material)}
                className={`relative flex flex-col items-center gap-2 rounded-xl border p-3 text-center transition ${
                  inCart
                    ? "border-primary bg-primary/5 ring-1 ring-primary"
                    : "border-gray-200 bg-gray-0 hover:border-gray-300 hover:bg-gray-50"
                }`}
              >
                <span
                  className={`absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full ${
                    inCart ? "bg-primary text-white" : "bg-gray-100 text-gray-400"
                  }`}
                >
                  {inCart ? <PiCheckBold size={12} /> : <PiPlusBold size={12} />}
                </span>
                <Thumb imageUrl={material.imageUrl} alt={material.name} size={56} />
                <Text className="line-clamp-2 text-xs font-medium">{material.name}</Text>
                <Text className="text-[10px] text-gray-400">Stok: {material.centralStock ?? 0}</Text>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <Text className="col-span-full py-6 text-center text-sm text-gray-400">
              Tidak ada bahan yang cocok.
            </Text>
          )}
        </div>
      </div>

      <div className="lg:col-span-3">
        <div className="space-y-5 rounded-xl border border-gray-200 bg-gray-0 p-5">
          <div className="flex items-center justify-between">
            <Text className="text-lg font-semibold">Cart Withdraw Bahan (v2)</Text>
            <Text className="text-sm text-gray-500">{cart.length} bahan</Text>
          </div>

          {cart.length === 0 ? (
            <div className="flex items-center justify-center rounded-lg border border-dashed border-gray-300 p-8">
              <Text className="text-gray-400">Klik bahan di sebelah kiri untuk menambah ke cart.</Text>
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-gray-100">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-3 py-2">Bahan</th>
                    <th className="px-3 py-2">Stok Sekarang</th>
                    <th className="px-3 py-2">Jumlah Tarik</th>
                    <th className="px-3 py-2 text-right">Jadi</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {cart.map((row) => {
                    const material = materialById.get(row.materialId);
                    if (!material) return null;
                    const current = material.centralStock ?? 0;
                    const after = current - row.quantity;
                    return (
                      <tr key={row.materialId} className="border-t border-gray-50">
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <Thumb imageUrl={material.imageUrl} alt={material.name} size={28} />
                            <Text className="text-sm">{material.name}</Text>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-gray-500">{current}</td>
                        <td className="px-3 py-2">
                          <Input
                            type="number"
                            min={1}
                            value={row.quantity === 0 ? "" : row.quantity}
                            onChange={(e) => {
                              const v = e.target.value;
                              updateQuantity(row.materialId, v === "" ? 0 : Math.max(0, Number(v) || 0));
                            }}
                            className="w-24"
                          />
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-semibold ${
                            after < 0 ? "text-red-600" : "text-gray-900"
                          }`}
                        >
                          {after}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => removeFromCart(row.materialId)}
                            className="rounded-md p-1.5 text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                            aria-label={`Hapus ${material.name} dari cart`}
                          >
                            <PiTrashBold size={16} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <Input
            label="Keterangan"
            value={keterangan}
            onChange={(e) => setKeterangan(e.target.value)}
            placeholder="Misal: rusak, dipakai di luar crafting, dll"
          />

          <ImageUploadField label="Foto (opsional)" value={photoUrl} onChange={setPhotoUrl} previewSize={240} />

          <Button
            className="w-full"
            onClick={handleSubmit}
            isLoading={isPending}
            disabled={cart.length === 0 || !keterangan.trim()}
          >
            <PiPaperPlaneTiltBold className="me-1.5 h-4 w-4" /> Catat & Kirim ke Webhook Terpusat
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
      </div>
    </div>
  );
}
