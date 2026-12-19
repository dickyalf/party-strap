"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { Ban, Check, Hourglass, Loader2, LogOut, PowerOff, RefreshCw, UserX } from "lucide-react";
import { Avatar } from "@/app/v2/components/kit/section";
import { cn } from "@/app/v2/lib/utils";

/** Why this login can't open the app yet. "pending" is the normal wait for an
 *  admin; the other three are an admin having closed the account. */
export type PendingStatus = "pending" | "disabled" | "rejected" | "removed";

type Copy = {
  icon: React.ComponentType<{ className?: string }>;
  danger: boolean;
  title: string;
  sub: string;
  tag: string;
  tagTone: "is-warn" | "is-out";
  body: React.ReactNode;
  /** wording of step 2 in the progress list; none = no list */
  step?: string;
  /** can the admin undo this? then "Cek lagi" is useful */
  recheck: boolean;
  stillText: string;
};

const COPY: Record<PendingStatus, Copy> = {
  pending: {
    icon: Hourglass,
    danger: false,
    title: "Menunggu persetujuan",
    sub: "Login Discord kamu sudah berhasil.",
    tag: "Belum ada akses",
    tagTone: "is-warn",
    body: (
      <>
        Akunmu belum diberi akses ke aplikasi. Hubungi admin crew supaya akunmu di-approve, lalu tekan <b className="text-[var(--v2-text)]">Cek lagi</b>.
      </>
    ),
    step: "Admin menyetujui akunmu",
    recheck: true,
    stillText: "Belum disetujui. Coba lagi sebentar lagi.",
  },
  disabled: {
    icon: PowerOff,
    danger: false,
    title: "Akun dinonaktifkan",
    sub: "Aksesmu sedang ditutup oleh admin.",
    tag: "Nonaktif",
    tagTone: "is-warn",
    body: (
      <>
        Akun Discord-mu terdaftar, tapi aksesnya dinonaktifkan. Hubungi admin crew kalau menurutmu ini keliru — begitu diaktifkan lagi, tekan <b className="text-[var(--v2-text)]">Cek lagi</b>.
      </>
    ),
    step: "Admin mengaktifkan akunmu lagi",
    recheck: true,
    stillText: "Akunmu masih dinonaktifkan.",
  },
  rejected: {
    icon: Ban,
    danger: true,
    title: "Pendaftaran ditolak",
    sub: "Admin menolak permintaan aksesmu.",
    tag: "Ditolak",
    tagTone: "is-out",
    body: <>Kalau menurutmu ini keliru, hubungi admin crew. Kalau mereka membukanya lagi, tekan <b className="text-[var(--v2-text)]">Cek lagi</b>.</>,
    recheck: true,
    stillText: "Pendaftaranmu masih ditolak.",
  },
  removed: {
    icon: UserX,
    danger: true,
    title: "Akun dihapus",
    sub: "Admin menghapus akunmu dari Party Strap.",
    tag: "Dihapus",
    tagTone: "is-out",
    body: <>Akun ini sudah tidak terdaftar. Keluar dulu, lalu masuk lagi lewat Discord kalau ingin mendaftar ulang — kamu akan masuk antrean persetujuan sebagai akun baru.</>,
    recheck: false,
    stillText: "",
  },
};

/** Shown to anyone who signed in with Discord but can't open the app: still
 *  waiting for a role, or switched off / turned down / deleted by an admin.
 *  "Cek lagi" re-reads the session on the server (the role and access are
 *  looked up fresh every time) — once an admin has approved or re-enabled the
 *  account, the page itself redirects into the app. */
export default function PendingView({ name, image, status = "pending" }: { name: string; image?: string; status?: PendingStatus }) {
  const router = useRouter();
  const [checking, startCheck] = useTransition();
  const [checkedOnce, setCheckedOnce] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const copy = COPY[status];
  const Icon = copy.icon;

  function recheck() {
    startCheck(() => {
      router.refresh();
      setCheckedOnce(true);
    });
  }

  async function leave() {
    setLeaving(true);
    try {
      await signOut({ callbackUrl: "/login" });
    } catch {
      setLeaving(false);
    }
  }

  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 place-items-center pb-10 pt-2">
      <section aria-labelledby="pending-title" className="v2-land v2-card v2-login-card p-6 sm:p-8" style={{ "--v2-i": 0, maxWidth: 480, justifySelf: "center" } as React.CSSProperties}>
        <div className="flex items-center gap-3">
          <span className={cn("v2-login-seal v2-pending-seal", copy.danger && "is-danger")} aria-hidden="true">
            <Icon className="h-5 w-5" />
          </span>
          <div>
            <h1 id="pending-title" className="text-xl font-bold leading-tight">
              {copy.title}
            </h1>
            <p className="v2-muted-fg text-sm">{copy.sub}</p>
          </div>
        </div>

        <div className="v2-pending-who mt-6">
          <Avatar name={name} src={image} size={40} />
          <span className="min-w-0 flex-1">
            <b className="block truncate text-sm">{name}</b>
            <span className="v2-muted-fg text-xs">Akun Discord</span>
          </span>
          <span className={cn("v2-act", copy.tagTone)}>{copy.tag}</span>
        </div>

        <p className="v2-muted-fg mt-5 text-sm leading-relaxed">{copy.body}</p>

        {copy.step && (
          <ol className="v2-login-steps mt-6">
            <li className="is-done">
              <b>
                <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
              </b>
              <span>Masuk lewat Discord</span>
            </li>
            <li className="is-now" aria-current="step">
              <b>2</b>
              <span>{copy.step}</span>
            </li>
            <li>
              <b>3</b>
              <span>Aplikasi terbuka otomatis</span>
            </li>
          </ol>
        )}

        <div className={cn("mt-6 grid gap-3", copy.recheck ? "grid-cols-2" : "grid-cols-1")}>
          {copy.recheck && (
            <button type="button" onClick={recheck} disabled={checking} className="v2-pbtn is-primary v2-ring">
              <RefreshCw className={cn("h-4 w-4", checking && "animate-spin")} aria-hidden="true" />
              Cek lagi
            </button>
          )}
          <button type="button" onClick={leave} disabled={leaving} className={cn("v2-pbtn v2-ring", !copy.recheck && "is-primary")}>
            {leaving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <LogOut className="h-4 w-4" aria-hidden="true" />}
            Keluar
          </button>
        </div>

        {copy.recheck && (
          <p className="v2-muted-fg mt-3 min-h-[18px] text-center text-xs" role="status" aria-live="polite">
            {checking ? "Memeriksa…" : checkedOnce ? copy.stillText : ""}
          </p>
        )}
      </section>
    </main>
  );
}
