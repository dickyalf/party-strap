"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownUp, Check, Copy, Crosshair, Plus, Search, Trash2, User, X } from "lucide-react";
import {
  addWeaponRegistryEntry,
  deleteWeaponRegistryEntry,
  fetchWeaponRegistry,
  searchWeaponRegistryAction,
} from "@/app/actions/weapon-registry";
import { uniqueNames } from "@/lib/member-names";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "./ui/select";
import { Thumb } from "./kit/thumb";
import { Avatar } from "./kit/section";
import { EmptyState, FieldLabel, InlineError } from "./kit/states";
import { ExportCsvButton, type ExportOption } from "./kit/export-csv";
import WeaponFilterStrip from "./weapon-filter-strip";
import { cn } from "../lib/utils";
import { slug, stampCell, todayStamp, type Cell } from "../lib/csv";

type WeaponItem = { _id: string; name: string; imageUrl?: string };
type RegistryEntry = {
  _id: string;
  itemName: string;
  serialNumber: string;
  ownerName: string;
  source: "withdraw" | "manual";
  createdAt: string;
};
type Registrar = { discordId: string; name: string };
type SortKey = "new" | "old" | "weapon" | "owner" | "sn";

const PAGE = 12;
const OWNER_NAMES_LIST_ID = "weapon-registry-owner-names";
const ALL_REGISTRARS = "__all__";
const SORTS: { id: SortKey; label: string }[] = [
  { id: "new", label: "Terbaru" },
  { id: "old", label: "Terlama" },
  { id: "weapon", label: "Senjata A–Z" },
  { id: "owner", label: "Pemilik A–Z" },
  { id: "sn", label: "Serial A–Z" },
];

function formatDate(iso: string) {
  return new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short", year: "numeric" }).format(new Date(iso));
}

/** Wraps the part of `text` that matches the active search in a highlight. */
function Hl({ text, q }: { text: string; q: string }) {
  const query = q.trim();
  const i = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="v2-mark">{text.slice(i, i + query.length)}</mark>
      {text.slice(i + query.length)}
    </>
  );
}

/** Serial number as a chip — one click copies it. */
function SerialChip({ sn, q }: { sn: string; q: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(sn);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked — nothing to do */
    }
  }
  return (
    <button type="button" onClick={copy} className="v2-sn v2-mono v2-ring" aria-label={`Salin serial number ${sn}`} title="Klik untuk menyalin">
      <span className="truncate">
        <Hl text={sn} q={q} />
      </span>
      {copied ? <Check className="!opacity-100 text-[var(--v2-up)]" aria-hidden="true" /> : <Copy aria-hidden="true" />}
    </button>
  );
}

/** v2-native replacement for the v1 `WeaponRegistry` component — same
 *  search / manual-add / registrar-switch / delete behavior against the same
 *  server actions, presented as: weapon cards (filter) → search + sort →
 *  ledger rows, loaded 12 at a time so the page stays short however many
 *  entries exist. */
export default function WeaponRegistryTable({
  weapons,
  initialEntries,
  memberNames,
  isAdmin,
  registrars,
  initialQuery = "",
}: {
  weapons: WeaponItem[];
  initialEntries: RegistryEntry[];
  memberNames: string[];
  isAdmin: boolean;
  registrars: Registrar[];
  /** from `?q=` — e.g. the Ctrl+K palette jumping to one serial number */
  initialQuery?: string;
}) {
  const router = useRouter();

  // Manual add dialog
  const [showForm, setShowForm] = useState(false);
  const [itemId, setItemId] = useState(weapons[0]?._id ?? "");
  const [serialNumber, setSerialNumber] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [justAdded, setJustAdded] = useState("");
  const snRef = useRef<HTMLInputElement>(null);

  // Delete (two-step)
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");

  // Search (unrestricted, separate from the list below)
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  useEffect(() => {
    if (initialQuery) setSearchQuery(initialQuery);
  }, [initialQuery]);
  const [searchResults, setSearchResults] = useState<RegistryEntry[] | null>(null);
  const [isSearching, startSearchTransition] = useTransition();
  const [searchError, setSearchError] = useState("");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Personal/admin list
  const [entries, setEntries] = useState(initialEntries);
  const [selectedRegistrarId, setSelectedRegistrarId] = useState("");
  const [isListPending, startListTransition] = useTransition();

  // View state
  const [selectedWeaponId, setSelectedWeaponId] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>("new");
  const [visible, setVisible] = useState(PAGE);

  // A router.refresh() after an add brings new server data — adopt it, unless
  // the admin is looking at one registrar's list fetched separately.
  useEffect(() => {
    if (!selectedRegistrarId) setEntries(initialEntries);
  }, [initialEntries, selectedRegistrarId]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const q = searchQuery.trim();
    setSearchError("");
    if (!q) {
      setSearchResults(null);
      return;
    }
    debounceRef.current = setTimeout(() => {
      startSearchTransition(async () => {
        try {
          const results = await searchWeaponRegistryAction(q);
          setSearchResults(results);
        } catch (err: any) {
          // Don't let a failed lookup take the whole page down — keep the
          // list that's already showing and say what happened.
          setSearchError(err?.message || "Pencarian gagal. Coba lagi.");
        }
      });
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [searchQuery]);

  // The weapon filter is scoped to whichever view is showing — reset it when
  // that scope changes so a stale filter never silently hides a swapped-in list.
  useEffect(() => {
    setSelectedWeaponId(null);
  }, [searchResults, selectedRegistrarId]);

  useEffect(() => {
    setVisible(PAGE);
  }, [searchResults, selectedRegistrarId, selectedWeaponId, sort]);

  function handleRegistrarChange(registrarId: string) {
    setSelectedRegistrarId(registrarId);
    startListTransition(async () => {
      const result = await fetchWeaponRegistry(registrarId || undefined);
      setEntries(result);
    });
  }

  const listScopeLabel = !isAdmin
    ? "Saya"
    : selectedRegistrarId
      ? (registrars.find((r) => r.discordId === selectedRegistrarId)?.name ?? "Seseorang")
      : "Semua registrar";

  function submitAdd(keepOpen: boolean) {
    if (!itemId || !serialNumber.trim() || !ownerName.trim()) return;
    setError("");
    startTransition(async () => {
      try {
        const weaponName = weapons.find((w) => w._id === itemId)?.name ?? "Senjata";
        await addWeaponRegistryEntry({ itemId, serialNumber: serialNumber.trim(), ownerName: ownerName.trim() });
        setJustAdded(`${weaponName} · ${serialNumber.trim()}`);
        setSerialNumber("");
        if (keepOpen) {
          // Backfilling from a spreadsheet: same weapon + owner are usually
          // repeated, so keep them and jump back to the serial field.
          snRef.current?.focus();
        } else {
          setOwnerName("");
          setShowForm(false);
        }
        router.refresh();
      } catch (err: any) {
        setError(err?.message || "Gagal menyimpan.");
      }
    });
  }

  function handleDelete(id: string) {
    setDeletingId(id);
    setDeleteError("");
    startTransition(async () => {
      try {
        await deleteWeaponRegistryEntry(id);
        setEntries((es) => es.filter((e) => e._id !== id));
        setSearchResults((res) => (res ? res.filter((e) => e._id !== id) : res));
        setConfirmId(null);
      } catch (err: any) {
        setDeleteError(err?.message || "Gagal menghapus.");
      } finally {
        setDeletingId(null);
      }
    });
  }

  const visibleEntries = searchResults ?? entries;
  const selectedWeaponName = selectedWeaponId ? weapons.find((w) => w._id === selectedWeaponId)?.name : undefined;
  const filtered = selectedWeaponName ? visibleEntries.filter((e) => e.itemName === selectedWeaponName) : visibleEntries;
  const weaponByName = useMemo(() => new Map(weapons.map((w) => [w.name, w])), [weapons]);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of visibleEntries) m.set(e.itemName, (m.get(e.itemName) ?? 0) + 1);
    return m;
  }, [visibleEntries]);

  const sorted = useMemo(() => {
    const list = [...filtered];
    const t = (e: RegistryEntry) => new Date(e.createdAt).getTime();
    switch (sort) {
      case "old":
        return list.sort((a, b) => t(a) - t(b));
      case "weapon":
        return list.sort((a, b) => a.itemName.localeCompare(b.itemName) || a.serialNumber.localeCompare(b.serialNumber));
      case "owner":
        return list.sort((a, b) => a.ownerName.localeCompare(b.ownerName) || t(b) - t(a));
      case "sn":
        return list.sort((a, b) => a.serialNumber.localeCompare(b.serialNumber, undefined, { numeric: true }));
      default:
        return list.sort((a, b) => t(b) - t(a));
    }
  }, [filtered, sort]);

  const shown = sorted.slice(0, visible);
  const query = searchResults !== null ? searchQuery : "";

  // ---- Ekspor CSV: the whole list as it is filtered/sorted, not just this page ----
  const exportOptions = useMemo<ExportOption[]>(() => {
    const parts = ["registry-senjata"];
    if (searchResults !== null && searchQuery.trim()) parts.push(`cari-${slug(searchQuery) || "hasil"}`);
    if (selectedWeaponName) parts.push(slug(selectedWeaponName));
    parts.push(todayStamp());
    return [
      {
        id: "registry",
        label: "Registry sesuai tampilan",
        count: sorted.length,
        file: parts.join("-"),
        build: () => {
          const header: Cell[] = ["Senjata", "Serial number", "Pemilik", "Sumber", "Terdaftar"];
          return [header, ...sorted.map((e): Cell[] => [e.itemName, e.serialNumber, e.ownerName, e.source === "withdraw" ? "Withdraw" : "Manual", stampCell(e.createdAt)])];
        },
      },
    ];
  }, [sorted, searchResults, searchQuery, selectedWeaponName]);
  const selectedWeapon = weapons.find((w) => w._id === itemId);

  return (
    <div className="space-y-4">
      {/* search + add */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="v2-muted-fg pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2" aria-hidden="true" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari serial, pemilik, senjata…"
            className="!h-12 pl-11 pr-11 text-[15px]"
            aria-label="Cari di semua data registry"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Hapus pencarian"
              className="v2-ring v2-muted-fg absolute right-3 top-1/2 grid h-7 w-7 -translate-y-1/2 cursor-pointer place-items-center rounded-full transition-colors hover:bg-[var(--v2-well)] hover:text-[var(--v2-text)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <Button
          type="button"
          className="h-12 sm:px-5"
          onClick={() => {
            setError("");
            setJustAdded("");
            setShowForm(true);
          }}
        >
          <Plus /> Tambah manual
        </Button>
      </div>

      <WeaponFilterStrip weapons={weapons} counts={counts} total={visibleEntries.length} selectedId={selectedWeaponId} onSelect={setSelectedWeaponId} />

      {/* list header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          {searchResults !== null ? (
            <p className="text-sm font-semibold">
              Hasil untuk &ldquo;{searchQuery.trim()}&rdquo;{" "}
              <span className="v2-chipline ml-1">
                <b>{sorted.length}</b> {isSearching ? "· mencari…" : "hasil"}
              </span>
              <span className="v2-muted-fg ml-2 text-xs font-normal">mencakup SEMUA data, bukan cuma punya kamu</span>
            </p>
          ) : (
            <p className="text-sm font-semibold">
              Registry — {listScopeLabel}{" "}
              <span className="v2-chipline ml-1">
                <b>{sorted.length}</b> unit
              </span>
              {!isAdmin && <span className="v2-muted-fg ml-2 text-xs font-normal">pencarian mencakup semua data</span>}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && searchResults === null && (
            <Select value={selectedRegistrarId || ALL_REGISTRARS} onValueChange={(v) => handleRegistrarChange(v === ALL_REGISTRARS ? "" : v)}>
              <SelectTrigger className="h-9 min-h-0 w-full sm:w-52" aria-label="Filter registrar">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_REGISTRARS}>Semua registrar</SelectItem>
                {registrars.map((r) => (
                  <SelectItem key={r.discordId} value={r.discordId}>
                    {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
            <SelectTrigger className="h-9 min-h-0 w-full gap-2 sm:w-44" aria-label="Urutkan">
              <ArrowDownUp className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORTS.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <ExportCsvButton options={exportOptions} />
        </div>
      </div>

      <InlineError>{searchError || deleteError}</InlineError>

      {/* ledger */}
      <div className={cn("space-y-2 transition-opacity", isListPending && "opacity-60")}>
        {shown.length > 0 && (
          <div className="v2-regrow-head v2-label" aria-hidden="true">
            <span style={{ gridArea: "weapon" }}>Senjata</span>
            <span style={{ gridArea: "sn" }}>Serial number</span>
            <span style={{ gridArea: "owner" }}>Pemilik</span>
            <span style={{ gridArea: "meta" }}>Sumber · tanggal</span>
          </div>
        )}

        {shown.map((e, i) =>
          confirmId === e._id ? (
            <div key={e._id} className="v2-regrow-confirm" role="alertdialog" aria-label="Konfirmasi hapus">
              <p className="min-w-0 flex-1 text-sm">
                Hapus <b>{e.itemName}</b> · <span className="v2-mono">{e.serialNumber}</span> milik <b>{e.ownerName}</b>? Tidak bisa dibatalkan.
              </p>
              <div className="flex gap-2">
                <Button size="sm" variant="destructive" loading={deletingId === e._id} onClick={() => handleDelete(e._id)}>
                  <Trash2 /> Ya, hapus
                </Button>
                <Button size="sm" variant="outline" onClick={() => setConfirmId(null)} disabled={deletingId === e._id}>
                  Batal
                </Button>
              </div>
            </div>
          ) : (
            <div key={e._id} className="v2-regrow" style={{ animationDelay: `${Math.min(i, 8) * 25}ms` }}>
              <div className="w flex min-w-0 items-center gap-3">
                <Thumb imageUrl={weaponByName.get(e.itemName)?.imageUrl} alt="" size={40} />
                <span className="min-w-0 truncate text-sm font-bold">
                  <Hl text={e.itemName} q={query} />
                </span>
              </div>
              <div className="s min-w-0">
                <SerialChip sn={e.serialNumber} q={query} />
              </div>
              <div className="o flex min-w-0 items-center gap-2">
                <Avatar name={e.ownerName} size={26} />
                <span className="truncate text-sm font-semibold">
                  <Hl text={e.ownerName} q={query} />
                </span>
              </div>
              <div className="m flex flex-wrap items-center gap-x-2.5 gap-y-1 md:justify-between">
                <span className={cn("v2-tag !h-6 !px-2.5 !text-xs", e.source === "withdraw" && "is-primary")}>{e.source === "manual" ? "Manual" : "Withdraw"}</span>
                <span className="v2-muted-fg text-xs">{formatDate(e.createdAt)}</span>
              </div>
              <div className="a">
                <button
                  type="button"
                  onClick={() => {
                    setDeleteError("");
                    setConfirmId(e._id);
                  }}
                  className="v2-ring v2-muted-fg grid h-9 w-9 cursor-pointer place-items-center rounded-full transition-all duration-200 hover:bg-[var(--v2-down-soft)] hover:text-[var(--v2-down)] active:scale-90"
                  aria-label={`Hapus ${e.serialNumber}`}
                  title="Hapus"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ),
        )}

        {shown.length === 0 && (
          <EmptyState icon={<Crosshair className="h-7 w-7" />}>
            {searchResults !== null ? (
              <>Tidak ada hasil untuk &ldquo;{searchQuery.trim()}&rdquo;.</>
            ) : selectedWeaponName ? (
              <>Belum ada {selectedWeaponName} terdaftar di tampilan ini.</>
            ) : (
              <>
                Belum ada senjata terdaftar. Senjata otomatis masuk saat dijual lewat Withdraw → Dibeli, atau tambah manual.
              </>
            )}
          </EmptyState>
        )}

        {sorted.length > visible && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="v2-muted-fg text-xs">
              Menampilkan <b className="v2-mono">{shown.length}</b> dari <b className="v2-mono">{sorted.length}</b>
            </span>
            <Button variant="outline" size="sm" onClick={() => setVisible((v) => v + PAGE)}>
              Tampilkan {Math.min(PAGE, sorted.length - visible)} lagi
            </Button>
          </div>
        )}
      </div>

      {/* manual add */}
      <Dialog
        open={showForm}
        onOpenChange={(o) => {
          setShowForm(o);
          if (!o) setError("");
        }}
      >
        <DialogContent>
          <DialogTitle>Tambah senjata manual</DialogTitle>
          <DialogDescription className="v2-muted-fg -mt-2 mb-4 text-sm">
            Backfill data lama dari Excel — pilih senjata, isi serial number & nama pemiliknya.
          </DialogDescription>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              submitAdd(false);
            }}
          >
            <div>
              <FieldLabel>Senjata</FieldLabel>
              <div className="flex items-center gap-3">
                <Thumb imageUrl={selectedWeapon?.imageUrl} alt="" size={44} />
                <Select value={itemId} onValueChange={setItemId}>
                  <SelectTrigger aria-label="Senjata">
                    <SelectValue placeholder="Pilih senjata" />
                  </SelectTrigger>
                  <SelectContent>
                    {weapons.map((w) => (
                      <SelectItem key={w._id} value={w._id}>
                        {w.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <FieldLabel>Serial number</FieldLabel>
              <Input ref={snRef} value={serialNumber} onChange={(e) => setSerialNumber(e.target.value)} placeholder="mis. ABC123" className="v2-mono" autoFocus />
            </div>
            <div>
              <FieldLabel>Pemilik</FieldLabel>
              <div className="relative">
                <User className="v2-muted-fg pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" aria-hidden="true" />
                <Input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Nama pemilik" list={OWNER_NAMES_LIST_ID} className="pl-10" />
                <datalist id={OWNER_NAMES_LIST_ID}>
                  {uniqueNames(memberNames).map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </div>
            </div>

            {justAdded && (
              <p className="v2-pop-in flex items-center gap-1.5 text-sm font-semibold text-[var(--v2-up)]">
                <Check className="h-4 w-4" /> Tersimpan: {justAdded}
              </p>
            )}
            <InlineError>{error}</InlineError>

            <div className="flex flex-wrap gap-2 pt-1">
              <Button type="submit" loading={isPending} disabled={!itemId || !serialNumber.trim() || !ownerName.trim()}>
                Simpan
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={isPending || !itemId || !serialNumber.trim() || !ownerName.trim()}
                onClick={() => submitAdd(true)}
              >
                Simpan & tambah lagi
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
