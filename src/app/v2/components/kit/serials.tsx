"use client";

import { Input } from "../ui/input";

/** One input per unit for weapon rows (each sold/withdrawn weapon needs its
 *  own serial number). */
export function SerialInputs({
  name,
  quantity,
  serials,
  onChange,
}: {
  name: string;
  quantity: number;
  serials: string[];
  onChange: (index: number, value: string) => void;
}) {
  return (
    <div className="basis-full rounded-2xl bg-[var(--v2-well)] p-3">
      <p className="v2-label mb-2">
        Serial number {name} ({quantity} unit)
      </p>
      <div className="flex flex-wrap gap-2">
        {serials.map((sn, idx) => (
          <Input key={idx} className="w-40" placeholder={`SN #${idx + 1}`} value={sn} onChange={(e) => onChange(idx, e.target.value)} />
        ))}
      </div>
    </div>
  );
}
