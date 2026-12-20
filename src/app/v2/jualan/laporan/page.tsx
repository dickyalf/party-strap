import { redirect } from "next/navigation";

/** Old standalone route — now a tab of the single /v2/jualan page. */
export default function LegacyJualanLaporanPage() {
  redirect("/v2/jualan?tab=laporan");
}
