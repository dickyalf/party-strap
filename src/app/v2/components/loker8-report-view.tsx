"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Boxes, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Receipt, Search, Users, Wallet, X } from "lucide-react";
import { fetchLoker8Report } from "@/app/actions/loker8-report";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "./ui/select";
import { Avatar, StatTile } from "./kit/section";
import { EmptyState, InlineError } from "./kit/states";
import { ExportCsvButton, type ExportOption } from "./kit/export-csv";
import { cn } from "../lib/utils";
import { groupByDay, labelForDateKey, shiftDateKey, weekdayShort } from "../lib/day-group";
import { slug, todayStamp, type Cell } from "../lib/csv";

type BuyerBucket = { buyerLabel: string; quantity: number; total: number; serials?: string[] };
type ItemBucket = { itemName: string; isPersonal?: boolean; quantity: number; total: number; buyers: BuyerBucket[] };
type DayBucket = { dateKey: string; dateLabel: string; total: number; items: ItemBucket[] };
type Seller = { _id: string; name: string };

type SaleRow = {
  key: string;
  dateKey: string;
  itemName: string;
  isPersonal?: boolean;
  buyerLabel: string;
  quantity: number;
  total: number;
  serials: string[];
};

const TREND_DAYS = 14;
const PAGE = 25;
const ALL_SELLERS = "__all__";

const rupiah = (n: number) => `$${n.toLocaleString("id-ID")}`;

/** Laporan Jualan — read one day at a time (stepper + a 14-day trend you can
 *  click), see where that day's money came from, and drill into who bought
 *  what inline. Typing in the search box instead searches EVERY day (buyer,
 *  item or serial number) — "siapa yang pernah beli X". */
export default function Loker8ReportView({
  initialDays,
  todayKey,
  isAdmin,
  sellers,
}: {
  initialDays: DayBucket[];
  todayKey: string;
  isAdmin: boolean;
  sellers: Seller[];
}) {
  const [days, setDays] = useState(initialDays);
  const [sellerId, setSellerId] = useState("");
  const [selectedKey, setSelectedKey] = useState(initialDays.some((d) => d.dateKey === todayKey) ? todayKey : (initialDays[0]?.dateKey ?? todayKey));
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [visible, setVisible] = useState(PAGE);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  useEffect(() => setVisible(PAGE), [query, sellerId]);
  useEffect(() => setOpen(new Set()), [selectedKey, sellerId]);

  function changeSeller(id: string) {
    setSellerId(id);
    setError("");
    startTransition(async () => {
      try {
        const result = await fetchLoker8Report(id || undefined);
        setDays(result);
        setSelectedKey(result.some((d) => d.dateKey === todayKey) ? todayKey : (result[0]?.dateKey ?? todayKey));
      } catch (err: any) {
        setError(err?.message || "Gagal memuat laporan.");
      }
    });
  }

  const byKey = useMemo(() => new Map(days.map((d) => [d.dateKey, d])), [days]);
  // Days that have sales, plus today even when it's empty — so "Hari ini" is always reachable.
  const keys = useMemo(() => Array.from(new Set([...days.map((d) => d.dateKey), todayKey])).sort().reverse(), [days, todayKey]);
  const idx = keys.indexOf(selectedKey);
  const older = idx >= 0 ? keys[idx + 1] : undefined;
  const newer = idx > 0 ? keys[idx - 1] : undefined;

  const day = byKey.get(selectedKey) ?? null;
  const previous = days.find((d) => d.dateKey < selectedKey) ?? null;
  const delta = day && previous && previous.total > 0 ? (day.total - previous.total) / previous.total : null;

  const items = useMemo(() => [...(day?.items ?? [])].sort((a, b) => b.total - a.total), [day]);
  const units = items.reduce((n, i) => n + i.quantity, 0);
  const buyerCount = new Set(items.flatMap((i) => i.buyers.map((b) => b.buyerLabel))).size;

  const trend = useMemo(() => {
    const cols = Array.from({ length: TREND_DAYS }, (_, i) => {
      const key = shiftDateKey(todayKey, i - (TREND_DAYS - 1));
      return { key, total: byKey.get(key)?.total ?? 0 };
    });
    const max = Math.max(1, ...cols.map((c) => c.total));
    return { cols, max, sum: cols.reduce((n, c) => n + c.total, 0) };
  }, [byKey, todayKey]);

  const q = query.trim().toLowerCase();
  const rows = useMemo<SaleRow[]>(() => {
    if (!q) return [];
    return days
      .flatMap((d) =>
        d.items.flatMap((it) =>
          it.buyers.map((b) => ({
            key: `${d.dateKey}|${it.itemName}|${b.buyerLabel}`,
            dateKey: d.dateKey,
            itemName: it.itemName,
            isPersonal: it.isPersonal,
            buyerLabel: b.buyerLabel,
            quantity: b.quantity,
            total: b.total,
            serials: b.serials ?? [],
          })),
        ),
      )
      .filter((r) => `${r.buyerLabel} ${r.itemName} ${r.serials.join(" ")}`.toLowerCase().includes(q));
  }, [days, q]);
  const shown = rows.slice(0, visible);
  const groups = useMemo(() => groupByDay(shown, (r) => `${r.dateKey}T12:00:00+07:00`), [shown]);

  const toggle = (name: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(name)) n.delete(name);
      else n.add(name);
      return n;
    });

  const scopeLabel = !isAdmin ? "Saya" : sellerId ? (sellers.find((s) => s._id === sellerId)?.name ?? "Seseorang") : "Semua penjual";
  const isToday = selectedKey === todayKey;

  // ---- Ekspor CSV: one line per (hari, barang, pembeli) -----------------------
  const exportOptions = useMemo<ExportOption[]>(() => {
    const header: Cell[] = ["Tanggal", "Barang", "Pembeli / keterangan", "Jumlah", "Total", "Pribadi", "Serial"];
    const lineOf = (dateKey: string, itemName: string, isPersonal: boolean | undefined, b: BuyerBucket): Cell[] => [
      dateKey,
      itemName,
      b.buyerLabel,
      b.quantity,
      b.total,
      !!isPersonal,
      (b.serials ?? []).join(", "),
    ];
    const linesOf = (list: DayBucket[]) =>
      list
        .flatMap((d) => d.items.flatMap((it) => it.buyers.map((b) => lineOf(d.dateKey, it.itemName, it.isPersonal, b))))
        .sort((a, b) => String(b[0]).localeCompare(String(a[0])));
    const stamp = todayStamp();
    const scope = slug(scopeLabel);

    if (q) {
      return [
        {
          id: "search",
          label: `Hasil pencarian “${query.trim()}”`,
          count: rows.length,
          file: `laporan-jualan-cari-${slug(query) || "hasil"}-${stamp}`,
          build: () => [header, ...rows.map((r) => lineOf(r.dateKey, r.itemName, r.isPersonal, { buyerLabel: r.buyerLabel, quantity: r.quantity, total: r.total, serials: r.serials }))],
        },
      ];
    }
    const dayLines = linesOf(day ? [day] : []);
    const allLines = linesOf(days);
    return [
      { id: "day", label: `Hanya ${labelForDateKey(selectedKey)}`, count: dayLines.length, file: `laporan-jualan-${scope}-${selectedKey}`, build: () => [header, ...dayLines] },
      { id: "all", label: `Semua hari dimuat (${days.length} hari)`, count: allLines.length, file: `laporan-jualan-${scope}-${stamp}`, build: () => [header, ...allLines] },
    ];
  }, [q, query, rows, day, days, selectedKey, scopeLabel]);
  let rowIndex = 0;

  return (
    <div className="space-y-5">
      {/* search + seller */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="v2-muted-fg pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2" aria-hidden="true" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari pembeli, barang, atau serial — di semua hari"
            className="!h-12 pl-11 pr-11 text-[15px]"
            aria-label="Cari di semua hari"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Hapus pencarian"
              className="v2-ring v2-muted-fg absolute right-3 top-1/2 grid h-7 w-7 -translate-y-1/2 cursor-pointer place-items-center rounded-full transition-colors hover:bg-[var(--v2-well)] hover:text-[var(--v2-text)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        {isAdmin && (
          <Select value={sellerId || ALL_SELLERS} onValueChange={(v) => changeSeller(v === ALL_SELLERS ? "" : v)}>
            <SelectTrigger className="h-12 min-h-0 w-full sm:w-56" aria-label="Filter penjual">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_SELLERS}>Semua penjual</SelectItem>
              {sellers.map((s) => (
                <SelectItem key={s._id} value={s._id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <ExportCsvButton options={exportOptions} className="h-12 sm:px-5" />
      </div>
      <InlineError>{error}</InlineError>

      <div className={cn("space-y-5 transition-opacity", isPending && "pointer-events-none opacity-60")}>
        {q ? (
          <Card className="space-y-2 p-4 sm:p-5">
            <p className="text-sm font-semibold">
              Hasil untuk &ldquo;{query.trim()}&rdquo;{" "}
              <span className="v2-chipline ml-1">
                <b>{rows.length}</b> transaksi
              </span>
              <span className="v2-muted-fg ml-2 text-xs font-normal">semua hari · {scopeLabel}</span>
            </p>
            <div>
              {groups.map((g) => (
                <section key={g.key} aria-label={g.label}>
                  <div className="v2-vday">
                    <span className="whitespace-nowrap">{g.label}</span>
                    <span className="v2-chipline order-last">
                      <b>{g.items.length}</b> transaksi
                    </span>
                  </div>
                  <div className="space-y-2">
                    {g.items.map((r) => (
                      <div
                        key={r.key}
                        className={cn("v2-vrow", r.serials.length > 0 && "has-s")}
                        style={{ animationDelay: `${Math.min(rowIndex++, 8) * 25}ms` }}
                      >
                        <div className="b flex min-w-0 items-center gap-3">
                          <Avatar name={r.buyerLabel} size={36} />
                          <span className="block truncate text-sm font-bold">{r.buyerLabel}</span>
                        </div>
                        <div className="i flex flex-wrap items-center gap-2">
                          <span className="v2-act is-craft">{r.itemName}</span>
                          <span className="v2-chipline">
                            ×<b>{r.quantity}</b>
                          </span>
                          {r.isPersonal && <span className="v2-chipline">Pribadi</span>}
                        </div>
                        {r.serials.length > 0 && (
                          <div className="s flex min-w-0 flex-wrap gap-1.5">
                            {r.serials.map((sn) => (
                              <span key={sn} className="v2-chipline v2-mono">
                                {sn}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="t v2-mono text-sm font-bold">{rupiah(r.total)}</div>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
              {rows.length === 0 && <EmptyState icon={<Search className="h-7 w-7" />}>{`Tidak ada transaksi yang cocok dengan "${query.trim()}".`}</EmptyState>}
              {rows.length > visible && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
                  <span className="v2-muted-fg text-xs">
                    Menampilkan <b className="v2-mono">{shown.length}</b> dari <b className="v2-mono">{rows.length}</b>
                  </span>
                  <Button variant="outline" size="sm" onClick={() => setVisible((v) => v + PAGE)}>
                    Tampilkan {Math.min(PAGE, rows.length - visible)} lagi
                  </Button>
                </div>
              )}
            </div>
          </Card>
        ) : (
          <>
            {/* day stepper */}
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="v2-weekbtn v2-ring" onClick={() => older && setSelectedKey(older)} disabled={!older} aria-label="Hari sebelumnya" title="Hari sebelumnya">
                <ChevronLeft className="h-[18px] w-[18px]" />
              </button>
              <Select value={selectedKey} onValueChange={setSelectedKey}>
                <SelectTrigger className="h-10 min-h-0 w-[290px] max-w-full" aria-label="Pilih tanggal">
                  <SelectValue>{labelForDateKey(selectedKey)}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {keys.map((k) => (
                    <SelectItem key={k} value={k}>
                      {labelForDateKey(k)}
                      {k === todayKey ? " · hari ini" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <button type="button" className="v2-weekbtn v2-ring" onClick={() => newer && setSelectedKey(newer)} disabled={!newer} aria-label="Hari berikutnya" title="Hari berikutnya">
                <ChevronRight className="h-[18px] w-[18px]" />
              </button>
              {isToday ? (
                <span className="v2-tag is-primary">Hari ini</span>
              ) : (
                <Button variant="outline" size="sm" onClick={() => setSelectedKey(todayKey)}>
                  Ke hari ini
                </Button>
              )}
              <span className="v2-muted-fg ml-auto hidden text-xs sm:block">Laporan — {scopeLabel}</span>
            </div>

            {/* stats */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatTile
                label={isToday ? "Total hari ini" : "Total tanggal ini"}
                icon={Wallet}
                tone="mint"
                value={rupiah(day?.total ?? 0)}
                sub={
                  delta !== null ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span className={cn("v2-delta", delta < 0 && "is-down")}>
                        {delta >= 0 ? <ArrowUp /> : <ArrowDown />}
                        {Math.abs(delta * 100).toFixed(0)}%
                      </span>
                      vs hari sebelumnya
                    </span>
                  ) : (
                    "Belum ada pembanding"
                  )
                }
              />
              <StatTile label="Unit terjual" icon={Boxes} tone="ocean" value={units} sub={`${items.length} jenis barang`} />
              <StatTile label="Pembeli" icon={Users} tone="sky" value={buyerCount} sub="Nama berbeda" />
              <StatTile label="14 hari terakhir" icon={CalendarDays} tone="lemon" value={rupiah(trend.sum)} sub="Total jualan" />
            </div>

            {/* trend */}
            <Card className="p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="text-sm font-bold">Tren {TREND_DAYS} hari</p>
                <span className="v2-muted-fg text-xs">Klik batang untuk membuka harinya</span>
              </div>
              <div className="v2-trend" role="group" aria-label="Total jualan per hari">
                {trend.cols.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    className="v2-trend-col v2-ring"
                    aria-pressed={c.key === selectedKey}
                    data-today={c.key === todayKey ? "1" : undefined}
                    data-empty={c.total === 0 ? "1" : undefined}
                    onClick={() => setSelectedKey(c.key)}
                    aria-label={`${labelForDateKey(c.key)}: ${rupiah(c.total)}`}
                    title={`${labelForDateKey(c.key)} — ${rupiah(c.total)}`}
                  >
                    <span className="v2-trend-bar">
                      <i style={{ height: `${c.total === 0 ? 3 : Math.max(8, (c.total / trend.max) * 100)}%` }} />
                    </span>
                    <span className="v2-trend-day v2-mono">{c.key.slice(8)}</span>
                    <span className="v2-trend-wd">{weekdayShort(c.key)}</span>
                  </button>
                ))}
              </div>
            </Card>

            {/* items */}
            <Card className="space-y-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold">
                  Barang terjual <span className="v2-chipline ml-1"><b>{items.length}</b> jenis</span>
                </p>
                {items.length > 1 && (
                  <button
                    type="button"
                    className="v2-accent-fg v2-ring cursor-pointer rounded-md text-xs font-semibold hover:underline"
                    onClick={() => setOpen(open.size === items.length ? new Set() : new Set(items.map((i) => i.itemName)))}
                  >
                    {open.size === items.length ? "Tutup semua" : "Buka semua"}
                  </button>
                )}
              </div>

              {items.length === 0 ? (
                <EmptyState icon={<Receipt className="h-7 w-7" />}>
                  {isToday ? "Belum ada penjualan hari ini." : "Tidak ada penjualan di tanggal ini."}
                </EmptyState>
              ) : (
                <div className="space-y-2">
                  {items.map((it, i) => {
                    const isOpen = open.has(it.itemName);
                    const share = day && day.total > 0 ? (it.total / day.total) * 100 : 0;
                    const bodyId = `buyers-${i}`;
                    return (
                      <div key={it.itemName} className="v2-irow" data-open={isOpen} style={{ animationDelay: `${Math.min(i, 8) * 25}ms` }}>
                        <button type="button" className="v2-irow-head v2-ring" aria-expanded={isOpen} aria-controls={bodyId} onClick={() => toggle(it.itemName)}>
                          <span className="n flex min-w-0 items-center gap-2">
                            <span className="truncate text-sm font-bold">{it.itemName}</span>
                            {it.isPersonal && <span className="v2-chipline">Pribadi</span>}
                          </span>
                          <span className="q v2-chipline">
                            ×<b>{it.quantity}</b>
                          </span>
                          <span className="t v2-mono text-sm font-bold">{rupiah(it.total)}</span>
                          <span className="b v2-meter" aria-hidden="true" title={`${share.toFixed(0)}% dari total hari ini`}>
                            <i style={{ width: `${Math.max(3, share)}%` }} />
                          </span>
                          <ChevronDown className="c v2-irow-chev h-4 w-4" aria-hidden="true" />
                        </button>
                        <div id={bodyId} className="v2-irow-body" role="region" aria-label={`Pembeli ${it.itemName}`}>
                          <div className="v2-irow-inner">
                            <p className="v2-label px-1 pb-1 pt-2">Per pembeli</p>
                            <ul className="space-y-1">
                              {it.buyers.map((b) => (
                                <li key={b.buyerLabel} className="v2-brow">
                                  <span className="flex min-w-0 items-center gap-2.5">
                                    <Avatar name={b.buyerLabel} size={30} />
                                    <span className="min-w-0">
                                      <span className="block truncate text-sm font-semibold">{b.buyerLabel}</span>
                                      {!!b.serials?.length && (
                                        <span className="mt-0.5 flex flex-wrap gap-1">
                                          {b.serials.map((sn) => (
                                            <span key={sn} className="v2-chipline v2-mono !h-5 !text-[11px]">
                                              {sn}
                                            </span>
                                          ))}
                                        </span>
                                      )}
                                    </span>
                                  </span>
                                  <span className="flex shrink-0 items-center gap-4">
                                    <span className="v2-muted-fg v2-mono text-xs">×{b.quantity}</span>
                                    <span className="v2-mono w-20 text-right text-sm font-bold">{rupiah(b.total)}</span>
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
