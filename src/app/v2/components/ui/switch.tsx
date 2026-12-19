"use client";

import { cn } from "../../lib/utils";

export function Switch({
  checked,
  onCheckedChange,
  disabled,
  "aria-label": ariaLabel,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  "aria-label"?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      style={{ background: checked ? "var(--v2-pill)" : "var(--v2-line-2)" }}
      className={cn(
        "v2-switch v2-ring relative inline-flex h-7 w-12 min-h-0 shrink-0 cursor-pointer items-center rounded-full p-[3px] transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none",
      )}
    >
      <span
        style={{ background: checked ? "var(--v2-on-pill)" : "#fff" }}
        className={cn(
          "v2-switch-thumb inline-block h-[22px] w-[22px] transform rounded-full shadow",
          checked ? "translate-x-5" : "translate-x-0",
        )}
      />
    </button>
  );
}
