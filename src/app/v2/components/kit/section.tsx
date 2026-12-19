import type { LucideIcon } from "lucide-react";
import { Card } from "../ui/card";
import { cn } from "../../lib/utils";

/** Admin page section: icon chip + title + optional description/aside, then
 *  its body. Server-safe on purpose (no hooks) so pages can pass a lucide icon
 *  straight in without crossing the server/client boundary. */
export function AdminSection({
  id,
  icon: Icon,
  title,
  description,
  aside,
  children,
  className,
}: {
  id?: string;
  icon: LucideIcon;
  title: string;
  description?: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card id={id} className={cn("scroll-mt-24 space-y-5 p-5 sm:p-6", className)}>
      <div className="flex flex-wrap items-start gap-3">
        <span className="v2-sec-icon">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold leading-tight">{title}</h2>
          {description && <p className="v2-muted-fg mt-0.5 max-w-2xl text-sm">{description}</p>}
        </div>
        {aside}
      </div>
      <div className="space-y-4">{children}</div>
    </Card>
  );
}

/** Inner block that groups one setting (or table) inside a section. */
export function Inset({
  title,
  hint,
  aside,
  children,
  className,
}: {
  title?: React.ReactNode;
  hint?: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("v2-inset space-y-3", className)}>
      {(title || aside) && (
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            {title && <p className="text-sm font-bold">{title}</p>}
            {hint && <p className="v2-muted-fg mt-0.5 max-w-2xl text-xs">{hint}</p>}
          </div>
          {aside}
        </div>
      )}
      {children}
    </div>
  );
}

/** A StatTile you can press: acts as a filter. The selected one gets a ring
 *  drawn by the wrapper (the tile re-points its own colour tokens, so a ring
 *  on the tile itself would be invisible on a dark page). `onClick` makes
 *  this a client-side thing — only import it from client components. */
export function FilterTile({
  label,
  value,
  sub,
  icon: Icon,
  tone,
  active,
  onClick,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon?: LucideIcon;
  tone: Tone;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <div className="v2-tilewrap" data-on={active}>
      <button type="button" aria-pressed={active} onClick={onClick} className={cn("v2-tile v2-tilebtn v2-ring p-4", `v2-tile-${tone}`)}>
        <span className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold" style={{ color: "var(--v2-muted)" }}>
            {label}
          </span>
          {Icon && <Icon className="h-4 w-4 opacity-70" aria-hidden="true" />}
        </span>
        <span className="v2-mono mt-1 block text-2xl font-bold leading-tight sm:text-3xl">{value}</span>
        {sub && (
          <span className="mt-1 block text-xs" style={{ color: "var(--v2-muted)" }}>
            {sub}
          </span>
        )}
      </button>
    </div>
  );
}

/** Small status pill: green when `ok`, red otherwise. */
export function StatusTag({ ok, on, off }: { ok: boolean; on: string; off: string }) {
  return <span className={cn("v2-act", ok ? "is-in" : "is-out")}>{ok ? on : off}</span>;
}

type Tone = "sky" | "mint" | "lemon" | "coral" | "ocean";

/** Colored KPI tile for the top of an admin page. */
export function StatTile({
  label,
  value,
  sub,
  icon: Icon,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon?: LucideIcon;
  tone: Tone;
}) {
  return (
    <div className={cn("v2-tile p-4", `v2-tile-${tone}`)}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold" style={{ color: "var(--v2-muted)" }}>
          {label}
        </p>
        {Icon && <Icon className="h-4 w-4 opacity-70" aria-hidden="true" />}
      </div>
      <p className="v2-mono mt-1 text-2xl font-bold leading-tight sm:text-3xl">{value}</p>
      {sub && (
        <p className="mt-1 text-xs" style={{ color: "var(--v2-muted)" }}>
          {sub}
        </p>
      )}
    </div>
  );
}

/** Round avatar: Discord picture if we have one, else the initials. */
export function Avatar({ name, src, size = 32 }: { name: string; src?: string; size?: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("");
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" width={size} height={size} className="v2-avatar object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span className="v2-avatar" style={{ width: size, height: size, fontSize: Math.max(10, size * 0.38) }} aria-hidden="true">
      {initials}
    </span>
  );
}
