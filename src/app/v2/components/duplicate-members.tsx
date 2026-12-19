"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, GitMerge, Pencil, Trash2, UsersRound } from "lucide-react";
import type { DuplicateMemberGroup, DuplicateMemberRow } from "@/lib/data";
import { deleteDuplicateMember, mergeDuplicateMember, renameMember, type ActionResult } from "@/app/actions/member";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Avatar } from "./kit/section";
import { Alert, EmptyState } from "./kit/states";
import { cn } from "../lib/utils";

const ROLE_LABEL: Record<string, string> = {
  pending: "Pending",
  party_strap: "Party Strap",
  boss_strap: "Boss Strap",
  admin: "Admin",
  member: "Member BOA",
};

function formatDate(iso: string) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short", year: "numeric" }).format(new Date(iso));
}

/** How a record is referred to in button/confirm text. */
function describe(m: DuplicateMemberRow, index: number) {
  return m.discordId ? `akun Discord${m.username ? ` @${m.username}` : ""}` : `data roster #${index + 1}`;
}

type Mode = { kind: "merge"; targetId: string } | { kind: "delete" } | { kind: "rename" } | null;

function MemberRow({
  member,
  index,
  group,
  selfDiscordId,
}: {
  member: DuplicateMemberRow;
  index: number;
  group: DuplicateMemberGroup;
  selfDiscordId?: string;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(null);
  const [newName, setNewName] = useState(member.name);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  const others = group.members.map((m, i) => ({ m, i })).filter(({ m }) => m._id !== member._id);
  const isRoster = !member.discordId;
  const deleteBlock = member.discordId
    ? member.discordId === selfDiscordId
      ? "Ini akunmu sendiri."
      : member.role !== "pending"
        ? "Akun sudah disetujui — ubah role jadi Pending dulu, atau ganti namanya."
        : ""
    : "";

  function run(task: () => Promise<ActionResult>) {
    setError("");
    startTransition(async () => {
      try {
        const result = await task();
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setMode(null);
        router.refresh();
      } catch {
        // thrown = not an admin / session expired / network
        setError("Gagal — pastikan kamu masih login sebagai admin, lalu coba lagi.");
      }
    });
  }

  const target = mode?.kind === "merge" ? others.find(({ m }) => m._id === mode.targetId) : undefined;

  return (
    <div className={cn("v2-inset space-y-3", isPending && "opacity-70")}>
      <div className="flex flex-wrap items-start gap-3">
        <Avatar name={member.name} src={member.avatar} size={40} />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn("v2-act", member.discordId ? "is-craft" : "")} style={member.discordId ? undefined : { background: "var(--v2-well)", color: "var(--v2-muted)" }}>
              {member.discordId ? "Akun Discord" : "Roster · belum login"}
            </span>
            {member.username && <span className="v2-muted-fg text-xs">@{member.username}</span>}
            <span className="v2-chipline">{ROLE_LABEL[member.role] ?? member.role}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {member.isDrugMember && <span className="v2-act is-in !h-6 !text-[11px]">Anak Drug</span>}
            {member.isBoaOnly && <span className="v2-chipline">BOA Only</span>}
            {member.isBrangkas && <span className="v2-chipline">Brangkas</span>}
            {member.hasWebhook && <span className="v2-chipline">Webhook</span>}
            {member.personalItemCount > 0 && <span className="v2-chipline">Stok vest pribadi ×{member.personalItemCount}</span>}
            {member.discordId && (
              <span className="v2-chipline">
                <b>{member.activityCount}</b> aktivitas
              </span>
            )}
            <span className="v2-muted-fg">dibuat {formatDate(member.createdAt)}</span>
          </div>
        </div>
      </div>

      {mode === null && (
        <div className="flex flex-wrap items-center gap-2">
          {isRoster &&
            others.map(({ m, i }) => (
              <Button key={m._id} size="sm" variant="accent" className="h-auto min-h-9 max-w-full whitespace-normal py-1.5 text-left" onClick={() => setMode({ kind: "merge", targetId: m._id })}>
                <GitMerge /> Gabungkan ke {describe(m, i)}
              </Button>
            ))}
          <Button size="sm" variant="outline" onClick={() => { setNewName(member.name); setMode({ kind: "rename" }); }}>
            <Pencil /> Ganti nama
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setMode({ kind: "delete" })} disabled={!!deleteBlock} title={deleteBlock || undefined} className="hover:!text-[var(--v2-down)]">
            <Trash2 /> Hapus
          </Button>
        </div>
      )}
      {mode === null && deleteBlock && <p className="v2-muted-fg text-xs">Hapus dinonaktifkan: {deleteBlock}</p>}

      {mode?.kind === "merge" && target && (
        <div className="space-y-2.5">
          <Alert tone="warn" title={`Gabungkan ke ${describe(target.m, target.i)}?`}>
            <p>
              Data roster ini <b>dihapus</b>. Status anak drug, stok vest pribadi, dan webhook-nya dipindah ke {describe(target.m, target.i)} (yang sudah
              ada tidak ditimpa). Riwayat penjualan, vest, dan registry tidak berubah karena tercatat sebagai teks nama.
            </p>
          </Alert>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => run(() => mergeDuplicateMember(member._id, target.m._id))} loading={isPending}>
              <GitMerge /> Ya, gabungkan
            </Button>
            <Button size="sm" variant="outline" onClick={() => setMode(null)} disabled={isPending}>
              Batal
            </Button>
          </div>
        </div>
      )}

      {mode?.kind === "delete" && (
        <div className="space-y-2.5">
          <Alert tone="danger" title="Hapus data ini?">
            <p>
              {member.discordId
                ? "Akun Discord yang belum disetujui ini dihapus. Kalau orangnya login lagi, dia dibuat ulang sebagai Pending. "
                : "Data roster ini dihapus beserta flag dan stok vest pribadinya. "}
              Riwayat tidak berubah. Tidak bisa dibatalkan.
            </p>
          </Alert>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="destructive" onClick={() => run(() => deleteDuplicateMember(member._id))} loading={isPending}>
              <Trash2 /> Ya, hapus
            </Button>
            <Button size="sm" variant="outline" onClick={() => setMode(null)} disabled={isPending}>
              Batal
            </Button>
          </div>
        </div>
      )}

      {mode?.kind === "rename" && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => renameMember(member._id, newName));
          }}
        >
          <p className="v2-muted-fg text-xs">
            Untuk dua orang berbeda yang kebetulan senama. Riwayat lama tetap memakai nama lama (tercatat sebagai teks).
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input value={newName} onChange={(e) => setNewName(e.target.value)} aria-label="Nama baru" autoFocus className="sm:max-w-xs" />
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={!newName.trim() || newName.trim() === member.name} loading={isPending}>
                Simpan nama
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setMode(null)} disabled={isPending}>
                Batal
              </Button>
            </div>
          </div>
        </form>
      )}

      {error && <p className="text-sm text-[var(--v2-down)]">{error}</p>}
    </div>
  );
}

function GroupCard({ group, selfDiscordId }: { group: DuplicateMemberGroup; selfDiscordId?: string }) {
  const drugConflict = new Set(group.members.map((m) => m.isDrugMember)).size > 1;
  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="v2-sec-icon">
          <UsersRound className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold leading-tight">{group.name}</h2>
          <p className="v2-muted-fg text-xs">{group.members.length} data dengan nama ini</p>
        </div>
        <span className="v2-act is-out">Ganda</span>
      </div>

      {drugConflict && (
        <Alert tone="danger" title="Status anak drug-nya berbeda">
          <p>
            Salah satu ditandai anak drug, yang lain tidak. Saat jual Vest Biru, sistem mencocokkan lewat nama — hasilnya bisa salah (vest gratis +
            reimburse, atau malah bayar penuh). Gabungkan atau hapus salah satunya.
          </p>
        </Alert>
      )}

      <div className="space-y-3">
        {group.members.map((m, i) => (
          <MemberRow key={m._id} member={m} index={i} group={group} selfDiscordId={selfDiscordId} />
        ))}
      </div>
    </Card>
  );
}

export default function DuplicateMembers({ groups, selfDiscordId }: { groups: DuplicateMemberGroup[]; selfDiscordId?: string }) {
  if (groups.length === 0) {
    return (
      <EmptyState icon={<CheckCircle2 className="h-7 w-7 text-[var(--v2-up)]" />}>
        <span className="font-semibold">Tidak ada nama ganda.</span> Semua nama anggota sudah unik.
      </EmptyState>
    );
  }
  return (
    <div className="space-y-4">
      {groups.map((g) => (
        <GroupCard key={g.key} group={g} selfDiscordId={selfDiscordId} />
      ))}
    </div>
  );
}
