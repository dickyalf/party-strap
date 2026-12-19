"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { signOut } from "next-auth/react";
import { LogOut } from "lucide-react";
import { NavArgs, NavEntry, buildSideItems, entryIsActive, activeSubHref } from "./sidebar-nav";
import { ThemeToggle } from "./theme-toggle";
import { PalettePicker } from "./palette-picker";
import { Flyout, useMenuState } from "./kit/flyout";
import { MenuItems } from "./topbar";

function sidePlacement() {
  return typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches ? ("right" as const) : ("top" as const);
}

/** A dock icon that opens a flyout of pages (Admin). */
function DockGroup({ entry, active, pathname }: { entry: Extract<NavEntry, { type: "group" }>; active: boolean; pathname: string }) {
  const Icon = entry.icon!;
  const ref = useRef<HTMLButtonElement>(null);
  const { open, close, triggerProps, flyoutProps } = useMenuState();
  return (
    <>
      <button
        ref={ref}
        type="button"
        className="v2-dock-btn"
        aria-label={entry.label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-current={active ? "page" : undefined}
        {...triggerProps}
      >
        <Icon className="h-[18px] w-[18px]" />
        <span className="v2-dock-tip">{entry.label}</span>
      </button>
      {open && (
        <Flyout anchor={ref} placement={sidePlacement} label={entry.label} {...flyoutProps}>
          <MenuItems items={entry.items} activeHref={activeSubHref(entry, pathname)} onPick={close} />
        </Flyout>
      )}
    </>
  );
}

/** Side dock — personal and admin things only: user management (admins), the
 *  account page, then appearance (palette, theme) and sign-out. The app's
 *  working sections are in the top navbar. Vertical rail on desktop, floating
 *  pill bar at the bottom on mobile (see `.v2-dock*` in v2.css).
 *
 *  Takes the plain-data `navArgs` (not the built `NavEntry[]`) and calls
 *  `buildSideItems` itself — the built items embed icon component
 *  references, which can't cross the server->client prop boundary from
 *  layout.tsx. */
export default function Dock({ navArgs }: { navArgs: NavArgs }) {
  const pathname = usePathname();
  const items = buildSideItems(navArgs);

  return (
    <div className="v2-dock-wrap">
      <nav className="v2-dock" aria-label="Menu pribadi & admin">
        {items.map((entry) => {
          const Icon = entry.icon!;
          const active = entryIsActive(entry, pathname);
          if (entry.type === "group") return <DockGroup key={entry.base} entry={entry} active={active} pathname={pathname} />;
          return (
            <Link key={entry.href} href={entry.href} aria-current={active ? "page" : undefined} aria-label={entry.label} className="v2-dock-btn">
              <Icon className="h-[18px] w-[18px]" />
              <span className="v2-dock-tip">{entry.label}</span>
            </Link>
          );
        })}
        <span className="v2-dock-sep" aria-hidden="true" />
        <PalettePicker placement="top" />
        <ThemeToggle />
        <button type="button" onClick={() => signOut({ callbackUrl: "/login" })} aria-label="Keluar" className="v2-dock-btn">
          <LogOut className="h-[18px] w-[18px]" />
          <span className="v2-dock-tip">Keluar</span>
        </button>
      </nav>
    </div>
  );
}
