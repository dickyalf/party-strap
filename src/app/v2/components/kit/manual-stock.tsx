"use client";

import { Input } from "../ui/input";
import { FieldLabel } from "./states";

export type StockMode = "sebelum" | "sesudah";

/** Stock left in the locker after the move, from what the member typed.
 *  `sesudah` = the typed number IS the final stock; `sebelum` = it's the stock
 *  before, so the move is applied on top ("out" subtracts, "in" adds). */
export function manualRemaining(mode: StockMode, typed: number | "", quantity: number, direction: "in" | "out") {
  const base = typed === "" ? 0 : typed;
  if (mode === "sesudah") return base;
  return direction === "out" ? base - quantity : base + quantity;
}

/** "Stok yang kamu isi dihitung dari: sebelum / sesudah ..." selector shared by
 *  every manual (stock-by-hand) flow. */
export function StockModeSelect({
  value,
  onChange,
  verb,
  extra,
}: {
  value: StockMode;
  onChange: (m: StockMode) => void;
  /** past-tense verb shown in the options: "didepo", "ditarik", "diambil" */
  verb: string;
  /** what the system does with the number — appended to the hint */
  extra?: string;
}) {
  return (
    <div>
      <FieldLabel>Stok yang kamu isi nanti dihitung dari</FieldLabel>
      <div className="v2-seg" role="radiogroup" aria-label="Dasar hitung stok">
        {(["sebelum", "sesudah"] as const).map((m) => (
          <button key={m} type="button" role="radio" aria-checked={value === m} aria-pressed={value === m} onClick={() => onChange(m)}>
            {m === "sebelum" ? "Sebelum" : "Sesudah"} {verb}
          </button>
        ))}
      </div>
      <p className="v2-muted-fg mt-1.5 text-xs">
        {value === "sebelum"
          ? `Isi stok saat ini (sebelum ${verb.replace(/^di/, "")}) — sistem otomatis menghitung sisanya.`
          : `Isi stok setelah ${verb.replace(/^di/, "")} — angkanya dipakai apa adanya.`}
        {extra ? ` ${extra}` : ""}
      </p>
    </div>
  );
}

/** Small right-aligned number box for "Stok kamu". */
export function StockInput({
  value,
  onChange,
  label,
}: {
  value: number | "";
  onChange: (v: number | "") => void;
  label: string;
}) {
  return (
    <div className="w-[88px] shrink-0">
      <Input
        type="number"
        min={0}
        inputMode="numeric"
        placeholder="Stok"
        aria-label={label}
        className="!min-h-0 !h-9 text-right"
        value={value}
        onChange={(e) => onChange(e.target.value === "" ? "" : Math.max(0, Number(e.target.value) || 0))}
      />
    </div>
  );
}
