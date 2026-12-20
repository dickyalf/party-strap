import { redirect } from "next/navigation";

/** Old standalone route — now a tab of the single /v2/crafting page. */
export default function LegacyCraftingDepositPage() {
  redirect("/v2/crafting?tab=deposit");
}
