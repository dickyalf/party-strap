"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { Ban, MoreHorizontal, Pencil, RotateCcw, Trash2, UserX } from "lucide-react";
import type { ActionResult } from "@/app/actions/member";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { DataTable } from "./ui/data-table";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { Avatar } from "./kit/section";
import { Flyout } from "./kit/flyout";
import { InlineError } from "./kit/states";

type AssignableRole = "pending" | "party_strap" | "boss_strap";

type MemberRow = {
  _id: string;
  name: string;
  username?: string;
  avatar?: string;
  discordId: string;
  role: string;
  isBoaOnly?: boolean;
  /** access switched off by an admin — role and history are kept */
  accessStatus?: "disabled" | "rejected";
};

type AccessAction = "reject" | "disable" | "restore";
type SaveAccess = (memberId: string, action: AccessAction) => Promise<ActionResult>;
type DeleteAccount = (memberId: string) => Promise<ActionResult>;
type SaveRole = (memberId: string, role: string) => Promise<ActionResult>;
type SaveName = (memberId: string, name: string) => Promise<ActionResult>;

const ROLE_LABELS: Record<AssignableRole, string> = {
  pending: "Pending",
  party_strap: "Party Strap",
  boss_strap: "Boss Strap",
};

/** Name + @username, with a pencil to rename in place. Anyone who can open
 *  this page (admin / boss_strap) can rename any row, including admins. */
function NameCell({ member, onRename }: { member: MemberRow; onRename: SaveName }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(member.name);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function submit() {
    setError("");
    startTransition(async () => {
      try {
        const result = await onRename(member._id, value);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setEditing(false);
        router.refresh();
      } catch {
        setError("Gagal — pastikan kamu masih login sebagai admin, lalu coba lagi.");
      }
    });
  }

  if (editing) {
    return (
      <form
        className="space-y-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setEditing(false);
                setError("");
              }
            }}
            aria-label={`Nama baru untuk ${member.name}`}
            autoFocus
            className="h-9 w-48"
          />
          <Button type="submit" size="sm" loading={isPending} disabled={!value.trim() || value.trim() === member.name}>
            Simpan
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isPending}
            onClick={() => {
              setEditing(false);
              setError("");
            }}
          >
            Batal
          </Button>
        </div>
        <p className="v2-muted-fg text-xs">Riwayat lama tetap tercatat dengan nama lama.</p>
        {error && <p className="text-xs text-[var(--v2-down)]">{error}</p>}
      </form>
    );
  }

  return (
    <div className="group flex items-center gap-3">
      <Avatar name={member.name} src={member.avatar} size={36} />
      <div className="flex min-w-0 flex-col">
        <span className="truncate font-semibold">{member.name}</span>
        {member.username && <span className="v2-muted-fg text-xs">@{member.username}</span>}
      </div>
      <button
        type="button"
        onClick={() => {
          setValue(member.name);
          setEditing(true);
        }}
        aria-label={`Ganti nama ${member.name}`}
        title="Ganti nama"
        className="v2-ring ml-1 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--v2-muted)] transition-all duration-200 hover:bg-[var(--v2-well)] hover:text-[var(--v2-text)] active:scale-90"
      >
        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

function RoleEditor({ member, onSave }: { member: MemberRow; onSave: SaveRole }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [role, setRole] = useState<string>(member.role || "pending");

  function save(nextRole: AssignableRole) {
    const prevRole = role;
    setError("");
    setRole(nextRole);
    startTransition(async () => {
      try {
        const result = await onSave(member._id, nextRole);
        if (!result.ok) {
          setRole(prevRole);
          setError(result.error);
          return;
        }
        router.refresh();
      } catch {
        setRole(prevRole);
        setError("Gagal menyimpan — coba lagi.");
      }
    });
  }

  /** "admin" is a BOA-side role — never assigned from Party Strap, and picking
   *  anything in the Select would silently demote them. Show it read-only.
   *  "member" (BOA) stays editable so it can be promoted into a Party Strap
   *  role, it just has no matching option until then. */
  if (member.role === "admin") {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Badge variant="outline">Admin</Badge>
        <span className="v2-muted-fg text-xs">Role dikelola di BOA — tidak bisa diubah dari sini.</span>
      </div>
    );
  }

  // Party Strap is always BOA Only (set automatically with the role). A flag
  // carried over from the BOA side on another role is still shown, until the
  // role is changed.
  const boaOnly = role === "party_strap" || (role === member.role && !!member.isBoaOnly);

  const blocked = member.accessStatus;

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Badge variant={role === "pending" || !(role in ROLE_LABELS) ? "default" : "accent"}>{ROLE_LABELS[role as AssignableRole] ?? "Member BOA"}</Badge>
      {blocked && (
        <span className={`v2-act ${blocked === "rejected" ? "is-out" : "is-warn"}`} title="Aktifkan kembali lewat menu ⋯ untuk mengubah role">
          {blocked === "rejected" ? "Ditolak" : "Nonaktif"}
        </span>
      )}
      <Select value={role in ROLE_LABELS ? role : ""} onValueChange={(v) => save(v as AssignableRole)}>
        <SelectTrigger className="h-9 min-h-0 w-40" disabled={isPending || !!blocked} aria-label={`Role untuk ${member.name}`}>
          <SelectValue placeholder="Pilih role…" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="pending">Pending</SelectItem>
          <SelectItem value="party_strap">Party Strap</SelectItem>
          <SelectItem value="boss_strap">Boss Strap</SelectItem>
        </SelectContent>
      </Select>
      {boaOnly && <span className="v2-chipline">BOA Only</span>}
      {error && <span className="text-xs text-[var(--v2-down)]">{error}</span>}
    </div>
  );
}

const CONFIRM_COPY = {
  reject: {
    title: (n: string) => `Tolak ${n}?`,
    action: "Tolak",
    body: (
      <>
        <p>Akun ini tidak akan bisa membuka aplikasi dan hilang dari antrean persetujuan. Saat login, dia melihat bahwa pendaftarannya ditolak — bukan antrean baru.</p>
        <p className="v2-muted-fg">Bisa dibatalkan kapan saja lewat menu ⋯ → Aktifkan kembali.</p>
      </>
    ),
  },
  disable: {
    title: (n: string) => `Nonaktifkan ${n}?`,
    action: "Nonaktifkan",
    body: (
      <>
        <p>Aksesnya ke aplikasi ditutup mulai permintaan berikutnya — dia tidak perlu login ulang untuk merasakannya. Role dan semua riwayatnya tetap tersimpan.</p>
        <p className="v2-muted-fg">Bisa dibatalkan kapan saja lewat menu ⋯ → Aktifkan kembali.</p>
      </>
    ),
  },
  delete: {
    title: (n: string) => `Hapus akun ${n}?`,
    action: "Hapus akun",
    body: (
      <>
        <p>
          <b>Tidak bisa dibatalkan.</b> Riwayat jualan, aktivitas, dan registry tetap ada (tercatat dengan namanya). Yang ikut hilang: stok pribadi (Vest), status anak drug, dan webhook milik akun ini.
        </p>
        <p className="v2-muted-fg">Kalau dia login Discord lagi, dia muncul sebagai akun baru berstatus Pending. Mau menutup akses saja? Pakai Nonaktifkan atau Tolak.</p>
      </>
    ),
  },
} as const;

type ConfirmKind = keyof typeof CONFIRM_COPY;

/** "⋯" menu on a row: close the account (Tolak for a Pending sign-up,
 *  Nonaktifkan for an approved one), reopen it, or delete it. Not offered for
 *  the signed-in admin's own row, for "admin" (BOA-managed) or for the legacy
 *  BOA "member" role — those must stay out of reach, and the server refuses
 *  them too. */
function AccessMenu({
  member,
  isSelf,
  onAccess,
  onDelete,
}: {
  member: MemberRow;
  isSelf: boolean;
  onAccess: SaveAccess;
  onDelete: DeleteAccount;
}) {
  const router = useRouter();
  const trigger = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmKind | null>(null);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  if (isSelf) return <span className="v2-chipline v2-rowact">Akunmu</span>;
  if (!["pending", "party_strap", "boss_strap"].includes(member.role)) return null;

  const blocked = !!member.accessStatus;
  const closeKind: ConfirmKind = member.role === "pending" ? "reject" : "disable";

  function run(fn: () => Promise<ActionResult>) {
    setError("");
    startTransition(async () => {
      try {
        const result = await fn();
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setConfirm(null);
        router.refresh();
      } catch {
        setError("Gagal — pastikan kamu masih login sebagai admin, lalu coba lagi.");
      }
    });
  }

  function confirmNow() {
    if (confirm === "delete") run(() => onDelete(member._id));
    else if (confirm) run(() => onAccess(member._id, confirm));
  }

  const copy = confirm ? CONFIRM_COPY[confirm] : null;

  return (
    <div className="v2-rowact flex items-center justify-end gap-2">
      {error && !confirm && <span className="max-w-[16rem] text-right text-xs text-[var(--v2-down)]">{error}</span>}
      <Button
        ref={trigger}
        type="button"
        variant="ghost"
        size="icon"
        loading={isPending && !confirm}
        aria-label={`Aksi untuk ${member.name}`}
        aria-haspopup="menu"
        aria-expanded={menu}
        onClick={() => setMenu((m) => !m)}
      >
        <MoreHorizontal />
      </Button>

      {menu && (
        <Flyout anchor={trigger} placement="bottom" label={`Aksi untuk ${member.name}`} onClose={() => setMenu(false)}>
          {blocked ? (
            <button
              type="button"
              role="menuitem"
              className="v2-navmenu-item"
              onClick={() => {
                setMenu(false);
                run(() => onAccess(member._id, "restore"));
              }}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" /> Aktifkan kembali
            </button>
          ) : (
            <button
              type="button"
              role="menuitem"
              className="v2-navmenu-item"
              onClick={() => {
                setMenu(false);
                setError("");
                setConfirm(closeKind);
              }}
            >
              {closeKind === "reject" ? <UserX className="h-4 w-4" aria-hidden="true" /> : <Ban className="h-4 w-4" aria-hidden="true" />}
              {closeKind === "reject" ? "Tolak pendaftaran" : "Nonaktifkan akun"}
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className="v2-navmenu-item is-danger"
            onClick={() => {
              setMenu(false);
              setError("");
              setConfirm("delete");
            }}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" /> Hapus akun…
          </button>
        </Flyout>
      )}

      <Dialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open && !isPending) {
            setConfirm(null);
            setError("");
          }
        }}
      >
        <DialogContent>
          {copy && (
            <>
              <DialogTitle>{copy.title(member.name)}</DialogTitle>
              <DialogDescription asChild>
                <div className="space-y-2 text-sm">{copy.body}</div>
              </DialogDescription>
              <div className="mt-3">
                <InlineError>{error}</InlineError>
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <Button type="button" variant="outline" disabled={isPending} onClick={() => setConfirm(null)}>
                  Batal
                </Button>
                <Button type="button" variant={confirm === "delete" ? "destructive" : "default"} loading={isPending} onClick={confirmNow}>
                  {copy.action}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Discord-login members — approve a pending login into party_strap /
 *  boss_strap (party_strap is automatically BOA Only), rename anyone, and close
 *  or delete accounts (Tolak / Nonaktifkan / Hapus). The
 *  web equivalent of the Discord bot's /add command. Covers every logged-in
 *  member, so search + pagination (via DataTable) replaces a manual scroll
 *  list. */
export default function AdminRoleTable({
  members,
  currentDiscordId,
  onSave,
  onRename,
  onAccess,
  onDelete,
}: {
  members: MemberRow[];
  /** the signed-in admin — their own row gets no close/delete menu */
  currentDiscordId?: string;
  onSave: SaveRole;
  onRename: SaveName;
  onAccess: SaveAccess;
  onDelete: DeleteAccount;
}) {
  const columns: ColumnDef<MemberRow>[] = [
    { accessorKey: "name", header: "Nama", cell: ({ row }) => <NameCell key={`${row.original._id}:${row.original.name}`} member={row.original} onRename={onRename} /> },
    {
      id: "role",
      header: "Role",
      enableSorting: false,
      cell: ({ row }) => <RoleEditor key={`${row.original._id}:${row.original.role}:${row.original.accessStatus ?? ""}`} member={row.original} onSave={onSave} />,
    },
    {
      id: "actions",
      header: () => <span className="sr-only">Aksi</span>,
      enableSorting: false,
      cell: ({ row }) => (
        <AccessMenu
          key={`${row.original._id}:${row.original.role}:${row.original.accessStatus ?? ""}`}
          member={row.original}
          isSelf={!!currentDiscordId && row.original.discordId === currentDiscordId}
          onAccess={onAccess}
          onDelete={onDelete}
        />
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      data={members}
      searchPlaceholder="Cari nama atau username..."
      emptyMessage="Belum ada yang login lewat Discord."
      pageSize={8}
    />
  );
}
