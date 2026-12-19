"use client";

import { useEffect, useState } from "react";
import { ActionIcon } from "rizzui";
import { PiSunDuotone, PiMoonStarsDuotone } from "react-icons/pi";

const STORAGE_KEY = "party-strap-theme";

/** Self-contained dark mode, scoped to this app. Sets `data-theme` on its
 *  own wrapper div — Tailwind's dark: variant just needs a matching
 *  ancestor, doesn't care that it's not on <html> — so every rizzui
 *  component inside responds to it.
 *
 *  Important: the `gray-*` palette (tailwind.config.ts + globals.css) is
 *  wired to CSS variables that flip value under `[data-theme="dark"]` —
 *  `gray-50` is near-white in light mode and near-black in dark mode,
 *  `gray-900` the reverse. That means plain classes like `bg-gray-50` or
 *  `text-gray-900` already adapt correctly on their own; adding an extra
 *  `dark:bg-gray-900` on top is actively wrong (it'd resolve to a LIGHT
 *  color once dark mode inverts gray-900). Components deliberately use
 *  plain gray-scale classes with no `dark:` prefix for exactly this
 *  reason — see crafting-calculator.tsx / recipe-manager.tsx. */
export default function PartyStrapShell({ children }: { children: React.ReactNode }) {
  const [dark, setDark] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setDark(localStorage.getItem(STORAGE_KEY) === "dark");
    setMounted(true);
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
  }

  return (
    <div
      data-theme={dark ? "dark" : "light"}
      // Suppress the one-frame light-mode flash before localStorage is read
      // on first mount, rather than showing then un-showing it.
      style={mounted ? undefined : { visibility: "hidden" }}
      className="min-h-screen bg-gray-50"
    >
      <div className="mx-auto max-w-6xl px-4 py-8">
        <div className="mb-2 flex justify-end">
          <ActionIcon variant="outline" onClick={toggle} aria-label="Ganti tema terang/gelap">
            {dark ? <PiSunDuotone className="h-4 w-4" /> : <PiMoonStarsDuotone className="h-4 w-4" />}
          </ActionIcon>
        </div>
        {children}
      </div>
    </div>
  );
}
