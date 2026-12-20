"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ImagePlus, Loader2, Trash2, Upload } from "lucide-react";
import { uploadImageResult } from "@/app/actions/upload";
import { friendlyError, unwrap } from "@/lib/action-result";
import { Button } from "../ui/button";
import { FieldLabel, InlineError } from "./states";

type Entry = { el: () => HTMLElement | null; handle: (file: File) => void };
const entries = new Set<Entry>();
let hot: Entry | null = null; // the field the pointer / focus touched last
let listening = false;

/** Which mounted field should receive a pasted image? Inside an open dialog
 *  only that dialog's fields count (never the page behind it); otherwise the
 *  field that holds focus, then the one last touched, then the first one
 *  currently on screen. */
function pickEntry(target: EventTarget | null): Entry | null {
  let pool = Array.from(entries).filter((e) => e.el());
  const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"]');
  const topDialog = dialogs.length ? dialogs[dialogs.length - 1] : null;
  if (topDialog) pool = pool.filter((e) => topDialog.contains(e.el()));
  if (pool.length === 0) return null;
  const t = target as Node | null;
  const focused = pool.find((e) => t && e.el()?.contains(t));
  if (focused) return focused;
  if (hot && pool.includes(hot)) return hot;
  const vh = window.innerHeight;
  return (
    pool.find((e) => {
      const r = e.el()!.getBoundingClientRect();
      return r.bottom > 0 && r.top < vh;
    }) ?? pool[0]
  );
}

function onDocumentPaste(e: ClipboardEvent) {
  const item = Array.from(e.clipboardData?.items ?? []).find((i) => i.kind === "file" && i.type.startsWith("image/"));
  const file = item?.getAsFile();
  if (!file) return;
  // A clipboard carrying text AND a picture (copied from Word/Excel) pasted
  // into a text box means "paste the text" — leave that alone.
  const t = e.target as HTMLElement | null;
  if (t?.closest("input, textarea, [contenteditable='true']") && e.clipboardData?.getData("text/plain")) return;
  const entry = pickEntry(e.target);
  if (!entry) return;
  e.preventDefault();
  entry.handle(file);
}

function register(entry: Entry) {
  entries.add(entry);
  if (!listening) {
    document.addEventListener("paste", onDocumentPaste);
    listening = true;
  }
  return () => {
    entries.delete(entry);
    if (hot === entry) hot = null;
    if (entries.size === 0 && listening) {
      document.removeEventListener("paste", onDocumentPaste);
      listening = false;
    }
  };
}

/** Proof-photo / image field. Uploads on select, on drag-and-drop, or on a
 *  Ctrl+V of a screenshot ANYWHERE on the page — no need to click the field
 *  first (clicking it opens the file picker). The upload goes straight to the
 *  server action and reports back the resulting URL. */
export function PhotoField({
  label,
  value,
  onChange,
  compact,
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
  /** small square preview instead of the wide evidence preview */
  compact?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const zoneRef = useRef<HTMLDivElement>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");

  async function handleFile(file: File) {
    setError("");
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const result = unwrap(await uploadImageResult(formData));
      onChange(result.url);
    } catch (err: any) {
      setError(friendlyError(err, "Gagal upload gambar. Pastikan file gambar (PNG/JPG/WEBP/GIF) dan maksimal 5MB."));
    } finally {
      setUploading(false);
    }
  }

  // The document-level paste handler outlives renders, so it must always call
  // the latest handleFile (fresh onChange) rather than a stale closure.
  const handleRef = useRef(handleFile);
  handleRef.current = handleFile;
  useEffect(() => {
    const entry: Entry = { el: () => zoneRef.current, handle: (f) => handleRef.current(f) };
    hot = hot ?? entry;
    return register(entry);
  }, []);

  function markHot() {
    for (const e of Array.from(entries)) if (e.el() === zoneRef.current) hot = e;
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith("image/"));
    if (file) handleFile(file);
    else setError("Yang di-drop harus file gambar.");
  }

  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <div
        ref={zoneRef}
        onPointerEnter={markHot}
        onFocusCapture={markHot}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`rounded-[20px] p-1 transition-shadow ${dragging ? "shadow-[0_0_0_2px_var(--v2-primary)]" : ""}`}
        aria-label={`${label} — tempel gambar dengan Ctrl+V, seret file ke sini, atau klik untuk memilih file`}
      >
        {value ? (
          <div className={compact ? "flex items-center gap-3" : "space-y-3"}>
            <Image
              src={value}
              alt=""
              width={compact ? 64 : 480}
              height={compact ? 64 : 240}
              unoptimized
              className={compact ? "h-16 w-16 rounded-2xl object-cover" : "max-h-60 w-auto max-w-full rounded-[18px] object-contain shadow-[inset_0_0_0_1px_var(--v2-line)]"}
            />
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()} disabled={uploading}>
                {uploading ? <Loader2 className="v2-btn-spin" /> : <Upload />} {uploading ? "Mengupload..." : "Ganti"}
              </Button>
              {!uploading && (
                <Button type="button" variant="ghost" size="sm" onClick={() => onChange("")}>
                  <Trash2 /> Hapus
                </Button>
              )}
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="v2-empty w-full cursor-pointer transition-colors hover:bg-[var(--v2-well)] disabled:opacity-60"
          >
            {uploading ? <Loader2 className="v2-btn-spin h-6 w-6" /> : <ImagePlus className="h-6 w-6" />}
            <span className="font-semibold">{uploading ? "Mengupload..." : "Upload gambar"}</span>
            <span className="v2-faint-fg text-xs">Tekan Ctrl+V untuk menempel screenshot — tanpa klik dulu. Atau seret file / klik untuk memilih.</span>
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
          e.target.value = "";
        }}
      />
      <InlineError>{error}</InlineError>
    </div>
  );
}
