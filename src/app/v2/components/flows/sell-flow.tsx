"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { ArrowRight, Check, Package, Plus, Search, Send, Shirt, Trash2 } from "lucide-react";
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
import { NamePicker } from "../kit/name-picker";
import { StockInput, StockModeSelect, manualRemaining, type StockMode } from "../kit/manual-stock";
import { Alert, EmptyState, InlineError } from "../kit/states";
import { Receipt } from "../kit/receipt";
import { isAlreadySentError, useSubmissionId } from "../kit/submission-id";
import { cn } from "../../lib/utils";

type ItemView = {
  _id: string;
  name: string;
  imageUrl?: string;
  price?: number;
  isWeapon?: boolean;
  isPersonal?: boolean;
  centralStock?: number;
};
type GroupItem = {
  itemId: string;
  quantity: number;
  currentStock: number | "";
  serials: string[];
  // Vest Biru only: "Extend" past this week's already-used free slot —
  // always a real paid sale at a freely chosen quantity, regardless of the
  // buyer's "anak drug" flag. See isBuyerAlreadyClaimed/toggleVestExtend.
  isExtend?: boolean;
};
type Group = { id: number; buyerName: string; items: GroupItem[] };

function formatRupiah(amount: number) {
  return `$${amount.toLocaleString("id-ID")}`;
}

function resizeSerials(serials: string[], length: number) {
  if (serials.length === length) return serials;
  if (serials.length > length) return serials.slice(0, length);
  return [...serials, ...Array(length - serials.length).fill("")];
}

function newGroup(id: number): Group {
  return { id, buyerName: "", items: [] };
}

const FREE_VEST_NAME = "Vest Biru";

/** Jual ke Pembeli (stok terpusat). One card per buyer; click items to add
 *  them to the active buyer. Vest Biru has its own banner: free (and
 *  reimbursed) for "anak drug" buyers once a week, otherwise full price —
 *  and a buyer who already got theirs this week is blocked with a one-click
 *  "Extend" (paid, any quantity) escape hatch. */
export default function SellFlow({
  items: allItems,
  memberNames,
  vestWithdrawQuantity,
  claimedVestBuyers,
  drugMemberNames,
  manual = false,
}: {
  /** v1 "stok manual": members type the Loker 8 stock themselves (and say
   *  whether it's before/after) instead of reading the central stock. */
  manual?: boolean;
  items: ItemView[];
  memberNames: string[];
  vestWithdrawQuantity: number;
  // Nama pembeli yang udah dapat Vest Biru MINGGU INI — dipakai buat
  // nge-block submit di client sebelum kena error dari server.
  claimedVestBuyers: string[];
  // Nama yang ditandai "anak drug" (Member.isDrugMember) — cuma mereka
  // yang dapat Vest Biru gratis + direimburse; sisanya bayar penuh.
  drugMemberNames: string[];
}) {
  const items = useMemo(() => (manual ? allItems : allItems.filter((item) => !item.isPersonal || item.name === FREE_VEST_NAME)), [allItems, manual]);
  const [query, setQuery] = useState("");
  const nextGroupId = useRef(1);
  const [groups, setGroups] = useState<Group[]>(() => [newGroup(0)]);
  const [activeGroupId, setActiveGroupId] = useState(0);
  const [stockMode, setStockMode] = useState<StockMode>("sesudah");
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const [error, setError] = useState("");
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [sentButNoMessage, setSentButNoMessage] = useState(false);
  const sid = useSubmissionId();

  const itemById = useMemo(() => new Map(items.map((item) => [item._id, item])), [items]);
  const cartIds = useMemo(() => new Set(groups.flatMap((g) => g.items.map((i) => i.itemId))), [groups]);
  const vestItem = useMemo(() => items.find((i) => i.name === FREE_VEST_NAME), [items]);
  const claimedVestBuyersSet = useMemo(() => new Set(claimedVestBuyers.map((n) => n.trim().toLowerCase())), [claimedVestBuyers]);
  const drugMemberNamesSet = useMemo(() => new Set(drugMemberNames.map((n) => n.trim().toLowerCase())), [drugMemberNames]);

  function isDrugMemberName(name: string) {
    return drugMemberNamesSet.has(name.trim().toLowerCase());
  }

  function findVestRow(group: Group) {
    return group.items.find((i) => itemById.get(i.itemId)?.name === FREE_VEST_NAME);
  }

  // True when this group is trying to give a NORMAL (non-Extend) Vest Biru
  // to a buyer who already got one this week. Extend rows are exempt.
  function isBuyerAlreadyClaimed(group: Group) {
    const buyerName = group.buyerName.trim();
    if (!buyerName) return false;
    const vestRow = findVestRow(group);
    return !!vestRow && !vestRow.isExtend && claimedVestBuyersSet.has(buyerName.toLowerCase());
  }

  // Flips the group's Vest Biru row into "Extend" mode (or back) — Extend
  // always charges full price at a freely chosen quantity and skips the
  // once-a-week check entirely.
  function toggleVestExtend(groupId: number, isExtend: boolean) {
    setGroups((g) =>
      g.map((group) =>
        group.id === groupId
          ? {
              ...group,
              items: group.items.map((i) =>
                itemById.get(i.itemId)?.name === FREE_VEST_NAME
                  ? { ...i, isExtend, quantity: isExtend ? 1 : vestWithdrawQuantity }
                  : i,
              ),
            }
          : group,
      ),
    );
  }

  const filtered = useMemo(() => {
    const base = items.filter((item) => item.name !== FREE_VEST_NAME && item.price != null);
    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter((item) => item.name.toLowerCase().includes(q));
  }, [items, query]);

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
    const quantity = item.name === FREE_VEST_NAME ? vestWithdrawQuantity : 1;
    setGroups((g) =>
      g.map((group) =>
        group.id === activeGroupId && !group.items.some((i) => i.itemId === item._id)
          ? { ...group, items: [...group.items, { itemId: item._id, quantity, currentStock: "", serials: item.isWeapon ? [""] : [] }] }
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

  // Vest Biru is only free to the buyer when it's a normal (non-Extend)
  // sale to an "anak drug" buyer — otherwise (no flag, or any Extend) it's
  // a real paid sale like anything else, and stays in the Total.
  function groupTotal(group: Group) {
    const buyerIsDrugMember = isDrugMemberName(group.buyerName);
    return group.items.reduce((sum, i) => {
      const item = itemById.get(i.itemId);
      if (!item) return sum;
      const isFreeVest = item.name === FREE_VEST_NAME && !i.isExtend && buyerIsDrugMember;
      if (isFreeVest) return sum;
      return sum + (item.price != null ? item.price * i.quantity : 0);
    }, 0);
  }

  const canSubmit =
    groups.length > 0 &&
    groups.every(
      (g) =>
        g.items.length > 0 &&
        g.buyerName.trim() &&
        !isBuyerAlreadyClaimed(g) &&
        g.items.every((i) => {
          const item = itemById.get(i.itemId);
          if (!item?.isWeapon) return true;
          return i.serials.length === i.quantity && i.serials.every((s) => s.trim());
        }),
    );

  const grandTotal = groups.reduce((sum, g) => sum + groupTotal(g), 0);
  const hint = !canSubmit
    ? groups.some((g) => !g.buyerName.trim())
      ? "Pilih nama pembeli di tiap kartu"
      : groups.some((g) => g.items.length === 0)
        ? "Tiap pembeli harus punya minimal satu barang"
        : groups.some(isBuyerAlreadyClaimed)
          ? "Ada pembeli yang udah dapat Vest Biru minggu ini"
          : "Isi semua serial number senjata"
    : "";

  function handleSubmit() {
    if (!canSubmit) return;
    setError("");
    setSentMessage(null);
    setSentButNoMessage(false);
    startTransition(async () => {
      try {
        const result = manual
          ? await recordWithdrawAndNotify({
              mode: stockMode,
              groups: groups.map((g) => ({
                reason: { type: "dibeli" as const, name: g.buyerName.trim() },
                items: g.items.map((i) => ({
                  itemId: i.itemId,
                  quantity: i.quantity,
                  currentStock: i.currentStock === "" ? 0 : i.currentStock,
                  serials: i.serials.map((s) => s.trim()).filter(Boolean),
                  isVestExtend: i.isExtend,
                })),
              })),
            })
          : unwrap(await recordV2WithdrawResult({
              submissionId: sid.get(),
              groups: groups.map((g) => ({
                reason: { type: "dibeli" as const, name: g.buyerName.trim() },
                items: g.items.map((i) => ({
                  itemId: i.itemId,
                  quantity: i.quantity,
                  serials: i.serials.map((s) => s.trim()).filter(Boolean),
                  isVestExtend: i.isExtend,
                })),
              })),
            }));
        if (result.message) {
          setSentMessage(result.message);
        } else {
          setSentButNoMessage(true);
        }
        sid.renew();
        resetGroups();
        router.refresh(); // fresh stock numbers + claimed-vest list
      } catch (err: any) {
        if (isAlreadySentError(err)) sid.renew();
        setError(friendlyError(err, "Gagal mencatat & mengirim webhook. Cek isian lalu coba lagi — kalau tetap gagal, kabari admin."));
      }
    });
  }

  if (items.length === 0) {
    return <EmptyState icon={<Package className="h-6 w-6" />}>Belum ada resep crafting yang ditambahkan.</EmptyState>;
  }

  const activeGroup = groups.find((g) => g.id === activeGroupId);
  const activeBuyerIsDrugMember = activeGroup ? isDrugMemberName(activeGroup.buyerName) : false;
  const vestInCart = vestItem ? cartIds.has(vestItem._id) : false;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      <div className="space-y-4 lg:col-span-2">
        {vestItem && (
          <button
            type="button"
            onClick={() => addItemToActiveGroup(vestItem)}
            className="v2-pick v2-ring !flex-row !items-center !gap-3 !p-3.5 !text-left"
            aria-pressed={vestInCart}
            style={{ width: "100%" }}
          >
            <span className="v2-thumb !rounded-2xl" style={{ width: 46, height: 46, background: "var(--v2-primary-soft)", color: "var(--v2-primary-ink)" }}>
              <Shirt className="h-6 w-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold">Jual Vest Biru</span>
              <span className="v2-muted-fg block text-xs font-medium leading-snug">
                {!activeGroup?.buyerName.trim()
                  ? `Default ${vestWithdrawQuantity} pcs — gratis & direimburse kalau pembelinya anak drug, kalau bukan bayar penuh & jumlahnya bisa diubah.`
                  : activeBuyerIsDrugMember
                    ? `Gratis buat pembeli, ${vestWithdrawQuantity} pcs otomatis — direimburse Boss${vestItem.price != null ? ` ${formatRupiah(vestItem.price)}/pcs` : ""}.`
                    : `Bukan anak drug — bayar penuh${vestItem.price != null ? ` ${formatRupiah(vestItem.price)}/pcs` : ""}, default ${vestWithdrawQuantity} pcs tapi jumlahnya bisa diubah.`}
              </span>
            </span>
            <span
              className={cn(
                "grid h-7 w-7 shrink-0 place-items-center rounded-full",
                vestInCart ? "v2-pop bg-[var(--v2-primary)] text-[var(--v2-on-pill)]" : "bg-[var(--v2-well)] text-[var(--v2-faint)]",
              )}
            >
              {vestInCart ? <Check className="h-4 w-4" strokeWidth={3} /> : <Plus className="h-4 w-4" strokeWidth={3} />}
            </span>
          </button>
        )}

        <Card className="p-4">
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 v2-faint-fg" />
            <Input className="pl-10" placeholder="Cari barang..." value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <p className="v2-muted-fg mb-3 text-xs">Klik barang untuk menambah ke pembeli yang lagi aktif (yang ada garis birunya).</p>
          <div className="v2-scroll v2-pickscroll">
            <PickerGrid>
              {filtered.map((item) => (
                <PickerTile
                  key={item._id}
                  selected={cartIds.has(item._id)}
                  onClick={() => addItemToActiveGroup(item)}
                  imageUrl={item.imageUrl}
                  name={item.name}
                  meta={manual ? formatRupiah(item.price ?? 0) : `${formatRupiah(item.price ?? 0)} · Stok ${item.centralStock ?? 0}`}
                />
              ))}
            </PickerGrid>
            {filtered.length === 0 && <p className="v2-muted-fg py-6 text-center text-sm">Belum ada barang lain yang punya harga.</p>}
          </div>
        </Card>
      </div>

      <div className="space-y-4 lg:col-span-3">
        <Receipt
          message={sentMessage}
          note={sentButNoMessage ? "Berhasil — jualan tercatat, tidak ada pesan dikirim ke Discord karena cuma Vest Biru (barang pribadi)." : undefined}
          onDismiss={() => {
            setSentMessage(null);
            setSentButNoMessage(false);
          }}
        />
        {manual && (
          <Card className="p-4">
            <StockModeSelect value={stockMode} onChange={setStockMode} verb="ditarik" extra="Berlaku untuk semua pembeli." />
          </Card>
        )}
        {groups.map((group, idx) => {
          const alreadyClaimed = isBuyerAlreadyClaimed(group);
          const total = groupTotal(group);
          return (
            <Card
              key={group.id}
              onClick={() => setActiveGroupId(group.id)}
              className={cn("v2-group space-y-4 p-4", alreadyClaimed ? "is-danger" : activeGroupId === group.id && "is-active")}
            >
              <div className="flex items-center gap-3">
                <h3 className="shrink-0 font-semibold">Pembeli {idx + 1}</h3>
                <div onClick={(e) => e.stopPropagation()} className="min-w-0 flex-1">
                  <NamePicker value={group.buyerName} onChange={(name) => patchGroup(group.id, { buyerName: name })} names={memberNames} placeholder="Cari nama pembeli..." />
                </div>
                {groups.length > 1 && (
                  <button
                    type="button"
                    className="v2-icon-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeGroup(group.id);
                    }}
                    aria-label={`Hapus pembeli ${idx + 1}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              {alreadyClaimed && (
                <div onClick={(e) => e.stopPropagation()}>
                  <Alert tone="danger" title={`${group.buyerName.trim()} udah dapat Vest Biru minggu ini — gak bisa dikasih lagi sampai minggu depan.`}>
                    <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => toggleVestExtend(group.id, true)}>
                      Pakai Extend — jumlah bebas, bayar penuh
                    </Button>
                  </Alert>
                </div>
              )}

              <div onClick={(e) => e.stopPropagation()}>
                {group.items.length === 0 ? (
                  <EmptyState>
                    {activeGroupId === group.id ? "Klik barang di sebelah kiri untuk ditambahkan ke sini." : "Klik pembeli ini dulu, baru pilih barang di sebelah kiri."}
                  </EmptyState>
                ) : (
                  <div className="space-y-2">
                    {group.items.map((row) => {
                      const item = itemById.get(row.itemId);
                      if (!item) return null;
                      const isVest = item.name === FREE_VEST_NAME;
                      const buyerIsDrugMember = isDrugMemberName(group.buyerName);
                      const isFreeVest = isVest && !row.isExtend && buyerIsDrugMember;
                      const consumedBefore = consumedBeforeGroup.get(group.id)?.get(row.itemId) ?? 0;
                      const stockBefore = (item.centralStock ?? 0) - consumedBefore;
                      const remaining = manual ? manualRemaining(stockMode, row.currentStock, row.quantity, "out") : stockBefore - row.quantity;
                      const bad = !isVest && remaining < 0;
                      return (
                        <div key={row.itemId} className={cn("v2-line", bad && "is-bad")}>
                          <div className="flex min-w-[150px] flex-1 items-center gap-3">
                            <Thumb imageUrl={item.imageUrl} alt={item.name} size={40} />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold">{item.name}</p>
                              {isVest && row.isExtend ? (
                                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--v2-warn)]">
                                  Extend — bayar penuh
                                  <button type="button" className="font-semibold normal-case underline v2-faint-fg hover:text-[var(--v2-text)]" onClick={() => toggleVestExtend(group.id, false)}>
                                    batalkan
                                  </button>
                                </p>
                              ) : !isVest ? (
                                <p className={cn("v2-flow v2-mono", bad && "is-neg")}>
                                  {manual ? (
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
                              ) : null}
                            </div>
                          </div>
                          {manual && !isVest && <StockInput value={row.currentStock} onChange={(v) => setItemStock(group.id, row.itemId, v)} label={`Stok Loker 8 ${item.name}`} />}
                          {isFreeVest ? (
                            <span className="v2-tag">{row.quantity} pcs (tetap)</span>
                          ) : (
                            <QtyStepper small value={row.quantity} onChange={(n) => updateQuantity(group.id, row.itemId, n)} label={`Jumlah ${item.name}`} />
                          )}
                          <span className="v2-mono w-24 text-right text-sm font-bold">
                            {isFreeVest ? <span className="v2-tag is-primary">Gratis</span> : item.price != null ? formatRupiah(item.price * row.quantity) : "-"}
                          </span>
                          <button type="button" className="v2-icon-btn" onClick={() => removeItem(group.id, row.itemId)} aria-label={`Hapus ${item.name} dari pembeli`}>
                            <Trash2 className="h-4 w-4" />
                          </button>
                          {item.isWeapon && (
                            <SerialInputs name={item.name} quantity={row.quantity} serials={row.serials} onChange={(i, v) => updateSerial(group.id, row.itemId, i, v)} />
                          )}
                        </div>
                      );
                    })}
                    {total > 0 && (
                      <div className="flex items-center justify-end gap-2 pr-1 pt-1">
                        <span className="v2-muted-fg text-sm font-semibold">Total pembeli ini</span>
                        <span className="v2-mono v2-pop-in text-base font-bold" key={total}>
                          {formatRupiah(total)}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </Card>
          );
        })}

        <button type="button" className="v2-add-dashed" onClick={addGroup}>
          <Plus className="h-4 w-4" /> Tambah Pembeli Lain
        </button>

        <Card className="space-y-3 p-5">
          {grandTotal > 0 && groups.length > 1 && (
            <div className="flex items-center justify-between">
              <span className="v2-muted-fg text-sm font-semibold">Total semua pembeli</span>
              <span className="v2-mono text-lg font-bold">{formatRupiah(grandTotal)}</span>
            </div>
          )}
          <Button key={canSubmit ? "ready" : "idle"} className={cn("w-full", canSubmit && "v2-ready")} size="lg" onClick={handleSubmit} loading={isPending} disabled={!canSubmit}>
            {!isPending && <Send />} Catat & Kirim
          </Button>
          {hint && <p className="v2-muted-fg text-center text-xs">{hint}</p>}
          <InlineError>{error}</InlineError>
        </Card>
      </div>
    </div>
  );
}
