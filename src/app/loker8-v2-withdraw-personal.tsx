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
} from "react-icons/pi";
import { recordV2WithdrawAndNotify } from "@/app/actions/loker8-v2";
import ImageUploadField from "./image-upload-field";

type CraftingItemView = {
  _id: string;
  name: string;
  imageUrl?: string;
  isWeapon?: boolean;
  isPersonal?: boolean;
  centralStock?: number;
};
type ReasonType = "pribadi" | "custom";
type GroupItem = { itemId: string; quantity: number; serials: string[] };
type Group = { id: number; reasonType: ReasonType; reasonCustom: string; items: GroupItem[] };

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
  return { id, reasonType: "pribadi", reasonCustom: "", items: [] };
}

/** v2's Tarik Pribadi/Custom — same split idea as v1
 *  (loker8-withdraw-personal.tsx), reading/writing centralStock instead.
 *  Vest Biru never shows up here (only sellable via Loker8V2Sell) — v2
 *  doesn't support any other personal item yet. */
export default function Loker8V2WithdrawPersonal({
  items,
}: {
  items: CraftingItemView[];
}) {
  const [query, setQuery] = useState("");
  const nextGroupId = useRef(1);
  const [groups, setGroups] = useState<Group[]>(() => [newGroup(0)]);
  const [activeGroupId, setActiveGroupId] = useState(0);
  const [photoUrl, setPhotoUrl] = useState("");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [sentButNoMessage, setSentButNoMessage] = useState(false);

  const itemById = useMemo(() => new Map(items.map((item) => [item._id, item])), [items]);
  const cartIds = useMemo(() => new Set(groups.flatMap((g) => g.items.map((i) => i.itemId))), [groups]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => item.name.toLowerCase().includes(q));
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
    setGroups((g) =>
      g.map((group) =>
        group.id === activeGroupId && !group.items.some((i) => i.itemId === item._id)
          ? { ...group, items: [...group.items, { itemId: item._id, quantity: 1, serials: item.isWeapon ? [""] : [] }] }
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
                i.itemId === itemId ? { ...i, serials: i.serials.map((s, idx) => (idx === index ? value : s)) } : i,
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

  function handleSubmit() {
    if (!canSubmit) return;
    setError("");
    setSentMessage(null);
    setSentButNoMessage(false);
    startTransition(async () => {
      try {
        const result = await recordV2WithdrawAndNotify({
          photoUrl: photoUrl || undefined,
          groups: groups.map((g) => ({
            reason:
              g.reasonType === "pribadi"
                ? { type: "pribadi" as const }
                : { type: "custom" as const, text: g.reasonCustom.trim() },
            items: g.items.map((i) => ({
              itemId: i.itemId,
              quantity: i.quantity || 1,
              serials: i.serials.map((s) => s.trim()).filter(Boolean),
            })),
          })),
        });
        if (result.message) {
          setSentMessage(result.message);
        } else {
          setSentButNoMessage(true);
        }
        setGroups([newGroup(nextGroupId.current++)]);
        setPhotoUrl("");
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

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      <div className="lg:col-span-2">
        <Input
          prefix={<PiMagnifyingGlassBold className="h-4 w-4 text-gray-400" />}
          placeholder="Cari barang..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="mb-3"
        />
        <Text className="mb-2 text-xs text-gray-400">Klik barang untuk menambah ke grup yang lagi aktif.</Text>
        <div className="grid max-h-[500px] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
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
                <Text className="text-[10px] text-gray-400">Stok: {item.centralStock ?? 0}</Text>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <Text className="col-span-full py-6 text-center text-sm text-gray-400">Tidak ada barang yang cocok.</Text>
          )}
        </div>
      </div>

      <div className="space-y-4 lg:col-span-3">
        {groups.map((group, idx) => (
          <div
            key={group.id}
            onClick={() => setActiveGroupId(group.id)}
            className={`cursor-pointer space-y-4 rounded-xl border bg-gray-0 p-4 transition ${
              activeGroupId === group.id ? "border-primary ring-1 ring-primary" : "border-gray-200"
            }`}
          >
            <div className="flex items-center justify-between">
              <Text className="font-semibold">Grup {idx + 1}</Text>
              {groups.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeGroup(group.id);
                  }}
                  className="rounded-md p-1.5 text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                  aria-label={`Hapus grup ${idx + 1}`}
                >
                  <PiTrashBold size={16} />
                </button>
              )}
            </div>

            <div onClick={(e) => e.stopPropagation()}>
              <Text className="mb-1 text-sm font-medium text-gray-700">Alasan</Text>
              <RadioGroup
                value={group.reasonType}
                setValue={(v) => patchGroup(group.id, { reasonType: v as ReasonType })}
                className="flex flex-wrap gap-4"
              >
                <Radio label="Pemakaian pribadi" value="pribadi" />
                <Radio label="Custom" value="custom" />
              </RadioGroup>
              {group.reasonType === "custom" && (
                <Input
                  className="mt-2"
                  placeholder="Alasan bebas, contoh: Rusak kena razia"
                  value={group.reasonCustom}
                  onChange={(e) => patchGroup(group.id, { reasonCustom: e.target.value })}
                />
              )}
            </div>

            {group.items.length === 0 ? (
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center justify-center rounded-lg border border-dashed border-gray-300 p-6"
              >
                <Text className="text-sm text-gray-400">
                  {activeGroupId === group.id
                    ? "Klik barang di sebelah kiri untuk ditambahkan ke grup ini."
                    : "Klik grup ini dulu, baru pilih barang di sebelah kiri."}
                </Text>
              </div>
            ) : (
              <div onClick={(e) => e.stopPropagation()} className="overflow-hidden rounded-lg border border-gray-100">
                <table className="w-full text-left text-sm">
                  <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="px-3 py-2">Barang</th>
                      <th className="px-3 py-2">Jumlah Tarik</th>
                      <th className="px-3 py-2 text-right">Stok Akhir</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {group.items.map((row) => {
                      const item = itemById.get(row.itemId);
                      if (!item) return null;
                      const consumedBefore = consumedBeforeGroup.get(group.id)?.get(row.itemId) ?? 0;
                      const stockBefore = (item.centralStock ?? 0) - consumedBefore;
                      const remaining = stockBefore - row.quantity;
                      return (
                        <Fragment key={row.itemId}>
                          <tr className="border-t border-gray-50">
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-2">
                                <Thumb imageUrl={item.imageUrl} alt={item.name} size={28} />
                                <Text className="text-sm">{item.name}</Text>
                              </div>
                            </td>
                            <td className="px-3 py-2">
                              <Input
                                type="number"
                                min={1}
                                value={row.quantity === 0 ? "" : row.quantity}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  updateQuantity(group.id, row.itemId, v === "" ? 0 : Math.max(0, Number(v) || 0));
                                }}
                                className="w-24"
                              />
                            </td>
                            <td
                              className={`px-3 py-2 text-right font-semibold ${
                                remaining < 0 ? "text-red-600" : "text-gray-900"
                              }`}
                            >
                              {remaining}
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
                              <td colSpan={4} className="px-3 py-2">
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
              </div>
            )}
          </div>
        ))}

        <button
          type="button"
          onClick={addGroup}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-gray-300 py-2.5 text-sm font-medium text-gray-500 transition hover:border-gray-400 hover:text-gray-700"
        >
          <PiPlusBold size={14} /> Tambah Grup (alasan lain)
        </button>

        <ImageUploadField label="Foto (opsional)" value={photoUrl} onChange={setPhotoUrl} previewSize={240} />

        <Button className="w-full" onClick={handleSubmit} isLoading={isPending} disabled={!canSubmit}>
          <PiPaperPlaneTiltBold className="me-1.5 h-4 w-4" /> Catat & Kirim ke Webhook Terpusat
        </Button>

        {error && <Text className="text-sm text-red-600">{error}</Text>}

        {sentButNoMessage && (
          <div className="rounded-lg border border-green-200 bg-green-50 p-3">
            <div className="flex items-center gap-1.5 text-green-700">
              <PiCheckCircleDuotone className="h-4 w-4" />
              <Text className="text-xs font-medium text-green-700">Stok diperbarui — tidak ada pesan dikirim ke Discord.</Text>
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
