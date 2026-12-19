"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Save } from "lucide-react";
import { fillLoker8SaleSerials } from "@/app/actions/weapon-registry";
import { InlineError } from "./kit/states";
import { Disclosure } from "./kit/disclosure";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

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

  if (saved) {
    return (
      <p className="v2-pop-in flex items-center gap-1.5 text-sm font-semibold text-[var(--v2-up)]">
        <Check className="h-4 w-4" /> {sale.itemName} tersimpan
      </p>
    );
  }

  return (
    <div className="v2-line !items-start">
      <div className="min-w-[180px] flex-1">
        <p className="text-sm font-semibold">
          {sale.itemName} <span className="v2-muted-fg font-medium">×{sale.quantity}</span>
        </p>
        <p className="v2-muted-fg text-xs">
          {sale.buyerName || sale.buyerLabel} · {formatDate(sale.createdAt)}
        </p>
        {existing.length > 0 && <p className="v2-faint-fg mt-1 text-xs">Sudah ada: {existing.join(", ")}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {values.map((v, idx) => (
          <Input
            key={idx}
            className="w-36"
            placeholder={`SN #${existing.length + idx + 1}`}
            value={v}
            onChange={(e) => setValues((vs) => vs.map((val, i) => (i === idx ? e.target.value : val)))}
          />
        ))}
        <Button size="sm" onClick={handleSave} loading={isPending} disabled={!canSave}>
          {!isPending && <Save />} Simpan
        </Button>
      </div>
      <div className="basis-full">
        <InlineError>{error}</InlineError>
      </div>
    </div>
  );
}

/** Historical "dibeli" weapon sales that went through with missing serials
 *  (e.g. anything sold before SN tracking existed) — fill in the rest here
 *  without needing to touch the original transaction. Each filled-in
 *  serial also creates its own WeaponRegistry row. Collapsed by default so a
 *  long backlog doesn't push the registry itself off the screen. */
export default function WeaponSnBackfill({ sales }: { sales: IncompleteSale[] }) {
  if (sales.length === 0) return null;

  return (
    <Disclosure
      tone="warn"
      title="SN belum lengkap"
      hint="Dari penjualan sebelum SN dicatat — isi supaya masuk ke registry."
      badge={`${sales.length} penjualan`}
    >
      <div className="space-y-2">
        {sales.map((sale) => (
          <SaleRow key={sale._id} sale={sale} />
        ))}
      </div>
    </Disclosure>
  );
}
