"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Text } from "rizzui";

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

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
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
    <form onSubmit={handleSave} className="space-y-3 rounded-xl border border-gray-200 bg-gray-0 p-4">
      <div>
        <Text className="font-medium">{title}</Text>
        <Text className="text-sm text-gray-500">{description}</Text>
      </div>
      <div className="flex items-center gap-2">
        <Input
          placeholder="https://discord.com/api/webhooks/..."
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          className="flex-1"
        />
        <Button type="submit" isLoading={isPending}>
          Simpan
        </Button>
      </div>
      {saved && !error && <Text className="text-sm text-green-600">Tersimpan.</Text>}
      {error && <Text className="text-sm text-red-600">{error}</Text>}
    </form>
  );
}
