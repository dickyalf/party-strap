"use client";

import { useState, useTransition } from "react";
import { Text, Select } from "rizzui";
import { PiCaretDownBold, PiUserDuotone } from "react-icons/pi";
import { fetchLoker8Report } from "@/app/actions/loker8-report";

type BuyerBucket = { buyerLabel: string; quantity: number; total: number; serials?: string[] };
type ItemBucket = { itemName: string; isPersonal?: boolean; quantity: number; total: number; buyers: BuyerBucket[] };
type DayBucket = { dateKey: string; dateLabel: string; total: number; items: ItemBucket[] };
type Seller = { _id: string; name: string };

function formatRupiah(amount: number) {
  return `$${amount.toLocaleString("id-ID")}`;
}

/** Personal by default (only your own sales) — admins get a "Lihat" filter
 *  to switch to "Semua Penjual" or any one specific seller, everyone else
 *  never sees the filter at all since there's nothing else for them to
 *  pick. Every level (day, item) below the filter is a plain nested
 *  <details>/<summary> — "simple" here also means no JS beyond what the
 *  browser gives for free once the data itself is in hand.
 *
 *  Structure: hari -> barang (jumlah gabungan semua pembeli) -> klik buka
 *  -> rincian per pembeli. E.g. "KVR 12, Vest Biru 55" collapsed, and
 *  opening "KVR" shows "Ega 35, Bambang 20"-style breakdown. */
export default function Loker8Report({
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
  const [selectedSellerId, setSelectedSellerId] = useState<string>("");
  const [isPending, startTransition] = useTransition();

  function handleSellerChange(sellerId: string) {
    setSelectedSellerId(sellerId);
    startTransition(async () => {
      const result = await fetchLoker8Report(sellerId || undefined);
      setDays(result);
    });
  }

  const scopeLabel = !isAdmin
    ? "Saya"
    : selectedSellerId
      ? sellers.find((s) => s._id === selectedSellerId)?.name ?? "Seseorang"
      : "Semua Penjual";

  const today = days.find((d) => d.dateKey === todayKey);
  const rest = days.filter((d) => d.dateKey !== todayKey);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Text className="font-medium text-gray-700">Laporan Jualan — {scopeLabel}</Text>
        {isAdmin && (
          <div className="flex items-center gap-2 sm:w-64">
            <PiUserDuotone className="h-4 w-4 shrink-0 text-gray-400" />
            <Select
              className="w-full"
              placeholder="Semua Penjual"
              options={[
                { label: "Semua Penjual", value: "" },
                ...sellers.map((s) => ({ label: s.name, value: s._id })),
              ]}
              value={selectedSellerId}
              onChange={(v: any) => handleSellerChange(v)}
              getOptionValue={(o: any) => o.value}
              displayValue={() => scopeLabel}
              disabled={isPending}
            />
          </div>
        )}
      </div>

      <div className={`rounded-xl border border-primary/30 bg-primary/5 p-5 transition-opacity ${isPending ? "opacity-60" : ""}`}>
        <Text className="text-sm font-medium text-gray-500">Total Jualan Hari Ini — {scopeLabel}</Text>
        <Text className="text-3xl font-bold text-gray-900">{formatRupiah(today?.total ?? 0)}</Text>
        <Text className="text-xs text-gray-500">
          {today ? `${today.items.length} jenis barang terjual` : "Belum ada transaksi hari ini"}
        </Text>
      </div>

      {days.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-gray-0 p-10 text-center">
          <Text className="text-gray-500">Belum ada penjualan yang tercatat.</Text>
        </div>
      ) : (
        <div className={`space-y-2 transition-opacity ${isPending ? "opacity-60" : ""}`}>
          {(today ? [today, ...rest] : rest).map((day) => (
            <details
              key={day.dateKey}
              open={day.dateKey === todayKey}
              className="group overflow-hidden rounded-xl border border-gray-200 bg-gray-0"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3">
                <div className="flex items-center gap-2">
                  <PiCaretDownBold className="h-3.5 w-3.5 text-gray-400 transition group-open:rotate-180" />
                  <Text className="text-sm font-medium">
                    {day.dateKey === todayKey ? `Hari ini — ${day.dateLabel}` : day.dateLabel}
                  </Text>
                </div>
                <Text className="text-sm font-semibold text-gray-900">{formatRupiah(day.total)}</Text>
              </summary>
              <div className="divide-y divide-gray-50 border-t border-gray-100">
                {day.items.map((item) => (
                  <details key={item.itemName} className="group/item">
                    <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-2.5 hover:bg-gray-50">
                      <div className="flex items-center gap-2">
                        <PiCaretDownBold className="h-3 w-3 text-gray-300 transition group-open/item:rotate-180" />
                        <Text className="text-sm">
                          {item.itemName}
                          {item.isPersonal && <span className="ml-1.5 text-xs text-primary">(Pribadi)</span>}
                        </Text>
                      </div>
                      <div className="flex items-center gap-3">
                        <Text className="text-sm font-medium text-gray-700">{item.quantity} unit</Text>
                        <Text className="w-24 text-right text-sm text-gray-500">{formatRupiah(item.total)}</Text>
                      </div>
                    </summary>
                    <div className="bg-gray-50 px-4 py-2 pl-9">
                      <div className="space-y-1">
                        {item.buyers.map((buyer) => (
                          <div key={buyer.buyerLabel} className="text-sm">
                            <div className="flex items-center justify-between">
                              <Text className="text-gray-600">{buyer.buyerLabel}</Text>
                              <div className="flex items-center gap-3">
                                <Text className="text-gray-500">{buyer.quantity} unit</Text>
                                <Text className="w-24 text-right text-gray-400">{formatRupiah(buyer.total)}</Text>
                              </div>
                            </div>
                            {!!buyer.serials?.length && (
                              <Text className="mt-0.5 text-xs text-gray-400">SN: {buyer.serials.join(", ")}</Text>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </details>
                ))}
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
