// "pending" = logged in via Discord but not yet approved by an admin.
// "party_strap" and "boss_strap" are the only two real working roles in
// this standalone app — boss_strap has full admin powers (v1/v2 switch,
// stock corrections, everyone's reports, vest settings), party_strap is
// the regular member view. "member"/"admin" are kept in the enum only
// because they're live values on the shared Member collection (the old BOA
// drug-side roles) — never assigned here, but still valid stored values.
export const MEMBER_ROLES = ["pending", "member", "admin", "party_strap", "boss_strap"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

// Set by an admin to close an account's access without touching its role or
// history. "rejected" = a pending sign-up that was turned down; "disabled" =
// an approved account that was switched off. Absent = normal. While one is
// set the login counts as "pending" everywhere (see the jwt callback), so every
// existing access check keeps working unchanged.
export const ACCESS_BLOCKS = ["disabled", "rejected"] as const;
export type AccessBlock = (typeof ACCESS_BLOCKS)[number];

// How long one craft action takes, regardless of item — from the source
// spreadsheet's "1x crafting = 30 detik" note. A single global constant
// rather than a per-item field since nothing in the data suggested it
// varies by item.
export const CRAFT_TIME_SECONDS = 30;

/** Party Strap members are always "BOA Only" — the role itself implies it, so
 *  there is no separate switch. The stored flag still counts (older rows, and
 *  other roles that were flagged on the BOA side), but "party_strap" alone is
 *  enough. Use this wherever the flag is read, not the raw field. */
export function isBoaOnlyFor(role: string | undefined | null, flag?: boolean | null): boolean {
  return role === "party_strap" || !!flag;
}
