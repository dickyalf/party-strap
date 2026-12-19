import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { cn } from "../../lib/utils";

export function EmptyState({ icon, children, className }: { icon?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("v2-empty", className)}>
      {icon && <span className="v2-faint-fg">{icon}</span>}
      <span>{children}</span>
    </div>
  );
}

/** Inline callout. `danger` is the loud "this can't go through" variant. */
export function Alert({
  tone = "warn",
  title,
  children,
  className,
}: {
  tone?: "warn" | "danger" | "ok";
  title?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  const Icon = tone === "ok" ? CheckCircle2 : AlertTriangle;
  return (
    <div className={cn("v2-alert", tone === "danger" && "is-danger", tone === "ok" && "is-ok", className)} role={tone === "danger" ? "alert" : "status"}>
      <Icon
        className={cn("mt-0.5 h-5 w-5 shrink-0", tone === "danger" ? "text-[var(--v2-down)]" : tone === "ok" ? "text-[var(--v2-up)]" : "text-[var(--v2-warn)]")}
      />
      <div className="min-w-0 flex-1 text-sm">
        {title && <p className="font-bold">{title}</p>}
        {children}
      </div>
    </div>
  );
}

/** Success state after a submit: either the webhook message that was sent,
 *  or a plain note when nothing went to Discord. */
export function Receipt({ message, note }: { message?: string | null; note?: string }) {
  if (!message && !note) return null;
  return (
    <div className="v2-alert is-ok v2-receipt">
      <CheckCircle2 className="v2-pop mt-0.5 h-5 w-5 shrink-0 text-[var(--v2-up)]" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-bold">{message ? "Terkirim ke webhook" : note}</p>
        {message && <pre>{message}</pre>}
      </div>
    </div>
  );
}

export function FieldLabel({ children }: { children: React.ReactNode }) {
  return <p className="v2-label mb-1.5">{children}</p>;
}

export function InlineError({ children }: { children?: React.ReactNode }) {
  if (!children) return null;
  return (
    <p className="v2-pop-in text-sm font-medium text-[var(--v2-down)]" role="alert">
      {children}
    </p>
  );
}
