"use client";

import { useMemo } from "react";
import { recordV2MaterialDepositResult, recordV2MaterialWithdrawResult } from "@/app/actions/crafting-v2";
import { unwrap } from "@/lib/action-result";
import { recordV2DepositResult } from "@/app/actions/loker8-v2";
import { recordDepositAndNotify } from "@/app/actions/crafting";
import { StockCart, type CartEntity } from "./stock-cart";

type MaterialView = { _id: string; name: string; imageUrl?: string; centralStock?: number };
type ItemView = { _id: string; name: string; imageUrl?: string; isPersonal?: boolean; centralStock?: number };

const toEntity = (e: { _id: string; name: string; imageUrl?: string; centralStock?: number }): CartEntity => ({
  _id: e._id,
  name: e.name,
  imageUrl: e.imageUrl,
  stock: e.centralStock,
});

/** Deposit bahan (hasil tambang) into the central stock. */
export function MaterialDepositFlow({ materials }: { materials: MaterialView[] }) {
  const entities = useMemo(() => materials.map(toEntity), [materials]);
  return (
    <StockCart
      scope="mat-deposit"
      entities={entities}
      noun="bahan"
      title="Cart Deposit Bahan"
      mode="deposit"
      defaultKeterangan="Hasil Tambang"
      requireKeterangan={false}
      keteranganPlaceholder="Hasil Tambang"
      emptyText="Belum ada bahan."
      submit={async ({ keterangan, rows, photoUrl, submissionId }) =>
        unwrap(await recordV2MaterialDepositResult({
          keterangan,
          items: rows.map((r) => ({ materialId: r.id, quantity: r.quantity })),
          photoUrl,
          submissionId,
        }))
      }
    />
  );
}

/** Withdraw bahan straight out of the central stock (rusak, dipakai di luar
 *  crafting, dll) — Keterangan is required. */
export function MaterialWithdrawFlow({ materials }: { materials: MaterialView[] }) {
  const entities = useMemo(() => materials.map(toEntity), [materials]);
  return (
    <StockCart
      scope="mat-withdraw"
      entities={entities}
      noun="bahan"
      title="Cart Withdraw Bahan"
      mode="withdraw"
      defaultKeterangan=""
      requireKeterangan
      keteranganPlaceholder="Misal: rusak, dipakai di luar crafting, dll"
      emptyText="Belum ada bahan."
      submit={async ({ keterangan, rows, photoUrl, submissionId }) =>
        unwrap(await recordV2MaterialWithdrawResult({
          keterangan,
          items: rows.map((r) => ({ materialId: r.id, quantity: r.quantity })),
          photoUrl,
          submissionId,
        }))
      }
    />
  );
}

/** Loker 8 deposit — vests (isPersonal) aren't offered here. */
export function Loker8DepositFlow({ items }: { items: ItemView[] }) {
  const entities = useMemo(() => items.filter((i) => !i.isPersonal).map(toEntity), [items]);
  return (
    <StockCart
      scope="l8-deposit"
      entities={entities}
      noun="barang"
      title="Cart Deposit"
      mode="deposit"
      defaultKeterangan="RESTOK"
      requireKeterangan={false}
      keteranganPlaceholder="RESTOK"
      emptyText="Belum ada resep crafting yang ditambahkan."
      submit={async ({ keterangan, rows, photoUrl, submissionId }) =>
        unwrap(await recordV2DepositResult({
          keterangan,
          items: rows.map((r) => ({ itemId: r.id, quantity: r.quantity })),
          photoUrl,
          submissionId,
        }))
      }
    />
  );
}

/** v1 (stok manual) Loker 8 deposit: members type their own stock figure and
 *  choose whether it's counted before or after the deposit. */
export function Loker8ManualDepositFlow({ items }: { items: ItemView[] }) {
  const entities = useMemo(() => items.filter((i) => !i.isPersonal).map(toEntity), [items]);
  return (
    <StockCart
      scope="l8-deposit-manual"
      entities={entities}
      noun="barang"
      title="Cart Deposit Loker 8"
      mode="deposit"
      manual={{ verb: "didepo" }}
      defaultKeterangan="RESTOK"
      requireKeterangan={false}
      keteranganPlaceholder="RESTOK"
      emptyText="Belum ada resep crafting yang ditambahkan."
      submit={({ keterangan, rows, photoUrl, stockMode }) =>
        recordDepositAndNotify({
          type: "deposit",
          mode: stockMode ?? "sesudah",
          keterangan,
          items: rows.map((r) => ({ itemId: r.id, quantity: r.quantity, currentStock: r.currentStock })),
          photoUrl,
        })
      }
    />
  );
}
