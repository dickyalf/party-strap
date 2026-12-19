"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronLeft, ChevronRight, Search, Shirt, Store, UserCheck, UserX, X } from "lucide-react";
import { normalizeName } from "@/lib/member-names";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "./ui/select";
import { Avatar, Inset, StatTile } from "./kit/section";
import { Alert, EmptyState } from "./kit/states";
import { cn } from "../lib/utils";
import { groupByDay, timeOf } from "../lib/day-group";

type VestRow = {
  _id: string;
  buyerName: string;
  itemName: string;
  quantity: number;
  sellerName: string;
  createdAt: string;
  isDrug: boolean;
};
type Week = { weekKey: string; weekLabel: string };
type Scope = "drug" | "semua";
type Tab = "dapat" | "belum";

const PAGE = 20;
/** Vest Terjual — who got their once-a-week free Vest Biru, and who's still
 *  waiting. One page for both views: "Anak Drug" (the free/reimbursed ones)
 *  and "Semua pembeli", switched client-side with no reload. Switching the
 *  WEEK is a real navigation (the server fetches that week's ledger). */
export default function VestTerjualView({
  weekKey,
  weekLabel,
  currentWeekKey,
  weeks,
  rows,
  pending,
  drugTotal,
  initialScope,
}: {
  weekKey: string;
  weekLabel: string;
  currentWeekKey: string;
  weeks: Week[];
  rows: VestRow[];
  /** anak drug who have NOT received a vest in this week */
  pending: string[];
  drugTotal: number;
  initialScope: Scope;
}) {
  const router = useRouter();
  const [navPending, startNav] = useTransition();
  const [scope, setScope] = useState<Scope>(initialScope);
  const [tab, setTab] = useState<Tab>("dapat");
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(PAGE);

  const isCurrent = weekKey === currentWeekKey;
  const activeTab: Tab = scope === "semua" ? "dapat" : tab;

  useEffect(() => setVisible(PAGE), [scope, activeTab, query, weekKey]);

  function go(nextWeek: string, nextScope: Scope = scope) {
    const qs = new URLSearchParams();
    if (nextWeek !== currentWeekKey) qs.set("week", nextWeek);
    if (nextScope === "semua") qs.set("scope", "semua");
    const s = qs.toString();
    startNav(() => router.push(`/v2/jualan/vest-terjual${s ? `?${s}` : ""}`));
  }

  function changeScope(next: Scope) {
    setScope(next);
    const qs = new URLSearchParams(window.location.search);
    if (next === "semua") qs.set("scope", "semua");
    else qs.delete("scope");
    const s = qs.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${s ? `?${s}` : ""}`);
  }

  const idx = weeks.findIndex((w) => w.weekKey === weekKey);
  const older = idx >= 0 ? weeks[idx + 1] : undefined;
  const newer = idx > 0 ? weeks[idx - 1] : undefined;

  const drugRows = useMemo(() => rows.filter((r) => r.isDrug), [rows]);
  const scoped = scope === "drug" ? drugRows : rows;
  const pcs = scoped.reduce((n, r) => n + r.quantity, 0);
  const claimedDrug = Math.max(0, drugTotal - pending.length);
  const pct = drugTotal > 0 ? Math.round((claimedDrug / drugTotal) * 100) : 0;

  const sellers = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of scoped) m.set(r.sellerName, (m.get(r.sellerName) ?? 0) + 1);
    return Array.from(m.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [scoped]);
  const maxSeller = sellers[0]?.count ?? 1;

  const q = query.trim().toLowerCase();
  const filteredRows = useMemo(() => {
    const list = [...scoped].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    if (!q) return list;
    return list.filter((r) => `${r.buyerName} ${r.itemName} ${r.sellerName}`.toLowerCase().includes(q));
  }, [scoped, q]);
  const filteredPending = useMemo(() => (q ? pending.filter((n) => n.toLowerCase().includes(q)) : pending), [pending, q]);

  const shown = filteredRows.slice(0, visible);
  const groups = useMemo(() => groupByDay(shown, (r) => r.createdAt), [shown]);

  const counts = { dapat: scoped.length, belum: pending.length };
  let rowIndex = 0;

  return (
    <div className="space-y-5">
      {/* week + scope */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="v2-weekbtn v2-ring"
            onClick={() => older && go(older.weekKey)}
            disabled={!older || navPending}
            aria-label="Minggu sebelumnya"
            title="Minggu sebelumnya"
          >
            <ChevronLeft className="h-[18px] w-[18px]" />
          </button>
          <Select value={weekKey} onValueChange={(v) => go(v)}>
            <SelectTrigger className="h-10 min-h-0 w-[240px] max-w-full" aria-label="Pilih minggu">
              <SelectValue>{weekLabel}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {weeks.map((w) => (
                <SelectItem key={w.weekKey} value={w.weekKey}>
                  {w.weekLabel}
                  {w.weekKey === currentWeekKey ? " · minggu ini" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <button
            type="button"
            className="v2-weekbtn v2-ring"
            onClick={() => newer && go(newer.weekKey)}
            disabled={!newer || navPending}
            aria-label="Minggu berikutnya"
            title="Minggu berikutnya"
          >
            <ChevronRight className="h-[18px] w-[18px]" />
          </button>
          {isCurrent ? (
            <span className="v2-tag is-primary">Minggu ini</span>
          ) : (
            <Button variant="outline" size="sm" onClick={() => go(currentWeekKey)} disabled={navPending}>
              Ke minggu ini
            </Button>
          )}
        </div>

        <div className="v2-seg" role="radiogroup" aria-label="Cakupan pembeli">
          <button type="button" role="radio" aria-checked={scope === "drug"} aria-pressed={scope === "drug"} onClick={() => changeScope("drug")}>
            Anak Drug <span className="v2-mono text-[11px] opacity-70">{drugRows.length}</span>
          </button>
          <button type="button" role="radio" aria-checked={scope === "semua"} aria-pressed={scope === "semua"} onClick={() => changeScope("semua")}>
            Semua pembeli <span className="v2-mono text-[11px] opacity-70">{rows.length}</span>
          </button>
        </div>
      </div>

      <div className={cn("space-y-5 transition-opacity", navPending && "pointer-events-none opacity-60")}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="Vest terjual" icon={Shirt} tone="ocean" value={scoped.length} sub={`${pcs} pcs · ${scope === "drug" ? "anak drug" : "semua pembeli"}`} />
          <StatTile label="Anak drug dapat" icon={UserCheck} tone="mint" value={`${claimedDrug}/${drugTotal}`} sub={drugTotal > 0 ? `${pct}% sudah dapat` : "Belum ada yang ditandai"} />
          <StatTile
            label="Belum dapat"
            icon={UserX}
            tone={pending.length > 0 ? "lemon" : "sky"}
            value={pending.length}
            sub={pending.length > 0 ? "Anak drug menunggu" : "Semua sudah dapat"}
          />
          <StatTile label="Penjual" icon={Store} tone="sky" value={sellers.length} sub="Yang memproses vest" />
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <Card className="space-y-4 p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              {scope === "drug" ? (
                <div className="v2-seg self-start" role="radiogroup" aria-label="Daftar">
                  <button type="button" role="radio" aria-checked={activeTab === "dapat"} aria-pressed={activeTab === "dapat"} onClick={() => setTab("dapat")}>
                    Sudah dapat <span className="v2-mono text-[11px] opacity-70">{counts.dapat}</span>
                  </button>
                  <button type="button" role="radio" aria-checked={activeTab === "belum"} aria-pressed={activeTab === "belum"} onClick={() => setTab("belum")}>
                    Belum dapat <span className="v2-mono text-[11px] opacity-70">{counts.belum}</span>
                  </button>
                </div>
              ) : (
                <p className="text-sm font-semibold">
                  Semua pembeli <span className="v2-chipline ml-1"><b>{counts.dapat}</b> vest</span>
                </p>
              )}
              <div className="relative sm:w-72">
                <Search className="v2-muted-fg pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" aria-hidden="true" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={activeTab === "belum" ? "Cari nama…" : "Cari pembeli atau penjual…"}
                  className="h-10 pl-10 pr-9"
                  aria-label="Cari"
                />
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
            </div>

            {activeTab === "dapat" ? (
              <div>
                {groups.map((g) => (
                  <section key={g.key} aria-label={g.label}>
                    <div className="v2-vday">
                      <span className="whitespace-nowrap">{g.label}</span>
                      <span className="v2-chipline order-last">
                        <b>{g.items.length}</b> vest
                      </span>
                    </div>
                    <div className="space-y-2">
                      {g.items.map((r) => (
                        <div key={r._id} className="v2-vrow" style={{ animationDelay: `${Math.min(rowIndex++, 8) * 25}ms` }}>
                          <div className="b flex min-w-0 items-center gap-3">
                            <Avatar name={r.buyerName} size={36} />
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-bold">{r.buyerName}</span>
                              {scope === "semua" && (
                                <span className={cn("hidden text-xs md:block", r.isDrug ? "v2-accent-fg font-semibold" : "v2-faint-fg")}>
                                  {r.isDrug ? "Anak drug" : "Bukan anak drug"}
                                </span>
                              )}
                              {/* phones: seller (and buyer type) sit under the name instead of a third row */}
                              <span className="v2-muted-fg block truncate text-xs md:hidden">
                                {scope === "semua" && <>{r.isDrug ? "Anak drug" : "Bukan anak drug"} · </>}oleh {r.sellerName}
                              </span>
                            </span>
                          </div>
                          <div className="i flex flex-wrap items-center gap-2">
                            <span className="v2-act is-craft">{r.itemName}</span>
                            <span className="v2-chipline">
                              ×<b>{r.quantity}</b>
                            </span>
                          </div>
                          <div className="s v2-muted-fg hidden min-w-0 truncate text-xs md:block">
                            oleh <span className="font-semibold text-[var(--v2-text)]">{r.sellerName}</span>
                          </div>
                          <div className="t v2-muted-fg v2-mono text-xs">{timeOf(r.createdAt)}</div>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}

                {filteredRows.length === 0 && (
                  <EmptyState icon={<Shirt className="h-7 w-7" />}>
                    {q
                      ? `Tidak ada yang cocok dengan "${query.trim()}".`
                      : scope === "drug"
                        ? "Belum ada anak drug yang dapat vest di minggu ini."
                        : "Belum ada vest yang terjual di minggu ini."}
                  </EmptyState>
                )}

                {filteredRows.length > visible && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
                    <span className="v2-muted-fg text-xs">
                      Menampilkan <b className="v2-mono">{shown.length}</b> dari <b className="v2-mono">{filteredRows.length}</b>
                    </span>
                    <Button variant="outline" size="sm" onClick={() => setVisible((v) => v + PAGE)}>
                      Tampilkan {Math.min(PAGE, filteredRows.length - visible)} lagi
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {drugTotal === 0 ? (
                  <EmptyState icon={<UserX className="h-7 w-7" />}>Belum ada anak drug yang ditandai. Tandai di Admin → Anak Drug.</EmptyState>
                ) : pending.length === 0 ? (
                  <Alert tone="ok" title={isCurrent ? "Semua anak drug sudah dapat vest minggu ini" : "Semua anak drug dapat vest di minggu ini"} />
                ) : (
                  <>
                    <p className="v2-muted-fg text-xs">
                      {isCurrent ? "Anak drug yang belum dapat Vest Biru gratis minggu ini" : "Anak drug yang tidak dapat Vest Biru gratis di minggu ini"} — berdasarkan daftar anak drug saat ini.
                    </p>
                    {filteredPending.length === 0 ? (
                      <EmptyState>{`Tidak ada nama yang cocok dengan "${query.trim()}".`}</EmptyState>
                    ) : (
                      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                        {filteredPending.map((n, i) => (
                          <li key={normalizeName(n)} className="v2-pend" style={{ animationDelay: `${Math.min(i, 12) * 20}ms` }}>
                            <Avatar name={n} size={32} />
                            <span className="truncate text-sm font-semibold">{n}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </div>
            )}
          </Card>

          <aside className="space-y-5">
            <Inset title="Per penjual" hint={`Siapa yang memproses vest — ${scope === "drug" ? "anak drug" : "semua pembeli"}.`}>
              {sellers.length === 0 ? (
                <p className="v2-muted-fg py-3 text-center text-sm">Belum ada data.</p>
              ) : (
                <ul className="v2-scroll max-h-80 space-y-3 overflow-y-auto pr-1">
                  {sellers.map((s) => (
                    <li key={s.name} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex min-w-0 items-center gap-2">
                          <Avatar name={s.name} size={24} />
                          <span className="truncate text-sm font-semibold">{s.name}</span>
                        </span>
                        <span className="v2-mono shrink-0 text-sm font-bold">{s.count}</span>
                      </div>
                      <div className="v2-meter" aria-hidden="true">
                        <i style={{ width: `${Math.max(6, (s.count / maxSeller) * 100)}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Inset>
            <p className="v2-faint-fg flex items-start gap-2 px-1 text-xs">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Setiap pembeli hanya bisa dapat 1 vest gratis per minggu (Senin–Minggu, WIB).
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
