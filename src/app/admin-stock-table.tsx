"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Input, Text, Button } from "rizzui";
import { PiPackageDuotone } from "react-icons/pi";

type StockRowItem = { _id: string; name: string; imageUrl?: string; centralStock?: number };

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

function Row({ item, onSave }: { item: StockRowItem; onSave: (id: string, value: number) => Promise<unknown> }) {
  const router = useRouter();
  const [value, setValue] = useState(String(item.centralStock ?? 0));
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const dirty = value !== String(item.centralStock ?? 0);

  function handleSave() {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setError("Stok harus angka >= 0.");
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
          <Text className="text-sm">{item.name}</Text>
        </div>
      </td>
      <td className="px-3 py-2">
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

/** Shared by the Loker 8 and Crafting admin sections — a scrollable table
 *  of items/materials with an editable centralStock value per row, for
 *  correcting v2's stock by hand when something got mis-recorded (or to
 *  set the starting number in the first place). */
export default function AdminStockTable({
  items,
  onSave,
}: {
  items: StockRowItem[];
  onSave: (id: string, value: number) => Promise<unknown>;
}) {
  return (
    <div className="max-h-96 overflow-y-auto overflow-x-hidden rounded-lg border border-gray-100 bg-gray-0">
      <table className="w-full text-left text-sm">
        <thead className="sticky top-0 bg-gray-50 text-xs uppercase text-gray-500">
          <tr>
            <th className="px-3 py-2">Nama</th>
            <th className="px-3 py-2">Stok</th>
            <th className="px-3 py-2" />
            <th className="px-3 py-2" />
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <Row key={item._id} item={item} onSave={onSave} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
