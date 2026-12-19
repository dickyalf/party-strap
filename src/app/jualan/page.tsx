import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { Title, Text } from "rizzui/typography";
import { PiArrowRightBold, PiGearSixDuotone, PiTShirtDuotone } from "react-icons/pi";
import {
  getCraftingItems,
  getMemberByDiscordId,
  getMemberNames,
  getLoker8SalesByDay,
  getWeaponRegistry,
  getIncompleteWeaponSales,
  getLoker8Settings,
  getLoker8Sellers,
  getWeaponRegistrars,
  getVestWithdrawQuantity,
  getVestDistributionsForWeek,
} from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import JualanTabs from "../jualan-tabs";
import WebhookSettings from "../webhook-settings";
import { updateOwnLoker8Webhook } from "@/app/actions/member";
import PartyStrapShell from "../theme-shell";
import PartyStrapNav from "../party-strap-nav";
import SignOutButton from "../pending/sign-out-button";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Jualan - Party Strap",
};

/** Everything about selling to a buyer — split out of Loker 8 (deposit &
 *  tarik pribadi/custom only, now) since selling is the main flow BOA Only
 *  actually cares about day to day, and deserves its own dedicated page
 *  instead of being buried as one tab among several. Same access rule and
 *  the same per-member Loker 8 webhook as Loker 8 itself, since Jual ke
 *  Pembeli posts through the exact same recordWithdrawAndNotify/
 *  recordV2WithdrawAndNotify actions. */
export default async function JualanPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const role = (session.user as any)?.role;
  const isBoaOnly = !!(session.user as any)?.isBoaOnly;
  const discordId = (session.user as any)?.id as string | undefined;

  const canManage = isPartyStrapAdmin(role);

  if (role !== "party_strap" && !canManage) {
    redirect("/pending");
  }
  if (!isBoaOnly && !canManage) {
    redirect("/");
  }

  const [
    items,
    member,
    memberNames,
    salesByDay,
    registryEntries,
    incompleteSales,
    loker8Settings,
    sellers,
    registrars,
    vestWithdrawQuantity,
    vestWeek,
  ] = await Promise.all([
    getCraftingItems(),
    discordId ? getMemberByDiscordId(discordId) : Promise.resolve(null),
    getMemberNames(),
    // Personal by default — admin/boss strap sees everyone's combined by
    // default, with a filter to narrow down; a regular member only ever
    // sees their own sales, here and in the admin-filter refetch alike.
    getLoker8SalesByDay(60, canManage ? undefined : discordId),
    getWeaponRegistry(canManage ? undefined : discordId),
    getIncompleteWeaponSales(),
    getLoker8Settings(),
    canManage ? getLoker8Sellers() : Promise.resolve([]),
    canManage ? getWeaponRegistrars() : Promise.resolve([]),
    getVestWithdrawQuantity(),
    getVestDistributionsForWeek(),
  ]);
  const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  // Buyer names who already got Vest Biru this week — passed to the client
  // so it can block the submit button + warn BEFORE hitting the server's
  // own once-a-week check.
  const claimedVestBuyers = vestWeek.distributions.map((d: any) => d.buyerName as string);
  // Buyer names flagged "anak drug" — only they get Vest Biru free +
  // reimbursed to the seller (see Member.isDrugMember).
  const drugMemberNames = memberNames.filter((m: { isDrugMember?: boolean }) => m.isDrugMember).map((m: { name: string }) => m.name);

  return (
    <PartyStrapShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <div className="mb-1 flex items-center gap-2">
              <Title as="h1" className="!mb-0">
                Party Strap
              </Title>
              <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">
                Jualan (BOA Only)
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  loker8Settings.version === "v2" ? "bg-primary/10 text-primary" : "bg-gray-100 text-gray-500"
                }`}
              >
                {loker8Settings.version === "v2" ? "Stok Terpusat (v2)" : "Stok Manual (v1)"}
              </span>
            </div>
            <Text className="text-gray-500">Jual barang ke pembeli, cek laporan jualan, dan registry senjata.</Text>
          </div>
          <div className="flex items-center gap-2">
            {canManage && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
              >
                <PiGearSixDuotone className="h-4 w-4" /> Pengaturan Admin
              </Link>
            )}
            <div className="w-28">
              <SignOutButton />
            </div>
          </div>
        </div>

        <PartyStrapNav showCrafting={isBoaOnly || canManage} />

        <Link
          href="/jualan/vest-terjual/semua"
          className="flex items-center justify-between rounded-lg border border-primary/30 bg-primary/5 px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-primary/10"
        >
          <span className="flex items-center gap-2">
            <PiTShirtDuotone className="h-4 w-4 text-primary" /> Cek siapa yang udah dapat Vest Biru minggu ini (semua)
          </span>
          <PiArrowRightBold className="h-3.5 w-3.5 text-primary" />
        </Link>

        <JualanTabs
          version={loker8Settings.version}
          items={items}
          memberNames={memberNames.map((m: { name: string }) => m.name)}
          vestWithdrawQuantity={vestWithdrawQuantity}
          claimedVestBuyers={claimedVestBuyers}
          drugMemberNames={drugMemberNames}
          salesByDay={salesByDay}
          todayKey={todayKey}
          registryEntries={registryEntries}
          incompleteSales={incompleteSales}
          isAdmin={canManage}
          sellers={sellers}
          registrars={registrars}
        />

        {loker8Settings.version === "v1" && (
          <WebhookSettings
            currentUrl={member?.loker8WebhookUrl || ""}
            onSave={updateOwnLoker8Webhook}
            title="Webhook Discord Loker 8 Kamu"
            description='URL pribadi kamu untuk Loker 8 — beda dari webhook Crafting. Hasil setiap "Catat & Kirim ke Webhook" (Deposit, Tarik, dan Jualan) dikirim ke sini.'
          />
        )}
      </div>
    </PartyStrapShell>
  );
}
