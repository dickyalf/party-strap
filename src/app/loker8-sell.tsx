"use client";

import { Fragment, useMemo, useRef, useState, useTransition } from "react";
import Image from "next/image";
import { Input, Text, Button, RadioGroup, Radio } from "rizzui";
import {
  PiMagnifyingGlassBold,
  PiPackageDuotone,
  PiPaperPlaneTiltBold,
  PiCheckCircleDuotone,
  PiTrashBold,
  PiPlusBold,
  PiCheckBold,
  PiTShirtDuotone,
  PiWarningDuotone,
} from "react-icons/pi";
import { recordWithdrawAndNotify } from "@/app/actions/crafting";
import NamePicker from "@/components/name-picker";

type CraftingItemView = {
  _id: string;
  name: string;
  imageUrl?: string;
  price?: number;
  isWeapon?: boolean;
  isPersonal?: boolean;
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

/** "$25.000" — matches the Indonesian thousands grouping used in the
 *  Discord message itself. */
function formatRupiah(amount: number) {
  return `$${amount.toLocaleString("id-ID")}`;
}

function resizeSerials(serials: string[], length: number) {
  if (serials.length === length) return serials;
  if (serials.length > length) return serials.slice(0, length);
  return [...serials, ...Array(length - serials.length).fill("")];
}

function Thumb({ imageUrl, alt, size = 40 }: { imageUrl?: string; alt: string; size?: number }) {
  if (imageUrl) {
    return (
      <Image
        src={imageUrl}
        alt={alt}
        width={size}
        height={size}
        unoptimized
        className="rounded-lg border border-gray-200 object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <div
      className="flex items-center justify-center rounded-lg border border-gray-200 bg-gray-50 text-gray-300"
      style={{ width: size, height: size }}
    >
      <PiPackageDuotone size={size * 0.55} />
    </div>
  );
}

function newGroup(id: number): Group {
  return { id, buyerName: "", items: [] };
}

const FREE_VEST_NAME = "Vest Biru";

/** Halaman khusus buat jualan ke pembeli (dulu ini cuma satu pilihan
 *  "Alasan: Dibeli" di dalam Withdraw biasa — dipisah sendiri karena ini
 *  yang paling sering dipakai dan paling penting buat ke-track (harga,
 *  total, siapa beli apa). Tarik pribadi/custom ada di tab sebelah,
 *  Loker8WithdrawPersonal. Bisa jual ke beberapa pembeli sekaligus dalam
 *  satu kali kirim — tiap "grup" di bawah itu satu pembeli. */
export default function Loker8Sell({
  items,
  memberNames,
  vestWithdrawQuantity,
  claimedVestBuyers,
  drugMemberNames,
}: {
  items: CraftingItemView[];
  memberNames: string[];
  // Vest Biru selalu ngasih segini banyak, gratis ke pembeli — diatur
  // admin/boss_strap di Pengaturan Admin, bukan diketik tiap transaksi.
  vestWithdrawQuantity: number;
  // Nama pembeli yang udah dapat Vest Biru MINGGU INI (dari
  // getVestDistributionsForWeek) — dipakai buat nge-block submit di
  // client SEBELUM kena error dari server, bukan cuma nunggu gagal.
  claimedVestBuyers: string[];
  // Nama yang ditandai "anak drug" (Member.isDrugMember) — cuma mereka
  // yang dapat Vest Biru gratis + direimburse; sisanya bayar penuh.
  drugMemberNames: string[];
}) {
  const [query, setQuery] = useState("");
  const nextGroupId = useRef(1);
  const [groups, setGroups] = useState<Group[]>(() => [newGroup(0)]);
  const [activeGroupId, setActiveGroupId] = useState(0);
  const [mode, setMode] = useState<"sebelum" | "sesudah">("sesudah");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  // Distinguishes "sent, here's the message" from "nothing to send (buyer
  // only got Vest Biru, which never appears in the Discord message), but
  // the sale was still recorded" after a submit.
  const [sentButNoMessage, setSentButNoMessage] = useState(false);

  const itemById = useMemo(() => new Map(items.map((item) => [item._id, item])), [items]);
  const cartIds = useMemo(() => new Set(groups.flatMap((g) => g.items.map((i) => i.itemId))), [groups]);
  const vestItem = useMemo(() => items.find((i) => i.name === FREE_VEST_NAME), [items]);
  const claimedVestBuyersSet = useMemo(
    () => new Set(claimedVestBuyers.map((n) => n.trim().toLowerCase())),
    [claimedVestBuyers],
  );
  const drugMemberNamesSet = useMemo(
    () => new Set(drugMemberNames.map((n) => n.trim().toLowerCase())),
    [drugMemberNames],
  );

  function isDrugMemberName(name: string) {
    return drugMemberNamesSet.has(name.trim().toLowerCase());
  }

  function findVestRow(group: Group) {
    return group.items.find((i) => itemById.get(i.itemId)?.name === FREE_VEST_NAME);
  }

  // True when this group is trying to give a NORMAL (non-Extend) Vest Biru
  // to a buyer who already got one this week — the exact thing the server
  // would reject. Extend rows are exempt, that's the whole point.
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

  // Vest dapat kartu sorotan sendiri di atas, jadi ga ikut nongol di grid
  // barang biasa (biar ga dobel & ga ketuker).
  const filtered = useMemo(() => {
    const base = items.filter((item) => item.name !== FREE_VEST_NAME && item.price != null);
    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter((item) => item.name.toLowerCase().includes(q));
  }, [items, query]);

  function addGroup() {
    const id = nextGroupId.current++;
    setGroups((g) => [...g, newGroup(id)]);
    setActiveGroupId(id);
  }

  function removeGroup(id: number) {
    setGroups((g) => {
      const next = g.filter((group) => group.id !== id);
      return next.length > 0 ? next : [newGroup(nextGroupId.current++)];
    });
  }

  function patchGroup(id: number, patch: Partial<Group>) {
    setGroups((g) => g.map((group) => (group.id === id ? { ...group, ...patch } : group)));
  }

  function addItemToActiveGroup(item: CraftingItemView) {
    setSentMessage(null);
    setError("");
    const quantity = item.name === FREE_VEST_NAME ? vestWithdrawQuantity : 1;
    setGroups((g) =>
      g.map((group) =>
        group.id === activeGroupId && !group.items.some((i) => i.itemId === item._id)
          ? {
              ...group,
              items: [
                ...group.items,
                { itemId: item._id, quantity, currentStock: "", serials: item.isWeapon ? [""] : [] },
              ],
            }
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
                i.itemId === itemId
                  ? { ...i, quantity, serials: item?.isWeapon ? resizeSerials(i.serials, quantity) : i.serials }
                  : i,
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
                i.itemId === itemId
                  ? { ...i, serials: i.serials.map((s, idx) => (idx === index ? value : s)) }
                  : i,
              ),
            }
          : group,
      ),
    );
  }

  function removeItem(groupId: number, itemId: string) {
    setGroups((g) =>
      g.map((group) =>
        group.id === groupId ? { ...group, items: group.items.filter((i) => i.itemId !== itemId) } : group,
      ),
    );
  }

  function updateItem(groupId: number, itemId: string, patch: Partial<GroupItem>) {
    setGroups((g) =>
      g.map((group) =>
        group.id === groupId
          ? { ...group, items: group.items.map((i) => (i.itemId === itemId ? { ...i, ...patch } : i)) }
          : group,
      ),
    );
  }

  // Vest Biru is only free to the buyer when it's a normal (non-Extend)
  // sale to an "anak drug" buyer — its price is then the reimburse rate
  // Boss owes the seller instead, so it's excluded from the Total the
  // buyer actually sees. Anyone without the flag, or any Extend, pays full
  // price like any other item.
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

  function handleSubmit() {
    if (!canSubmit) return;
    setError("");
    setSentMessage(null);
    setSentButNoMessage(false);
    startTransition(async () => {
      try {
        const result = await recordWithdrawAndNotify({
          mode,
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
        });
        if (result.message) {
          setSentMessage(result.message);
        } else {
          setSentButNoMessage(true);
        }
        setGroups([newGroup(nextGroupId.current++)]);
      } catch (err: any) {
        setError(err?.message || "Gagal mencatat & mengirim webhook.");
      }
    });
  }

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-gray-300 bg-gray-0 p-10 text-center">
        <Text className="text-gray-500">Belum ada resep crafting yang ditambahkan.</Text>
      </div>
    );
  }

  const activeGroup = groups.find((g) => g.id === activeGroupId);
  const activeBuyerIsDrugMember = activeGroup ? isDrugMemberName(activeGroup.buyerName) : false;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      <div className="lg:col-span-2">
        {vestItem && (
          <button
            type="button"
            onClick={() => addItemToActiveGroup(vestItem)}
            className="mb-3 flex w-full items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 p-3 text-left transition hover:border-primary hover:bg-primary/10"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <PiTShirtDuotone size={24} />
            </div>
            <div className="min-w-0 flex-1">
              <Text className="text-sm font-semibold text-gray-900">Jual Vest Biru</Text>
              <Text className="text-xs text-gray-500">
                {!activeGroup?.buyerName.trim()
                  ? `Default ${vestWithdrawQuantity} pcs — gratis & direimburse kalau pembelinya anak drug, kalau bukan bayar penuh & jumlahnya bisa diubah.`
                  : activeBuyerIsDrugMember
                    ? `Gratis buat pembeli, ${vestWithdrawQuantity} pcs otomatis — direimburse Boss${
                        vestItem.price != null ? ` ${formatRupiah(vestItem.price)}/pcs` : ""
                      }.`
                    : `Bukan anak drug — bayar penuh${
                        vestItem.price != null ? ` ${formatRupiah(vestItem.price)}/pcs` : ""
                      }, default ${vestWithdrawQuantity} pcs tapi jumlahnya bisa diubah.`}
              </Text>
            </div>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-white">
              {cartIds.has(vestItem._id) ? <PiCheckBold size={14} /> : <PiPlusBold size={14} />}
            </span>
          </button>
        )}

        <Input
          prefix={<PiMagnifyingGlassBold className="h-4 w-4 text-gray-400" />}
          placeholder="Cari barang..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="mb-3"
        />
        <Text className="mb-2 text-xs text-gray-400">Klik barang untuk menambah ke grup pembeli yang aktif.</Text>
        <div className="grid max-h-[420px] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
          {filtered.map((item) => {
            const inCart = cartIds.has(item._id);
            return (
              <button
                key={item._id}
                type="button"
                onClick={() => addItemToActiveGroup(item)}
                className={`relative flex flex-col items-center gap-2 rounded-xl border p-3 text-center transition ${
                  inCart
                    ? "border-primary bg-primary/5 ring-1 ring-primary"
                    : "border-gray-200 bg-gray-0 hover:border-gray-300 hover:bg-gray-50"
                }`}
              >
                <span
                  className={`absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full ${
                    inCart ? "bg-primary text-white" : "bg-gray-100 text-gray-400"
                  }`}
                >
                  {inCart ? <PiCheckBold size={12} /> : <PiPlusBold size={12} />}
                </span>
                <Thumb imageUrl={item.imageUrl} alt={item.name} size={56} />
                <Text className="line-clamp-2 text-xs font-medium">{item.name}</Text>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <Text className="col-span-full py-6 text-center text-sm text-gray-400">
              Belum ada barang lain yang punya harga.
            </Text>
          )}
        </div>
      </div>

      <div className="space-y-4 lg:col-span-3">
        <div>
          <Text className="mb-1 text-sm font-medium text-gray-700">Stok Loker 8 yang kamu isi nanti dihitung dari:</Text>
          <RadioGroup value={mode} setValue={(v) => setMode(v as "sebelum" | "sesudah")} className="flex gap-6">
            <Radio label="Sebelum ditarik" value="sebelum" />
            <Radio label="Sesudah ditarik" value="sesudah" />
          </RadioGroup>
          <Text className="mt-1 text-xs text-gray-400">
            {mode === "sebelum"
              ? "Isi stok saat ini (sebelum ditarik) — sistem otomatis ngurangin sesuai jumlah dijual. Berlaku untuk semua grup."
              : "Isi stok setelah kamu tarik barangnya — angkanya dipakai langsung apa adanya. Berlaku untuk semua grup."}
          </Text>
        </div>

        {groups.map((group, idx) => {
          const alreadyClaimed = isBuyerAlreadyClaimed(group);
          return (
          <div
            key={group.id}
            onClick={() => setActiveGroupId(group.id)}
            className={`cursor-pointer space-y-4 rounded-xl border bg-gray-0 p-4 transition ${
              alreadyClaimed
                ? "border-red-400 ring-1 ring-red-400"
                : activeGroupId === group.id
                  ? "border-primary ring-1 ring-primary"
                  : "border-gray-200"
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <Text className="shrink-0 font-semibold">Pembeli {idx + 1}</Text>
              <div onClick={(e) => e.stopPropagation()} className="min-w-0 flex-1">
                <NamePicker
                  label=""
                  value={group.buyerName}
                  onChange={(name) => patchGroup(group.id, { buyerName: name })}
                  names={memberNames}
                />
              </div>
              {groups.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeGroup(group.id);
                  }}
                  className="shrink-0 rounded-md p-1.5 text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                  aria-label={`Hapus pembeli ${idx + 1}`}
                >
                  <PiTrashBold size={16} />
                </button>
              )}
            </div>

            {alreadyClaimed && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-start gap-3 rounded-lg border-2 border-red-500 bg-red-50 p-3"
              >
                <PiWarningDuotone className="h-7 w-7 shrink-0 text-red-600" />
                <div>
                  <Text className="text-sm font-bold text-red-700">
                    {group.buyerName.trim()} udah dapat Vest Biru minggu ini — gak bisa dikasih lagi sampai minggu
                    depan.
                  </Text>
                  <button
                    type="button"
                    onClick={() => toggleVestExtend(group.id, true)}
                    className="mt-1.5 rounded-md border border-red-300 bg-gray-0 px-2.5 py-1 text-xs font-semibold text-red-700 transition hover:bg-red-100"
                  >
                    Pakai Extend — jumlah bebas, bayar penuh
                  </button>
                </div>
              </div>
            )}

            {group.items.length === 0 ? (
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center justify-center rounded-lg border border-dashed border-gray-300 p-6"
              >
                <Text className="text-sm text-gray-400">
                  {activeGroupId === group.id
                    ? "Klik barang di sebelah kiri untuk ditambahkan ke sini."
                    : "Klik pembeli ini dulu, baru pilih barang di sebelah kiri."}
                </Text>
              </div>
            ) : (
              <div onClick={(e) => e.stopPropagation()} className="overflow-hidden rounded-lg border border-gray-100">
                <table className="w-full text-left text-sm">
                  <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="px-3 py-2">Barang</th>
                      <th className="px-3 py-2">Jumlah</th>
                      <th className="px-3 py-2">Stok Loker 8</th>
                      <th className="px-3 py-2 text-right">Stok Akhir</th>
                      <th className="px-3 py-2 text-right">Harga</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {group.items.map((row) => {
                      const item = itemById.get(row.itemId);
                      if (!item) return null;
                      const isVest = item.name === FREE_VEST_NAME;
                      const buyerIsDrugMember = isDrugMemberName(group.buyerName);
                      // Truly free+reimbursed only for a normal (non-Extend)
                      // vest sold to an "anak drug" buyer. An Extend, or a
                      // sale to anyone without the flag, is a real paid
                      // sale — quantity's still locked (unless Extend),
                      // but the buyer actually owes the money.
                      const isFreeVest = isVest && !row.isExtend && buyerIsDrugMember;
                      const stockValue = row.currentStock === "" ? 0 : row.currentStock;
                      const remaining = mode === "sesudah" ? stockValue : stockValue - row.quantity;
                      return (
                        <Fragment key={row.itemId}>
                          <tr className="border-t border-gray-50">
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-2">
                                <Thumb imageUrl={item.imageUrl} alt={item.name} size={28} />
                                <div>
                                  <Text className="text-sm">{item.name}</Text>
                                  {isVest && row.isExtend && (
                                    <div className="flex items-center gap-1.5">
                                      <Text className="text-[10px] font-medium uppercase tracking-wide text-amber-600">
                                        Extend — bayar penuh
                                      </Text>
                                      <button
                                        type="button"
                                        onClick={() => toggleVestExtend(group.id, false)}
                                        className="text-[10px] font-medium text-gray-400 underline hover:text-gray-600"
                                      >
                                        batalkan
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-2">
                              {isVest && !row.isExtend && buyerIsDrugMember ? (
                                <Text className="text-sm text-gray-500">{row.quantity} (tetap)</Text>
                              ) : (
                                <Input
                                  type="number"
                                  min={1}
                                  value={row.quantity}
                                  onChange={(e) =>
                                    updateQuantity(group.id, row.itemId, Math.max(1, Number(e.target.value) || 1))
                                  }
                                  className="w-24"
                                />
                              )}
                            </td>
                            <td className="px-3 py-2">
                              {isFreeVest ? (
                                <Text className="text-sm text-gray-500">Direimburse Boss</Text>
                              ) : isVest ? (
                                <Text className="text-sm text-gray-400">-</Text>
                              ) : (
                                <Input
                                  type="number"
                                  min={0}
                                  placeholder="0"
                                  value={row.currentStock}
                                  onChange={(e) =>
                                    updateItem(group.id, row.itemId, {
                                      currentStock: e.target.value === "" ? "" : Number(e.target.value) || 0,
                                    })
                                  }
                                  className="w-24"
                                />
                              )}
                            </td>
                            <td
                              className={`px-3 py-2 text-right font-semibold ${
                                !isVest && remaining < 0 ? "text-red-600" : "text-gray-900"
                              }`}
                            >
                              {isVest ? "-" : remaining}
                            </td>
                            <td className="px-3 py-2 text-right text-gray-700">
                              {isFreeVest ? (
                                <span className="text-primary">Gratis</span>
                              ) : item.price != null ? (
                                formatRupiah(item.price * row.quantity)
                              ) : (
                                "-"
                              )}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <button
                                type="button"
                                onClick={() => removeItem(group.id, row.itemId)}
                                className="rounded-md p-1.5 text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                                aria-label={`Hapus ${item.name} dari grup`}
                              >
                                <PiTrashBold size={16} />
                              </button>
                            </td>
                          </tr>
                          {item.isWeapon && (
                            <tr className="border-t border-gray-50 bg-gray-50/50">
                              <td colSpan={6} className="px-3 py-2">
                                <Text className="mb-1.5 text-xs font-medium text-gray-500">
                                  Serial number {item.name} ({row.quantity} unit)
                                </Text>
                                <div className="flex flex-wrap gap-2">
                                  {row.serials.map((sn, idx) => (
                                    <Input
                                      key={idx}
                                      placeholder={`SN #${idx + 1}`}
                                      value={sn}
                                      onChange={(e) => updateSerial(group.id, row.itemId, idx, e.target.value)}
                                      className="w-36"
                                    />
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
                {groupTotal(group) > 0 && (
                  <div className="flex items-center justify-end gap-2 border-t border-gray-100 bg-gray-50 px-3 py-2">
                    <Text className="text-sm font-medium text-gray-500">Total:</Text>
                    <Text className="text-sm font-semibold text-gray-900">{formatRupiah(groupTotal(group))}</Text>
                  </div>
                )}
              </div>
            )}
          </div>
          );
        })}

        <button
          type="button"
          onClick={addGroup}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-gray-300 py-2.5 text-sm font-medium text-gray-500 transition hover:border-gray-400 hover:text-gray-700"
        >
          <PiPlusBold size={14} /> Tambah Pembeli Lain
        </button>

        <Button className="w-full" onClick={handleSubmit} isLoading={isPending} disabled={!canSubmit}>
          <PiPaperPlaneTiltBold className="me-1.5 h-4 w-4" /> Catat & Kirim ke Webhook
        </Button>

        {error && <Text className="text-sm text-red-600">{error}</Text>}

        {sentButNoMessage && (
          <div className="rounded-lg border border-green-200 bg-green-50 p-3">
            <div className="flex items-center gap-1.5 text-green-700">
              <PiCheckCircleDuotone className="h-4 w-4" />
              <Text className="text-xs font-medium text-green-700">
                Jualan tercatat — tidak ada pesan dikirim ke Discord karena cuma Vest Biru (barang pribadi).
              </Text>
            </div>
          </div>
        )}

        {sentMessage && (
          <div className="rounded-lg border border-green-200 bg-green-50 p-3">
            <div className="mb-1.5 flex items-center gap-1.5 text-green-700">
              <PiCheckCircleDuotone className="h-4 w-4" />
              <Text className="text-xs font-medium text-green-700">Terkirim ke webhook</Text>
            </div>
            <pre className="whitespace-pre-wrap rounded-md bg-gray-900 p-3 font-mono text-xs text-gray-100">
              {sentMessage}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
