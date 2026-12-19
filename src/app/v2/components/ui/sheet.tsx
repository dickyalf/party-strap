"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn, v2PortalContainer } from "../../lib/utils";

const Sheet = DialogPrimitive.Root;
const SheetTrigger = DialogPrimitive.Trigger;
const SheetClose = DialogPrimitive.Close;
const SheetPortal = DialogPrimitive.Portal;

const SheetOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay ref={ref} className={cn("v2-fade-in fixed inset-0 z-40 bg-black/50", className)} {...props} />
));
SheetOverlay.displayName = DialogPrimitive.Overlay.displayName;

interface SheetContentProps extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  /** "left" = mobile nav drawer (narrow, translucent glass — original use).
   *  "right" = a detail/drill-down panel (wider, solid — content behind it
   *  is typically a busy table, so translucency there just reads as a bug). */
  side?: "left" | "right";
}

const SheetContent = React.forwardRef<React.ElementRef<typeof DialogPrimitive.Content>, SheetContentProps>(
  ({ className, children, side = "left", ...props }, ref) => (
    <SheetPortal container={v2PortalContainer()}>
      <SheetOverlay />
      <DialogPrimitive.Content
        ref={ref}
        className={cn(
          "fixed z-50 flex flex-col focus:outline-none",
          side === "right"
            ? "v2-card-solid v2-slide-in-right inset-y-3 right-3 w-[calc(100%-1.5rem)] max-w-md overflow-hidden rounded-[28px] sm:max-w-lg"
            : "v2-card v2-border v2-slide-in-left inset-y-0 left-0 h-full w-72 border-r",
          className,
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close className="v2-ring absolute right-3 top-3 cursor-pointer rounded-full p-1.5 opacity-70 hover:opacity-100">
          <X className="h-4 w-4" />
          <span className="sr-only">Tutup</span>
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </SheetPortal>
  ),
);
SheetContent.displayName = DialogPrimitive.Content.displayName;

export { Sheet, SheetTrigger, SheetClose, SheetContent };
