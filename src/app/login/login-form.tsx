"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { PiDiscordLogoDuotone } from "react-icons/pi";
import { Archive, Crosshair, FileBarChart, Hammer, Loader2, ShieldCheck, type LucideIcon } from "lucide-react";
import { Alert } from "@/app/v2/components/kit/states";
import { cn } from "@/app/v2/lib/utils";
import { landingFor } from "./landing";

const ERROR_MESSAGES: Record<string, string> = {
  AccessDenied: "Akun Discord ini belum terdaftar.",
  OAuthSignin: "Login Discord dibatalkan atau gagal dimulai. Coba lagi.",
  OAuthCallback: "Login Discord dibatalkan atau gagal. Coba lagi.",
  Callback: "Login Discord dibatalkan atau gagal. Coba lagi.",
  Default: "Gagal masuk. Coba lagi.",
};

const FEATURES: { title: string; sub: string; icon: LucideIcon; tone: "mint" | "sky" | "lemon" | "coral" }[] = [
  { title: "Loker 8", sub: "Deposit, withdraw, stok", icon: Archive, tone: "mint" },
  { title: "Crafting", sub: "Resep, bahan, kalkulator", icon: Hammer, tone: "sky" },
  { title: "Laporan Jualan", sub: "Harian, per pembeli", icon: FileBarChart, tone: "lemon" },
  { title: "Registry Senjata", sub: "Serial number & pemilik", icon: Crosshair, tone: "coral" },
];

export default function LoginForm() {
  const searchParams = useSearchParams();
  const rawCallback = searchParams.get("callbackUrl");
  const errorCode = searchParams.get("error");
  const error = errorCode ? ERROR_MESSAGES[errorCode] || ERROR_MESSAGES.Default : "";

  const [busy, setBusy] = useState(false);

  async function handleSignIn() {
    setBusy(true);
    try {
      // resolved on click (not render) so it can compare against the real origin
      await signIn("discord", { callbackUrl: landingFor(rawCallback, window.location.origin) });
    } catch {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-x-14 gap-y-8 pb-10 pt-2 lg:grid-cols-[1.12fr_1fr] lg:grid-rows-[auto_auto] lg:content-center">
      <section className="v2-land lg:self-end" style={{ "--v2-i": 0 } as React.CSSProperties}>
        <p className="v2-label mb-3">Tracker Party Strap</p>
        <h1 className="text-[34px] font-bold leading-[1.08] tracking-tight sm:text-5xl">
          Satu tempat untuk Loker 8, Crafting, dan <span className="v2-login-accent">Jualan</span>.
        </h1>
        <p className="v2-muted-fg mt-4 max-w-md text-[15px] leading-relaxed">
          Catat deposit dan withdraw, hitung crafting, pantau stok, sampai lihat laporan jualan — semuanya tersinkron untuk seluruh crew.
        </p>
      </section>

      <section
        aria-labelledby="login-title"
        className="v2-land v2-card v2-login-card p-6 sm:p-8 lg:row-span-2 lg:row-start-1 lg:col-start-2"
        style={{ "--v2-i": 2 } as React.CSSProperties}
      >
        <div className="flex items-center gap-3">
          <span className="v2-login-seal" aria-hidden="true">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h2 id="login-title" className="text-xl font-bold leading-tight">
              Masuk
            </h2>
            <p className="v2-muted-fg text-sm">Pakai akun Discord kamu.</p>
          </div>
        </div>

        {error && (
          <Alert tone="danger" className="mt-5">
            {error}
          </Alert>
        )}

        <button type="button" onClick={handleSignIn} disabled={busy} className={cn("v2-discord v2-ring mt-6", busy && "is-busy")}>
          {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <PiDiscordLogoDuotone className="v2-discord-ico h-6 w-6" aria-hidden="true" />}
          <span>{busy ? "Mengalihkan ke Discord…" : "Masuk dengan Discord"}</span>
        </button>

        <ol className="v2-login-steps mt-6">
          <li>
            <b>1</b>
            <span>Masuk lewat Discord</span>
          </li>
          <li>
            <b>2</b>
            <span>Akun baru disetujui admin dulu</span>
          </li>
          <li>
            <b>3</b>
            <span>Mulai catat bareng crew</span>
          </li>
        </ol>
      </section>

      <ul className="grid grid-cols-2 gap-3 lg:self-start" aria-label="Fitur">
        {FEATURES.map((f, i) => (
          <li
            key={f.title}
            className={cn("v2-tile v2-login-feat v2-land p-4", `v2-tile-${f.tone}`)}
            style={{ "--v2-i": 3 + i } as React.CSSProperties}
          >
            <f.icon className="mb-3 h-5 w-5 opacity-75" aria-hidden="true" />
            <p className="text-sm font-bold leading-tight">{f.title}</p>
            <p className="mt-0.5 text-xs leading-snug" style={{ color: "var(--v2-muted)" }}>
              {f.sub}
            </p>
          </li>
        ))}
      </ul>
    </main>
  );
}
