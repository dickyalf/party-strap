"use client";

import { useMemo, useState } from "react";
import Loker8Log from "./loker8-log";
import Loker8WithdrawPersonal from "./loker8-withdraw-personal";
import Loker8V2Deposit from "./loker8-v2-deposit";
import Loker8V2WithdrawPersonal from "./loker8-v2-withdraw-personal";
import ActivityLogList from "./activity-log-list";

const FREE_VEST_NAME = "Vest Biru";

type CraftingItemView = {
  _id: string;
  name: string;
  imageUrl?: string;
  price?: number;
  isPersonal?: boolean;
  isWeapon?: boolean;
  centralStock?: number;
};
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

/** Loker 8 itself is just Deposit/Tarik (Pemakaian Pribadi/Custom) now —
 *  selling to a buyer lives on its own page (jualan-tabs.tsx) since that's
 *  the main, most important flow and gets confused with plain
 *  stock-keeping if they share a tab bar. Deposit swaps between v1
 *  (manual-stock-typed) and v2 (centralized/synced stock) based on the
 *  admin-controlled global `version`. */
export default function Loker8Tabs({
  version,
  items,
  personalStock,
  activity,
  activityScopeLabel,
}: {
  version: "v1" | "v2";
  items: CraftingItemView[];
  personalStock: Record<string, number>;
  activity: ActivityEntry[];
  activityScopeLabel: string;
}) {
  const [tab, setTab] = useState<"deposit" | "tarik" | "riwayat">("deposit");
  // Tarik Pribadi/Custom never deals with Vest Biru — it can only ever
  // come out via Jualan. v1 still supports OTHER personal items (Vest
  // Merah/Kuning, tracked via personalStock); v2 doesn't support any
  // personal item at all yet except Vest Biru (which is Jualan-only
  // anyway), so those never show up there.
  const personalWithdrawItemsV1 = useMemo(() => items.filter((i) => i.name !== FREE_VEST_NAME), [items]);
  const personalWithdrawItemsV2 = useMemo(() => items.filter((i) => !i.isPersonal), [items]);

  const tabs = [
    { value: "deposit" as const, label: "Deposit" },
    { value: "tarik" as const, label: "Withdraw" },
    { value: "riwayat" as const, label: "Riwayat" },
  ];

  return (
    <div className="space-y-4">
      <div className="inline-flex flex-wrap rounded-lg border border-gray-200 bg-gray-50 p-1">
        {tabs.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setTab(opt.value)}
            className={`rounded-md px-4 py-1.5 text-sm font-medium transition ${
              tab === opt.value ? "bg-gray-0 text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {tab === "deposit" &&
        (version === "v2" ? <Loker8V2Deposit items={items} /> : <Loker8Log items={items} />)}
      {tab === "tarik" &&
        (version === "v2" ? (
          <Loker8V2WithdrawPersonal items={personalWithdrawItemsV2} />
        ) : (
          <Loker8WithdrawPersonal items={personalWithdrawItemsV1} personalStock={personalStock} />
        ))}
      {tab === "riwayat" && <ActivityLogList entries={activity} scopeLabel={activityScopeLabel} />}
    </div>
  );
}
