import * as React from "react";
import { cn } from "../../lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      className={cn(
        "v2-ring v2-input flex h-10 min-h-[44px] w-full rounded-2xl border-0 bg-[var(--v2-glass-2)] px-3.5 py-2 text-sm v2-fg shadow-[inset_0_0_0_1px_var(--v2-line-2)] placeholder:v2-muted-fg focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_1.5px_var(--v2-text)] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0",
        className,
      )}
      ref={ref}
      {...props}
    />
  ),
);
Input.displayName = "Input";

export { Input };
