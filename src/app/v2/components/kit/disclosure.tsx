"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";

/** Collapsible block for long, rarely-needed content (e.g. a stock-correction
 *  table). Closed by default so the page stays short; the body animates its
 *  height and is removed from the tab order while closed. */
export function Disclosure({
  title,
  hint,
  badge,
  defaultOpen = false,
  tone,
  children,
}: {
  title: React.ReactNode;
  hint?: React.ReactNode;
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  /** "warn" tints the whole block for something that needs attention */
  tone?: "warn";
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div className="v2-disc" data-open={open} data-tone={tone}>
      <button type="button" className="v2-disc-head v2-ring" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <span className="min-w-0 flex-1 text-left">
          <span className="block text-sm font-bold">{title}</span>
          {hint && <span className="v2-muted-fg mt-0.5 block text-xs">{hint}</span>}
        </span>
        {badge && <span className="v2-chipline shrink-0">{badge}</span>}
        <ChevronDown className="v2-disc-chev h-4 w-4 shrink-0" aria-hidden="true" />
      </button>
      <div id={id} role="region" aria-label={typeof title === "string" ? title : undefined} className="v2-disc-body">
        <div className="v2-disc-inner">
          <div className="v2-disc-pad">{children}</div>
        </div>
      </div>
    </div>
  );
}
