"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "./ui/badge";
import { Switch } from "./ui/switch";
import { DataTable } from "./ui/data-table";
import { Avatar } from "./kit/section";

type MemberRow = { _id: string; name: string; isDrugMember?: boolean };

function DrugFlagEditor({ member, onSave }: { member: MemberRow; onSave: (memberId: string, value: boolean) => Promise<unknown> }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [checked, setChecked] = useState(!!member.isDrugMember);

  function handleChange(next: boolean) {
    setError("");
    setChecked(next);
    startTransition(async () => {
      try {
        await onSave(member._id, next);
        router.refresh();
      } catch (err: any) {
        setChecked(!next);
        setError(err?.message || "Gagal menyimpan.");
      }
    });
  }

  return (
    <div className="flex items-center gap-2">
      <Badge variant={checked ? "accent" : "default"}>{checked ? "Anak Drug" : "Bukan"}</Badge>
      <Switch checked={checked} onCheckedChange={handleChange} disabled={isPending} aria-label={`Tandai ${member.name} sebagai anak drug`} />
      {error && <span className="text-xs text-[var(--v2-down)]">{error}</span>}
    </div>
  );
}

type Filter = "all" | "drug" | "non";

/** Who's "anak drug" — the ONLY buyers who get Vest Biru free + reimbursed
 *  to the seller. Covers every Member, so this list can get long: besides the
 *  DataTable's search + pagination, a status filter narrows it to the ones
 *  already ticked ("Anak Drug") or still to decide ("Belum"). The filter
 *  follows the saved state, so a row leaves "Belum" once its switch saves. */
export default function AdminDrugFlagTable({ members, onSave }: { members: MemberRow[]; onSave: (memberId: string, value: boolean) => Promise<unknown> }) {
  const [filter, setFilter] = useState<Filter>("all");
  const drugCount = useMemo(() => members.filter((m) => m.isDrugMember).length, [members]);
  const shown = useMemo(
    () => (filter === "all" ? members : members.filter((m) => (filter === "drug" ? !!m.isDrugMember : !m.isDrugMember))),
    [members, filter],
  );

  const options: { id: Filter; label: string; count: number }[] = [
    { id: "all", label: "Semua", count: members.length },
    { id: "drug", label: "Anak Drug", count: drugCount },
    { id: "non", label: "Belum", count: members.length - drugCount },
  ];

  const columns: ColumnDef<MemberRow>[] = [
    {
      accessorKey: "name",
      header: "Nama",
      cell: ({ row }) => (
        <span className="flex items-center gap-2.5">
          <Avatar name={row.original.name} size={30} />
          <span className="font-semibold">{row.original.name}</span>
        </span>
      ),
    },
    {
      id: "isDrugMember",
      header: "Anak Drug?",
      enableSorting: false,
      cell: ({ row }) => <DrugFlagEditor key={`${row.original._id}:${row.original.isDrugMember ? 1 : 0}`} member={row.original} onSave={onSave} />,
    },
  ];

  return (
    <DataTable
      columns={columns}
      data={shown}
      searchPlaceholder="Cari nama..."
      emptyMessage={filter === "drug" ? "Belum ada yang ditandai anak drug." : filter === "non" ? "Semua nama sudah ditandai anak drug." : "Tidak ada nama yang cocok."}
      pageSize={8}
      toolbar={
        <div className="v2-seg" role="radiogroup" aria-label="Filter status anak drug">
          {options.map((o) => (
            <button key={o.id} type="button" role="radio" aria-checked={filter === o.id} aria-pressed={filter === o.id} onClick={() => setFilter(o.id)}>
              {o.label}
              <span className="v2-mono text-[11px] opacity-70">{o.count}</span>
            </button>
          ))}
        </div>
      }
    />
  );
}
