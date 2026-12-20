"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { ArrowRight, Package, Plus, Search, Send, Trash2 } from "lucide-react";
import { recordV2WithdrawResult } from "@/app/actions/loker8-v2";
import { friendlyError, unwrap } from "@/lib/action-result";
import { recordWithdrawAndNotify } from "@/app/actions/crafting";
import { Card } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Thumb } from "../kit/thumb";
import { PickerGrid, PickerTile } from "../kit/picker";
import { QtyStepper } from "../kit/stepper";
import { SerialInputs } from "../kit/serials";
import { EmptyState, FieldLabel, InlineError } from "../kit/states";
import { Receipt } from "../kit/receipt";
import { PhotoField } from "../kit/photo-field";
import { useItemUsage } from "../kit/use-memory";
import { isAlreadySentError, useSubmissionId } from "../kit/submission-id";
import { StockInput, StockModeSelect, manualRemaining, type StockMode } from "../kit/manual-stock";
import { cn } from "../../lib/utils";

type ItemView = {
  _id: string;
  name: string;
  imageUrl?: string;
  isWeapon?: boolean;
  isPersonal?: boolean;
  centralStock?: number;
};
type ReasonType = "pribadi" | "custom";
type GroupItem = { itemId: string; quantity: number; currentStock: number | ""; serials: string[] };
type Group = { id: number; reasonType: ReasonType; reasonCustom: string; items: GroupItem[] };

function resizeSerials(serials: string[], length: number) {
  if (serials.length === length) return serials;
  if (serials.length > length) return serials.slice(0, length);
  return [...serials, ...Array(length - serials.length).fill("")];
}

function newGroup(id: number): Group {
  return { id, reasonType: "pribadi", reasonCustom: "", items: [] };
}

/** Tarik Pribadi/Custom (stok terpusat). Items are picked into the ACTIVE
 *  group; each group carries its own reason, so one submit can record several
 *  different reasons at once. Stock-after accounts for what earlier groups in
 *  the same submit already take, so a double-withdraw shows as minus. */
export default function WithdrawGroupsFlow({
  items,
  manual,
}: {
  items: ItemView[];
  /** v1 "stok manual": members type their own Loker 8 stock per item, and
   *  personal items (vests) draw down their own `personalStock` instead. */
  manual?: { personalStock: Record<string, number> };
}) {
  const [query, setQuery] = useState("");
  const nextGroupId = useRef(1);
  const [groups, setGroups] = useState<Group[]>(() => [newGroup(0)]);
  const [activeGroupId, setActiveGroupId] = useState(0);
  const [stockMode, setStockMode] = useState<StockMode>("sesudah");
  const [photoUrl, setPhotoUrl] = useState("");
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const [error, setError] = useState("");
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [sentButNoMessage, setSentButNoMessage] = useState(false);
  const [lastSent, setLastSent] = useState<Group[] | null>(null);
  const sid = useSubmissionId();
  const usage = useItemUsage(manual ? "l8-withdraw-manual" : "l8-withdraw");

  const itemById = useMemo(() => new Map(items.map((item) => [item._id, item])), [items]);
  const cartIds = useMemo(() => new Set(groups.flatMap((g) => g.items.map((i) => i.itemId))), [groups]);

  const ordered = useMemo(() => usage.sortByUsage(items), [usage, items]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ordered;
    return ordered.filter((item) => item.name.toLowerCase().includes(q));
  }, [ordered, query]);

  const consumedBeforeGroup = useMemo(() => {
    const map = new Map<number, Map<string, number>>();
    const running = new Map<string, number>();
    for (const group of groups) {
      map.set(group.id, new Map(running));
      for (const i of group.items) {
        running.set(i.itemId, (running.get(i.itemId) ?? 0) + i.quantity);
      }
    }
    return map;
  }, [groups]);

  function addGroup() {
    const id = nextGroupId.current++;
    setGroups((g) => [...g, newGroup(id)]);
    setActiveGroupId(id);
  }

  /** Back to one empty group — and make THAT group the active one. Without
   *  re-activating, `activeGroupId` kept pointing at the old (deleted) group
   *  so clicking items did nothing until a page refresh. */
  function resetGroups() {
    const id = nextGroupId.current++;
    setGroups([newGroup(id)]);
    setActiveGroupId(id);
  }

  function removeGroup(id: number) {
    const next = groups.filter((group) => group.id !== id);
    if (next.length === 0) {
      resetGroups();
      return;
    }
    setGroups(next);
    if (id === activeGroupId) setActiveGroupId(next[next.length - 1].id);
  }

  function patchGroup(id: number, patch: Partial<Group>) {
    setGroups((g) => g.map((group) => (group.id === id ? { ...group, ...patch } : group)));
  }

  function addItemToActiveGroup(item: ItemView) {
    setError("");
    setGroups((g) =>
      g.map((group) =>
        group.id === activeGroupId && !group.items.some((i) => i.itemId === item._id)
          ? { ...group, items: [...group.items, { itemId: item._id, quantity: 1, currentStock: "", serials: item.isWeapon ? [""] : [] }] }
          : group,
      ),
    );
  }

  function updateQuantity(groupId: number, itemId: string, quantity: number) {
    const item = itemById.get(itemId);
    setGroups((g) =>
      g.map((group) =>
        group.id === groupId
          ? {
              ...group,
              items: group.items.map((i) =>
                i.itemId === itemId ? { ...i, quantity, serials: item?.isWeapon ? resizeSerials(i.serials, quantity) : i.serials } : i,
              ),
            }
          : group,
      ),
    );
  }

  function updateSerial(groupId: number, itemId: string, index: number, value: string) {
    setGroups((g) =>
      g.map((group) =>
        group.id === groupId
          ? {
              ...group,
              items: group.items.map((i) =>
                i.itemId === itemId ? { ...i, serials: i.serials.map((s, idx) => (idx === index ? value : s)) } : i,
              ),
            }
          : group,
      ),
    );
  }

  function setItemStock(groupId: number, itemId: string, currentStock: number | "") {
    setGroups((g) =>
      g.map((group) =>
        group.id === groupId
          ? { ...group, items: group.items.map((i) => (i.itemId === itemId ? { ...i, currentStock } : i)) }
          : group,
      ),
    );
  }

  function removeItem(groupId: number, itemId: string) {
    setGroups((g) =>
      g.map((group) => (group.id === groupId ? { ...group, items: group.items.filter((i) => i.itemId !== itemId) } : group)),
    );
  }

  const canSubmit =
    groups.length > 0 &&
    groups.every(
      (g) =>
        g.items.length > 0 &&
        (g.reasonType !== "custom" || g.reasonCustom.trim()) &&
        g.items.every((i) => {
          const item = itemById.get(i.itemId);
          if (!item?.isWeapon) return true;
          return i.serials.length === i.quantity && i.serials.every((s) => s.trim());
        }),
    );

  const hint = !canSubmit
    ? groups.some((g) => g.items.length === 0)
      ? "Tiap grup harus punya minimal satu barang"
      : groups.some((g) => g.reasonType === "custom" && !g.reasonCustom.trim())
        ? "Isi alasan custom dulu"
        : "Isi semua serial number senjata"
    : "";

  /** Refill the form with the groups that were just sent (hand-typed stock
   *  and weapon serials are cleared — they're different by now). */
  function repeatLast() {
    if (!lastSent) return;
    setError("");
    const rebuilt = lastSent
      .map((g) => ({
        ...g,
        id: nextGroupId.current++,
        items: g.items
          .filter((i) => itemById.has(i.itemId))
          .map((i) => ({ ...i, currentStock: "" as const, serials: itemById.get(i.itemId)?.isWeapon ? resizeSerials([], i.quantity) : [] })),
      }))
      .filter((g) => g.items.length > 0);
    if (rebuilt.length === 0) return;
    setGroups(rebuilt);
    setActiveGroupId(rebuilt[rebuilt.length - 1].id);
  }

  function handleSubmit() {
    if (!canSubmit) return;
    setError("");
    setSentMessage(null);
    setSentButNoMessage(false);
    startTransition(async () => {
      try {
        const payloadGroups = groups.map((g) => ({
          reason: g.reasonType === "pribadi" ? { type: "pribadi" as const } : { type: "custom" as const, text: g.reasonCustom.trim() },
          items: g.items.map((i) => ({
            itemId: i.itemId,
            quantity: i.quantity || 1,
            serials: i.serials.map((s) => s.trim()).filter(Boolean),
          })),
        }));
        const result = manual
          ? await recordWithdrawAndNotify({
              mode: stockMode,
              photoUrl: photoUrl || undefined,
              groups: groups.map((g, gi) => ({
                ...payloadGroups[gi],
                items: g.items.map((i, ii) => ({ ...payloadGroups[gi].items[ii], currentStock: i.currentStock === "" ? 0 : i.currentStock })),
              })),
            })
          : unwrap(await recordV2WithdrawResult({ photoUrl: photoUrl || undefined, groups: payloadGroups, submissionId: sid.get() }));
        if (result.message) {
          setSentMessage(result.message);
        } else {
          setSentButNoMessage(true);
        }
        sid.renew();
        usage.record(groups.flatMap((g) => g.items.map((i) => i.itemId)));
        setLastSent(groups);
        resetGroups();
        setPhotoUrl("");
        router.refresh(); // fresh stock numbers for the other tabs
      } catch (err: any) {
        if (isAlreadySentError(err)) sid.renew();
        setError(friendlyError(err, "Gagal mencatat & mengirim webhook. Cek isian lalu coba lagi — kalau tetap gagal, kabari admin."));
      }
    });
  }

  if (items.length === 0) {
    return <EmptyState icon={<Package className="h-6 w-6" />}>Belum ada resep crafting yang ditambahkan.</EmptyState>;
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      <Card className="v2-sticky p-4 lg:col-span-2">
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 v2-faint-fg" />
          <Input className="pl-10" placeholder="Cari barang..." value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <p className="v2-muted-fg mb-3 text-xs">Klik barang untuk menambah ke grup yang lagi aktif (yang ada garis birunya).</p>
        <div className="v2-scroll v2-pickscroll">
          <PickerGrid>
            {filtered.map((item) => (
              <PickerTile
                key={item._id}
                selected={cartIds.has(item._id)}
                onClick={() => addItemToActiveGroup(item)}
                imageUrl={item.imageUrl}
                name={item.name}
                meta={manual ? (item.isPersonal ? "Pribadi" : undefined) : `Stok ${item.centralStock ?? 0}`}
              />
            ))}
          </PickerGrid>
          {filtered.length === 0 && <p className="v2-muted-fg py-6 text-center text-sm">Tidak ada barang yang cocok.</p>}
        </div>
      </Card>

      <div className="space-y-4 lg:col-span-3">
        <Receipt
          message={sentMessage}
          note={sentButNoMessage ? "Berhasil — stok diperbarui, tidak ada pesan dikirim ke Discord." : undefined}
          onDismiss={() => {
            setSentMessage(null);
            setSentButNoMessage(false);
          }}
          onRepeat={lastSent ? repeatLast : undefined}
        />
        {manual && (
          <Card className="p-4">
            <StockModeSelect value={stockMode} onChange={setStockMode} verb="ditarik" extra="Berlaku untuk semua grup." />
          </Card>
        )}
        {groups.map((group, idx) => (
          <Card
            key={group.id}
            onClick={() => setActiveGroupId(group.id)}
            className={cn("v2-group space-y-4 p-4", activeGroupId === group.id && "is-active")}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold">Grup {idx + 1}</h3>
                {activeGroupId === group.id && <span className="v2-tag is-primary v2-pop-in">Aktif</span>}
              </div>
              {groups.length > 1 && (
                <button
                  type="button"
                  className="v2-icon-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeGroup(group.id);
                  }}
                  aria-label={`Hapus grup ${idx + 1}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>

            <div onClick={(e) => e.stopPropagation()}>
              <FieldLabel>Alasan</FieldLabel>
              <div className="v2-seg" role="radiogroup" aria-label="Alasan penarikan">
                {(
                  [
                    ["pribadi", "Pemakaian pribadi"],
                    ["custom", "Custom"],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    role="radio"
                    aria-checked={group.reasonType === val}
                    aria-pressed={group.reasonType === val}
                    onClick={() => patchGroup(group.id, { reasonType: val })}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {group.reasonType === "custom" && (
                <Input
                  className="v2-pop-in mt-2"
                  placeholder="Alasan bebas, contoh: Rusak kena razia"
                  value={group.reasonCustom}
                  onChange={(e) => patchGroup(group.id, { reasonCustom: e.target.value })}
                />
              )}
            </div>

            <div onClick={(e) => e.stopPropagation()}>
              {group.items.length === 0 ? (
                <EmptyState>
                  {activeGroupId === group.id ? "Klik barang di sebelah kiri untuk ditambahkan ke grup ini." : "Klik grup ini dulu, baru pilih barang di sebelah kiri."}
                </EmptyState>
              ) : (
                <div className="space-y-2">
                  {group.items.map((row) => {
                    const item = itemById.get(row.itemId);
                    if (!item) return null;
                    const owned = manual?.personalStock[row.itemId] ?? 0;
                    const stockBefore = manual ? (item.isPersonal ? owned : 0) : (item.centralStock ?? 0) - (consumedBeforeGroup.get(group.id)?.get(row.itemId) ?? 0);
                    const remaining = manual
                      ? item.isPersonal
                        ? owned - row.quantity
                        : manualRemaining(stockMode, row.currentStock, row.quantity, "out")
                      : stockBefore - row.quantity;
                    const bad = remaining < 0;
                    return (
                      <div key={row.itemId} className={cn("v2-line", bad && "is-bad")}>
                        <div className="flex min-w-[150px] flex-1 items-center gap-3">
                          <Thumb imageUrl={item.imageUrl} alt={item.name} size={40} />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{item.name}</p>
                            {manual && item.isPersonal && <p className="v2-accent-fg text-[10px] font-bold uppercase tracking-wide">Pribadi — ga masuk pesan Discord</p>}
                            <p className={cn("v2-flow v2-mono", bad && "is-neg")}>
                              {manual && !item.isPersonal ? (
                                <>
                                  Stok akhir <b>{remaining}</b>
                                </>
                              ) : (
                                <>
                                  {stockBefore} <ArrowRight className="inline h-3 w-3" /> <b>{remaining}</b>
                                </>
                              )}
                              {bad && " (minus!)"}
                            </p>
                          </div>
                        </div>
                        {manual && !item.isPersonal && (
                          <StockInput value={row.currentStock} onChange={(v) => setItemStock(group.id, row.itemId, v)} label={`Stok kamu ${item.name}`} />
                        )}
                        <QtyStepper small value={row.quantity} onChange={(n) => updateQuantity(group.id, row.itemId, n)} label={`Jumlah ${item.name}`} />
                        <button type="button" className="v2-icon-btn" onClick={() => removeItem(group.id, row.itemId)} aria-label={`Hapus ${item.name} dari grup`}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                        {item.isWeapon && (
                          <SerialInputs
                            name={item.name}
                            quantity={row.quantity}
                            serials={row.serials}
                            onChange={(i, v) => updateSerial(group.id, row.itemId, i, v)}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>
        ))}

        <button type="button" className="v2-add-dashed" onClick={addGroup}>
          <Plus className="h-4 w-4" /> Tambah Grup (alasan lain)
        </button>

        <Card className="space-y-4 p-5">
          <PhotoField label="Foto (opsional)" value={photoUrl} onChange={setPhotoUrl} />
          <div className="space-y-2">
            <Button key={canSubmit ? "ready" : "idle"} className={cn("w-full", canSubmit && "v2-ready")} size="lg" onClick={handleSubmit} loading={isPending} disabled={!canSubmit}>
              {!isPending && <Send />} Catat & Kirim
            </Button>
            {hint && <p className="v2-muted-fg text-center text-xs">{hint}</p>}
          </div>
          <InlineError>{error}</InlineError>
        </Card>
      </div>
    </div>
  );
}
