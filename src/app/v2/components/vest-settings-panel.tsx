"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { setVestWithdrawQuantity } from "@/app/actions/vest-settings";
import { Input } from "./ui/input";
import { Button } from "./ui/button";

/** Vest Biru's own reimburse rate lives in the general Harga Barang table
 *  now — this panel only controls the one number that's unique to vest:
 *  how many go out per sale. */
export default function VestSettingsPanel({ quantity }: { quantity: number }) {
  const router = useRouter();
  const [value, setValue] = useState(String(quantity));
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const dirty = value !== String(quantity);

  function handleSave() {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 1) {
      setError("Jumlah harus angka >= 1.");
      return;
    }
    setError("");
    startTransition(async () => {
      try {
        await setVestWithdrawQuantity(parsed);
        setSaved(true);
        router.refresh();
      } catch (err: any) {
        setError(err?.message || "Gagal menyimpan.");
      }
    });
  }

  return (
    <div className="v2-inset space-y-3">
      <div>
        <p className="text-sm font-bold">Jumlah Vest Biru per withdraw</p>
        <p className="v2-muted-fg mt-0.5 max-w-2xl text-xs">
          1 nama pembeli cuma bisa dapat sekali per minggu, reset Senin jam 00:00 WIB. Harga reimburse-nya diatur di Pengaturan Lanjutan → Harga Barang
          (cari &quot;Vest Biru&quot;).
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="number"
          min={1}
          inputMode="numeric"
          aria-label="Jumlah Vest Biru per withdraw"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setSaved(false);
            setError("");
          }}
          className="!h-9 !min-h-0 w-28 text-right v2-mono"
        />
        <span className="v2-muted-fg text-xs">pcs</span>
        <Button size="sm" variant={dirty ? "default" : "outline"} onClick={handleSave} disabled={!dirty || isPending} loading={isPending}>
          {saved && !dirty ? (
            <>
              <Check className="v2-pop" /> Tersimpan
            </>
          ) : (
            "Simpan"
          )}
        </Button>
      </div>
      {error && <p className="text-sm text-[var(--v2-down)]">{error}</p>}
    </div>
  );
}
