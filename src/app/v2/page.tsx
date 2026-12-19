import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { getDashboardData } from "@/lib/dashboard";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import { jakartaNowHourMinute } from "@/lib/jakarta-time";
import DashboardView from "./components/dashboard-view";
import { labelForDateKey } from "./lib/day-group";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Beranda - Party Strap",
};

function greetingFor(hour: number) {
  if (hour < 4) return "Selamat malam";
  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 18) return "Selamat sore";
  return "Selamat malam";
}

export default async function V2HomePage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const role = (session.user as any)?.role;
  const isBoaOnly = !!(session.user as any)?.isBoaOnly;
  const discordId = (session.user as any)?.id as string | undefined;
  const canManage = isPartyStrapAdmin(role);
  if (role !== "party_strap" && !canManage) {
    redirect("/pending");
  }

  // Same gate the sales / registry / vest pages use.
  const boaAccess = isBoaOnly || canManage;
  const data = await getDashboardData({ discordId, canManage, boaAccess });

  const fullName = session.user?.name?.trim() || "Crew";
  const roleLabel = role === "admin" ? "Admin" : role === "boss_strap" ? "Boss Strap" : "Party Strap";

  return (
    <DashboardView
      firstName={fullName.split(/\s+/)[0]}
      greeting={greetingFor(jakartaNowHourMinute().hour)}
      dateLabel={labelForDateKey(data.todayKey)}
      roleLabel={roleLabel}
      data={data}
      boaAccess={boaAccess}
    />
  );
}
