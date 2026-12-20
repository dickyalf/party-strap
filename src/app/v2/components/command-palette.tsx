"use client";

import { startNavProgress } from "./nav-progress";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { useTheme } from "next-themes";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  Archive,
  Boxes,
  Calculator,
  CornerDownLeft,
  Crosshair,
  FileBarChart,
  Hammer,
  History,
  Home,
  LogOut,
  Moon,
  Package,
  PackageMinus,
  PackagePlus,
  Palette,
  Search,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  Sun,
  Users,
  UserRound,
  Wallet,
  X,
} from "lucide-react";
import { searchWeaponRegistryAction } from "@/app/actions/weapon-registry";
import { NavArgs, buildNavItems, buildSideItems } from "./sidebar-nav";
import { Avatar } from "./kit/section";
import { cn, v2PortalContainer } from "../lib/utils";

/** Window event the topbar button fires to open the palette. */
export const OPEN_PALETTE_EVENT = "v2:open-palette";

type Cmd = {
  id: string;
  group: "registry" | "halaman" | "tindakan";
  label: string;
  hint?: string;
  mono?: boolean;
  keywords?: string;
  icon: React.ReactNode;
  avatar?: string;
  run: () => void;
};
type RegistryRow = { _id: string; itemName: string; serialNumber: string; ownerName: string };

const GROUP_TITLE: Record<Cmd["group"], string> = { registry: "Registry Senjata", halaman: "Halaman", tindakan: "Tindakan" };

/** Extra words that should find a page even though they're not in its name. */
const KEYWORDS: [string, string][] = [
  ["/v2/jualan/registry", "senjata serial sn pemilik registry gun"],
  ["/vest-terjual", "vest biru drug anak mingguan gratis"],
  ["/jualan?tab=laporan", "penjualan report harian omzet"],
  ["/jualan?tab=jual", "jual pembeli sell"],
  ["/v2/stok", "stock persediaan barang bahan habis menipis"],
  ["/crafting?tab=craft", "craft resep buat bikin"],
  ["/crafting?tab=deposit", "bahan masuk simpan"],
  ["/crafting?tab=withdraw", "bahan keluar ambil"],
  ["/loker8?tab=deposit", "masuk simpan barang"],
  ["/loker8?tab=withdraw", "keluar ambil dibeli"],
  ["riwayat", "history log aktivitas catatan"],
  ["/admin/roles", "role pengguna user akses approve"],
  ["/admin/nama-ganda", "duplikat merge gabung rename nama"],
  ["/admin/pengaturan", "setting webhook harga lanjutan"],
  ["/v2/akun", "profil account akun saya"],
  ["/v2/kalkulator", "hitung kalkulator calculator bahan resep"],
];
/** One recognisable icon per kind of page (first match wins). */
const ICONS: [string, React.ComponentType<{ className?: string }>][] = [
  ["/v2/jualan/registry", Crosshair],
  ["vest-terjual", ShieldCheck],
  ["/v2/stok", Boxes],
  ["riwayat", History],
  ["tab=deposit", PackagePlus],
  ["tab=withdraw", PackageMinus],
  ["tab=craft", Hammer],
  ["/crafting", Hammer],
  ["/jualan?tab=laporan", FileBarChart],
  ["/jualan", ShoppingBag],
  ["/admin/roles", Users],
  ["/admin/nama-ganda", Users],
  ["/admin/pengaturan", Settings2],
  ["/admin", Wallet],
  ["/v2/akun", UserRound],
  ["/v2/kalkulator", Calculator],
  ["/loker8", Archive],
  ["/bahan", Package],
];
const iconFor = (href: string) => ICONS.find(([k]) => href.includes(k))?.[1] ?? (href === "/v2" ? Home : Palette);
const keywordsFor = (href: string) => KEYWORDS.filter(([k]) => href.includes(k)).map(([, w]) => w).join(" ");

function useShortcutLabel() {
  const [label, setLabel] = useState("Ctrl K");
  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setLabel("⌘K");
  }, []);
  return label;
}
export { useShortcutLabel };

/** Ctrl/⌘+K (or "/") anywhere in v2 → one box that jumps to any page, runs a
 *  few actions, and — for BOA Only members — looks up a weapon by serial
 *  number or owner straight from the Registry. */
export default function CommandPalette({ navArgs, canSearchRegistry }: { navArgs: NavArgs; canSearchRegistry: boolean }) {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const shortcut = useShortcutLabel();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [reg, setReg] = useState<{ q: string; rows: RegistryRow[]; failed?: boolean } | null>(null);
  const [regLoading, setRegLoading] = useState(false);
  const reqId = useRef(0);
  const listRef = useRef<HTMLDivElement>(null);

  const q = query.trim();

  // ---- open / close ------------------------------------------------------
  const show = useCallback(() => {
    setQuery("");
    setActive(0);
    setReg(null);
    setOpen(true);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) setOpen(false);
        else show();
        return;
      }
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !open) {
        const t = e.target as HTMLElement | null;
        const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
        if (!typing && !document.querySelector("[role=dialog]")) {
          e.preventDefault();
          show();
        }
      }
    };
    const onOpen = () => show();
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_PALETTE_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_PALETTE_EVENT, onOpen);
    };
  }, [open, show]);

  // ---- registry lookup (debounced, stale-safe) ----------------------------
  useEffect(() => {
    if (!open || !canSearchRegistry || q.length < 2) {
      setReg(null);
      setRegLoading(false);
      return;
    }
    const id = ++reqId.current;
    setRegLoading(true);
    const t = setTimeout(async () => {
      try {
        const rows = (await searchWeaponRegistryAction(q)) as RegistryRow[];
        if (id === reqId.current) setReg({ q, rows });
      } catch {
        if (id === reqId.current) setReg({ q, rows: [], failed: true });
      } finally {
        if (id === reqId.current) setRegLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q, open, canSearchRegistry]);

  // ---- commands ------------------------------------------------------------
  const go = useCallback(
    (href: string) => {
      setOpen(false);
      startNavProgress();
      router.push(href);
    },
    [router],
  );

  const pages = useMemo<Cmd[]>(() => {
    // Beranda is the logo and Kalkulator a button on the crafting pages — neither is a tab, so list them here.
    const out: Cmd[] = [
      { id: "p:/v2", group: "halaman", label: "Beranda", keywords: "home dashboard ringkasan utama", icon: <Home className="h-4 w-4" />, run: () => go("/v2") },
      { id: "p:/v2/kalkulator", group: "halaman", label: "Kalkulator Crafting", keywords: keywordsFor("/v2/kalkulator"), icon: <Calculator className="h-4 w-4" />, run: () => go("/v2/kalkulator") },
    ];
    const seen = new Set(out.map((c) => c.id));
    for (const entry of [...buildNavItems(navArgs), ...buildSideItems(navArgs)]) {
      if (entry.type === "link" && seen.has(`p:${entry.href}`)) continue;
      if (entry.type === "link") {
        const Icon = entry.icon ?? iconFor(entry.href);
        out.push({ id: `p:${entry.href}`, group: "halaman", label: entry.label, keywords: keywordsFor(entry.href), icon: <Icon className="h-4 w-4" />, run: () => go(entry.href) });
        for (const tab of entry.tabs ?? []) {
          const TabIcon = iconFor(tab.href);
          out.push({ id: `p:${tab.href}`, group: "halaman", label: `${entry.label} · ${tab.label}`, keywords: `${tab.label} ${keywordsFor(tab.href)}`, icon: <TabIcon className="h-4 w-4" />, run: () => go(tab.href) });
        }
      } else {
        for (const it of entry.items) {
          const Icon = iconFor(it.href);
          out.push({ id: `p:${it.href}`, group: "halaman", label: `${entry.label} · ${it.label}`, keywords: `${it.label} ${keywordsFor(it.href)}`, icon: <Icon className="h-4 w-4" />, run: () => go(it.href) });
        }
      }
    }
    return out;
  }, [navArgs, go]);

  const dark = resolvedTheme !== "light";
  const actions = useMemo<Cmd[]>(
    () => [
      {
        id: "a:theme",
        group: "tindakan",
        label: dark ? "Ganti ke mode terang" : "Ganti ke mode gelap",
        keywords: "tema theme gelap terang dark light",
        icon: dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />,
        run: () => {
          setTheme(dark ? "light" : "dark");
          setOpen(false);
        },
      },
      { id: "a:logout", group: "tindakan", label: "Keluar", keywords: "logout sign out", icon: <LogOut className="h-4 w-4" />, run: () => signOut({ callbackUrl: "/login" }) },
    ],
    [dark, setTheme],
  );

  const groups = useMemo(() => {
    const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
    const match = (c: Cmd) => {
      if (tokens.length === 0) return 0;
      const label = c.label.toLowerCase();
      const hay = `${label} ${c.keywords ?? ""}`.toLowerCase();
      if (!tokens.every((t) => hay.includes(t))) return -1;
      return label.startsWith(tokens[0]) ? 0 : label.includes(tokens[0]) ? 1 : 2;
    };
    const rank = (list: Cmd[]) =>
      list
        .map((c, i) => ({ c, s: match(c), i }))
        .filter((x) => x.s >= 0)
        .sort((a, b) => a.s - b.s || a.i - b.i)
        .map((x) => x.c);

    const registry: Cmd[] = [];
    if (reg && !reg.failed && reg.rows.length > 0) {
      for (const r of reg.rows.slice(0, 5)) {
        registry.push({
          id: `r:${r._id}`,
          group: "registry",
          label: r.itemName,
          hint: `${r.serialNumber} · milik ${r.ownerName}`,
          mono: true,
          icon: <Crosshair className="h-4 w-4" />,
          avatar: r.ownerName,
          run: () => go(`/v2/jualan/registry?q=${encodeURIComponent(r.serialNumber)}`),
        });
      }
      registry.push({
        id: "r:all",
        group: "registry",
        label: `Lihat semua hasil “${reg.q}” di Registry`,
        hint: reg.rows.length >= 50 ? "50+ hasil" : `${reg.rows.length} hasil`,
        icon: <Search className="h-4 w-4" />,
        run: () => go(`/v2/jualan/registry?q=${encodeURIComponent(reg.q)}`),
      });
    }

    return ([
      { group: "registry" as const, items: registry },
      { group: "halaman" as const, items: rank(pages) },
      { group: "tindakan" as const, items: rank(actions) },
    ] as const).filter((g) => g.items.length > 0);
  }, [q, reg, pages, actions, go]);

  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  useEffect(() => setActive(0), [q, reg]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function onInputKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (flat.length) setActive((a) => (a + 1) % flat.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (flat.length) setActive((a) => (a - 1 + flat.length) % flat.length);
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(Math.max(0, flat.length - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      flat[active]?.run();
    }
  }

  const searchingRegistry = canSearchRegistry && q.length >= 2;
  let idx = -1;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Portal container={v2PortalContainer()}>
        <DialogPrimitive.Overlay className="v2-fade-in fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px]" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="v2-card-solid v2-cmdk fixed left-1/2 top-[10vh] z-[71] w-[calc(100%-1.5rem)] max-w-xl overflow-hidden rounded-[22px] focus:outline-none"
        >
          <DialogPrimitive.Title className="sr-only">Cari halaman atau data</DialogPrimitive.Title>
          <div className="v2-border flex items-center gap-3 border-b px-4">
            <Search className="v2-muted-fg h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            <input
              autoFocus
              role="combobox"
              aria-expanded="true"
              aria-controls="v2-cmdk-list"
              aria-activedescendant={flat.length ? `v2-cmdk-opt-${active}` : undefined}
              aria-label="Cari halaman atau data"
              autoComplete="off"
              spellCheck={false}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onInputKey}
              placeholder={canSearchRegistry ? "Cari halaman, serial, pemilik…" : "Cari halaman…"}
              className="h-14 min-w-0 flex-1 border-0 bg-transparent p-0 text-[15px] outline-none placeholder:text-[var(--v2-faint)]"
            />
            {regLoading && <span className="v2-cmdk-spin" aria-label="Mencari" />}
            <DialogPrimitive.Close className="v2-ring v2-muted-fg grid h-7 w-7 cursor-pointer place-items-center rounded-full transition-colors hover:bg-[var(--v2-well)] hover:text-[var(--v2-text)]" aria-label="Tutup">
              <X className="h-4 w-4" />
            </DialogPrimitive.Close>
          </div>

          <div ref={listRef} id="v2-cmdk-list" role="listbox" aria-label="Hasil" className="v2-scroll max-h-[min(58vh,420px)] overflow-y-auto p-2">
            {groups.map((g) => (
              <div key={g.group} role="group" aria-label={GROUP_TITLE[g.group]}>
                <p className="v2-cmdk-group">{GROUP_TITLE[g.group]}</p>
                {g.items.map((c) => {
                  idx += 1;
                  const i = idx;
                  const on = i === active;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="option"
                      id={`v2-cmdk-opt-${i}`}
                      data-idx={i}
                      aria-selected={on}
                      tabIndex={-1}
                      className="v2-cmdk-opt"
                      onMouseMove={() => active !== i && setActive(i)}
                      onClick={c.run}
                    >
                      <span className="v2-cmdk-ico">{c.avatar ? <Avatar name={c.avatar} size={28} /> : c.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{c.label}</span>
                        {c.hint && <span className={cn("v2-muted-fg block truncate text-xs", c.mono && "v2-mono")}>{c.hint}</span>}
                      </span>
                      {on && <CornerDownLeft className="v2-muted-fg h-4 w-4 shrink-0" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            ))}

            {flat.length === 0 && (
              <p className="v2-muted-fg px-3 py-8 text-center text-sm">
                {regLoading ? "Mencari…" : `Tidak ada hasil untuk “${q}”.`}
              </p>
            )}
            {searchingRegistry && reg?.failed && reg.q === q && <p className="px-3 py-2 text-xs text-[var(--v2-down)]">Pencarian registry gagal. Coba lagi.</p>}
            {searchingRegistry && !regLoading && reg && reg.q === q && !reg.failed && reg.rows.length === 0 && flat.length > 0 && (
              <p className="v2-faint-fg px-3 py-2 text-xs">Tidak ada senjata di registry yang cocok dengan “{q}”.</p>
            )}
          </div>

          <div className="v2-border v2-faint-fg hidden items-center gap-4 border-t px-4 py-2.5 text-[11px] sm:flex">
            <span className="flex items-center gap-1.5">
              <kbd className="v2-kbd">↑</kbd>
              <kbd className="v2-kbd">↓</kbd> pilih
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="v2-kbd">Enter</kbd> buka
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="v2-kbd">Esc</kbd> tutup
            </span>
            <span className="ml-auto flex items-center gap-1.5">
              <kbd className="v2-kbd">{shortcut}</kbd> buka/tutup
            </span>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
