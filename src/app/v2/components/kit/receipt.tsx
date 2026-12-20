"use client";

import { useEffect, useRef } from "react";
import { CheckCircle2 } from "lucide-react";

/** "Barusan sukses" banner shown after a submit. The form underneath resets
 *  right away so the next entry can start at once; this keeps the proof of
 *  what just went through (the webhook message) on screen until the user
 *  hits OK or sends the next one. Scrolls itself into view so a long page
 *  never hides the confirmation. */
export function Receipt({
  message,
  note,
  onDismiss,
  onRepeat,
}: {
  message?: string | null;
  note?: string;
  /** shows an OK button that closes the banner */
  onDismiss?: () => void;
  /** shows "Ulangi" — refill the form with what was just sent */
  onRepeat?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const visible = !!(message || note);
  useEffect(() => {
    if (visible) ref.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [visible, message, note]);
  if (!visible) return null;
  return (
    <div ref={ref} className="v2-alert is-ok v2-receipt" role="status">
      <CheckCircle2 className="v2-pop mt-0.5 h-5 w-5 shrink-0 text-[var(--v2-up)]" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-bold">{message ? "Berhasil — terkirim ke webhook" : note}</p>
        {message && <p className="v2-muted-fg mt-0.5 text-xs">Form sudah dikosongkan, bisa langsung lanjut input berikutnya.</p>}
        {message && <pre>{message}</pre>}
      </div>
      {(onDismiss || onRepeat) && (
        <div className="flex shrink-0 flex-col items-stretch gap-1.5 self-start">
          {onDismiss && (
            <button type="button" className="v2-receipt-ok" onClick={onDismiss}>
              OK
            </button>
          )}
          {onRepeat && (
            <button type="button" className="v2-receipt-repeat" onClick={onRepeat}>
              Ulangi
            </button>
          )}
        </div>
      )}
    </div>
  );
}
