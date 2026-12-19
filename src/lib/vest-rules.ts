// Vest Biru's "Extend" rule, shared by v1 (src/app/actions/crafting.ts) and
// v2 (src/app/actions/loker8-v2.ts) so it can't drift between the two.
// Extend bypasses ALL of Vest Biru's special "free giveaway" handling —
// it's a plain paid sale at a freely-typed quantity that never touches the
// once-per-week ledger and is never reimbursed, no matter who's buying.

export const FREE_VEST_NAME = "Vest Biru";

/** A "normal" vest row is the once-a-week free/reimbursed slot; Extend is
 *  everything else. Every other rule below is just this, phrased for its
 *  own call site. */
export function isVestRowNormal(isExtend: boolean | undefined): boolean {
  return !isExtend;
}

/** A normal row sold to an "anak drug" buyer always gets the admin-
 *  configured quantity (it's the free giveaway, so it's fixed at 30) — a
 *  normal row sold to anyone WITHOUT the flag is a real paid sale, so the
 *  seller can type whatever quantity was actually agreed on. Extend rows
 *  always keep whatever quantity the seller chose, flag or not. */
export function shouldForceVestQuantity(isExtend: boolean | undefined, buyerIsDrugMember: boolean): boolean {
  return isVestRowNormal(isExtend) && buyerIsDrugMember;
}

/** Only normal rows count toward (and get blocked by) the once-a-buyer-
 *  per-week check — Extend exists specifically to bypass it. */
export function isVestRowSubjectToWeeklyLimit(isExtend: boolean | undefined): boolean {
  return isVestRowNormal(isExtend);
}

/** Free-to-buyer + owed back to the seller ONLY for a normal row sold to
 *  an "anak drug" buyer. An Extend, or a sale to anyone without the flag,
 *  is a real paid sale and is never reimbursed. */
export function isVestSaleReimbursed(isExtend: boolean | undefined, buyerIsDrugMember: boolean): boolean {
  return isVestRowNormal(isExtend) && buyerIsDrugMember;
}
