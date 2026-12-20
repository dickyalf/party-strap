import { redirect } from "next/navigation";

/** Old standalone route — now a tab of the single /v2/crafting page. */
export default function LegacyCraftingWithdrawPage() {
  redirect("/v2/crafting?tab=withdraw");
}
