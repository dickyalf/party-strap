"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Input, Text, Switch, Badge } from "rizzui";
import { PiMagnifyingGlassBold } from "react-icons/pi";

type MemberRow = { _id: string; name: string; isDrugMember?: boolean };

function Row({
  member,
  onSave,
}: {
  member: MemberRow;
  onSave: (memberId: string, value: boolean) => Promise<unknown>;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function handleChange(checked: boolean) {
    setError("");
    startTransition(async () => {
      try {
        await onSave(member._id, checked);
        router.refresh();
      } catch (err: any) {
        setError(err?.message || "Gagal menyimpan.");
      }
    });
  }

  return (
    <tr className="border-t border-gray-50">
      <td className="px-3 py-2">
        <Text className="text-sm">{member.name}</Text>
      </td>
      <td className="px-3 py-2">
        <div className="flex items-center gap-2">
          <Badge variant="flat" color={member.isDrugMember ? "success" : "secondary"}>
            {member.isDrugMember ? "Anak Drug" : "Bukan"}
          </Badge>
          <Switch checked={!!member.isDrugMember} onChange={(e) => handleChange(e.target.checked)} disabled={isPending} />
        </div>
      </td>
      <td className="px-3 py-2 text-xs text-red-600">{error}</td>
    </tr>
  );
}

/** Who's "anak drug" — the ONLY buyers who get Vest Biru free +
 *  reimbursed to the seller. Everyone else pays full price and isn't
 *  reimbursed (see recordWithdrawAndNotify/recordV2WithdrawAndNotify).
 *  Covers every Member (buyers can be anyone in the Nama picker, not just
 *  BOA Only), so this list can get long — hence the search box. */
export default function AdminDrugFlagTable({
  members,
  onSave,
}: {
  members: MemberRow[];
  onSave: (memberId: string, value: boolean) => Promise<unknown>;
}) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) => m.name.toLowerCase().includes(q));
  }, [members, query]);

  return (
    <div className="space-y-3">
      <Input
        prefix={<PiMagnifyingGlassBold className="h-4 w-4 text-gray-400" />}
        placeholder="Cari nama..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="max-w-sm"
      />
      {/* `relative` is load-bearing here: rizzui's Switch renders an
          absolutely-positioned <input> with no positioned ancestor of its
          own, so without this it escapes this element's overflow clipping
          entirely — each row's invisible input then lays out at its full
          un-clipped table position instead of being contained/scrolled,
          inflating the whole page's scrollHeight (a "phantom" scrollable
          area past the visible content, worse the more rows there are). */}
      <div className="relative max-h-96 overflow-y-auto overflow-x-hidden rounded-lg border border-gray-100 bg-gray-0">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-3 py-2">Nama</th>
              <th className="px-3 py-2">Anak Drug?</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {filtered.map((member) => (
              <Row key={member._id} member={member} onSave={onSave} />
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={3} className="px-3 py-6 text-center text-sm text-gray-400">
                  Tidak ada nama yang cocok.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
