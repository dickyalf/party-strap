"use client";

import { useMemo, useState } from "react";
import Loker8Sell from "./loker8-sell";
import Loker8V2Sell from "./loker8-v2-sell";
import Loker8Report from "./loker8-report";
import WeaponRegistry from "./weapon-registry";
import WeaponSnBackfill from "./weapon-sn-backfill";

type CraftingItemView = {
  _id: string;
  name: string;
  imageUrl?: string;
  price?: number;
  isPersonal?: boolean;
  isWeapon?: boolean;
  centralStock?: number;
};
type BuyerBucket = { buyerLabel: string; quantity: number; total: number; serials?: string[] };
type ItemBucket = { itemName: string; isPersonal?: boolean; quantity: number; total: number; buyers: BuyerBucket[] };
type DayBucket = { dateKey: string; dateLabel: string; total: number; items: ItemBucket[] };
type RegistryEntry = {
  _id: string;
  itemName: string;
  serialNumber: string;
  ownerName: string;
  source: "withdraw" | "manual";
  createdAt: string;
};
type IncompleteSale = {
  _id: string;
  itemName: string;
  quantity: number;
  serials?: string[];
  buyerName?: string;
  buyerLabel: string;
  createdAt: string;
};
type Seller = { _id: string; name: string };
type Registrar = { discordId: string; name: string };

/** Jualan — everything about selling to a buyer, split out of Loker 8
 *  entirely (that page is deposit/tarik-pribadi only now) since selling is
 *  the main, most important flow BOA Only actually does. Laporan Jualan
 *  and Registry Senjata live here too rather than on Loker 8, since both
 *  are downstream of sales/weapon ownership, not stock-keeping. */
export default function JualanTabs({
  version,
  items,
  memberNames,
  vestWithdrawQuantity,
  claimedVestBuyers,
  drugMemberNames,
  salesByDay,
  todayKey,
  registryEntries,
  incompleteSales,
  isAdmin,
  sellers,
  registrars,
}: {
  version: "v1" | "v2";
  items: CraftingItemView[];
  memberNames: string[];
  vestWithdrawQuantity: number;
  claimedVestBuyers: string[];
  drugMemberNames: string[];
  salesByDay: DayBucket[];
  todayKey: string;
  registryEntries: RegistryEntry[];
  incompleteSales: IncompleteSale[];
  isAdmin: boolean;
  sellers: Seller[];
  registrars: Registrar[];
}) {
  const [tab, setTab] = useState<"jual" | "laporan" | "registry">("jual");
  const weapons = useMemo(() => items.filter((i) => i.isWeapon), [items]);

  const tabs = [
    { value: "jual" as const, label: "Jual ke Pembeli" },
    { value: "laporan" as const, label: "Laporan Jualan" },
    { value: "registry" as const, label: "Registry Senjata" },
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

      {tab === "jual" &&
        (version === "v2" ? (
          <Loker8V2Sell
            items={items}
            memberNames={memberNames}
            vestWithdrawQuantity={vestWithdrawQuantity}
            claimedVestBuyers={claimedVestBuyers}
            drugMemberNames={drugMemberNames}
          />
        ) : (
          <Loker8Sell
            items={items}
            memberNames={memberNames}
            vestWithdrawQuantity={vestWithdrawQuantity}
            claimedVestBuyers={claimedVestBuyers}
            drugMemberNames={drugMemberNames}
          />
        ))}
      {tab === "laporan" && (
        <Loker8Report initialDays={salesByDay} todayKey={todayKey} isAdmin={isAdmin} sellers={sellers} />
      )}
      {tab === "registry" && (
        <div className="space-y-4">
          <WeaponSnBackfill sales={incompleteSales} />
          <WeaponRegistry
            weapons={weapons}
            initialEntries={registryEntries}
            memberNames={memberNames}
            isAdmin={isAdmin}
            registrars={registrars}
          />
        </div>
      )}
    </div>
  );
}
