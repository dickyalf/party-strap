import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import { getCraftingSettings } from "@/lib/data";
import { firaSans, firaCode, urbanist } from "./fonts";
import V2ThemeProvider from "./components/theme-provider";
import MeshBackground from "./components/mesh-background";
import Dock from "./components/dock";
import Topbar from "./components/topbar";
import CommandPalette from "./components/command-palette";
import NavProgress from "./components/nav-progress";

import "./v2.css";

export const metadata: Metadata = {
  title: "Party Strap",
  description: "Party Strap tracker",
};

/** New-design shell, parallel to the v1 routes — mirrors v1's own
 *  "logged in or /login" check as a safety net (middleware already
 *  enforces this for every non-public route), but each v2 page still
 *  carries its own full role-gate redirect logic exactly like its v1
 *  counterpart. This layout only decides what the dock/topbar show. */
export default async function V2Layout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const role = (session.user as any)?.role;
  const isBoaOnly = !!(session.user as any)?.isBoaOnly;
  const canManage = isPartyStrapAdmin(role);
  const roleLabel = role === "admin" ? "Admin" : role === "boss_strap" ? "Boss Strap" : "Party Strap";
  const craftingSettings = await getCraftingSettings();
  const navArgs = { showCrafting: isBoaOnly || canManage, canManage, craftingVersion: craftingSettings.version };

  return (
    <V2ThemeProvider>
      <div className={`v2-root v2-bg ${firaSans.variable} ${firaCode.variable} ${urbanist.variable} min-h-screen`}>
        <MeshBackground />
        <NavProgress />
        <div className="flex min-h-screen flex-col">
          <Topbar navArgs={navArgs} userName={session.user?.name ?? "Party Strap"} userImage={session.user?.image} roleLabel={roleLabel} />
          <main className="min-w-0 flex-1 px-4 pb-28 sm:px-6 lg:pb-10 lg:pr-8 lg:pl-[104px]">
            <div className="v2-enter mx-auto max-w-6xl">{children}</div>
          </main>
        </div>
        <Dock navArgs={navArgs} />
        <CommandPalette navArgs={navArgs} canSearchRegistry={isBoaOnly || canManage} />
      </div>
    </V2ThemeProvider>
  );
}
