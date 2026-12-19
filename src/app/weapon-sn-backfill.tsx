"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Input, Text, Button } from "rizzui";
import { PiWarningDuotone } from "react-icons/pi";
import { fillLoker8SaleSerials } from "@/app/actions/weapon-registry";

type IncompleteSale = {
  _id: string;
  itemName: string;
  quantity: number;
  serials?: string[];
  buyerName?: string;
  buyerLabel: string;
  createdAt: string;
};

function formatDate(iso: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

function SaleRow({ sale }: { sale: IncompleteSale }) {
  const router = useRouter();
  const existing = sale.serials ?? [];
  const missingCount = sale.quantity - existing.length;
  const [values, setValues] = useState<string[]>(Array(missingCount).fill(""));
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const canSave = values.every((v) => v.trim());

  function handleSave() {
    if (!canSave) return;
    setError("");
    startTransition(async () => {
      try {
        await fillLoker8SaleSerials({ saleId: sale._id, serials: values.map((v) => v.trim()) });
        setSaved(true);
        router.refresh();
      } catch (err: any) {
        setError(err?.message || "Gagal menyimpan.");
      }
    });
  }

  if (saved) return null;

  return (
    <div className="space-y-2 border-t border-amber-100 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Text>
          <span className="font-medium">{sale.itemName}</span> x{sale.quantity} — {sale.buyerName || sale.buyerLabel}
        </Text>
        <Text className="text-xs text-gray-400">{formatDate(sale.createdAt)}</Text>
      </div>
      {existing.length > 0 && (
        <Text className="text-xs text-gray-500">Sudah ada: {existing.join(", ")}</Text>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {values.map((v, idx) => (
          <Input
            key={idx}
            placeholder={`SN #${existing.length + idx + 1}`}
            value={v}
            onChange={(e) =>
              setValues((vs) => vs.map((val, i) => (i === idx ? e.target.value : val)))
            }
            className="w-36"
          />
        ))}
        <Button size="sm" onClick={handleSave} isLoading={isPending} disabled={!canSave}>
          Simpan
        </Button>
      </div>
      {error && <Text className="text-xs text-red-600">{error}</Text>}
    </div>
  );
}

/** Historical "dibeli" weapon sales that went through with missing serials
 *  (e.g. anything sold before SN tracking existed) — fill in the rest here
 *  without needing to touch the original transaction. Each filled-in
 *  serial also creates its own WeaponRegistry row. */
export default function WeaponSnBackfill({ sales }: { sales: IncompleteSale[] }) {
  if (sales.length === 0) return null;

  return (
    <div className="overflow-hidden rounded-xl border border-amber-200 bg-amber-50/50">
      <div className="flex items-center gap-2 px-4 py-3">
        <PiWarningDuotone className="h-4 w-4 text-amber-600" />
        <Text className="text-sm font-medium text-amber-800">
          SN Belum Lengkap ({sales.length}) — dari penjualan sebelum SN dicatat
        </Text>
      </div>
      <div>
        {sales.map((sale) => (
          <SaleRow key={sale._id} sale={sale} />
        ))}
      </div>
    </div>
  );
}
