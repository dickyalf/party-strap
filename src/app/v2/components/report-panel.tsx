"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Loader2 } from "lucide-react";
import { fetchLoker8ReportBundle } from "@/app/actions/loker8-report";
import Loker8ReportView from "./loker8-report-view";
import { EmptyState, InlineError } from "./kit/states";
import { useTabActive } from "./kit/page-tabs";
import { friendlyError } from "@/lib/action-result";

type Bundle = Awaited<ReturnType<typeof fetchLoker8ReportBundle>>;
type ViewProps = ComponentProps<typeof Loker8ReportView>;
let cache: Bundle | null = null;

/** Laporan Jualan tab body: loads when the tab is first opened and
 *  re-checks each time it's opened again. The view is only rebuilt when the
 *  numbers actually changed, so reopening the tab never resets the day or
 *  filter you were looking at. */
export default function ReportPanel() {
  const active = useTabActive();
  const [bundle, setBundle] = useState<Bundle | null>(cache);
  const [rev, setRev] = useState(0);
  const [error, setError] = useState("");
  const sig = useRef(cache ? JSON.stringify([cache.days, cache.sellers]) : "");

  useEffect(() => {
    if (!active) return;
    let alive = true;
    fetchLoker8ReportBundle()
      .then((b) => {
        if (!alive) return;
        setError("");
        const next = JSON.stringify([b.days, b.sellers]);
        if (next === sig.current) return;
        sig.current = next;
        cache = b;
        setBundle(b);
        setRev((r) => r + 1);
      })
      .catch((err: any) => alive && setError(friendlyError(err, "Gagal memuat laporan. Coba muat ulang halaman.")));
    return () => {
      alive = false;
    };
  }, [active]);

  if (!bundle) {
    return error ? <InlineError>{error}</InlineError> : <EmptyState icon={<Loader2 className="v2-btn-spin h-6 w-6" />}>Memuat laporan…</EmptyState>;
  }
  return (
    <div className="space-y-3">
      {error && <InlineError>{error}</InlineError>}
      <Loker8ReportView
        key={rev}
        initialDays={bundle.days as ViewProps["initialDays"]}
        todayKey={bundle.todayKey}
        isAdmin={bundle.isAdmin}
        sellers={bundle.sellers as ViewProps["sellers"]}
      />
    </div>
  );
}
