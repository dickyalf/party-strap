import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Alert } from "./kit/states";

/** Heads-up shown on admin pages when two Members share a name. */
export default function DuplicateBanner({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <Alert tone="warn" title={`Ada ${count} nama ganda`}>
      <p>
        Dua data anggota memakai nama yang sama, jadi pencarian nama (termasuk status anak drug) bisa salah.{" "}
        <Link href="/v2/admin/nama-ganda" className="v2-accent-fg inline-flex items-center gap-1 font-semibold hover:underline">
          Rapikan sekarang <ArrowRight className="h-3 w-3" />
        </Link>
      </p>
    </Alert>
  );
}
