"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "./ui/data-table";
import { Thumb } from "./kit/thumb";
import { InlineNumberEditor } from "./kit/inline-number-editor";

type StockRowItem = { _id: string; name: string; imageUrl?: string; centralStock?: number };

/** Shared by the Loker 8 and Crafting admin sections — a searchable,
 *  paginated table of items/materials with an editable centralStock value
 *  per row, for correcting v2's stock by hand. */
export default function AdminStockTable({ items, onSave }: { items: StockRowItem[]; onSave: (id: string, value: number) => Promise<unknown> }) {
  const columns: ColumnDef<StockRowItem>[] = [
    {
      accessorKey: "name",
      header: "Nama",
      cell: ({ row }) => {
        const stock = row.original.centralStock ?? 0;
        return (
          <div className="flex items-center gap-3">
            <Thumb imageUrl={row.original.imageUrl} alt={row.original.name} size={36} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{row.original.name}</p>
              {stock <= 0 ? (
                <span className="v2-act is-out !h-5 !text-[10px]">Habis</span>
              ) : stock < 10 ? (
                <span className="v2-tag is-warn !h-5 !px-2 !text-[10px]">Menipis</span>
              ) : null}
            </div>
          </div>
        );
      },
    },
    {
      id: "stock",
      header: "Stok",
      enableSorting: false,
      cell: ({ row }) => (
        <InlineNumberEditor
          initial={row.original.centralStock ?? 0}
          onSave={(v) => onSave(row.original._id, v)}
          suffix="pcs"
          label={`Stok ${row.original.name}`}
          errorLabel="Stok"
        />
      ),
    },
  ];

  return <DataTable columns={columns} data={items} searchPlaceholder="Cari nama..." pageSize={8} />;
}
