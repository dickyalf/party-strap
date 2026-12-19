"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import { NavArgs, NavGroup, NavEntry, buildNavItems, entryIsActive, activeSubHref } from "./sidebar-nav";
import { Flyout, useMenuState } from "./kit/flyout";
import UserAvatar from "./kit/user-avatar";
import { OPEN_PALETTE_EVENT, useShortcutLabel } from "./command-palette";

/** A top-nav entry that opens a dropdown of its pages (Bahan, Loker 8,
 *  Jualan). Opens on hover (mouse) or on press (touch/keyboard); the pages
 *  themselves are plain links inside a portalled flyout. */
function GroupTab({ group, active, pathname }: { group: NavGroup; active: boolean; pathname: string }) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const { open, close, triggerProps, flyoutProps } = useMenuState();
  const activeHref = activeSubHref(group, pathname);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="v2-pt-b"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-current={active ? "page" : undefined}
        {...triggerProps}
      >
        {group.label}
        <ChevronDown className="v2-chev h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {open && (
        <Flyout anchor={btnRef} placement="bottom" label={group.label} {...flyoutProps}>
          <MenuItems items={group.items} activeHref={activeHref} onPick={close} />
        </Flyout>
      )}
    </>
  );
}

/** Link list for a flyout, with arrow-key roving focus. */
export function MenuItems({
  items,
  activeHref,
  onPick,
}: {
  items: { href: string; label: string }[];
  activeHref: string | null;
  onPick: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Opened from the keyboard? Land on the first item so arrows work. (The
    // flyout is positioned in a layout effect first, so it is focusable here.)
    const trigger = document.activeElement;
    if (trigger?.getAttribute("aria-haspopup") === "menu" && trigger.matches(":focus-visible")) {
      ref.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    }
  }, []);
  return (
    <div
      ref={ref}
      onKeyDown={(e) => {
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        const all = Array.from(ref.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? []);
        const i = all.indexOf(document.activeElement as HTMLElement);
        const next = e.key === "ArrowDown" ? (i + 1) % all.length : (i - 1 + all.length) % all.length;
        all[next]?.focus();
        e.preventDefault();
      }}
    >
      {items.map((it) => (
        <Link
          key={it.href}
          href={it.href}
          role="menuitem"
          aria-current={it.href === activeHref ? "page" : undefined}
          className="v2-navmenu-item"
          onClick={onPick}
        >
          {it.label}
        </Link>
      ))}
    </div>
  );
}

/** Main navigation: one glass pill-row. A glass "lens" slides to whichever
 *  entry is current. Measured from the active entry's DOM box; until that
 *  first measurement lands (SSR / first paint) the active entry paints its
 *  own fallback background via CSS, so there's no flash of an unmarked row. */
function MainNav({ items, pathname }: { items: NavEntry[]; pathname: string }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [lens, setLens] = useState<{ x: number; w: number } | null>(null);
  const [ready, setReady] = useState(false);
  const activeKey = items.find((e) => entryIsActive(e, pathname));
  const key = activeKey ? (activeKey.type === "link" ? activeKey.href : activeKey.base) : "";

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const measure = () => {
      const el = track.querySelector<HTMLElement>('[aria-current="page"]');
      setLens(el ? { x: el.offsetLeft, w: el.offsetWidth } : null);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(track);
    track.querySelectorAll(":scope > *").forEach((c) => ro.observe(c));
    const raf = requestAnimationFrame(() => setReady(true));
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [key]);

  // Keep the active entry visible when the row scrolls (narrow screens).
  useLayoutEffect(() => {
    trackRef.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [key]);

  return (
    <nav className="v2-ptabs" aria-label="Navigasi utama" data-ind={lens ? "1" : undefined} data-ready={ready ? "1" : undefined}>
      <div className="v2-pt-track" ref={trackRef}>
        {lens && <span className="v2-pt-ind" style={{ transform: `translateX(${lens.x}px)`, width: lens.w }} aria-hidden="true" />}
        {items.map((entry) =>
          entry.type === "link" ? (
            <Link key={entry.href} href={entry.href} aria-current={entryIsActive(entry, pathname) ? "page" : undefined} className="v2-pt-b">
              {entry.label}
            </Link>
          ) : (
            <GroupTab key={entry.base} group={entry} active={entryIsActive(entry, pathname)} pathname={pathname} />
          ),
        )}
      </div>
    </nav>
  );
}

/** Brand on the left, the app's working sections in the middle (a few of them
 *  dropdowns), the signed-in user on the right. Account / admin / theme /
 *  sign-out live in the side dock — personal things stay out of here.
 *
 *  Takes the plain-data `navArgs` (not the built `NavEntry[]`) and calls
 *  `buildNavItems` itself — the built items embed icon component references,
 *  which can't cross the server->client prop boundary from layout.tsx. */
export default function Topbar({ navArgs, userName, userImage, roleLabel }: { navArgs: NavArgs; userName: string; userImage?: string | null; roleLabel: string }) {
  const pathname = usePathname();
  const items = buildNavItems(navArgs);
  const shortcut = useShortcutLabel();

  return (
    <header className="v2-topbar">
      <Link href="/v2" className="v2-brand" aria-label="Beranda — Party Strap" aria-current={pathname === "/v2" ? "page" : undefined}>
        <span className="v2-brand-logo v2-mono text-sm font-bold">PS</span>
        <b className="hidden truncate text-[17px] font-bold tracking-tight sm:block lg:hidden xl:block">Party Strap</b>
      </Link>

      <div className="order-3 w-full min-w-0 lg:order-none lg:w-auto">
        <MainNav items={items} pathname={pathname} />
      </div>

      <div className="ml-auto flex items-center gap-2">
        <button
          type="button"
          className="v2-search-btn v2-ring"
          onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))}
          aria-label={`Cari atau buka halaman (${shortcut})`}
          aria-keyshortcuts="Control+K Meta+K"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Cari…</span>
          <kbd className="v2-kbd hidden md:inline-block">{shortcut}</kbd>
        </button>
        <Link href="/v2/akun" className="v2-user !ml-0" aria-label="Akun saya">
          <UserAvatar name={userName} src={userImage} />
          <span className="hidden min-w-0 leading-tight sm:grid">
            <b className="truncate text-[13px] font-semibold">{userName}</b>
            <small className="v2-muted-fg truncate text-[11.5px]">{roleLabel}</small>
          </span>
        </Link>
      </div>
    </header>
  );
}
