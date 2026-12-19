"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { usePalette } from "@/app/v2/components/palette-picker";

/** Frame shared by the signed-out screens (/login, /pending): brand on the
 *  left, theme toggle on the right, a quiet footer. Applies the palette this
 *  person picked inside the app. The page's own <main> goes in as children. */
export default function AuthShell({ children }: { children: React.ReactNode }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  usePalette();

  useEffect(() => setMounted(true), []);
  const dark = mounted ? resolvedTheme !== "light" : true;

  return (
    <div className="relative flex min-h-screen flex-col px-4 sm:px-6">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between py-5">
        <span className="v2-brand">
          <span className="v2-brand-logo v2-mono text-sm font-bold">PS</span>
          <span className="text-[15px] font-bold tracking-tight">Party Strap</span>
        </span>
        <button
          type="button"
          onClick={() => setTheme(dark ? "light" : "dark")}
          aria-label={dark ? "Ganti ke mode terang" : "Ganti ke mode gelap"}
          className="v2-search-btn v2-ring !w-[42px] !justify-center !px-0"
        >
          {dark ? <Sun className="h-[18px] w-[18px]" aria-hidden="true" /> : <Moon className="h-[18px] w-[18px]" aria-hidden="true" />}
        </button>
      </header>

      {children}

      <footer className="v2-faint-fg mx-auto w-full max-w-5xl pb-6 text-xs">Party Strap · khusus anggota crew</footer>
    </div>
  );
}
