import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import AuthLayout from "../login/auth-layout";
import PendingView from "./pending-view";

export const metadata = {
  title: "Menunggu Persetujuan - Party Strap",
};

export default async function PendingPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const role = (session.user as any)?.role;
  if (role === "party_strap" || role === "boss_strap" || role === "admin") redirect("/v2");

  // Why this login has no access: waiting for approval, or an admin closed it.
  // (A closed account reaches here too — its role is read as "pending".)
  const accessStatus = (session.user as any)?.accessStatus;
  const status = accessStatus === "disabled" || accessStatus === "rejected" || accessStatus === "removed" ? accessStatus : "pending";

  return (
    <AuthLayout>
      <PendingView name={session.user?.name ?? "Akun Discord"} image={session.user?.image ?? undefined} status={status} />
    </AuthLayout>
  );
}
