import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { getDiscordMembers, countDuplicateMemberGroups } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import { deleteMemberAccount, renameMember, setMemberAccess, setMemberRole } from "@/app/actions/member";
import DuplicateBanner from "../../components/duplicate-banner";
import PageHeader from "../../components/page-header";
import { Users, Hourglass, ShieldCheck, Swords } from "lucide-react";
import { Card } from "../../components/ui/card";
import { StatTile } from "../../components/kit/section";
import AdminRoleTable from "../../components/admin-role-table";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Role Pengguna - Party Strap",
};

export default async function V2AdminRolesPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  const role = (session.user as any)?.role;
  if (!isPartyStrapAdmin(role)) redirect("/v2");

  const [members, duplicateCount] = await Promise.all([getDiscordMembers(), countDuplicateMemberGroups()]);
  // A rejected sign-up has been decided — it is no longer waiting in the queue.
  const pending = members.filter((m) => m.role === "pending" && !m.accessStatus).length;
  const closed = members.filter((m) => m.accessStatus).length;
  const partyStrap = members.filter((m) => m.role === "party_strap").length;
  const bossStrap = members.filter((m) => m.role === "boss_strap").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Role Pengguna"
        description="Setujui login Discord baru, atur role Party Strap / Boss Strap, ganti nama anggota, serta tolak, nonaktifkan, atau hapus akun. Party Strap otomatis BOA Only."
      />

      <DuplicateBanner count={duplicateCount} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Total login" value={members.length} icon={Users} tone="ocean" sub={closed > 0 ? `${closed} ditolak / nonaktif` : undefined} />
        <StatTile label="Menunggu persetujuan" value={pending} icon={Hourglass} tone={pending > 0 ? "lemon" : "mint"} sub={pending > 0 ? "Perlu di-approve" : "Tidak ada antrean"} />
        <StatTile label="Party Strap" value={partyStrap} icon={Swords} tone="mint" sub="Otomatis BOA Only" />
        <StatTile label="Boss Strap" value={bossStrap} icon={ShieldCheck} tone="sky" />
      </div>

      <Card className="space-y-3 p-4 sm:p-5">
        <p className="v2-label">Semua login Discord</p>
        <AdminRoleTable
          members={members}
          currentDiscordId={(session.user as any)?.id}
          onSave={setMemberRole}
          onRename={renameMember}
          onAccess={setMemberAccess}
          onDelete={deleteMemberAccount}
        />
      </Card>
    </div>
  );
}
