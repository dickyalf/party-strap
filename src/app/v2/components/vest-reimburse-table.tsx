"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "./ui/data-table";

type SellerRow = { discordId: string; sellerName: string; quantity: number; total: number };

function formatRupiah(amount: number) {
  return `$${amount.toLocaleString("id-ID")}`;
}

const columns: ColumnDef<SellerRow>[] = [
  {
    accessorKey: "sellerName",
    header: "Nama",
    cell: ({ getValue }) => (
      <span className="flex items-center gap-2.5">
        <span className="v2-avatar" aria-hidden="true">
          {getValue<string>().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("")}
        </span>
        <span className="font-semibold">{getValue<string>()}</span>
      </span>
    ),
  },
  {
    accessorKey: "quantity",
    header: "Vest Terjual",
    cell: ({ getValue }) => <span className="v2-chipline">×<b>{getValue<number>()}</b></span>,
  },
  {
    accessorKey: "total",
    header: "Reimburse",
    cell: ({ getValue }) => <span className="v2-act is-in v2-mono">{formatRupiah(getValue<number>())}</span>,
  },
];

/** `ColumnDef.cell` entries are functions — Next.js can't serialize those
 *  across the server/client boundary, so the columns array (and the
 *  DataTable it feeds) has to live in a client component, not be built
 *  inline in the server page and handed down as a prop. */
export default function VestReimburseTable({ data }: { data: SellerRow[] }) {
  return <DataTable columns={columns} data={data} searchPlaceholder="Cari nama..." emptyMessage="Belum ada jualan vest minggu ini." />;
}
