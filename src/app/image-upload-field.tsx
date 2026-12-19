"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { Text } from "rizzui";
import { PiUploadSimpleBold, PiSpinnerGap, PiImageDuotone } from "react-icons/pi";
import { uploadImage } from "@/app/actions/upload";

/** File picker that uploads straight to the server (src/app/actions/upload.ts)
 *  on selection and reports back the resulting URL — no more pasting an
 *  external image URL by hand. Reused for a crafting item's own image, a
 *  material's image (recipe-manager.tsx, small icon-style preview, default
 *  size), and the proof-photo field on Craft/Deposit/Withdraw forms (large
 *  preview, since that photo needs to actually be readable as evidence —
 *  see previewSize). */
export default function ImageUploadField({
  label,
  value,
  onChange,
  previewSize = 48,
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
  previewSize?: number;
}) {
  const isLargePreview = previewSize > 80;
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function handleFile(file: File) {
    setError("");
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const result = await uploadImage(formData);
      onChange(result.url);
    } catch (err: any) {
      setError(err?.message || "Gagal upload gambar.");
    } finally {
      setUploading(false);
    }
  }

  // Paste (Ctrl+V) support — screenshots copied straight from somewhere
  // (Discord, a screenshot tool) can be dropped in without saving to disk
  // and browsing for the file first. Scoped to this one field's own
  // focusable wrapper (not a global document listener) so pasting doesn't
  // also fire into some other ImageUploadField that happens to still be
  // mounted elsewhere on the page.
  function handlePaste(e: React.ClipboardEvent) {
    const item = Array.from(e.clipboardData.items).find((i) => i.type.startsWith("image/"));
    const file = item?.getAsFile();
    if (file) {
      e.preventDefault();
      handleFile(file);
    }
  }

  return (
    <div>
      <Text className="mb-1.5 block text-sm font-medium text-gray-700">{label}</Text>
      <div
        tabIndex={0}
        onPaste={handlePaste}
        className={`rounded-lg p-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
          isLargePreview ? "space-y-2" : "flex items-center gap-3"
        }`}
      >
        {value ? (
          <Image
            src={value}
            alt=""
            width={previewSize}
            height={previewSize}
            unoptimized
            className={`rounded-md border border-gray-200 bg-gray-50 ${
              isLargePreview ? "object-contain" : "object-cover"
            }`}
            style={{ width: previewSize, height: previewSize }}
          />
        ) : (
          <div
            className="flex items-center justify-center rounded-md border border-dashed border-gray-300 text-gray-300"
            style={{ width: previewSize, height: previewSize }}
          >
            <PiImageDuotone className={isLargePreview ? "h-10 w-10" : "h-5 w-5"} />
          </div>
        )}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
          >
            {uploading ? (
              <PiSpinnerGap className="h-4 w-4 animate-spin" />
            ) : (
              <PiUploadSimpleBold className="h-4 w-4" />
            )}
            {uploading ? "Mengupload..." : value ? "Ganti Gambar" : "Upload Gambar"}
          </button>
          {value && !uploading && (
            <button type="button" onClick={() => onChange("")} className="text-sm text-red-600 hover:underline">
              Hapus
            </button>
          )}
        </div>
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
      <Text className="mt-1 text-xs text-gray-400">Klik area gambar di atas lalu Ctrl+V juga bisa.</Text>
      {error && <Text className="mt-1 text-xs text-red-600">{error}</Text>}
    </div>
  );
}
