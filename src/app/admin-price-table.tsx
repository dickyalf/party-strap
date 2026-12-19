"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Input, Text, Button } from "rizzui";
import { PiPackageDuotone } from "react-icons/pi";

type PriceRowItem = { _id: string; name: string; imageUrl?: string; price?: number };

function Thumb({ imageUrl, alt }: { imageUrl?: string; alt: string }) {
  if (imageUrl) {
    return (
      <Image
        src={imageUrl}
        alt={alt}
        width={32}
        height={32}
        unoptimized
        className="rounded-lg border border-gray-200 object-cover"
        style={{ width: 32, height: 32 }}
      />
    );
  }
  return (
    <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-gray-50 text-gray-300">
      <PiPackageDuotone size={16} />
    </div>
  );
}

function Row({
  item,
  note,
  onSave,
}: {
  item: PriceRowItem;
  note?: string;
  onSave: (id: string, value: number) => Promise<unknown>;
}) {
  const router = useRouter();
  const [value, setValue] = useState(String(item.price ?? 0));
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const dirty = value !== String(item.price ?? 0);

  function handleSave() {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setError("Harga harus angka >= 0.");
      return;
    }
    setError("");
    startTransition(async () => {
      try {
        await onSave(item._id, parsed);
        setSaved(true);
        router.refresh();
      } catch (err: any) {
        setError(err?.message || "Gagal menyimpan.");
      }
    });
  }

  return (
    <tr className="border-t border-gray-50">
      <td className="px-3 py-2">
        <div className="flex items-center gap-2">
          <Thumb imageUrl={item.imageUrl} alt={item.name} />
          <div>
            <Text className="text-sm">{item.name}</Text>
            {note && <Text className="text-[10px] font-medium uppercase tracking-wide text-primary">{note}</Text>}
          </div>
        </div>
      </td>
      <td className="px-3 py-2">
        <div className="flex items-center gap-1.5">
          <Text className="text-sm text-gray-400">Rp</Text>
          <Input
            type="number"
            min={0}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setSaved(false);
            }}
            className="w-28"
          />
        </div>
      </td>
      <td className="px-3 py-2 text-right">
        <Button size="sm" variant="outline" onClick={handleSave} isLoading={isPending} disabled={!dirty}>
          Simpan
        </Button>
      </td>
      <td className="px-3 py-2 text-xs">
        {saved && <span className="text-green-600">Tersimpan.</span>}
        {error && <span className="text-red-600">{error}</span>}
      </td>
    </tr>
  );
}

/** Every barang yang dijual di Loker 8 (BOA Only), harga per item, langsung
 *  bisa diubah admin di sini — dulu cuma bisa ditentukan lewat database
 *  langsung. Vest Biru ikut nongol di sini juga, dengan catatan bahwa
 *  angkanya itu tarif reimburse ke BOA Only, bukan harga ke pembeli
 *  (vestnya sendiri gratis). */
export default function AdminPriceTable({
  items,
  vestItemId,
  onSave,
}: {
  items: PriceRowItem[];
  vestItemId?: string;
  onSave: (id: string, value: number) => Promise<unknown>;
}) {
  return (
    <div className="max-h-96 overflow-y-auto overflow-x-hidden rounded-lg border border-gray-100 bg-gray-0">
      <table className="w-full text-left text-sm">
        <thead className="sticky top-0 bg-gray-50 text-xs uppercase text-gray-500">
          <tr>
            <th className="px-3 py-2">Nama</th>
            <th className="px-3 py-2">Harga</th>
            <th className="px-3 py-2" />
            <th className="px-3 py-2" />
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <Row
              key={item._id}
              item={item}
              note={item._id === vestItemId ? "Tarif reimburse ke BOA Only, vest gratis ke pembeli" : undefined}
              onSave={onSave}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
