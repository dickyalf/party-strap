"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { History, Loader2 } from "lucide-react";
import { fetchActivity } from "@/app/actions/activity";
import ActivityLogTable from "./activity-log-table";
import { EmptyState, InlineError } from "./kit/states";
import { useTabActive } from "./kit/page-tabs";
import { friendlyError } from "@/lib/action-result";

type Loaded = { entries: ComponentProps<typeof ActivityLogTable>["entries"]; scopeLabel: string };
const cache = new Map<string, Loaded>();

/** Riwayat tab body. Loads when the tab is first opened and reloads every
 *  time it's opened again (so a Deposit you just logged shows up), showing
 *  the previous list meanwhile instead of a blank screen. */
export default function ActivityPanel({ feature, perPerson = false }: { feature: "crafting" | "loker8"; perPerson?: boolean }) {
  const active = useTabActive();
  const [data, setData] = useState<Loaded | null>(() => cache.get(feature) ?? null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!active) return;
    let alive = true;
    setLoading(true);
    fetchActivity(feature)
      .then((res) => {
        if (!alive) return;
        cache.set(feature, res as Loaded);
        setData(res as Loaded);
        setError("");
      })
      .catch((err: any) => alive && setError(friendlyError(err, "Gagal memuat riwayat. Coba muat ulang halaman.")))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [active, feature]);

  if (!data) {
    return error ? (
      <InlineError>{error}</InlineError>
    ) : (
      <EmptyState icon={<Loader2 className="v2-btn-spin h-6 w-6" />}>Memuat riwayat…</EmptyState>
    );
  }
  return (
    <div className="space-y-3">
      {error && <InlineError>{error}</InlineError>}
      {loading && (
        <p className="v2-muted-fg flex items-center gap-2 text-xs">
          <History className="h-3.5 w-3.5" /> Memperbarui…
        </p>
      )}
      <ActivityLogTable entries={data.entries} scopeLabel={data.scopeLabel} perPerson={perPerson} />
    </div>
  );
}
