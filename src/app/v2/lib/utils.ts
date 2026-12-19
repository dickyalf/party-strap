export { cn } from "@/utils/class-names";

/** Radix portals render into <body> by default, which is OUTSIDE `.v2-root` —
 *  and every v2 design token (colors, glass, shadows) is defined on that
 *  element, so a dialog/select/tooltip portalled to <body> would lose them
 *  and render transparent. Pass this as the portal `container` instead.
 *  Only ever called while an overlay is open (client-side), so `document`
 *  exists; `undefined` falls back to Radix's default of <body>. */
export function v2PortalContainer(): HTMLElement | undefined {
  if (typeof document === "undefined") return undefined;
  return document.querySelector<HTMLElement>(".v2-root") ?? undefined;
}
