import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { Loader2 } from "lucide-react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

const buttonVariants = cva(
  "v2-btn v2-ring inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        // solid "ink" pill — the reference's primary-action button.
        default: "v2-primary hover:opacity-90",
        // soft tinted pill — a lighter-weight call to action.
        accent: "v2-accent hover:brightness-95",
        destructive: "v2-destructive hover:opacity-90",
        // glass pill — the reference's default cb-btn look.
        outline: "bg-[var(--v2-glass-2)] shadow-[inset_0_0_0_1px_var(--v2-line-2)] v2-fg hover:bg-[var(--v2-glass-3)]",
        ghost: "v2-btn-flat bg-transparent v2-muted-fg hover:bg-[var(--v2-well)] hover:v2-fg",
        link: "v2-btn-flat v2-accent-fg bg-transparent rounded-none underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 min-h-[44px] px-4 py-2 sm:min-h-0",
        sm: "h-9 min-h-[44px] px-3.5 text-[13px] sm:min-h-0",
        lg: "h-11 min-h-[44px] px-6",
        icon: "h-10 w-10 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** Shows a spinner and disables the button while an action is in flight.
   *  Ignored with `asChild` (a Slot needs exactly one child). */
  loading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, children, disabled, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    if (asChild) {
      return (
        <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props}>
          {children}
        </Comp>
      );
    }
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} disabled={disabled || loading} {...props}>
        {loading && <Loader2 className="v2-btn-spin" aria-hidden="true" />}
        {children}
      </Comp>
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
