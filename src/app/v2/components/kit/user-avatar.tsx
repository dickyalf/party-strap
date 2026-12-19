"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "../../lib/utils";

/** The signed-in person's round avatar: their Discord picture, or — when they
 *  have none, or the picture fails to load (a changed Discord avatar can leave
 *  an old link dead) — the first letter of their name. Sized by `.v2-av`; pass
 *  a className (e.g. `!h-16 !w-16 !text-2xl`) for a bigger one. */
export default function UserAvatar({ name, src, className }: { name: string; src?: string | null; className?: string }) {
  // Remember which URL failed, so a new picture after a refresh gets a fresh try.
  const [failed, setFailed] = useState<string | null>(null);
  const img = useRef<HTMLImageElement>(null);
  const initial = (name.trim()[0] ?? "P").toUpperCase();
  const showPhoto = !!src && failed !== src;

  // The page is server-rendered, so a dead link can fail *before* React is
  // attached and onError never fires — look at the finished load on mount.
  useEffect(() => {
    const el = img.current;
    if (src && el && el.complete && el.naturalWidth === 0) setFailed(src);
  }, [src]);

  return (
    <span className={cn("v2-av", showPhoto && "has-photo", className)} aria-hidden="true">
      {showPhoto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img ref={img} src={src} alt="" referrerPolicy="no-referrer" draggable={false} onError={() => setFailed(src)} />
      ) : (
        initial
      )}
    </span>
  );
}
