"use client";

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export type TabDef = {
  id: string;
  label: string;
  icon?: ReactNode;
  /** one-line explanation shown under the tab bar while this tab is open */
  hint?: string;
  content: ReactNode;
};

const ActiveCtx = createContext(true);
/** True while the tab this component lives in is the visible one — lets a
 *  panel (e.g. Riwayat) refresh its data each time it is opened. */
export const useTabActive = () => useContext(ActiveCtx);

/** Several screens on ONE page. Switching is purely client-side — no route
 *  change, no server round-trip — so it's instant. A tab is mounted the first
 *  time it's opened and then just hidden, so a half-filled cart survives a
 *  trip to another tab. The address bar follows (`?tab=…`) so a link or a
 *  refresh lands on the same tab. */
export function PageTabs({ tabs, initial, label }: { tabs: TabDef[]; initial?: string; label: string }) {
  const uid = useId();
  const pick = useCallback((id?: string) => (tabs.some((t) => t.id === id) ? (id as string) : tabs[0].id), [tabs]);
  const [active, setActive] = useState(() => pick(initial));
  const [seen, setSeen] = useState<string[]>(() => [pick(initial)]);
  const listRef = useRef<HTMLDivElement>(null);

  const select = useCallback(
    (id: string, updateUrl = true) => {
      setActive(id);
      setSeen((s) => (s.includes(id) ? s : [...s, id]));
      if (updateUrl) {
        const url = new URL(window.location.href);
        url.searchParams.set("tab", id);
        window.history.replaceState(null, "", url);
      }
    },
    [],
  );

  // A nav link to the same page with another ?tab= keeps this component
  // mounted and just changes `initial`.
  useEffect(() => {
    if (initial) select(pick(initial), false);
  }, [initial, pick, select]);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const i = tabs.findIndex((t) => t.id === active);
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % tabs.length;
    else if (e.key === "ArrowLeft") next = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = tabs.length - 1;
    if (next < 0) return;
    e.preventDefault();
    select(tabs[next].id);
    listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }

  const current = tabs.find((t) => t.id === active) ?? tabs[0];

  return (
    <div className="space-y-4">
      <div className="v2-tabbar">
        <div ref={listRef} className="v2-seg v2-seg-tabs" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`${uid}-tab-${t.id}`}
              aria-selected={t.id === active}
              aria-controls={`${uid}-pane-${t.id}`}
              tabIndex={t.id === active ? 0 : -1}
              onClick={() => select(t.id)}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
        {current.hint && <p className="v2-muted-fg v2-tabhint text-sm">{current.hint}</p>}
      </div>

      {tabs.map(
        (t) =>
          seen.includes(t.id) && (
            <div
              key={t.id}
              role="tabpanel"
              id={`${uid}-pane-${t.id}`}
              aria-labelledby={`${uid}-tab-${t.id}`}
              hidden={t.id !== active}
              className="v2-tabpane space-y-6"
            >
              <ActiveCtx.Provider value={t.id === active}>{t.content}</ActiveCtx.Provider>
            </div>
          ),
      )}
    </div>
  );
}
