"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { signOut } from "next-auth/react";
import { LogOut, Moon, Sun } from "lucide-react";
import { Button } from "./ui/button";
import { PaletteGrid, usePalette } from "./palette-picker";

/** Personal preferences + sign-out for the Akun page. */
export default function AccountPanel() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = mounted ? resolvedTheme === "dark" : true;
  const { current, choose } = usePalette();

  return (
    <div className="space-y-6">
      <div>
        <p className="v2-label mb-2">Mode tampilan</p>
        <div className="v2-seg" role="radiogroup" aria-label="Mode tampilan">
          <button type="button" role="radio" aria-checked={!dark} aria-pressed={!dark} onClick={() => setTheme("light")}>
            <Sun className="h-3.5 w-3.5" /> Terang
          </button>
          <button type="button" role="radio" aria-checked={dark} aria-pressed={dark} onClick={() => setTheme("dark")}>
            <Moon className="h-3.5 w-3.5" /> Gelap
          </button>
        </div>
      </div>

      <div>
        <p className="v2-label mb-2">Palet warna</p>
        <div className="max-w-xl">
          <PaletteGrid current={current} onChoose={choose} />
        </div>
      </div>

      <div className="border-t border-[var(--v2-line)] pt-5">
        <Button variant="outline" onClick={() => signOut({ callbackUrl: "/login" })}>
          <LogOut /> Keluar
        </Button>
      </div>
    </div>
  );
}
