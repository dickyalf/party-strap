import { Calculator, ShieldCheck, UserRound } from "lucide-react";

type Icon = React.ComponentType<{ className?: string }>;

export type NavLeaf = {
  type: "link";
  href: string;
  label: string;
  icon?: Icon;
  /** Extra pathnames (exact match) that also count as being on this entry. */
  alsoActiveOn?: string[];
  /** Only the exact pathname counts (not sub-paths) — for a page whose
   *  sub-routes are separate nav entries of their own. */
  exact?: boolean;
  /** Tabs living inside this page — not shown in the navbar, but listed as
   *  their own entries in the command palette (Ctrl/Cmd+K). */
  tabs?: { href: string; label: string }[];
};
export type NavGroup = {
  type: "group";
  base: string;
  label: string;
  icon?: Icon;
  items: { href: string; label: string }[];
};
export type NavEntry = NavLeaf | NavGroup;

/** Plain-data args for the nav builders — safe to pass from a server
 *  component (layout.tsx) down to a client component, unlike the `NavEntry[]`
 *  result itself, which can embed icon component references and can't cross
 *  that boundary as a prop. Topbar/Dock each build their own list. */
export type NavArgs = { showCrafting: boolean; canManage: boolean; craftingVersion?: "v1" | "v2" };

/** TOP NAVBAR — the app's working sections. A `group` entry opens a dropdown
 *  of its `items`; a `link` goes straight to its page.
 *
 *  Crafting · Loker 8 · Jualan · Registry Senjata · Vest Terjual ·
 *  Stok Loker 8
 *
 *  Beranda is the brand logo (top-left), not a tab. Crafting, Loker 8 and Jualan
 *  are single pages with their own in-page tabs. */
export function buildNavItems({ showCrafting, craftingVersion }: NavArgs): NavEntry[] {
  if (!showCrafting) {
    return [
      { type: "link", href: "/v2/kalkulator", label: "Calculator", icon: Calculator },
      { type: "link", href: "/v2/stok", label: "Stok Loker 8" },
    ];
  }

  return [
    // The calculator / recipe page lights this tab up, as it did when it was the home page.
    // Craft / Deposit Bahan / Withdraw Bahan / Riwayat are tabs INSIDE this one page.
    {
      type: "link",
      href: "/v2/crafting",
      label: "Crafting",
      alsoActiveOn: ["/v2/kalkulator"],
      tabs: [
        { href: "/v2/crafting?tab=craft", label: "Craft" },
        ...(craftingVersion === "v2"
          ? [
              { href: "/v2/crafting?tab=deposit", label: "Deposit Bahan" },
              { href: "/v2/crafting?tab=withdraw", label: "Withdraw Bahan" },
            ]
          : []),
        { href: "/v2/crafting?tab=riwayat", label: "Riwayat Crafting" },
      ],
    },
    {
      type: "link",
      href: "/v2/loker8",
      label: "Loker 8",
      tabs: [
        { href: "/v2/loker8?tab=deposit", label: "Deposit" },
        { href: "/v2/loker8?tab=withdraw", label: "Withdraw" },
        { href: "/v2/loker8?tab=riwayat", label: "Riwayat Loker 8" },
      ],
    },
    {
      type: "link",
      href: "/v2/jualan",
      label: "Jualan",
      // /v2/jualan/registry and /vest-terjual are their own nav entries
      exact: true,
      tabs: [
        { href: "/v2/jualan?tab=jual", label: "Jual ke Pembeli" },
        { href: "/v2/jualan?tab=laporan", label: "Laporan Jualan" },
      ],
    },
    { type: "link", href: "/v2/jualan/registry", label: "Registry Senjata" },
    { type: "link", href: "/v2/jualan/vest-terjual", label: "Vest Terjual" },
    { type: "link", href: "/v2/stok", label: "Stok Loker 8" },
  ];
}

/** SIDE DOCK — personal + admin only: user management / admin pages (admins
 *  only) and the account page. Theme, palette and sign-out sit next to these
 *  in the dock itself. */
export function buildSideItems({ canManage }: NavArgs): NavEntry[] {
  return [
    ...(canManage
      ? [
          {
            type: "group" as const,
            base: "/v2/admin",
            label: "Admin",
            icon: ShieldCheck,
            items: [
              { href: "/v2/admin/roles", label: "Role Pengguna" },
              { href: "/v2/admin/nama-ganda", label: "Nama Ganda" },
              { href: "/v2/admin", label: "Vest & Reimburse" },
              { href: "/v2/admin/pengaturan", label: "Pengaturan Lanjutan" },
            ],
          },
        ]
      : []),
    { type: "link", href: "/v2/akun", label: "Akun Saya", icon: UserRound },
  ];
}

/** True when `pathname` is on this entry's page (a leaf's own href, or any of
 *  a group's sub-pages). A group's `base` alone does NOT count as a prefix —
 *  `/v2/jualan` is also the parent of Registry Senjata and Vest Terjual, which
 *  are separate top-level entries and must not light up Jualan too. */
export function entryIsActive(entry: NavEntry, pathname: string): boolean {
  const hit = (href: string) => (href === "/v2" ? pathname === "/v2" : pathname === href || pathname.startsWith(`${href}/`));
  if (entry.type === "link") return (entry.exact ? pathname === entry.href : hit(entry.href)) || !!entry.alsoActiveOn?.includes(pathname);
  return pathname === entry.base || entry.items.some((it) => hit(it.href));
}

/** Which of a group's sub-items is the current page — the longest matching
 *  href wins, so `/v2/admin/roles` selects "Role Pengguna" rather than the
 *  `/v2/admin` item whose href is a prefix of it. */
export function activeSubHref(group: NavGroup, pathname: string): string | null {
  let best: string | null = null;
  for (const it of group.items) {
    const match = pathname === it.href || pathname.startsWith(`${it.href}/`);
    if (match && (best === null || it.href.length > best.length)) best = it.href;
  }
  return best;
}

export function entryHref(entry: NavEntry): string {
  return entry.type === "link" ? entry.href : (entry.items[0]?.href ?? entry.base);
}
