"use client";

import { useState } from "react";
import CraftingLog from "./crafting-log";
import CraftingLogV2 from "./crafting-log-v2";
import CraftingV2MaterialDeposit from "./crafting-v2-material-deposit";
import CraftingV2MaterialWithdraw from "./crafting-v2-material-withdraw";
import ActivityLogList from "./activity-log-list";

type CraftingItemView = {
  _id: string;
  name: string;
  imageUrl?: string;
  batchYield: number;
  ingredients: { material: string; quantity: number }[];
};
type MaterialView = { _id: string; name: string; imageUrl?: string; centralStock?: number };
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

/** Crafting itself is just "log a craft" — Riwayat sits alongside it so the
 *  durable backup behind the webhook (see PartyStrapActivity) is actually
 *  visible somewhere, not just posted to Discord and forgotten. v2 also
 *  gets a Deposit tab for raw materials (hasil tambang) — previously the
 *  ONLY way to add material stock was an admin-only correction tool meant
 *  for fixing mistakes, not for any BOA Only member to log a real deposit —
 *  and a Withdraw (Bahan) tab for taking bahan out one at a time WITHOUT
 *  crafting anything (rusak, dipakai di luar crafting, dll), separate from
 *  the Craft tab's recipe-based consumption. */
export default function CraftingTabs({
  version,
  items,
  materials,
  activity,
  activityScopeLabel,
}: {
  version: "v1" | "v2";
  items: CraftingItemView[];
  materials: MaterialView[];
  activity: ActivityEntry[];
  activityScopeLabel: string;
}) {
  const [tab, setTab] = useState<"deposit" | "withdraw-bahan" | "craft" | "riwayat">("craft");

  const tabs = [
    ...(version === "v2" ? [{ value: "deposit" as const, label: "Deposit" }] : []),
    ...(version === "v2" ? [{ value: "withdraw-bahan" as const, label: "Withdraw (Bahan)" }] : []),
    { value: "craft" as const, label: "Craft" },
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

      {tab === "deposit" && version === "v2" && <CraftingV2MaterialDeposit materials={materials} />}
      {tab === "withdraw-bahan" && version === "v2" && <CraftingV2MaterialWithdraw materials={materials} />}
      {tab === "craft" &&
        (version === "v2" ? (
          <CraftingLogV2 items={items} materials={materials} />
        ) : (
          <CraftingLog items={items} materials={materials} />
        ))}
      {tab === "riwayat" && <ActivityLogList entries={activity} scopeLabel={activityScopeLabel} />}
    </div>
  );
}
