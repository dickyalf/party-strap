import { redirect } from "next/navigation";

/** Old standalone route — now a tab of the single /v2/jualan page. */
export default function LegacyJualanJualPage() {
  redirect("/v2/jualan?tab=jual");
}
