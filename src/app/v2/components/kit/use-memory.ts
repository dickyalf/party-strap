"use client";

import { useCallback, useEffect, useState } from "react";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode / quota — the memory is a convenience, never required */
  }
}

/** Remembers, per browser, how often each item gets picked in a flow, so the
 *  items someone uses all day float to the top of the picker. Starts empty
 *  and fills in after mount (no hydration mismatch); until there's any
 *  history the list keeps its original order. */
export function useItemUsage(scope: string) {
  const key = `v2-usage:${scope}`;
  const [usage, setUsage] = useState<Record<string, number>>({});
  useEffect(() => setUsage(read(key, {})), [key]);

  const record = useCallback(
    (ids: string[]) => {
      setUsage((prev) => {
        const next = { ...prev };
        for (const id of ids) next[id] = (next[id] ?? 0) + 1;
        write(key, next);
        return next;
      });
    },
    [key],
  );

  const sortByUsage = useCallback(
    <T extends { _id: string }>(list: T[]): T[] => {
      if (Object.keys(usage).length === 0) return list;
      return list
        .map((item, i) => ({ item, i }))
        .sort((a, b) => (usage[b.item._id] ?? 0) - (usage[a.item._id] ?? 0) || a.i - b.i)
        .map((x) => x.item);
    },
    [usage],
  );

  return { record, sortByUsage };
}

/** The last text a flow was submitted with (e.g. Keterangan), so the next
 *  entry starts from it. `load()` reads it once on mount. */
export function useRememberedText(scope: string) {
  const key = `v2-text:${scope}`;
  const load = useCallback(() => read<string>(key, ""), [key]);
  const save = useCallback((value: string) => write(key, value), [key]);
  return { load, save };
}
