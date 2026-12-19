"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { ArrowDownToLine, ArrowUpFromLine, Hammer, History, Search, Users, X } from "lucide-react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Input } from "./ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "./ui/select";
import { Sheet, SheetContent } from "./ui/sheet";
import { Avatar, FilterTile, StatTile } from "./kit/section";
import { EmptyState } from "./kit/states";
import { ExportCsvButton, type ExportOption } from "./kit/export-csv";
import { cn } from "../lib/utils";
import { stampCell, todayStamp, type Cell } from "../lib/csv";
import { groupByDay, dayKeyOf, timeOf } from "../lib/day-group";
import { groupsOf, totalOf, unitsOf, type GroupItem, type PersonGroup } from "../lib/activity-groups";

type ActivityEntry = {
  _id: string;
  actorName: string;
  action: "deposit" | "withdraw" | "craft";
  version: "v1" | "v2";
  message: string;
  items?: { name: string; quantity: number; before?: number; after?: number }[];
  /** Loker 8 Withdraw: the same items kept per person (newer rows only) */
  groups?: { label: string; items?: GroupItem[] }[];
  keterangan?: string;
  photoUrl?: string;
  createdAt: string;
};
type Filter = "all" | ActivityEntry["action"];

const PAGE = 20;
const ALL_ACTORS = "__all__";
const ACTION_LABEL: Record<ActivityEntry["action"], string> = { deposit: "Deposit", withdraw: "Withdraw", craft: "Craft" };
const ACTION_TONE: Record<ActivityEntry["action"], string> = { craft: "is-craft", deposit: "is-in", withdraw: "is-out" };

function ActionTag({ action }: { action: ActivityEntry["action"] }) {
  return <span className={`v2-act ${ACTION_TONE[action]}`}>{ACTION_LABEL[action]}</span>;
}

const rupiah = (n: number) => `$${n.toLocaleString("id-ID")}`;

/** Row summary. A withdraw split across people shows one chip per person
 *  ("Cecep ×5 · Mello ×2") instead of a merged item list — the items per
 *  person are in the detail panel. */
function Chips({ entry, people }: { entry: ActivityEntry; people: PersonGroup[] }) {
  if (people.length > 0) {
    const shown = people.slice(0, 3);
    const rest = people.length - shown.length;
    return (
      <span className="flex min-w-0 flex-wrap items-center gap-1.5">
        {shown.map((g, i) => {
          const units = unitsOf(g);
          return (
            <span key={`${g.label}-${i}`} className="v2-chipline">
              <span className="max-w-[110px] truncate">{g.person}</span>
              {units > 0 && <b>×{units}</b>}
            </span>
          );
        })}
        {rest > 0 && <span className="v2-chipline">+{rest}</span>}
      </span>
    );
  }
  const items = entry.items ?? [];
  if (items.length === 0) {
    const k = entry.keterangan?.trim();
    return <span className="v2-muted-fg block min-w-0 truncate text-sm">{k || "—"}</span>;
  }
  const shown = items.slice(0, 2);
  const rest = items.length - shown.length;
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-1.5">
      {shown.map((it, i) => (
        <span key={i} className="v2-chipline">
          <span className="max-w-[130px] truncate">{it.name}</span> <b>×{it.quantity}</b>
        </span>
      ))}
      {rest > 0 && <span className="v2-chipline">+{rest}</span>}
    </span>
  );
}

const KIND_LABEL: Record<PersonGroup["kind"], string> = { buyer: "Pembeli", pribadi: "Dipakai sendiri", custom: "Alasan lain" };

/** One person's slice of a withdraw: who it went to, what they got (with
 *  serial numbers and the stock before → after) and, for a sale, what it cost. */
function PersonCard({ group, actorName }: { group: PersonGroup; actorName: string }) {
  const units = unitsOf(group);
  const total = group.kind === "buyer" ? totalOf(group) : null;
  return (
    <section className="v2-pcard" aria-label={`Rincian untuk ${group.person}`}>
      <header className="v2-pcard-head">
        <Avatar name={group.kind === "pribadi" ? actorName : group.person} size={34} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold">{group.person}</span>
          <span className="v2-muted-fg block text-[11px] font-medium">{KIND_LABEL[group.kind]}</span>
        </span>
        <span className="shrink-0 text-right">
          {total != null ? <b className="v2-mono block text-sm">{rupiah(total)}</b> : units > 0 && <b className="v2-mono block text-sm">×{units}</b>}
          {total != null && <span className="v2-muted-fg v2-mono block text-[11px]">{units} unit</span>}
        </span>
      </header>
      {group.items.length === 0 ? (
        <p className="v2-pnote">Hanya barang pribadi (mis. Vest Biru), tidak masuk stok Loker 8 — rincian tidak tercatat.</p>
      ) : (
        <ul className="v2-pcard-list">
          {group.items.map((it, i) => (
            <li key={`${it.name}-${i}`} className="v2-pline">
              <span className="min-w-0">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-sm font-semibold">{it.name}</span>
                  {it.personal && <span className="v2-chipline !h-5 !text-[11px]">Pribadi</span>}
                </span>
                {it.serials && it.serials.length > 0 && (
                  <span className="mt-1 flex flex-wrap gap-1">
                    {it.serials.map((sn) => (
                      <span key={sn} className="v2-chipline v2-mono !h-5 !text-[11px]">
                        {sn}
                      </span>
                    ))}
                  </span>
                )}
                {it.before != null && it.after != null && (
                  <span className="v2-muted-fg v2-mono mt-0.5 block text-[11px]">
                    stok {it.before} → <b className="text-[var(--v2-text)]">{it.after}</b>
                  </span>
                )}
              </span>
              <span className="shrink-0 text-right">
                <b className="v2-mono text-sm">×{it.quantity}</b>
                {group.kind === "buyer" && it.price != null && !it.personal && (
                  <span className="v2-muted-fg v2-mono block text-[11px]">{rupiah(it.price * it.quantity)}</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function stamp(iso: string) {
  return `${new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", weekday: "long", day: "2-digit", month: "long", year: "numeric" }).format(new Date(iso))} · ${timeOf(iso)}`;
}

/** Riwayat — a day-by-day feed of every Deposit / Withdraw / Craft that was
 *  logged. The count tiles double as filters, there's one search box (person,
 *  item or note) and, when more than one person appears, a person filter.
 *  Tapping a row opens everything about it (items with before → after stock,
 *  note, proof photo, the original Discord message). */
export default function ActivityLogTable({
  entries,
  scopeLabel,
  perPerson = false,
}: {
  entries: ActivityEntry[];
  scopeLabel: string;
  /** Loker 8: split each Withdraw into one block per person (buyer). */
  perPerson?: boolean;
}) {
  const [selected, setSelected] = useState<ActivityEntry | null>(null);
  const [zoomedUrl, setZoomedUrl] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [actor, setActor] = useState("");
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(PAGE);

  useEffect(() => setVisible(PAGE), [filter, actor, query]);

  const actors = useMemo(() => Array.from(new Set(entries.map((e) => e.actorName))).sort((a, b) => a.localeCompare(b)), [entries]);
  const count = (a: ActivityEntry["action"]) => entries.filter((e) => e.action === a).length;
  const hasCraft = count("craft") > 0;

  // Per-person split of every withdraw, worked out once per entry.
  const peopleById = useMemo(() => {
    const map = new Map<string, PersonGroup[]>();
    if (perPerson) for (const e of entries) if (e.action === "withdraw") map.set(e._id, groupsOf(e));
    return map;
  }, [entries, perPerson]);
  const peopleOf = (e: ActivityEntry) => peopleById.get(e._id) ?? [];
  const selectedPeople = selected ? peopleOf(selected) : [];

  const q = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      entries
        .filter((e) => (filter === "all" || e.action === filter) && (!actor || e.actorName === actor))
        .filter((e) => {
          if (!q) return true;
          const people = peopleById.get(e._id) ?? [];
          const extra = people.flatMap((g) => g.items.flatMap((i) => [i.name, ...(i.serials ?? [])]));
          return `${e.actorName} ${e.keterangan ?? ""} ${(e.items ?? []).map((i) => i.name).join(" ")} ${extra.join(" ")}`.toLowerCase().includes(q);
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [entries, filter, actor, q, peopleById],
  );
  const shown = filtered.slice(0, visible);
  const groups = useMemo(() => groupByDay(shown, (e) => e.createdAt), [shown]);

  // ---- Ekspor CSV: one line per item; a Loker 8 withdraw is split per person --
  const exportOptions = useMemo<ExportOption[]>(
    () => [
      {
        id: "riwayat",
        label: "Riwayat sesuai filter",
        count: filtered.length,
        file: `riwayat-${perPerson ? "loker8" : "bahan"}-${todayStamp()}`,
        build: () => {
          const header: Cell[] = ["Waktu", "Jenis", "Oleh", "Untuk / keterangan", "Barang", "Jumlah", "Stok sebelum", "Stok sesudah", "Harga satuan", "Total", "Serial"];
          const out: Cell[][] = [header];
          for (const e of filtered) {
            const base: Cell[] = [stampCell(e.createdAt), ACTION_LABEL[e.action], e.actorName];
            const people = peopleById.get(e._id) ?? [];
            if (people.length > 0) {
              for (const g of people) {
                if (g.items.length === 0) out.push([...base, g.label, "", "", "", "", "", "", ""]);
                for (const it of g.items) {
                  out.push([
                    ...base,
                    g.label,
                    it.name,
                    it.quantity,
                    it.before,
                    it.after,
                    it.price,
                    it.price != null ? it.price * it.quantity : null,
                    (it.serials ?? []).join(", "),
                  ]);
                }
              }
            } else if (e.items && e.items.length > 0) {
              for (const it of e.items) out.push([...base, e.keterangan ?? "", it.name, it.quantity, it.before, it.after, "", "", ""]);
            } else {
              out.push([...base, e.keterangan ?? "", "", "", "", "", "", "", ""]);
            }
          }
          return out;
        },
      },
    ],
    [filtered, peopleById, perPerson],
  );
  const todayKey = dayKeyOf(new Date().toISOString());
  let rowIndex = 0;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <FilterTile label="Semua aktivitas" icon={History} tone="ocean" value={entries.length} sub={entries.length >= 100 ? "100 terbaru" : "Tercatat"} active={filter === "all"} onClick={() => setFilter("all")} />
        <FilterTile label="Deposit" icon={ArrowDownToLine} tone="mint" value={count("deposit")} sub="Barang masuk" active={filter === "deposit"} onClick={() => setFilter(filter === "deposit" ? "all" : "deposit")} />
        <FilterTile label="Withdraw" icon={ArrowUpFromLine} tone="coral" value={count("withdraw")} sub="Barang keluar" active={filter === "withdraw"} onClick={() => setFilter(filter === "withdraw" ? "all" : "withdraw")} />
        {hasCraft ? (
          <FilterTile label="Craft" icon={Hammer} tone="sky" value={count("craft")} sub="Dibuat" active={filter === "craft"} onClick={() => setFilter(filter === "craft" ? "all" : "craft")} />
        ) : (
          <StatTile label="Pelaku" icon={Users} tone="sky" value={actors.length} sub="Orang berbeda" />
        )}
      </div>

      <Card className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="v2-muted-fg pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" aria-hidden="true" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari pelaku, barang, atau keterangan…"
              className="h-10 pl-10 pr-9"
              aria-label="Cari riwayat"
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
          {actors.length > 1 && (
            <Select value={actor || ALL_ACTORS} onValueChange={(v) => setActor(v === ALL_ACTORS ? "" : v)}>
              <SelectTrigger className="h-10 min-h-0 w-full sm:w-52" aria-label="Filter pelaku">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_ACTORS}>Semua orang</SelectItem>
                {actors.map((a) => (
                  <SelectItem key={a} value={a}>
                    {a}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <ExportCsvButton options={exportOptions} className="h-10" />
        </div>

        <p className="v2-muted-fg text-xs">
          Riwayat — {scopeLabel} · <b className="v2-mono text-[var(--v2-text)]">{filtered.length}</b> aktivitas
        </p>

        <div>
          {groups.map((g) => (
            <section key={g.key} aria-label={g.label}>
              <div className="v2-vday">
                <span className="whitespace-nowrap">{g.key === todayKey ? `Hari ini · ${g.label}` : g.label}</span>
                <span className="v2-chipline order-last">
                  <b>{g.items.length}</b> aktivitas
                </span>
              </div>
              <div className="space-y-2">
                {g.items.map((e) => (
                  <button
                    key={e._id}
                    type="button"
                    className="v2-vrow v2-vrow-btn v2-ring"
                    style={{ animationDelay: `${Math.min(rowIndex++, 8) * 25}ms` }}
                    onClick={() => setSelected(e)}
                    aria-label={`${ACTION_LABEL[e.action]} oleh ${e.actorName}, ${timeOf(e.createdAt)} — lihat detail`}
                  >
                    <span className="b flex min-w-0 items-center gap-3">
                      <Avatar name={e.actorName} size={36} />
                      <span className="block truncate text-sm font-bold">{e.actorName}</span>
                    </span>
                    <span className="i flex min-w-0 flex-wrap items-center gap-2">
                      <ActionTag action={e.action} />
                      <span className="min-w-0 md:hidden">
                        <Chips entry={e} people={peopleOf(e)} />
                      </span>
                    </span>
                    <span className="s hidden min-w-0 overflow-hidden md:block">
                      <Chips entry={e} people={peopleOf(e)} />
                    </span>
                    <span className="t v2-muted-fg v2-mono text-xs">{timeOf(e.createdAt)}</span>
                  </button>
                ))}
              </div>
            </section>
          ))}

          {filtered.length === 0 && (
            <EmptyState icon={<History className="h-7 w-7" />}>
              {entries.length === 0 ? "Belum ada riwayat." : "Tidak ada aktivitas yang cocok dengan filter ini."}
            </EmptyState>
          )}

          {filtered.length > visible && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
              <span className="v2-muted-fg text-xs">
                Menampilkan <b className="v2-mono">{shown.length}</b> dari <b className="v2-mono">{filtered.length}</b>
              </span>
              <Button variant="outline" size="sm" onClick={() => setVisible((v) => v + PAGE)}>
                Tampilkan {Math.min(PAGE, filtered.length - visible)} lagi
              </Button>
            </div>
          )}
        </div>
      </Card>

      <Sheet open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <SheetContent side="right" className="p-0">
          {selected && (
            <div className="flex h-full flex-col">
              <div className="v2-border shrink-0 border-b p-5">
                <div className="flex items-center gap-3">
                  <Avatar name={selected.actorName} size={44} />
                  <div className="min-w-0 pr-6">
                    <h3 className="truncate text-lg font-bold">{selected.actorName}</h3>
                    <p className="v2-muted-fg text-xs">{stamp(selected.createdAt)}</p>
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <ActionTag action={selected.action} />
                  <span className="v2-chipline">{selected.version === "v2" ? "Stok terpusat" : "Stok manual"}</span>
                  {selectedPeople.length > 0 && (
                    <span className="v2-chipline">
                      <b>{selectedPeople.length}</b> orang
                    </span>
                  )}
                </div>
              </div>

              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
                {selectedPeople.length > 0 && (
                  <div>
                    <p className="v2-label mb-2">Per orang</p>
                    <div className="space-y-3">
                      {selectedPeople.map((g, i) => (
                        <PersonCard key={`${g.label}-${i}`} group={g} actorName={selected.actorName} />
                      ))}
                    </div>
                  </div>
                )}

                {selectedPeople.length === 0 && selected.keterangan && (
                  <div>
                    <p className="v2-label mb-1.5">Keterangan</p>
                    <p className="text-sm">{selected.keterangan}</p>
                  </div>
                )}

                {selectedPeople.length === 0 && selected.items && selected.items.length > 0 && (
                  <div>
                    <p className="v2-label mb-2">Rincian barang</p>
                    <ul className="space-y-1.5">
                      {selected.items.map((it, idx) => (
                        <li key={idx} className="v2-brow !bg-[var(--v2-well)]">
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold">{it.name}</span>
                            {it.before != null && it.after != null && (
                              <span className="v2-muted-fg v2-mono text-xs">
                                {it.before} → <b className="text-[var(--v2-text)]">{it.after}</b>
                              </span>
                            )}
                          </span>
                          <span className="v2-chipline shrink-0">
                            ×<b>{it.quantity}</b>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {selected.photoUrl && (
                  <div>
                    <p className="v2-label mb-2">Foto bukti</p>
                    <button type="button" onClick={() => setZoomedUrl(selected.photoUrl!)} className="v2-border v2-ring block w-full cursor-zoom-in overflow-hidden rounded-xl border">
                      <Image src={selected.photoUrl} alt="Foto bukti" width={400} height={400} unoptimized className="w-full object-contain" style={{ maxHeight: 320 }} />
                    </button>
                  </div>
                )}

                <details className="v2-border rounded-xl border p-3">
                  <summary className="v2-muted-fg cursor-pointer text-xs font-medium hover:text-[var(--v2-text)]">Lihat pesan Discord asli</summary>
                  <pre className="v2-muted-fg mt-2 whitespace-pre-wrap font-mono text-xs">{selected.message}</pre>
                </details>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {zoomedUrl && (
        <div className={cn("fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-6")} onClick={() => setZoomedUrl(null)} role="dialog" aria-label="Foto bukti diperbesar">
          <button
            type="button"
            onClick={() => setZoomedUrl(null)}
            className="absolute right-4 top-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
            aria-label="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoomedUrl} alt="Foto bukti (diperbesar)" className="max-h-full max-w-full rounded-lg object-contain" onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </div>
  );
}
