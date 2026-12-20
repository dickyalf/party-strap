import { Card } from "./components/ui/card";
import { Skeleton } from "./components/ui/skeleton";

/** Shown instantly while the next v2 page is being fetched from the server,
 *  so a click always gives immediate feedback instead of a frozen screen.
 *  The shell (navbar/dock) stays put — only the page area swaps. */
export default function V2Loading() {
  return (
    <div className="space-y-6" data-v2-loading="" aria-busy="true" aria-label="Memuat halaman">
      <div className="space-y-3">
        <Skeleton className="h-8 w-48 !rounded-xl" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-[44px] w-72 max-w-full !rounded-full" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card className="space-y-3 p-4 lg:col-span-2">
          <Skeleton className="h-11 w-full !rounded-full" />
          <div className="grid grid-cols-2 gap-2.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-[124px] !rounded-[20px]" />
            ))}
          </div>
        </Card>
        <Card className="space-y-3 p-5 lg:col-span-3">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-24 w-full !rounded-[18px]" />
          <Skeleton className="h-11 w-full !rounded-full" />
        </Card>
      </div>
    </div>
  );
}
