"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Palette } from "lucide-react";
import { Flyout } from "./kit/flyout";

const STORAGE_KEY = "party-strap-v2-palette";

export type PaletteId = "pastel" | "mono" | "ocean" | "sage" | "lavender" | "indigo" | "rose" | "berry" | "sunset" | "citrus" | "teal" | "coffee" | "slate";

const PALETTES: { id: PaletteId; label: string; swatches: string[] }[] = [
  { id: "pastel", label: "Pastel", swatches: ["#2a6f9a", "#a7e1ca", "#f1e08f", "#f6b4a3"] },
  { id: "mono", label: "Mono", swatches: ["#121212", "#ffffff", "#e2e2de", "#a6a6a1"] },
  { id: "ocean", label: "Ocean", swatches: ["#173f5f", "#9fcbef", "#9fdce0", "#8fc6d6"] },
  { id: "sage", label: "Sage", swatches: ["#234a3a", "#bfe0c4", "#ece2a8", "#e9c9a7"] },
  { id: "lavender", label: "Lavender", swatches: ["#552d9a", "#cab5ee", "#efbdc5", "#c0d0f2"] },
  { id: "indigo", label: "Indigo", swatches: ["#2d3b9a", "#b5bcee", "#efbddf", "#c0eaf2"] },
  { id: "rose", label: "Rose", swatches: ["#9a2d46", "#eeb5c2", "#e4efbd", "#f2c0ef"] },
  { id: "berry", label: "Berry", swatches: ["#9a2d79", "#eeb5dc", "#efe4bd", "#dec0f2"] },
  { id: "sunset", label: "Sunset", swatches: ["#9a552d", "#eecab5", "#c5efbd", "#f2c0d0"] },
  { id: "citrus", label: "Citrus", swatches: ["#7a922a", "#e0eeb5", "#bdefe0", "#f2dac0"] },
  { id: "teal", label: "Teal", swatches: ["#2a928b", "#b5eeea", "#d1bdef", "#c0f2cb"] },
  { id: "coffee", label: "Coffee", swatches: ["#7c624b", "#ded0c4", "#cce2cb", "#e4cdd3"] },
  { id: "slate", label: "Slate", swatches: ["#546273", "#c9d1d9", "#ddcfdd", "#d2e0dd"] },
];

const EVENT = "party-strap-v2-palette-change";

function applyPalette(id: PaletteId) {
  const root = document.querySelector(".v2-root");
  if (!root) return;
  if (id === "pastel") root.removeAttribute("data-v2-palette");
  else root.setAttribute("data-v2-palette", id);
}

/** Palette state shared by every picker on the page (dock + account page):
 *  persisted in localStorage, applied to `.v2-root`, and broadcast so two
 *  mounted pickers never show different selections. */
export function usePalette() {
  const [current, setCurrent] = useState<PaletteId>("pastel");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const stored = localStorage.getItem(STORAGE_KEY) as PaletteId | null;
    if (stored && PALETTES.some((p) => p.id === stored)) {
      setCurrent(stored);
      applyPalette(stored);
    }
    const sync = (e: Event) => setCurrent((e as CustomEvent<PaletteId>).detail);
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);

  function choose(id: PaletteId) {
    setCurrent(id);
    localStorage.setItem(STORAGE_KEY, id);
    applyPalette(id);
    window.dispatchEvent(new CustomEvent(EVENT, { detail: id }));
  }

  return { current, choose, mounted };
}

export function PaletteGrid({ current, onChoose }: { current: PaletteId; onChoose: (id: PaletteId) => void }) {
  return (
    <div className="v2-pal" role="radiogroup" aria-label="Palet warna">
      {PALETTES.map((p) => (
        <button key={p.id} type="button" role="radio" aria-checked={current === p.id} onClick={() => onChoose(p.id)}>
          <span className="v2-pal-sw">
            {p.swatches.map((sw, i) => (
              <span key={i} style={{ background: sw }} />
            ))}
          </span>
          {p.label}
          {current === p.id && (
            <span className="v2-pal-check" aria-hidden="true">
              <Check className="h-3 w-3" strokeWidth={3} />
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

function sidePlacement() {
  return typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches ? ("right" as const) : ("top" as const);
}

/** Dock button + palette popover. The popover is a portalled Flyout (into
 *  `.v2-root`, fixed position) — rendered next to the button it was clipped by
 *  the dock's own overflow/backdrop-filter. `placement` is kept for callers
 *  but the side is picked from the viewport: beside the rail on desktop,
 *  above the pill bar on mobile. */
export function PalettePicker(_props: { placement?: "top" | "bottom" } = {}) {
  const { current, choose, mounted } = usePalette();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  if (!mounted) {
    return (
      <button type="button" aria-label="Palet warna" className="v2-dock-btn">
        <Palette className="h-[18px] w-[18px]" />
      </button>
    );
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label="Pilih palet warna"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="v2-dock-btn"
      >
        <Palette className="h-[18px] w-[18px]" />
      </button>
      {open && (
        <Flyout anchor={buttonRef} placement={sidePlacement} role="dialog" label="Palet warna" onClose={() => setOpen(false)} className="v2-palpop">
          <p className="v2-label mb-3">Palet Warna</p>
          <PaletteGrid current={current} onChoose={choose} />
        </Flyout>
      )}
    </>
  );
}
