"use server";

import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import { catching } from "@/lib/action-result";

// Covers both admin-only uploads (recipe-manager.tsx's item/material images)
// and BOA Only self-service uploads (the optional proof photo on Craft/
// Deposit/Withdraw forms) — same rule as requireBoaOnly() elsewhere.
async function requireUploader() {
  const session = await getServerSession(authOptions);
  const user = session?.user as any;
  if (!user?.id || (!user?.isBoaOnly && !isPartyStrapAdmin(user?.role))) throw new Error("Unauthorized");
}

const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

/** Saves straight to the server's own filesystem under public/uploads —
 *  no external storage/CDN needed for a small internal tool self-hosted on
 *  one VPS. Returns a relative URL (e.g. "/uploads/party-strap/xyz.png")
 *  that works directly as an <img>/next/image src, same as any other
 *  static asset under public/. Not committed to git (see .gitignore) since
 *  it's user-uploaded content, not source. */
export async function uploadImage(formData: FormData): Promise<{ url: string }> {
  await requireUploader();

  const file = formData.get("file");
  if (!(file instanceof File)) throw new Error("Tidak ada file yang diupload.");
  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error("Format file harus gambar (PNG, JPG, WEBP, atau GIF).");
  }
  if (file.size > MAX_SIZE_BYTES) {
    throw new Error("Ukuran file maksimal 5MB.");
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const ext = path.extname(file.name).toLowerCase() || ".png";
  const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;

  const uploadDir = path.join(process.cwd(), "public", "uploads", "party-strap");
  await mkdir(uploadDir, { recursive: true });
  await writeFile(path.join(uploadDir, safeName), bytes);

  return { url: `/uploads/party-strap/${safeName}` };
}

/** Same as uploadImage, but a failure (too big, wrong type, ...) is RETURNED
 *  so its message survives a production build — see lib/action-result.ts. */
export async function uploadImageResult(formData: FormData) {
  return catching(() => uploadImage(formData));
}
