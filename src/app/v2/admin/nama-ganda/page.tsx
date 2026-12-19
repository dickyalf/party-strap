import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { Copy, Users } from "lucide-react";
import { getDuplicateMemberGroups } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import PageHeader from "../../components/page-header";
import { StatTile } from "../../components/kit/section";
import { Alert } from "../../components/kit/states";
import DuplicateMembers from "../../components/duplicate-members";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Nama Ganda - Party Strap",
};

export default async function V2DuplicateNamesPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  if (!isPartyStrapAdmin((session.user as any)?.role)) redirect("/v2");

  const groups = await getDuplicateMemberGroups();
  const affected = groups.reduce((n, g) => n + g.members.length, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Nama Ganda"
        description="Dua data anggota dengan nama yang sama. Nama dipakai sebagai kunci di penjualan, vest, dan registry, jadi sebaiknya satu nama = satu orang."
      />

      <div className="grid grid-cols-2 gap-3">
        <StatTile label="Nama ganda" icon={Copy} tone={groups.length ? "coral" : "mint"} value={groups.length} sub={groups.length ? "Perlu dirapikan" : "Semua unik"} />
        <StatTile label="Data terdampak" icon={Users} tone="sky" value={affected} />
      </div>

      {groups.length > 0 && (
        <Alert tone="warn" title="Kenapa bisa ganda?">
          <p>
            Biasanya satu entri roster (dibuat lewat &quot;Tambah anggota baru&quot;, belum punya Discord) dan satu akun yang kemudian login Discord dengan
            nama yang sama. Kalau orangnya sama → <b>Gabungkan</b> ke akun Discord. Kalau dua orang berbeda → <b>Ganti nama</b>. Data yang salah/sisa →{" "}
            <b>Hapus</b>.
          </p>
        </Alert>
      )}

      <DuplicateMembers groups={groups} selfDiscordId={(session.user as any)?.id} />
    </div>
  );
}
