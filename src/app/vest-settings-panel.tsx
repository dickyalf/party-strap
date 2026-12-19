"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Input, Text, Button } from "rizzui";
import { setVestWithdrawQuantity } from "@/app/actions/vest-settings";

/** Vest Biru's own reimburse rate lives in the general Harga Barang table
 *  now (same field as everything else) — this panel only controls the one
 *  number that's unique to vest: how many go out per sale. Frequency (once
 *  per buyer per week) and reset (Monday 00:00 WIB) aren't configurable. */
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
    <div>
      <Text className="mb-1 text-sm font-medium text-gray-700">Jumlah Vest Biru per withdraw</Text>
      <div className="flex items-center gap-2">
        <Input
          type="number"
          min={1}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setSaved(false);
          }}
          className="w-28"
        />
        <Button size="sm" onClick={handleSave} isLoading={isPending} disabled={!dirty}>
          Simpan
        </Button>
        {saved && <Text className="text-sm text-green-600">Tersimpan.</Text>}
      </div>
      {error && <Text className="mt-1 text-sm text-red-600">{error}</Text>}
      <Text className="mt-1 text-xs text-gray-400">
        1 nama pembeli cuma bisa dapat sekali per minggu, reset Senin jam 00:00 WIB. Harga reimburse-nya
        diatur di tabel Harga Barang di bawah (cari &quot;Vest Biru&quot;).
      </Text>
    </div>
  );
}
