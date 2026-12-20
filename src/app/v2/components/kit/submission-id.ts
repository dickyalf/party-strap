"use client";

import { useRef } from "react";

function make() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

/** One id per form entry. `get()` returns the same id for every attempt at
 *  the same entry (so the server can tell a retry from a new entry);
 *  `renew()` starts a fresh entry — call it after a success. */
export function useSubmissionId() {
  const ref = useRef<string | null>(null);
  return {
    get: () => (ref.current ??= make()),
    renew: () => {
      ref.current = null;
    },
  };
}

/** The server refused this entry because it was already sent (see
 *  lib/submission-guard.ts). The id is then spent: renew it so that, after
 *  checking Riwayat, pressing send again is a deliberate new entry. */
export function isAlreadySentError(err: unknown) {
  return /sudah (pernah )?terkirim/i.test((err as { message?: string } | null)?.message ?? "");
}
