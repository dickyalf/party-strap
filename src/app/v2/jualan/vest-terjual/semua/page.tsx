import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Old "Semua" page — now just the "Semua pembeli" view of the main page,
 *  kept as a redirect so existing links and bookmarks still land somewhere. */
export default async function V2VestTerjualSemuaPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { week } = await searchParams;
  redirect(`/v2/jualan/vest-terjual?scope=semua${week ? `&week=${encodeURIComponent(week)}` : ""}`);
}
