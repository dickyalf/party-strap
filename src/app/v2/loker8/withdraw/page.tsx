import { redirect } from "next/navigation";

/** Old standalone route — now a tab of the single /v2/loker8 page. */
export default function LegacyLoker8WithdrawPage() {
  redirect("/v2/loker8?tab=withdraw");
}
