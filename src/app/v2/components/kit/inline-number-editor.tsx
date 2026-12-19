"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Input } from "../ui/input";
import { Button } from "../ui/button";

/** One number + its own Save button, used by the admin stock/price tables.
 *  The button stays disabled until the value actually differs from what is
 *  stored, and turns into a "Tersimpan" check once the refresh lands. */
export function InlineNumberEditor({
  initial,
  onSave,
  prefix,
  suffix,
  label,
  errorLabel,
}: {
  initial: number;
  onSave: (value: number) => Promise<unknown>;
  prefix?: string;
  suffix?: string;
  label: string;
  errorLabel: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(String(initial));
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const dirty = value !== String(initial);

  function handleSave() {
    const parsed = Number(value);
    if (value.trim() === "" || !Number.isFinite(parsed) || parsed < 0) {
      setError(`${errorLabel} harus angka >= 0.`);
      return;
    }
    setError("");
    startTransition(async () => {
      try {
        await onSave(parsed);
        setSaved(true);
        router.refresh();
      } catch (err: any) {
        setError(err?.message || "Gagal menyimpan.");
      }
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {prefix && <span className="v2-muted-fg v2-mono text-sm">{prefix}</span>}
      <Input
        type="number"
        min={0}
        inputMode="numeric"
        aria-label={label}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setSaved(false);
          setError("");
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && dirty && !isPending) handleSave();
        }}
        className="!h-9 !min-h-0 w-28 text-right v2-mono"
      />
      {suffix && <span className="v2-muted-fg text-xs">{suffix}</span>}
      <Button size="sm" variant={dirty ? "default" : "outline"} onClick={handleSave} disabled={!dirty || isPending} loading={isPending}>
        {saved && !dirty ? (
          <>
            <Check className="v2-pop" /> Tersimpan
          </>
        ) : (
          "Simpan"
        )}
      </Button>
      {error && <span className="text-xs text-[var(--v2-down)]">{error}</span>}
    </div>
  );
}
