"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Text } from "rizzui";
import { PiCheckBold } from "react-icons/pi";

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
    <div>
      <Text className="mb-1 text-sm font-medium text-gray-700">{label}</Text>
      <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-1">
        {(["v1", "v2"] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => handleSwitch(v)}
            disabled={isPending}
            className={`flex items-center gap-1.5 rounded-md px-4 py-1.5 text-sm font-medium transition ${
              current === v ? "bg-primary text-white shadow-sm" : "text-gray-500 hover:text-gray-700"
            }`}
          >
            {current === v && <PiCheckBold size={14} />}
            {v === "v1" ? "v1 (stok manual)" : "v2 (stok terpusat)"}
          </button>
        ))}
      </div>
      <Text className="mt-1 text-xs text-gray-400">
        Ganti ini langsung memindahkan SEMUA orang ke versi yang dipilih — bukan cuma kamu.
      </Text>
      {error && <Text className="mt-1 text-sm text-red-600">{error}</Text>}
    </div>
  );
}
