"use client";

import { useMemo, useState, useTransition } from "react";
import Image from "next/image";
import { Input, Text, Button, RadioGroup, Radio } from "rizzui";
import {
  PiMagnifyingGlassBold,
  PiPackageDuotone,
  PiPaperPlaneTiltBold,
  PiCheckCircleDuotone,
  PiTrashBold,
  PiPlusBold,
  PiCheckBold,
} from "react-icons/pi";
import { recordDepositAndNotify } from "@/app/actions/crafting";
import ImageUploadField from "./image-upload-field";

type CraftingItemView = { _id: string; name: string; imageUrl?: string; isPersonal?: boolean };
type CartRow = { itemId: string; quantity: number; currentStock: number | "" };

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

const DEFAULT_KETERANGAN = "RESTOK";

/** Deposit (and eventually withdraw) of finished goods in/out of Loker 8.
 *  Cart-based — several barang jadi at once go into ONE Discord message,
 *  since a real trip to the locker is rarely just one item. Same
 *  "type stock in by hand" model as the bahan (Crafting) page — Loker 8
 *  isn't synced from the game either, so there's nothing to persist here,
 *  just a message built from what's typed and sent to the user's own
 *  webhook. */
export default function Loker8Log({ items: allItems }: { items: CraftingItemView[] }) {
  // Vests (isPersonal) are each member's own item, not Loker 8 shared
  // stock — they never show up here at all, only in Withdraw + the
  // separate "Stok Pribadi" restock section.
  const items = useMemo(() => allItems.filter((item) => !item.isPersonal), [allItems]);
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartRow[]>([]);
  const [mode, setMode] = useState<"sebelum" | "sesudah">("sesudah");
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
    setCart((c) => (c.some((row) => row.itemId === item._id) ? c : [...c, { itemId: item._id, quantity: 1, currentStock: "" }]));
  }

  function removeFromCart(itemId: string) {
    setCart((c) => c.filter((row) => row.itemId !== itemId));
  }

  function updateRow(itemId: string, patch: Partial<CartRow>) {
    setCart((c) => c.map((row) => (row.itemId === itemId ? { ...row, ...patch } : row)));
  }

  function handleSubmit() {
    if (cart.length === 0) return;
    setError("");
    setSentMessage(null);
    startTransition(async () => {
      try {
        const result = await recordDepositAndNotify({
          type: "deposit",
          mode,
          keterangan: keterangan.trim() || DEFAULT_KETERANGAN,
          items: cart.map((row) => ({
            itemId: row.itemId,
            quantity: row.quantity || 1,
            currentStock: row.currentStock === "" ? 0 : row.currentStock,
          })),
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
      {/* Item picker — click a card to add it into the cart on the right.
          Items already in the cart show a checkmark instead of "+". */}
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
            <Text className="text-lg font-semibold">Cart Deposit Loker 8</Text>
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
                    <th className="px-3 py-2">Jumlah Depo</th>
                    <th className="px-3 py-2">Stok Kamu</th>
                    <th className="px-3 py-2 text-right">Stok Akhir</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {cart.map((row) => {
                    const item = itemById.get(row.itemId);
                    if (!item) return null;
                    const stockValue = row.currentStock === "" ? 0 : row.currentStock;
                    const remaining = mode === "sesudah" ? stockValue : stockValue + row.quantity;
                    return (
                      <tr key={row.itemId} className="border-t border-gray-50">
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <Thumb imageUrl={item.imageUrl} alt={item.name} size={28} />
                            <Text className="text-sm">{item.name}</Text>
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <Input
                            type="number"
                            min={1}
                            value={row.quantity === 0 ? "" : row.quantity}
                            onChange={(e) => {
                              const v = e.target.value;
                              updateRow(row.itemId, { quantity: v === "" ? 0 : Math.max(0, Number(v) || 0) });
                            }}
                            className="w-24"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <Input
                            type="number"
                            min={0}
                            placeholder="0"
                            value={row.currentStock}
                            onChange={(e) =>
                              updateRow(row.itemId, { currentStock: e.target.value === "" ? "" : Number(e.target.value) || 0 })
                            }
                            className="w-24"
                          />
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-semibold ${
                            remaining < 0 ? "text-red-600" : "text-gray-900"
                          }`}
                        >
                          {remaining}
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

          <div>
            <Text className="mb-1 text-sm font-medium text-gray-700">Stok Loker 8 yang kamu isi nanti dihitung dari:</Text>
            <RadioGroup value={mode} setValue={(v) => setMode(v as "sebelum" | "sesudah")} className="flex gap-6">
              <Radio label="Sebelum didepo" value="sebelum" />
              <Radio label="Sesudah didepo" value="sesudah" />
            </RadioGroup>
            <Text className="mt-1 text-xs text-gray-400">
              {mode === "sebelum"
                ? "Isi stok saat ini (sebelum didepo) — sistem otomatis nambahin sesuai jumlah deposit. Berlaku untuk semua barang di cart."
                : "Isi stok setelah kamu depo barangnya — angkanya dipakai langsung apa adanya. Berlaku untuk semua barang di cart."}
            </Text>
          </div>

          <Input
            label="Keterangan"
            value={keterangan}
            onChange={(e) => setKeterangan(e.target.value)}
            placeholder={DEFAULT_KETERANGAN}
          />

          <ImageUploadField label="Foto (opsional)" value={photoUrl} onChange={setPhotoUrl} previewSize={240} />

          <Button className="w-full" onClick={handleSubmit} isLoading={isPending} disabled={cart.length === 0}>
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
      </div>
    </div>
  );
}
