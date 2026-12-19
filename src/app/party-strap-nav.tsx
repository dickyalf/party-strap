"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Stok Loker 8 is there for every party_strap member. Crafting, Loker 8,
 *  and Jualan only show up for BOA Only (or admin) — everyone else never
 *  even sees those tabs, since they can't actually do anything on them
 *  anyway. Calculator only shows for people WITHOUT Crafting access — once
 *  someone's BOA Only, Crafting's Craft tab already has the same
 *  hasil/waktu/berat info Calculator had, so keeping both around would
 *  just be two tabs doing the same thing. */
export default function PartyStrapNav({ showCrafting }: { showCrafting: boolean }) {
  const pathname = usePathname();

  const tabs = [
    ...(showCrafting ? [{ href: "/crafting", label: "Crafting" }] : []),
    ...(showCrafting ? [{ href: "/loker8", label: "Loker 8" }] : []),
    ...(showCrafting ? [{ href: "/jualan", label: "Jualan (BOA Only)" }] : []),
    ...(!showCrafting ? [{ href: "/", label: "Calculator" }] : []),
    { href: "/stok", label: "Stok Loker 8" },
  ];

  if (tabs.length <= 1) return null;

  return (
    <div className="flex gap-1 border-b border-gray-200">
      {tabs.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`border-b-2 px-3 py-2 text-sm font-medium transition ${
              active
                ? "border-primary text-primary"
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
