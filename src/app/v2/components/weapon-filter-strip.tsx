"use client";

import { LayoutGrid } from "lucide-react";
import { Thumb } from "./kit/thumb";

type WeaponOption = { _id: string; name: string; imageUrl?: string };

/** Weapon cards that double as a registry filter — pick one to narrow the
 *  list to just that weapon, pick it again (or "Semua") to reset. Each card
 *  shows how many registered units that weapon has in the current view, and
 *  weapons with none are dimmed and sorted last so the useful ones come
 *  first. Images come from each CraftingItem's own imageUrl. */
export default function WeaponFilterStrip({
  weapons,
  counts,
  total,
  selectedId,
  onSelect,
}: {
  weapons: WeaponOption[];
  /** units per weapon NAME in the view being filtered */
  counts: Map<string, number>;
  total: number;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const sorted = [...weapons].sort((a, b) => (counts.get(b.name) ?? 0) - (counts.get(a.name) ?? 0) || a.name.localeCompare(b.name));

  return (
    <div className="v2-wstrip" role="radiogroup" aria-label="Filter senjata">
      <button type="button" role="radio" aria-checked={selectedId === null} className="v2-wcard v2-ring" onClick={() => onSelect(null)}>
        <span className="v2-wcard-all">
          <LayoutGrid className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block text-[13px] font-bold leading-tight">Semua</span>
          <span className="v2-faint-fg block text-xs">
            <b className="v2-mono">{total}</b> unit
          </span>
        </span>
      </button>
      {sorted.map((w) => {
        const n = counts.get(w.name) ?? 0;
        const active = selectedId === w._id;
        return (
          <button
            key={w._id}
            type="button"
            role="radio"
            aria-checked={active}
            data-empty={n === 0 && !active}
            className="v2-wcard v2-ring"
            onClick={() => onSelect(active ? null : w._id)}
          >
            <Thumb imageUrl={w.imageUrl} alt="" size={38} />
            <span className="min-w-0">
              <span className="block max-w-[140px] truncate text-[13px] font-bold leading-tight">{w.name}</span>
              <span className="v2-faint-fg block text-xs">
                <b className="v2-mono">{n}</b> unit
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
