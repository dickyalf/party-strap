"use client";

import { useMemo, useState } from "react";
import { ArrowDownUp, Boxes, PackageX, Search, TriangleAlert, X } from "lucide-react";
import { Card } from "./ui/card";
import { Input } from "./ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "./ui/select";
import { FilterTile } from "./kit/section";
import { Alert, EmptyState } from "./kit/states";
import { Thumb } from "./kit/thumb";
import { cn } from "../lib/utils";

type CraftingItemView = { _id: string; name: string; imageUrl?: string; price?: number; isWeapon?: boolean; centralStock?: number };
type MaterialView = { _id: string; name: string; imageUrl?: string; centralStock?: number };
type Entry = CraftingItemView | MaterialView;
type Tab = "barang" | "bahan";
type Level = "out" | "low" | "ok";
type LevelFilter = "all" | "low" | "out";
type Sort = "attn" | "name" | "most";

const LOW = 10;
const ORDER: Record<Level, number> = { out: 0, low: 1, ok: 2 };

const rupiah = (n: number) => `$${n.toLocaleString("id-ID")}`;
const level = (stock: number): Level => (stock <= 0 ? "out" : stock < LOW ? "low" : "ok");
const stockOf = (e: Entry) => e.centralStock ?? 0;

function Sub({ entry }: { entry: Entry }) {
  if ("isWeapon" in entry && entry.isWeapon) return <p className="v2-muted-fg text-[10px] font-bold uppercase tracking-wide">Senjata</p>;
  if ("price" in entry && entry.price != null) return <p className="v2-muted-fg v2-mono text-xs">{rupiah(entry.price)}</p>;
  return null;
}

function StockCard({ entry, max, index }: { entry: Entry; max: number; index: number }) {
  const stock = stockOf(entry);
  const lv = level(stock);
  return (
    <Card className="v2-stockcard flex flex-col gap-3 p-4" data-level={lv} style={{ animationDelay: `${Math.min(index, 10) * 20}ms` }}>
      <div className="flex items-center gap-3">
        <Thumb imageUrl={entry.imageUrl} alt="" size={52} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{entry.name}</p>
          <Sub entry={entry} />
        </div>
      </div>
      <div className="flex items-end justify-between gap-2">
        <p className={cn("v2-mono text-3xl font-bold leading-none", lv === "out" && "text-[var(--v2-down)]", lv === "low" && "text-[var(--v2-warn)]")}>
          {stock}
          <span className="v2-muted-fg ml-1 text-sm font-medium">pcs</span>
        </p>
        {lv !== "ok" && <span className={cn("v2-act", lv === "out" ? "is-out" : "is-warn")}>{lv === "out" ? "Habis" : "Menipis"}</span>}
      </div>
      <div className={cn("v2-meter", lv === "low" && "is-low", lv === "out" && "is-out")} aria-hidden="true">
        <i style={{ width: `${Math.max(stock > 0 ? 4 : 0, Math.min(100, (stock / max) * 100))}%` }} />
      </div>
    </Card>
  );
}

/** Manual-stock mode: there are no live numbers, so show a compact roster of
 *  names instead of 50 big cards that each say "stok dicatat manual". */
function ManualRoster({ entries, hint }: { entries: Entry[]; hint: string }) {
  return (
    <div className="space-y-4">
      <Alert tone="warn" title="Stok masih dicatat manual">
        {hint}. Angka real-time baru muncul kalau stok terpusat (v2) diaktifkan admin.
      </Alert>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {entries.map((e, i) => (
          <div key={e._id} className="v2-pend !bg-[var(--v2-glass-2)]" style={{ animationDelay: `${Math.min(i, 12) * 15}ms` }}>
            <Thumb imageUrl={e.imageUrl} alt="" size={36} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{e.name}</span>
              <Sub entry={e} />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function StokGrid({
  items,
  version,
  materials,
  materialsVersion,
}: {
  items: CraftingItemView[];
  version: "v1" | "v2";
  materials: MaterialView[];
  materialsVersion: "v1" | "v2";
}) {
  const [tab, setTab] = useState<Tab>("barang");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<LevelFilter>("all");
  const [sort, setSort] = useState<Sort>("attn");

  const entries: Entry[] = tab === "barang" ? items : materials;
  const ver = tab === "barang" ? version : materialsVersion;
  const hint = tab === "barang" ? "Cek Loker 8 / Discord untuk jumlah yang pasti" : "Cek Crafting / Discord untuk jumlah yang pasti";

  const out = entries.filter((e) => level(stockOf(e)) === "out").length;
  const low = entries.filter((e) => level(stockOf(e)) === "low").length;
  const max = Math.max(100, ...entries.map(stockOf));

  const q = query.trim().toLowerCase();
  const list = useMemo(() => {
    const base = entries.filter((e) => (!q || e.name.toLowerCase().includes(q)) && (ver === "v1" || filter === "all" || level(stockOf(e)) === filter));
    return [...base].sort((a, b) => {
      if (ver === "v1" || sort === "name") return a.name.localeCompare(b.name);
      if (sort === "most") return stockOf(b) - stockOf(a) || a.name.localeCompare(b.name);
      return ORDER[level(stockOf(a))] - ORDER[level(stockOf(b))] || stockOf(a) - stockOf(b) || a.name.localeCompare(b.name);
    });
  }, [entries, q, filter, sort, ver]);

  function pickTab(next: Tab) {
    setTab(next);
    setFilter("all");
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="v2-seg self-start" role="radiogroup" aria-label="Jenis stok">
          <button type="button" role="radio" aria-checked={tab === "barang"} aria-pressed={tab === "barang"} onClick={() => pickTab("barang")}>
            Barang (Loker 8) <span className="v2-mono text-[11px] opacity-70">{items.length}</span>
          </button>
          <button type="button" role="radio" aria-checked={tab === "bahan"} aria-pressed={tab === "bahan"} onClick={() => pickTab("bahan")}>
            Bahan (Crafting) <span className="v2-mono text-[11px] opacity-70">{materials.length}</span>
          </button>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative sm:w-64">
            <Search className="v2-muted-fg pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" aria-hidden="true" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari barang atau bahan…" className="h-10 pl-10 pr-9" aria-label="Cari" />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Hapus pencarian"
                className="v2-ring v2-muted-fg absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 cursor-pointer place-items-center rounded-full transition-colors hover:bg-[var(--v2-well)] hover:text-[var(--v2-text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {ver === "v2" && (
            <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
              <SelectTrigger className="h-10 min-h-0 w-full gap-2 whitespace-nowrap sm:w-52" aria-label="Urutkan">
                <ArrowDownUp className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="attn">Perlu perhatian</SelectItem>
                <SelectItem value="name">Nama A–Z</SelectItem>
                <SelectItem value="most">Stok terbanyak</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {entries.length === 0 ? (
        <EmptyState icon={<Boxes className="h-7 w-7" />}>{tab === "barang" ? "Belum ada barang yang tercatat." : "Belum ada bahan yang tercatat."}</EmptyState>
      ) : ver === "v1" ? (
        list.length === 0 ? (
          <EmptyState icon={<Search className="h-7 w-7" />}>Tidak ada yang cocok dengan pencarian.</EmptyState>
        ) : (
          <ManualRoster entries={list} hint={hint} />
        )
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <FilterTile label="Semua jenis" icon={Boxes} tone="ocean" value={entries.length} sub="Semua" active={filter === "all"} onClick={() => setFilter("all")} />
            <FilterTile label="Menipis" icon={TriangleAlert} tone="lemon" value={low} sub={`< ${LOW} pcs`} active={filter === "low"} onClick={() => setFilter(filter === "low" ? "all" : "low")} />
            <FilterTile label="Habis" icon={PackageX} tone="coral" value={out} sub="0 pcs" active={filter === "out"} onClick={() => setFilter(filter === "out" ? "all" : "out")} />
          </div>

          {list.length === 0 ? (
            <EmptyState icon={<Search className="h-7 w-7" />}>
              {filter !== "all" && !q ? (filter === "out" ? "Tidak ada yang habis — aman." : "Tidak ada yang menipis — aman.") : "Tidak ada yang cocok dengan filter ini."}
            </EmptyState>
          ) : (
            <>
              <p className="v2-muted-fg text-xs">
                Menampilkan <b className="v2-mono text-[var(--v2-text)]">{list.length}</b> dari <b className="v2-mono text-[var(--v2-text)]">{entries.length}</b>
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {list.map((entry, i) => (
                  <StockCard key={entry._id} entry={entry} max={max} index={i} />
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
