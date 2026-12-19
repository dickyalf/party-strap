import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { Title, Text } from "rizzui/typography";
import {
  PiArrowLeftBold,
  PiArrowRightBold,
  PiPackageDuotone,
  PiHammerDuotone,
  PiTShirtDuotone,
  PiTagDuotone,
  PiWebhooksLogoDuotone,
  PiCaretDownBold,
  PiGearSixDuotone,
} from "react-icons/pi";
import {
  getCraftingItems,
  getMaterials,
  getLoker8Settings,
  getCraftingSettings,
  getVestWithdrawQuantity,
  getBoaOnlyRecapWebhookUrl,
  getMemberNames,
  getVestDistributionsForWeek,
  getVestReimbursementForWeek,
} from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import {
  setLoker8Version,
  updateLoker8V2Webhook,
  correctLoker8CentralStock,
  setItemPrice,
  updateBoaOnlyRecapWebhook,
} from "@/app/actions/loker8-admin";
import { setCraftingVersion, updateCraftingV2Webhook, correctMaterialCentralStock } from "@/app/actions/crafting-admin";
import { setMemberDrugFlag } from "@/app/actions/member";
import PartyStrapShell from "../theme-shell";
import PartyStrapNav from "../party-strap-nav";
import SignOutButton from "../pending/sign-out-button";
import AdminVersionToggle from "../admin-version-toggle";
import AdminStockTable from "../admin-stock-table";
import AdminPriceTable from "../admin-price-table";
import AdminDrugFlagTable from "../admin-drug-flag-table";
import WebhookSettings from "../webhook-settings";
import VestSettingsPanel from "../vest-settings-panel";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Pengaturan Admin - Party Strap",
};

function formatRupiah(amount: number) {
  return `$${amount.toLocaleString("id-ID")}`;
}

function formatTime(iso: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** Admin/boss_strap page. Vest — the thing Boss actually checks day to day
 *  (who got one, who to pay back) — sits front and center, unfolded, with
 *  this week's numbers right there. Everything else here (v1/v2 switches,
 *  webhooks, stock correction, harga) is one-time-setup stuff nobody
 *  touches often, so it's tucked into a collapsed "Pengaturan Lanjutan"
 *  section instead of competing for attention at the top. */
export default async function PartyStrapAdminPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  const role = (session.user as any)?.role;
  if (!isPartyStrapAdmin(role)) redirect("/");

  const [
    items,
    materials,
    loker8Settings,
    craftingSettings,
    vestWithdrawQuantity,
    boaOnlyRecapWebhookUrl,
    allMembers,
    vestWeek,
    vestReimburse,
  ] = await Promise.all([
    getCraftingItems(),
    getMaterials(),
    getLoker8Settings(),
    getCraftingSettings(),
    getVestWithdrawQuantity(),
    getBoaOnlyRecapWebhookUrl(),
    getMemberNames(),
    getVestDistributionsForWeek(),
    getVestReimbursementForWeek(),
  ]);
  const loker8Items = items.filter((i: any) => !i.isPersonal);
  const vestItem = items.find((i: any) => i.name === "Vest Biru");
  // Everything actually sellable at "Dibeli": every non-personal Loker 8
  // item, plus Vest Biru specifically (personal, but sold — see
  // FREE_VEST_NAME in loker8-withdraw.tsx).
  const sellableItems = vestItem ? [...loker8Items, vestItem] : loker8Items;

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
                Pengaturan Admin
              </span>
            </div>
            <Text className="text-gray-500">Cek vest & reimburse minggu ini, dan pengaturan lain kalau perlu.</Text>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
            >
              <PiArrowLeftBold className="h-4 w-4" /> Party Strap
            </Link>
            <div className="w-28">
              <SignOutButton />
            </div>
          </div>
        </div>

        <PartyStrapNav showCrafting={true} />

        {/* Vest — the main event. Always open, always current-week. */}
        <div className="space-y-5 rounded-xl border border-primary/30 bg-primary/5 p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PiTShirtDuotone className="h-5 w-5 text-primary" />
              <Title as="h2" className="!mb-0 !text-lg">
                Vest — {vestWeek.weekLabel}
              </Title>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-gray-200 bg-gray-0 p-4">
              <Text className="text-xs font-medium uppercase tracking-wide text-gray-400">Vest Terjual</Text>
              <Text className="text-2xl font-bold text-gray-900">{vestWeek.distributions.length}</Text>
            </div>
            <div className="rounded-lg border border-gray-200 bg-gray-0 p-4">
              <Text className="text-xs font-medium uppercase tracking-wide text-gray-400">Total Reimburse</Text>
              <Text className="text-2xl font-bold text-gray-900">{formatRupiah(vestReimburse.grandTotal)}</Text>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-lg border border-gray-200 bg-gray-0 p-4">
              <div className="mb-3 flex items-center justify-between">
                <Text className="font-medium text-gray-700">Siapa yang udah dapat</Text>
                <Link
                  href="/jualan/vest-terjual/semua"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  Lihat semua minggu <PiArrowRightBold className="h-3 w-3" />
                </Link>
              </div>
              {vestWeek.distributions.length === 0 ? (
                <Text className="py-4 text-center text-sm text-gray-400">Belum ada yang dapat vest minggu ini.</Text>
              ) : (
                <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
                  {vestWeek.distributions.map((d: any) => (
                    <div
                      key={d._id}
                      className="flex items-center justify-between rounded-md px-2 py-1.5 text-sm odd:bg-gray-50"
                    >
                      <span className="font-medium text-gray-900">{d.buyerName}</span>
                      <span className="text-xs text-gray-400">
                        {d.sellerName} · {formatTime(d.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-lg border border-gray-200 bg-gray-0 p-4">
              <div className="mb-3 flex items-center justify-between">
                <Text className="font-medium text-gray-700">Reimburse per orang</Text>
                <Link
                  href="/admin/vest-reimburse"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  Rekap lengkap <PiArrowRightBold className="h-3 w-3" />
                </Link>
              </div>
              {vestReimburse.sellers.length === 0 ? (
                <Text className="py-4 text-center text-sm text-gray-400">Belum ada yang perlu direimburse.</Text>
              ) : (
                <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
                  {vestReimburse.sellers.map((s: any) => (
                    <div
                      key={s.discordId}
                      className="flex items-center justify-between rounded-md px-2 py-1.5 text-sm odd:bg-gray-50"
                    >
                      <span className="font-medium text-gray-900">{s.sellerName}</span>
                      <span className="text-gray-700">
                        {s.quantity}x — <span className="font-semibold">{formatRupiah(s.total)}</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-primary/20 pt-4">
            <VestSettingsPanel quantity={vestWithdrawQuantity} />
          </div>

          <div className="border-t border-primary/20 pt-4">
            <Text className="mb-1 text-sm font-medium text-gray-700">Anak Drug</Text>
            <Text className="mb-3 text-xs text-gray-500">
              Cuma nama yang ditandai di sini yang dapat Vest Biru gratis + direimburse. Sisanya bayar penuh dan
              gak masuk rekap reimburse.
            </Text>
            <AdminDrugFlagTable members={allMembers} onSave={setMemberDrugFlag} />
          </div>
        </div>

        {/* Everything below is one-time setup — collapsed by default so it
            doesn't compete with the vest numbers above for attention. */}
        <details className="group rounded-xl border border-gray-200 bg-gray-0">
          <summary className="flex cursor-pointer list-none items-center justify-between p-5 [&::-webkit-details-marker]:hidden">
            <div className="flex items-center gap-2">
              <PiGearSixDuotone className="h-5 w-5 text-gray-400" />
              <Title as="h2" className="!mb-0 !text-lg text-gray-700">
                Pengaturan Lanjutan
              </Title>
              <Text className="text-xs text-gray-400">(jarang perlu dibuka)</Text>
            </div>
            <PiCaretDownBold className="h-4 w-4 shrink-0 text-gray-400 transition group-open:rotate-180" />
          </summary>

          <div className="space-y-6 border-t border-gray-100 p-5">
            <div className="space-y-4 rounded-xl border border-gray-200 bg-gray-0 p-5">
              <div className="flex items-center gap-2">
                <PiPackageDuotone className="h-5 w-5 text-primary" />
                <Title as="h3" className="!mb-0 !text-base">
                  Loker 8
                </Title>
              </div>

              <AdminVersionToggle
                label="Versi Loker 8 yang aktif untuk SEMUA orang"
                current={loker8Settings.version}
                onSwitch={setLoker8Version}
              />

              <WebhookSettings
                currentUrl={loker8Settings.v2WebhookUrl}
                onSave={updateLoker8V2Webhook}
                title="Webhook Terpusat Loker 8 v2"
                description="Satu webhook untuk SEMUA Deposit/Withdraw v2 — beda dari webhook pribadi v1. Wajib diisi sebelum v2 bisa dipakai."
              />

              <div>
                <Text className="mb-2 text-sm font-medium text-gray-700">Koreksi Stok Manual (v2) — Barang Jadi</Text>
                <AdminStockTable items={loker8Items} onSave={correctLoker8CentralStock} />
              </div>
            </div>

            <div className="space-y-4 rounded-xl border border-gray-200 bg-gray-0 p-5">
              <div className="flex items-center gap-2">
                <PiHammerDuotone className="h-5 w-5 text-primary" />
                <Title as="h3" className="!mb-0 !text-base">
                  Crafting
                </Title>
              </div>

              <AdminVersionToggle
                label="Versi Crafting yang aktif untuk SEMUA orang"
                current={craftingSettings.version}
                onSwitch={setCraftingVersion}
              />

              <WebhookSettings
                currentUrl={craftingSettings.v2WebhookUrl}
                onSave={updateCraftingV2Webhook}
                title="Webhook Terpusat Crafting v2"
                description="Satu webhook untuk SEMUA hasil Crafting v2 — beda dari webhook pribadi v1. Wajib diisi sebelum v2 bisa dipakai."
              />

              <div>
                <Text className="mb-2 text-sm font-medium text-gray-700">Koreksi Stok Manual (v2) — Bahan</Text>
                <AdminStockTable items={materials} onSave={correctMaterialCentralStock} />
              </div>
            </div>

            <div className="space-y-4 rounded-xl border border-gray-200 bg-gray-0 p-5">
              <div className="flex items-center gap-2">
                <PiTagDuotone className="h-5 w-5 text-primary" />
                <Title as="h3" className="!mb-0 !text-base">
                  Harga Barang
                </Title>
              </div>
              <Text className="text-sm text-gray-500">
                Harga tiap barang yang dijual di Loker 8 — dipakai buat hitung Total pas &quot;Dibeli&quot;. Vest
                Biru ikut di sini, tapi angkanya itu tarif reimburse ke BOA Only (vestnya sendiri gratis ke pembeli).
              </Text>
              <AdminPriceTable items={sellableItems} vestItemId={vestItem?._id} onSave={setItemPrice} />
            </div>

            <div className="space-y-4 rounded-xl border border-gray-200 bg-gray-0 p-5">
              <div className="flex items-center gap-2">
                <PiWebhooksLogoDuotone className="h-5 w-5 text-primary" />
                <Title as="h3" className="!mb-0 !text-base">
                  BOA Only
                </Title>
              </div>
              <WebhookSettings
                currentUrl={boaOnlyRecapWebhookUrl}
                onSave={updateBoaOnlyRecapWebhook}
                title="Webhook Rekap BOA Only"
                description="Satu webhook untuk SEMUA rekap jualan harian BOA Only — tiap pesan tetap nampilin nama & foto orangnya masing-masing, jadi member baru otomatis ikut tanpa perlu nambah URL lagi."
              />
            </div>
          </div>
        </details>
      </div>
    </PartyStrapShell>
  );
}
