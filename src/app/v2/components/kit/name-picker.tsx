"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { ChevronsUpDown, Loader2, UserPlus } from "lucide-react";
import { ensureRosterMember } from "@/app/actions/member";
import { normalizeName, uniqueNames } from "@/lib/member-names";
import { cn } from "../../lib/utils";

const NEW_PREFIX = "__new__:";

/** Searchable name dropdown with "+ add as new member" — same behaviour as the
 *  app's original NamePicker (new names are registered via ensureRosterMember
 *  the moment they're picked), rebuilt on the v2 look. */
export function NamePicker({
  value,
  onChange,
  names,
  placeholder = "Cari atau pilih nama...",
  className,
}: {
  value: string;
  onChange: (name: string) => void;
  names: string[];
  placeholder?: string;
  className?: string;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<Element | null>(null);
  const [box, setBox] = useState<React.CSSProperties | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  // Duplicate member names (a roster entry + a Discord login with the same
  // name) would otherwise render two options with the same React key.
  const [localNames, setLocalNames] = useState(() => uniqueNames(names));
  const [isPending, startTransition] = useTransition();

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = q ? localNames.filter((n) => n.toLowerCase().includes(q)) : localNames;
    const opts = base.map((n) => ({ label: n, value: n, isNew: false }));
    const exactMatch = localNames.some((n) => normalizeName(n) === normalizeName(q));
    if (q && !exactMatch) {
      const addNew = { label: `Tambah "${query.trim()}" sebagai anggota baru`, value: NEW_PREFIX + query.trim(), isNew: true };
      // "add new" goes last when real matches exist, so pressing Enter picks
      // the match instead of silently registering a half-typed name.
      if (opts.length > 0) opts.push(addNew);
      else opts.unshift(addNew);
    }
    return opts;
  }, [query, localNames]);

  // The list is portalled into `.v2-root` and positioned with `fixed`: the
  // cards around it use `backdrop-filter`, which makes each one its own
  // stacking context, so a list rendered inside its card was painted UNDER
  // the next (translucent) card and the submit button showed straight through.
  useLayoutEffect(() => {
    if (!open) return;
    setHost(fieldRef.current?.closest(".v2-root") ?? null);
    const place = () => {
      const el = fieldRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const below = window.innerHeight - r.bottom - 14;
      const above = r.top - 14;
      const flip = below < 190 && above > below;
      const maxHeight = Math.max(130, Math.min(280, flip ? above : below));
      setBox({
        position: "fixed",
        left: r.left,
        right: "auto",
        width: r.width,
        maxHeight,
        ...(flip ? { bottom: window.innerHeight - r.top + 6, top: "auto" } : { top: r.bottom + 6 }),
      });
    };
    place();
    const onScroll = (e: Event) => {
      if (listRef.current?.contains(e.target as Node)) return;
      place();
    };
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (rootRef.current?.contains(t) || listRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  // keep the highlighted option in view while arrowing through a long list
  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function pick(val: string) {
    setOpen(false);
    setQuery("");
    if (val.startsWith(NEW_PREFIX)) {
      const name = val.slice(NEW_PREFIX.length);
      startTransition(async () => {
        const created = await ensureRosterMember(name);
        setLocalNames((prev) => uniqueNames([...prev, created.name]).sort());
        onChange(created.name);
      });
      return;
    }
    onChange(val);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, options.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter" && open && options[active]) {
      e.preventDefault();
      pick(options[active].value);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <div ref={fieldRef} className="relative">
        <input
          className="v2-ring flex h-10 min-h-[44px] w-full rounded-2xl border-0 bg-[var(--v2-glass-2)] py-2 pl-3.5 pr-10 text-sm font-semibold shadow-[inset_0_0_0_1px_var(--v2-line-2)] placeholder:font-medium placeholder:text-[var(--v2-faint)] focus-visible:shadow-[inset_0_0_0_1.5px_var(--v2-text)] focus-visible:outline-none sm:min-h-0"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          placeholder={placeholder}
          value={open ? query : value}
          disabled={isPending}
          onFocus={() => {
            setQuery("");
            setActive(0);
            setOpen(true);
          }}
          // after picking a name the field stays focused, so onFocus won't
          // fire again — clicking it must reopen the list on its own.
          onClick={() => {
            if (open) return;
            setQuery("");
            setActive(0);
            setOpen(true);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
        />
        <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 v2-faint-fg">
          {isPending ? <Loader2 className="v2-btn-spin h-4 w-4" /> : <ChevronsUpDown className="h-4 w-4" />}
        </span>
      </div>
      {open &&
        host &&
        box &&
        createPortal(
          <div ref={listRef} className="v2-menu v2-float" role="listbox" style={box}>
            {options.length === 0 ? (
              <p className="v2-muted-fg px-3 py-3 text-sm">Belum ada nama. Ketik untuk menambah.</p>
            ) : (
              options.map((o, i) => (
                <button
                  key={o.value}
                  type="button"
                  role="option"
                  aria-selected={o.value === value}
                  data-active={i === active}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(o.value)}
                >
                  {o.isNew && <UserPlus className="h-4 w-4 shrink-0 v2-accent-fg" />}
                  <span className="truncate">{o.label}</span>
                </button>
              ))
            )}
          </div>,
          host,
        )}
    </div>
  );
}
