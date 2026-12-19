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
import { recordV2DepositAndNotify } from "@/app/actions/loker8-v2";
import ImageUploadField from "./image-upload-field";

type CraftingItemView = { _id: string; name: string; imageUrl?: string; isPersonal?: boolean; centralStock?: number };
type CartRow = { itemId: string; quantity: number };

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

const DEFAULT_KETERANGAN = "RESTOK";

/** v2 deposit — same cart idea as v1, but no "stok kamu" input at all: the
 *  stock shown is the real, always-current CraftingItem.centralStock, and
 *  the "jadi" figure is just that plus what you're adding. Vests
 *  (isPersonal) aren't offered here — same as v1. */
export default function Loker8V2Deposit({ items: allItems }: { items: CraftingItemView[] }) {
  const items = useMemo(() => allItems.filter((item) => !item.isPersonal), [allItems]);
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartRow[]>([]);
  const [keterangan, setKeterangan] = useState(DEFAULT_KETERANGAN);
  const [photoUrl, setPhotoUrl] = useState("");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  const itemById = useMemo(() => new Map(items.map((item) => [item._id, item])), [items]);
  const cartIds = useMemo(() => new Set(cart.map((row) => row.itemId)), [cart]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => item.name.toLowerCase().includes(q));
  }, [items, query]);

  function addToCart(item: CraftingItemView) {
    setSentMessage(null);
    setError("");
    setCart((c) => (c.some((row) => row.itemId === item._id) ? c : [...c, { itemId: item._id, quantity: 1 }]));
  }

  function removeFromCart(itemId: string) {
    setCart((c) => c.filter((row) => row.itemId !== itemId));
  }

  function updateQuantity(itemId: string, quantity: number) {
    setCart((c) => c.map((row) => (row.itemId === itemId ? { ...row, quantity } : row)));
  }

  function handleSubmit() {
    if (cart.length === 0) return;
    setError("");
    setSentMessage(null);
    startTransition(async () => {
      try {
        const result = await recordV2DepositAndNotify({
          keterangan: keterangan.trim() || DEFAULT_KETERANGAN,
          items: cart.map((row) => ({ itemId: row.itemId, quantity: row.quantity || 1 })),
          photoUrl: photoUrl || undefined,
        });
        setSentMessage(result.message);
        setCart([]);
        setKeterangan(DEFAULT_KETERANGAN);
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
      <div className="lg:col-span-2">
        <Input
          prefix={<PiMagnifyingGlassBold className="h-4 w-4 text-gray-400" />}
          placeholder="Cari barang..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="mb-3"
        />
        <div className="grid max-h-[560px] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
          {filtered.map((item) => {
            const inCart = cartIds.has(item._id);
            return (
              <button
                key={item._id}
                type="button"
                onClick={() => addToCart(item)}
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
                <Thumb imageUrl={item.imageUrl} alt={item.name} size={56} />
                <Text className="line-clamp-2 text-xs font-medium">{item.name}</Text>
                <Text className="text-[10px] text-gray-400">Stok: {item.centralStock ?? 0}</Text>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <Text className="col-span-full py-6 text-center text-sm text-gray-400">
              Tidak ada barang yang cocok.
            </Text>
          )}
        </div>
      </div>

      <div className="lg:col-span-3">
        <div className="space-y-5 rounded-xl border border-gray-200 bg-gray-0 p-5">
          <div className="flex items-center justify-between">
            <Text className="text-lg font-semibold">Cart Deposit (v2)</Text>
            <Text className="text-sm text-gray-500">{cart.length} barang</Text>
          </div>

          {cart.length === 0 ? (
            <div className="flex items-center justify-center rounded-lg border border-dashed border-gray-300 p-8">
              <Text className="text-gray-400">Klik barang di sebelah kiri untuk menambah ke cart.</Text>
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-gray-100">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-3 py-2">Barang</th>
                    <th className="px-3 py-2">Stok Sekarang</th>
                    <th className="px-3 py-2">Jumlah Depo</th>
                    <th className="px-3 py-2 text-right">Jadi</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {cart.map((row) => {
                    const item = itemById.get(row.itemId);
                    if (!item) return null;
                    const current = item.centralStock ?? 0;
                    return (
                      <tr key={row.itemId} className="border-t border-gray-50">
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <Thumb imageUrl={item.imageUrl} alt={item.name} size={28} />
                            <Text className="text-sm">{item.name}</Text>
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
                              updateQuantity(row.itemId, v === "" ? 0 : Math.max(0, Number(v) || 0));
                            }}
                            className="w-24"
                          />
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-gray-900">
                          {current + row.quantity}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => removeFromCart(row.itemId)}
                            className="rounded-md p-1.5 text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                            aria-label={`Hapus ${item.name} dari cart`}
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
            placeholder={DEFAULT_KETERANGAN}
          />

          <ImageUploadField label="Foto (opsional)" value={photoUrl} onChange={setPhotoUrl} previewSize={240} />

          <Button className="w-full" onClick={handleSubmit} isLoading={isPending} disabled={cart.length === 0}>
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
