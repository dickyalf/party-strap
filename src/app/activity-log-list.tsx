"use client";

import { useState } from "react";
import Image from "next/image";
import { Text } from "rizzui";
import { PiXBold } from "react-icons/pi";

type ActivityEntry = {
  _id: string;
  actorName: string;
  action: "deposit" | "withdraw" | "craft";
  version: "v1" | "v2";
  message: string;
  items?: { name: string; quantity: number; before?: number; after?: number }[];
  keterangan?: string;
  photoUrl?: string;
  createdAt: string;
};

const ACTION_LABEL: Record<ActivityEntry["action"], string> = {
  deposit: "Deposit",
  withdraw: "Withdraw",
  craft: "Craft",
};

function formatTime(iso: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** Durable backup behind the webhook post itself (see PartyStrapActivity) —
 *  every entry here happened for real regardless of whether Discord ever
 *  actually got the message (webhook missing/down/never set). Shared by
 *  Loker 8 and Crafting since the shape's identical either way. */
export default function ActivityLogList({ entries, scopeLabel }: { entries: ActivityEntry[]; scopeLabel: string }) {
  // Full-size zoom overlay — foto bukti needs to actually be readable
  // (jumlah di screenshot, dll), so a click blows it up to fill most of the
  // viewport instead of just opening the raw URL in a new tab.
  const [zoomedUrl, setZoomedUrl] = useState<string | null>(null);

  if (entries.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-gray-300 bg-gray-0 p-10 text-center">
        <Text className="text-gray-500">Belum ada riwayat.</Text>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Text className="text-sm text-gray-500">Riwayat — {scopeLabel}</Text>
      <div className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-gray-0">
        {entries.map((entry) => (
          <details key={entry._id} className="group/entry">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 hover:bg-gray-50">
              <div className="flex min-w-0 items-center gap-2">
                <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                  {ACTION_LABEL[entry.action]}
                </span>
                <span className="shrink-0 rounded-full bg-gray-50 px-2 py-0.5 text-[10px] font-medium uppercase text-gray-400">
                  {entry.version}
                </span>
                <Text className="truncate text-sm font-medium text-gray-900">{entry.actorName}</Text>
              </div>
              <Text className="shrink-0 text-xs text-gray-400">{formatTime(entry.createdAt)}</Text>
            </summary>
            <div className="space-y-3 border-t border-gray-100 bg-gray-50/50 px-4 py-3">
              {entry.keterangan && (
                <Text className="text-sm text-gray-700">
                  <span className="font-medium text-gray-500">Keterangan: </span>
                  {entry.keterangan}
                </Text>
              )}

              {entry.items && entry.items.length > 0 && (
                <div className="overflow-hidden rounded-lg border border-gray-200 bg-gray-0">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-100 text-xs uppercase text-gray-500">
                      <tr>
                        <th className="px-3 py-1.5">Nama</th>
                        <th className="px-3 py-1.5 text-right">Jumlah</th>
                        <th className="px-3 py-1.5 text-right">Sebelum</th>
                        <th className="px-3 py-1.5 text-right">Sesudah</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entry.items.map((it, idx) => (
                        <tr key={idx} className="border-t border-gray-100">
                          <td className="px-3 py-1.5">{it.name}</td>
                          <td className="px-3 py-1.5 text-right font-medium text-gray-900">{it.quantity}</td>
                          <td className="px-3 py-1.5 text-right text-gray-500">{it.before ?? "-"}</td>
                          <td className="px-3 py-1.5 text-right font-medium text-gray-900">{it.after ?? "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {entry.photoUrl && (
                <button
                  type="button"
                  onClick={() => setZoomedUrl(entry.photoUrl!)}
                  className="block overflow-hidden rounded-lg border border-gray-200 bg-gray-50"
                >
                  <Image
                    src={entry.photoUrl}
                    alt="Foto bukti"
                    width={320}
                    height={320}
                    unoptimized
                    className="object-contain"
                    style={{ width: 320, height: 320, maxWidth: "100%" }}
                  />
                </button>
              )}

              <details>
                <summary className="cursor-pointer text-xs text-gray-400 hover:text-gray-600">
                  Lihat pesan Discord asli
                </summary>
                <pre className="mt-2 whitespace-pre-wrap font-mono text-xs text-gray-600">{entry.message}</pre>
              </details>
            </div>
          </details>
        ))}
      </div>

      {zoomedUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
          onClick={() => setZoomedUrl(null)}
        >
          <button
            type="button"
            onClick={() => setZoomedUrl(null)}
            className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-gray-0/10 text-white transition hover:bg-gray-0/20"
            aria-label="Tutup"
          >
            <PiXBold className="h-5 w-5" />
          </button>
          <img
            src={zoomedUrl}
            alt="Foto bukti (diperbesar)"
            className="max-h-full max-w-full rounded-lg object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
