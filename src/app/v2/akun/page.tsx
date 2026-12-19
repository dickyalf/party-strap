import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import PageHeader from "../components/page-header";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import AccountPanel from "../components/account-panel";
import UserAvatar from "../components/kit/user-avatar";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Akun Saya - Party Strap",
};

export default async function V2AccountPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const role = (session.user as any)?.role;
  const isBoaOnly = !!(session.user as any)?.isBoaOnly;
  const name = session.user?.name ?? "Party Strap";
  const roleLabel = role === "admin" ? "Admin" : role === "boss_strap" ? "Boss Strap" : "Party Strap";

  return (
    <div className="space-y-6">
      <PageHeader title="Akun Saya" description="Profil dan preferensi tampilan kamu. Pengaturan pribadi lain bakal ditaruh di sini." />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-center gap-4">
            <UserAvatar name={name} src={session.user?.image} className="!h-16 !w-16 !text-2xl" />
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold">{name}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Badge variant="accent">{roleLabel}</Badge>
                {isBoaOnly && <Badge>BOA Only</Badge>}
                {isPartyStrapAdmin(role) && <Badge>Akses admin</Badge>}
              </div>
            </div>
          </div>
          <p className="v2-muted-fg mt-4 text-sm">Login lewat Discord. Role diatur oleh admin di menu Admin.</p>
        </Card>

        <Card className="p-5 lg:col-span-3">
          <h2 className="mb-4 text-base font-semibold">Tampilan</h2>
          <AccountPanel />
        </Card>
      </div>
    </div>
  );
}
