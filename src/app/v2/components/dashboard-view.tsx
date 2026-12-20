import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Boxes,
  Calculator,
  Hammer,
  Hourglass,
  PackageMinus,
  PackagePlus,
  ShieldCheck,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import type { DashboardData, ActivityRow } from "@/lib/dashboard";
import { Card } from "./ui/card";
import { Alert, EmptyState } from "./kit/states";
import { StatTile } from "./kit/section";
import { Thumb } from "./kit/thumb";
import { cn } from "../lib/utils";
import { dayKeyOf, shiftDateKey, timeOf, weekdayShort } from "../lib/day-group";

const rupiah = (n: number) => `$${n.toLocaleString("id-ID")}`;
/** "$12 rb", "$1,2 jt" — short enough to sit above a narrow bar. */
const compact = (n: number) => `$${new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 }).format(n)}`;

const ACTION_LABEL: Record<ActivityRow["action"], string> = { deposit: "Deposit", withdraw: "Withdraw", craft: "Craft" };
const ACTION_TONE: Record<ActivityRow["action"], string> = { deposit: "is-in", withdraw: "is-out", craft: "is-craft" };

const dayMonth = (iso: string) => new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short" }).format(new Date(iso));

/** "20:15" today, "Kemarin 20:15", else "17 Des 20:15" — Jakarta time. */
function when(iso: string, todayKey: string) {
  const key = dayKeyOf(iso);
  if (key === todayKey) return timeOf(iso);
  if (key === shiftDateKey(todayKey, -1)) return `Kemarin ${timeOf(iso)}`;
  return `${dayMonth(iso)} ${timeOf(iso)}`;
}

type QuickAction = { href: string; label: string; hint: string; icon: React.ComponentType<{ className?: string }>; tone: "sky" | "mint" | "lemon" | "coral" | "ocean" };

function quickActions(boaAccess: boolean): QuickAction[] {
  const shared: QuickAction[] = [
    { href: "/v2/kalkulator", label: "Kalkulator", hint: "Hitung bahan", icon: Calculator, tone: "ocean" },
    { href: "/v2/stok", label: "Stok Loker 8", hint: "Cek sisa barang", icon: Boxes, tone: "sky" },
  ];
  if (!boaAccess) return shared;
  return [
    { href: "/v2/loker8?tab=withdraw", label: "Withdraw", hint: "Barang keluar", icon: PackageMinus, tone: "coral" },
    { href: "/v2/loker8?tab=deposit", label: "Deposit", hint: "Barang masuk", icon: PackagePlus, tone: "mint" },
    { href: "/v2/jualan?tab=jual", label: "Jual", hint: "Ke pembeli", icon: ShoppingBag, tone: "lemon" },
    { href: "/v2/crafting?tab=craft", label: "Craft", hint: "Buat barang", icon: Hammer, tone: "sky" },
    ...shared,
  ];
}

function PanelHead({ title, aside, href, linkLabel }: { title: string; aside?: React.ReactNode; href?: string; linkLabel?: string }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        <h2 className="truncate text-sm font-bold">{title}</h2>
        {aside}
      </div>
      {href && (
        <Link href={href} className="v2-dlink v2-ring">
          {linkLabel ?? "Lihat semua"} <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}

export default function DashboardView({
  firstName,
  greeting,
  dateLabel,
  roleLabel,
  data,
  boaAccess,
}: {
  firstName: string;
  greeting: string;
  dateLabel: string;
  roleLabel: string;
  data: DashboardData;
  boaAccess: boolean;
}) {
  const { todayKey, sales, stock, activity, vest, pendingAccounts } = data;

  const today = sales?.days[sales.days.length - 1];
  const yesterday = sales?.days[sales.days.length - 2];
  const delta = today && yesterday && yesterday.total > 0 ? (today.total - yesterday.total) / yesterday.total : null;
  const weekTotal = sales?.days.reduce((n, d) => n + d.total, 0) ?? 0;
  const barMax = Math.max(1, ...(sales?.days.map((d) => d.total) ?? [1]));
  const topMax = Math.max(1, ...(sales?.top.map((t) => t.total) ?? [1]));
  const attention = stock.out + stock.low;

  const summary: string[] = [];
  if (today) summary.push(today.total > 0 ? `Hari ini masuk ${rupiah(today.total)} dari ${today.count} transaksi.` : "Belum ada jualan hari ini.");
  if (stock.live && stock.out > 0) summary.push(`${stock.out} barang habis.`);
  else if (stock.live && stock.low > 0) summary.push(`${stock.low} barang menipis.`);
  if (!summary.length) summary.push("Selamat bekerja.");

  const actions = quickActions(boaAccess);
  const vestPct = vest && vest.total > 0 ? Math.round((vest.claimed / vest.total) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* ---- greeting ---------------------------------------------------- */}
      <Card className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="min-w-0">
          <p className="v2-label">{dateLabel}</p>
          <h1 className="mt-1 text-[28px] font-semibold leading-tight tracking-tight">
            {greeting}, <span className="v2-login-accent">{firstName}</span>
          </h1>
          <p className="v2-muted-fg mt-1 text-sm">{summary.join(" ")}</p>
        </div>
        <span className="v2-tag is-primary">{roleLabel}</span>
      </Card>

      {pendingAccounts !== null && pendingAccounts > 0 && (
        <Alert tone="warn" title={`${pendingAccounts} akun menunggu persetujuan`}>
          <p>
            Mereka sudah login lewat Discord dan belum bisa membuka aplikasi.{" "}
            <Link href="/v2/admin/roles" className="v2-accent-fg inline-flex items-center gap-1 font-semibold hover:underline">
              Buka Role Pengguna <ArrowRight className="h-3 w-3" />
            </Link>
          </p>
        </Alert>
      )}

      {/* ---- quick actions ---------------------------------------------- */}
      <nav aria-label="Pintasan" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {actions.map((a) => (
          <Link key={a.href} href={a.href} className="v2-quick v2-ring">
            <span className={cn("v2-tile grid h-10 w-10 shrink-0 place-items-center", `v2-tile-${a.tone}`)}>
              <a.icon className="h-[18px] w-[18px]" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold">{a.label}</span>
              <span className="v2-muted-fg block truncate text-xs">{a.hint}</span>
            </span>
            <ArrowUpRight className="v2-quick-go h-4 w-4" aria-hidden="true" />
          </Link>
        ))}
      </nav>

      {/* ---- numbers ----------------------------------------------------- */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {today && (
          <StatTile
            label="Jualan hari ini"
            icon={Wallet}
            tone="mint"
            value={rupiah(today.total)}
            sub={
              delta !== null ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className={cn("v2-delta", delta < 0 && "is-down")}>
                    {delta >= 0 ? <ArrowUp /> : <ArrowDown />}
                    {Math.abs(delta * 100).toFixed(0)}%
                  </span>
                  vs kemarin
                </span>
              ) : (
                "Belum ada pembanding"
              )
            }
          />
        )}
        {today && <StatTile label="Unit terjual" icon={ShoppingBag} tone="ocean" value={today.units} sub={`${today.count} transaksi hari ini`} />}
        <StatTile
          label="Stok perlu perhatian"
          icon={Boxes}
          tone={!stock.live ? "sky" : stock.out > 0 ? "coral" : stock.low > 0 ? "lemon" : "mint"}
          value={stock.live ? attention : "—"}
          sub={!stock.live ? "Stok masih manual" : attention === 0 ? "Semua aman" : `${stock.out} habis · ${stock.low} menipis`}
        />
        {vest && (
          <StatTile
            label="Vest Biru minggu ini"
            icon={ShieldCheck}
            tone="sky"
            value={vest.total > 0 ? `${vest.claimed}/${vest.total}` : vest.sold}
            sub={vest.total > 0 ? (vest.waiting.length === 0 ? "Semua sudah dapat" : `${vest.waiting.length} belum dapat`) : "Belum ada daftar anak drug"}
          />
        )}
      </div>

      {/* ---- panels ------------------------------------------------------ */}
      <div className="grid gap-5 lg:grid-cols-2">
        {sales && (
          <Card className="p-4 sm:p-5">
            <PanelHead title="Jualan 7 hari" aside={<span className="v2-chipline">Total <b>{rupiah(weekTotal)}</b></span>} href="/v2/jualan?tab=laporan" linkLabel="Laporan" />
            <div className="v2-trend v2-spark" role="img" aria-label={`Jualan 7 hari terakhir, total ${rupiah(weekTotal)}`}>
              {sales.days.map((d) => (
                <Link
                  key={d.dateKey}
                  href="/v2/jualan?tab=laporan"
                  className="v2-trend-col v2-ring"
                  aria-current={d.dateKey === todayKey ? "date" : undefined}
                  data-today={d.dateKey === todayKey ? "1" : undefined}
                  data-empty={d.total === 0 ? "1" : undefined}
                  title={`${weekdayShort(d.dateKey)} ${d.dateKey.slice(8)} — ${rupiah(d.total)}`}
                >
                  <span className="v2-spark-val v2-mono">{d.total > 0 ? compact(d.total) : ""}</span>
                  <span className="v2-trend-bar">
                    <i style={{ height: `${d.total === 0 ? 3 : Math.max(8, (d.total / barMax) * 100)}%` }} />
                  </span>
                  <span className="v2-trend-day v2-mono">{d.dateKey.slice(8)}</span>
                  <span className="v2-trend-wd">{weekdayShort(d.dateKey)}</span>
                </Link>
              ))}
            </div>

            <div className="v2-dsep" />
            <p className="v2-label mb-2">Terlaris hari ini</p>
            {sales.top.length === 0 ? (
              <p className="v2-muted-fg text-sm">Belum ada yang terjual hari ini.</p>
            ) : (
              <ul className="space-y-2.5">
                {sales.top.map((t) => (
                  <li key={t.itemName} className="min-w-0">
                    <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate font-semibold">
                        {t.itemName} <span className="v2-muted-fg v2-mono text-xs font-medium">×{t.quantity}</span>
                      </span>
                      <span className="v2-mono shrink-0 font-bold">{rupiah(t.total)}</span>
                    </div>
                    <div className="v2-meter" aria-hidden="true">
                      <i style={{ width: `${Math.max(4, (t.total / topMax) * 100)}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        <Card className="p-4 sm:p-5">
          <PanelHead title="Stok perlu perhatian" href="/v2/stok" linkLabel="Semua stok" />
          {!stock.live ? (
            <EmptyState icon={<Boxes className="h-6 w-6" />}>Stok masih dicatat manual, jadi belum bisa dipantau di sini.</EmptyState>
          ) : stock.attention.length === 0 ? (
            <EmptyState icon={<Boxes className="h-6 w-6" />}>Semua stok aman — tidak ada yang habis atau menipis.</EmptyState>
          ) : (
            <ul className="v2-dlist">
              {stock.attention.map((s) => (
                <li key={`${s.kind}:${s.name}`} className="v2-drow">
                  <Thumb imageUrl={s.imageUrl} alt={s.name} size={38} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">{s.name}</span>
                    <span className="v2-muted-fg block text-xs">{s.kind === "bahan" ? "Bahan" : "Barang"}</span>
                  </span>
                  <span className={cn("v2-act", s.stock <= 0 ? "is-out" : "is-warn")}>{s.stock <= 0 ? "Habis" : "Menipis"}</span>
                  <span className={cn("v2-mono w-9 shrink-0 text-right text-lg font-bold", s.stock <= 0 ? "text-[var(--v2-down)]" : "text-[var(--v2-warn)]")}>{s.stock}</span>
                </li>
              ))}
            </ul>
          )}
          {stock.live && attention > stock.attention.length && (
            <p className="v2-muted-fg mt-3 text-xs">+{attention - stock.attention.length} lainnya di halaman Stok.</p>
          )}
        </Card>

        {boaAccess && (
          <Card className="p-4 sm:p-5">
            <PanelHead title="Aktivitas terbaru" href="/v2/loker8?tab=riwayat" linkLabel="Riwayat" />
            {activity.length === 0 ? (
              <EmptyState icon={<Hourglass className="h-6 w-6" />}>Belum ada aktivitas tercatat.</EmptyState>
            ) : (
              <ul className="v2-dlist">
                {activity.map((a) => {
                  const lines = a.items.map((i) => `${i.name} ×${i.quantity}`).join(", ");
                  return (
                    <li key={a._id} className="v2-drow">
                      <span className={cn("v2-act", ACTION_TONE[a.action])}>{ACTION_LABEL[a.action]}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold">{a.actorName}</span>
                        <span className="v2-muted-fg block truncate text-xs" title={a.keterangan}>
                          {lines || a.keterangan || "—"}
                          {a.feature === "crafting" && a.action !== "craft" ? " · bahan" : ""}
                        </span>
                      </span>
                      <span className="v2-muted-fg v2-mono shrink-0 text-xs">{when(a.createdAt, todayKey)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        )}

        {vest && (
          <Card className="p-4 sm:p-5">
            <PanelHead title="Vest Biru minggu ini" aside={<span className="v2-chipline">{vest.weekLabel}</span>} href="/v2/jualan/vest-terjual" linkLabel="Vest Terjual" />
            {vest.total === 0 ? (
              <EmptyState icon={<ShieldCheck className="h-6 w-6" />}>Belum ada anggota yang ditandai anak drug, jadi belum ada yang perlu dipantau.</EmptyState>
            ) : (
              <>
                <div className="mb-3 flex items-end justify-between gap-3">
                  <p className="v2-mono text-3xl font-bold leading-none">
                    {vest.claimed}
                    <span className="v2-muted-fg text-lg font-semibold">/{vest.total}</span>
                  </p>
                  <span className="v2-muted-fg text-xs">{vestPct}% sudah dapat</span>
                </div>
                <div className="v2-meter" aria-hidden="true">
                  <i style={{ width: `${Math.max(vest.claimed > 0 ? 4 : 0, vestPct)}%` }} />
                </div>
                <div className="v2-dsep" />
                {vest.waiting.length === 0 ? (
                  <p className="v2-muted-fg text-sm">Semua anak drug sudah dapat Vest Biru minggu ini.</p>
                ) : (
                  <>
                    <p className="v2-label mb-2">Belum dapat ({vest.waiting.length})</p>
                    <div className="flex flex-wrap gap-1.5">
                      {vest.waiting.slice(0, 10).map((n) => (
                        <span key={n} className="v2-chipline">
                          {n}
                        </span>
                      ))}
                      {vest.waiting.length > 10 && <span className="v2-chipline">+{vest.waiting.length - 10} lagi</span>}
                    </div>
                  </>
                )}
              </>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
