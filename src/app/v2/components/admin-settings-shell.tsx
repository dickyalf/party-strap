"use client";

import { useRef, useState } from "react";

export type SettingsTab = {
  id: string;
  label: string;
  /** one short line under the label (desktop rail only) */
  summary: string;
  /** a rendered icon element — elements, unlike component references, can cross the server/client boundary */
  icon: React.ReactNode;
  /** needs attention (e.g. a webhook is still empty) — shows a dot on the tab */
  alert?: boolean;
  description?: React.ReactNode;
  panel: React.ReactNode;
};

/** Settings "console": a category rail on the left (a scrollable tab row on
 *  small screens) and ONE category's panel on the right, instead of every
 *  section stacked into one very long page. All panels stay mounted (the
 *  inactive ones are just hidden) so half-typed values survive a tab switch.
 *  The selected tab lives in `?tab=` so a refresh or a shared link lands on
 *  the same category. */
export default function AdminSettingsShell({ tabs, initial, footer }: { tabs: SettingsTab[]; initial?: string; footer?: React.ReactNode }) {
  const [active, setActive] = useState(() => (tabs.some((t) => t.id === initial) ? (initial as string) : tabs[0].id));
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  function select(id: string, focus = false) {
    setActive(id);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", id);
    window.history.replaceState(null, "", url);
    if (focus) refs.current[id]?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent, index: number) {
    const last = tabs.length - 1;
    let next = -1;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") next = index === last ? 0 : index + 1;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") next = index === 0 ? last : index - 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = last;
    if (next >= 0) {
      e.preventDefault();
      select(tabs[next].id, true);
    }
  }

  return (
    <div className="v2-settings">
      <aside className="v2-rail">
        <div className="v2-settabs" role="tablist" aria-label="Kategori pengaturan">
          {tabs.map((t, i) => {
            const selected = t.id === active;
            return (
              <button
                key={t.id}
                ref={(el) => {
                  refs.current[t.id] = el;
                }}
                id={`tab-${t.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`panel-${t.id}`}
                tabIndex={selected ? 0 : -1}
                className="v2-settab v2-ring"
                onClick={() => select(t.id)}
                onKeyDown={(e) => onKeyDown(e, i)}
              >
                <span className="v2-settab-icon">{t.icon}</span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-bold leading-tight">{t.label}</span>
                  <span className="v2-faint-fg mt-0.5 hidden truncate text-xs lg:block">{t.summary}</span>
                </span>
                {t.alert && <span className="v2-settab-dot" role="img" aria-label="Perlu perhatian" />}
              </button>
            );
          })}
        </div>
        {footer && <div className="v2-rail-foot hidden lg:block">{footer}</div>}
      </aside>

      <div className="min-w-0">
        {tabs.map((t) => (
          <section
            key={t.id}
            id={`panel-${t.id}`}
            role="tabpanel"
            aria-labelledby={`tab-${t.id}`}
            hidden={t.id !== active}
            className="v2-card v2-settab-panel rounded-[22px] p-5 sm:p-6"
          >
            <div className="mb-5 flex items-start gap-3">
              <span className="v2-sec-icon">{t.icon}</span>
              <div className="min-w-0">
                <h2 className="text-lg font-bold leading-tight">{t.label}</h2>
                {t.description && <p className="v2-muted-fg mt-0.5 max-w-2xl text-sm">{t.description}</p>}
              </div>
            </div>
            <div className="space-y-4">{t.panel}</div>
          </section>
        ))}
      </div>
    </div>
  );
}
