"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

/** Writes `data-v2-theme` on <html> — a name that never collides with v1's
 *  own `data-theme` attribute (the one Tailwind's `darkMode` selector and
 *  theme-shell.tsx key off), so this toggle can never leak dark/light
 *  styling into v1 pages that stay mounted under the same <html> during
 *  client-side navigation. Dark is the default surface for the v2 design;
 *  light is an explicit opt-in via the sidebar toggle. */
export default function V2ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider attribute="data-v2-theme" defaultTheme="dark" enableSystem={false} storageKey="party-strap-v2-theme">
      {children}
    </NextThemesProvider>
  );
}
