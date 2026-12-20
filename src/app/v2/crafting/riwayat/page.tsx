import { redirect } from "next/navigation";

/** Old standalone route — now a tab of the single /v2/crafting page. */
export default function LegacyCraftingRiwayatPage() {
  redirect("/v2/crafting?tab=riwayat");
}
