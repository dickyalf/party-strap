"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Link2 } from "lucide-react";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { StatusTag } from "./kit/section";

/** Self-service — each BOA Only member manages their OWN webhook, since
 *  everyone posts notices to their own personal channel/vault tracking, not
 *  a shared one. Generic over which action/field it saves to, since
 *  Crafting (bahan) and Loker 8 (barang jadi) notices go to two separate
 *  webhook URLs. */
export default function WebhookSettings({
  currentUrl,
  onSave,
  title = "Webhook Discord Kamu",
  description = 'URL pribadi kamu — hasil setiap "Catat & Kirim ke Webhook" dikirim ke sini, bukan ke channel bersama.',
}: {
  currentUrl: string;
  onSave: (url: string) => Promise<unknown>;
  title?: string;
  description?: string;
}) {
  const router = useRouter();
  const [url, setUrl] = useState(currentUrl);
  const [isPending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const dirty = url.trim() !== currentUrl.trim();

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!dirty) return;
    setError("");
    setSaved(false);
    startTransition(async () => {
      try {
        await onSave(url);
        setSaved(true);
        router.refresh();
      } catch (err: any) {
        setError(err?.message || "Gagal menyimpan webhook.");
      }
    });
  }

  return (
    <form onSubmit={handleSave} className="v2-inset space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-bold">{title}</p>
          <p className="v2-muted-fg mt-0.5 max-w-2xl text-xs">{description}</p>
        </div>
        <StatusTag ok={!!currentUrl.trim()} on="Terhubung" off="Belum diisi" />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Link2 className="v2-muted-fg pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" aria-hidden="true" />
          <Input
            placeholder="https://discord.com/api/webhooks/..."
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setSaved(false);
            }}
            className="pl-10"
            aria-label={title}
          />
        </div>
        <Button type="submit" disabled={!dirty || isPending} loading={isPending}>
          {saved && !dirty ? (
            <>
              <Check className="v2-pop" /> Tersimpan
            </>
          ) : (
            "Simpan"
          )}
        </Button>
      </div>
      {error && <p className="text-sm text-[var(--v2-down)]">{error}</p>}
    </form>
  );
}
