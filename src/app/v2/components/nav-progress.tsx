"use client";

import { Suspense, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const START_EVENT = "v2:nav-start";
/** If the URL never changes (redirect back, failed request), stop anyway. */
const SAFETY_MS = 12_000;

/** Call right before a programmatic `router.push` so it gets the same
 *  top progress bar a link click does. */
export function startNavProgress() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(START_EVENT));
}

/** Thin bar at the top of the screen + a pulsing clicked link.
 *
 *  Starts the instant an internal link is clicked (before the server has
 *  answered), trickles toward ~90%, and completes once the new URL is in
 *  AND the route's loading skeleton (`[data-v2-loading]`) has been replaced
 *  by the real page. Pure DOM/refs — no React re-render per tick. */
function Bar() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const urlKey = `${pathname}?${search}`;

  const rootRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const onUrlRef = useRef<() => void>(() => {});
  const firstUrl = useRef(true);

  useEffect(() => {
    const root = rootRef.current;
    const fill = fillRef.current;
    if (!root || !fill) return;

    let active = false;
    let p = 0;
    let trickle = 0;
    let safety = 0;
    let hide = 0;
    let settle = 0;
    let observer: MutationObserver | null = null;

    const setP = (v: number) => {
      p = v;
      fill.style.transform = `scaleX(${v})`;
    };
    const resetFill = () => {
      fill.style.transition = "none";
      setP(0);
      void fill.offsetWidth; // flush so the snap back isn't animated
      fill.style.transition = "";
    };
    const clearPending = () => {
      document.querySelectorAll("[data-nav-pending]").forEach((el) => el.removeAttribute("data-nav-pending"));
    };

    const finish = () => {
      if (!active) return;
      active = false;
      window.clearInterval(trickle);
      window.clearTimeout(safety);
      window.clearTimeout(settle);
      observer?.disconnect();
      observer = null;
      setP(1);
      root.dataset.state = "done";
      clearPending();
      hide = window.setTimeout(() => {
        root.dataset.state = "idle";
        resetFill();
      }, 480);
    };

    const start = () => {
      if (active) return;
      window.clearTimeout(hide);
      active = true;
      resetFill();
      setP(0.08);
      root.dataset.state = "loading";
      trickle = window.setInterval(() => setP(p + (0.9 - p) * 0.07), 180);
      safety = window.setTimeout(finish, SAFETY_MS);
    };

    // URL committed: finish as soon as no route skeleton is left on screen.
    onUrlRef.current = () => {
      if (!active) return;
      window.clearTimeout(settle);
      settle = window.setTimeout(() => {
        if (!document.querySelector("[data-v2-loading]")) return finish();
        observer?.disconnect();
        observer = new MutationObserver(() => {
          if (!document.querySelector("[data-v2-loading]")) finish();
        });
        observer.observe(document.body, { childList: true, subtree: true });
      }, 30);
    };

    // Window-level bubble listener => runs after Next's <Link> handler has
    // called preventDefault, so only client-side navigations start the bar.
    const onClick = (e: MouseEvent) => {
      if (!e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      a.setAttribute("data-nav-pending", "");
      start();
    };
    const onStart = () => start();

    window.addEventListener("click", onClick);
    window.addEventListener(START_EVENT, onStart);
    return () => {
      window.removeEventListener("click", onClick);
      window.removeEventListener(START_EVENT, onStart);
      window.clearInterval(trickle);
      window.clearTimeout(safety);
      window.clearTimeout(hide);
      window.clearTimeout(settle);
      observer?.disconnect();
      clearPending();
    };
  }, []);

  useEffect(() => {
    if (firstUrl.current) {
      firstUrl.current = false;
      return;
    }
    onUrlRef.current();
  }, [urlKey]);

  return (
    <div ref={rootRef} className="v2-navbar" data-state="idle" aria-hidden="true">
      <div ref={fillRef} className="v2-navbar-fill" />
    </div>
  );
}

export default function NavProgress() {
  return (
    <Suspense fallback={null}>
      <Bar />
    </Suspense>
  );
}
