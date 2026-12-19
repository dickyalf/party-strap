"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "../../lib/utils";

export type FlyoutPlacement = "bottom" | "right" | "top";

/** Floating menu anchored to a trigger. It is portalled into the `.v2-root`
 *  element rather than rendered next to its trigger because the places that
 *  host triggers (the pill-tab track, the dock) both use `overflow` /
 *  `backdrop-filter`, which would clip it or re-anchor its `position: fixed`.
 *  Portalling to `.v2-root` keeps the theme variables (they live on that
 *  element) while escaping those containers.
 *
 *  Closes on outside press, Escape, resize and any scroll. Hover-intent
 *  callbacks are passed straight through so a trigger can open it on hover. */
export function Flyout({
  anchor,
  placement,
  onClose,
  label,
  children,
  onPointerEnter,
  onPointerLeave,
  className,
  role = "menu",
}: {
  anchor: React.RefObject<HTMLElement | null>;
  placement: FlyoutPlacement | (() => FlyoutPlacement);
  onClose: () => void;
  label: string;
  children: React.ReactNode;
  onPointerEnter?: () => void;
  onPointerLeave?: () => void;
  className?: string;
  /** "menu" for item lists; "dialog" when it holds other controls. */
  role?: "menu" | "dialog";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<Element | null>(null);
  const [pos, setPos] = useState<React.CSSProperties>({ visibility: "hidden" });
  const [origin, setOrigin] = useState("top left");
  const [side, setSide] = useState<FlyoutPlacement>("bottom");

  useLayoutEffect(() => {
    setHost(anchor.current?.closest(".v2-root") ?? null);
  }, [anchor]);

  useLayoutEffect(() => {
    const a = anchor.current;
    const m = ref.current;
    if (!a || !m || !host) return;
    const r = a.getBoundingClientRect();
    const w = m.offsetWidth;
    const h = m.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const p = typeof placement === "function" ? placement() : placement;
    const clampX = (x: number) => Math.min(Math.max(8, x), Math.max(8, vw - w - 8));
    const clampY = (y: number) => Math.min(Math.max(8, y), Math.max(8, vh - h - 8));
    setSide(p);
    if (p === "right") {
      setPos({ top: clampY(r.top + r.height / 2 - h / 2), left: r.right + 14 });
      setOrigin("left center");
    } else if (p === "top") {
      setPos({ top: r.top - h - 10, left: clampX(r.left + r.width / 2 - w / 2) });
      setOrigin("bottom center");
    } else {
      setPos({ top: r.bottom + 8, left: clampX(r.left) });
      setOrigin("top left");
    }
  }, [anchor, placement, host]);

  useEffect(() => {
    function onDown(e: PointerEvent) {
      const t = e.target as Node;
      if (ref.current?.contains(t) || anchor.current?.contains(t)) return;
      onClose();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
        anchor.current?.focus();
      }
    }
    const close = () => onClose();
    // Any scroll closes it — except one inside the flyout itself (a tall
    // popover that scrolls must not dismiss itself).
    const onScroll = (e: Event) => {
      if (e.target instanceof Node && ref.current?.contains(e.target)) return;
      onClose();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [anchor, onClose]);

  if (!host) return null;
  return createPortal(
    <div
      ref={ref}
      role={role}
      aria-label={label}
      data-side={side}
      className={cn("v2-navmenu v2-float", className)}
      style={{ position: "fixed", transformOrigin: origin, ...pos }}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      {children}
    </div>,
    host,
  );
}

/** Hover-intent helper for a trigger + its flyout: opening is immediate,
 *  closing waits a beat so the pointer can cross the gap between the two. */
export function useHoverIntent(open: () => void, close: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => clear, []);
  return {
    enter: (e?: React.PointerEvent) => {
      if (e && e.pointerType !== "mouse") return;
      clear();
      open();
    },
    leave: (e?: React.PointerEvent) => {
      if (e && e.pointerType !== "mouse") return;
      clear();
      timer.current = setTimeout(close, 160);
    },
    cancel: clear,
  };
}

/** Open/close state for a trigger + flyout pair.
 *  - mouse hover opens it and moving away closes it (after a short grace);
 *  - a click (or tap, or ArrowDown) PINS it open — pinned menus ignore the
 *    pointer leaving and only close on an outside press, Escape, picking an
 *    item, or clicking the trigger again. */
export function useMenuState() {
  const [open, setOpen] = useState(false);
  const pinned = useRef(false);
  const hover = useHoverIntent(
    () => setOpen(true),
    () => {
      if (!pinned.current) setOpen(false);
    },
  );
  const close = useCallback(() => {
    pinned.current = false;
    setOpen(false);
  }, []);

  return {
    open,
    close,
    triggerProps: {
      onPointerEnter: hover.enter,
      onPointerLeave: hover.leave,
      onClick: () => {
        if (open && pinned.current) close();
        else {
          pinned.current = true;
          setOpen(true);
        }
      },
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          pinned.current = true;
          setOpen(true);
        }
      },
    },
    flyoutProps: {
      onPointerEnter: () => hover.enter(),
      onPointerLeave: () => hover.leave(),
      onClose: close,
    },
  };
}
