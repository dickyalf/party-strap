"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";

/** Shared by the Loker 8 and Crafting admin sections — a global, admin-only
 *  cutover switch between "v1" (manual-stock-typed) and "v2" (centralized/
 *  synced stock) for whichever feature it's given. */
export default function AdminVersionToggle({
  label,
  current,
  onSwitch,
}: {
  label: string;
  current: "v1" | "v2";
  onSwitch: (version: "v1" | "v2") => Promise<unknown>;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function handleSwitch(version: "v1" | "v2") {
    if (version === current) return;
    setError("");
    startTransition(async () => {
      try {
        await onSwitch(version);
        router.refresh();
      } catch (err: any) {
        setError(err?.message || "Gagal ganti versi.");
      }
    });
  }

  return (
    <div className="v2-inset space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sm font-bold">{label}</p>
        <span className={`v2-act ${current === "v2" ? "is-craft" : "is-in"}`}>Aktif: {current}</span>
      </div>
      <div className="v2-seg max-w-full" role="radiogroup" aria-label={label}>
        {(["v1", "v2"] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={current === v}
            aria-pressed={current === v}
            onClick={() => handleSwitch(v)}
            disabled={isPending}
            className="disabled:opacity-50"
          >
            {current === v && <Check className="v2-pop h-3.5 w-3.5" />}
            {v === "v1" ? "v1 · manual" : "v2 · terpusat"}
          </button>
        ))}
      </div>
      <p className="v2-muted-fg text-xs">
        {current === "v2"
          ? "Semua orang sekarang pakai stok terpusat — stok otomatis berkurang/bertambah dan hasilnya masuk webhook terpusat."
          : "Semua orang sekarang isi stok manual sendiri — hasilnya masuk webhook pribadi masing-masing."}{" "}
        Ganti di sini langsung memindahkan SEMUA orang, bukan cuma kamu.
      </p>
      {error && <p className="text-sm text-[var(--v2-down)]">{error}</p>}
    </div>
  );
}
