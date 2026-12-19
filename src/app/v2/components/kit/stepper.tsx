"use client";

import { Minus, Plus } from "lucide-react";
import { cn } from "../../lib/utils";

/** − / number / + control. Typing is free (the field can be momentarily
 *  empty = 0 while someone retypes), but on blur anything below `min` snaps
 *  back up to it, so a row never sits at an invalid quantity. */
export function QtyStepper({
  value,
  onChange,
  min = 1,
  max,
  small,
  label,
  className,
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  small?: boolean;
  label?: string;
  className?: string;
}) {
  const clamp = (n: number) => (max != null ? Math.min(n, max) : n);
  return (
    <div className={cn("v2-stepper", small && "is-sm", className)} role="group" aria-label={label ?? "Jumlah"}>
      <button type="button" aria-label="Kurangi" disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>
        <Minus className="h-3.5 w-3.5" />
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        value={value === 0 ? "" : value}
        onChange={(e) => {
          const v = e.target.value;
          onChange(v === "" ? 0 : clamp(Math.max(0, Math.floor(Number(v)) || 0)));
        }}
        onBlur={() => {
          if (value < min) onChange(min);
        }}
        onFocus={(e) => e.target.select()}
        aria-label={label ?? "Jumlah"}
      />
      <button type="button" aria-label="Tambah" disabled={max != null && value >= max} onClick={() => onChange(clamp(value + 1))}>
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
