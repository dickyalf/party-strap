"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "./ui/data-table";
import { Thumb } from "./kit/thumb";
import { InlineNumberEditor } from "./kit/inline-number-editor";

type PriceRowItem = { _id: string; name: string; imageUrl?: string; price?: number };

/** Every barang yang dijual di Loker 8 (BOA Only), harga per item, langsung
 *  bisa diubah admin di sini. Vest Biru ikut nongol di sini juga, dengan
 *  catatan bahwa angkanya itu tarif reimburse ke BOA Only, bukan harga ke
 *  pembeli (vestnya sendiri gratis). */
export default function AdminPriceTable({
  items,
  vestItemId,
  onSave,
}: {
  items: PriceRowItem[];
  vestItemId?: string;
  onSave: (id: string, value: number) => Promise<unknown>;
}) {
  const columns: ColumnDef<PriceRowItem>[] = [
    {
      accessorKey: "name",
      header: "Nama",
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          <Thumb imageUrl={row.original.imageUrl} alt={row.original.name} size={36} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{row.original.name}</p>
            {row.original._id === vestItemId && (
              <span className="v2-tag is-primary !h-5 !px-2 !text-[10px]">Tarif reimburse — vest gratis ke pembeli</span>
            )}
          </div>
        </div>
      ),
    },
    {
      id: "price",
      header: "Harga",
      enableSorting: false,
      cell: ({ row }) => (
        <InlineNumberEditor
          initial={row.original.price ?? 0}
          onSave={(v) => onSave(row.original._id, v)}
          prefix="$"
          label={`Harga ${row.original.name}`}
          errorLabel="Harga"
        />
      ),
    },
  ];

  return <DataTable columns={columns} data={items} searchPlaceholder="Cari barang..." pageSize={8} />;
}
