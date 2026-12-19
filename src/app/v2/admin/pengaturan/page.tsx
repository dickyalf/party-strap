import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { Package, Hammer, Tag, Webhook } from "lucide-react";
import { getCraftingItems, getMaterials, getLoker8Settings, getCraftingSettings, getBoaOnlyRecapWebhookUrl } from "@/lib/data";
import { isPartyStrapAdmin } from "@/lib/party-strap-auth";
import {
  setLoker8Version,
  updateLoker8V2Webhook,
  correctLoker8CentralStock,
  setItemPrice,
  updateBoaOnlyRecapWebhook,
} from "@/app/actions/loker8-admin";
import { setCraftingVersion, updateCraftingV2Webhook, correctMaterialCentralStock } from "@/app/actions/crafting-admin";
import PageHeader from "../../components/page-header";
import { StatusTag } from "../../components/kit/section";
import { Disclosure } from "../../components/kit/disclosure";
import AdminSettingsShell, { type SettingsTab } from "../../components/admin-settings-shell";
import AdminVersionToggle from "../../components/admin-version-toggle";
import AdminStockTable from "../../components/admin-stock-table";
import AdminPriceTable from "../../components/admin-price-table";
import WebhookSettings from "../../components/webhook-settings";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Pengaturan Lanjutan - Party Strap",
};

export default async function V2AdminPengaturanPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  const role = (session.user as any)?.role;
  if (!isPartyStrapAdmin(role)) redirect("/v2");
  const { tab } = await searchParams;

  const [items, materials, loker8Settings, craftingSettings, boaOnlyRecapWebhookUrl] = await Promise.all([
    getCraftingItems(),
    getMaterials(),
    getLoker8Settings(),
    getCraftingSettings(),
    getBoaOnlyRecapWebhookUrl(),
  ]);
  const loker8Items = items.filter((i: any) => !i.isPersonal);
  const vestItem = items.find((i: any) => i.name === "Vest Biru");
  const sellableItems = vestItem ? [...loker8Items, vestItem] : loker8Items;

  const loker8Hook = !!loker8Settings.v2WebhookUrl;
  const craftingHook = !!craftingSettings.v2WebhookUrl;
  const recapHook = !!boaOnlyRecapWebhookUrl;
  const hooksOn = [loker8Hook, craftingHook, recapHook].filter(Boolean).length;

  const tabs: SettingsTab[] = [
    {
      id: "loker8",
      label: "Loker 8",
      summary: `${loker8Settings.version} · ${loker8Hook ? "webhook terhubung" : "webhook kosong"}`,
      icon: <Package />,
      alert: !loker8Hook,
      description: "Versi stok, webhook terpusat, dan koreksi stok barang jadi.",
      panel: (
        <>
          <AdminVersionToggle label="Versi Loker 8 yang aktif untuk SEMUA orang" current={loker8Settings.version} onSwitch={setLoker8Version} />
          <WebhookSettings
            currentUrl={loker8Settings.v2WebhookUrl}
            onSave={updateLoker8V2Webhook}
            title="Webhook Terpusat Loker 8 v2"
            description="Satu webhook untuk SEMUA Deposit/Withdraw v2 — beda dari webhook pribadi v1. Wajib diisi sebelum v2 bisa dipakai."
          />
          <Disclosure
            title="Koreksi stok manual (v2) — barang jadi"
            hint="Pakai kalau stok terpusat meleset dari kenyataan di brankas."
            badge={`${loker8Items.length} barang`}
          >
            <AdminStockTable items={loker8Items} onSave={correctLoker8CentralStock} />
          </Disclosure>
        </>
      ),
    },
    {
      id: "crafting",
      label: "Crafting",
      summary: `${craftingSettings.version} · ${craftingHook ? "webhook terhubung" : "webhook kosong"}`,
      icon: <Hammer />,
      alert: !craftingHook,
      description: "Versi stok, webhook terpusat, dan koreksi stok bahan.",
      panel: (
        <>
          <AdminVersionToggle label="Versi Crafting yang aktif untuk SEMUA orang" current={craftingSettings.version} onSwitch={setCraftingVersion} />
          <WebhookSettings
            currentUrl={craftingSettings.v2WebhookUrl}
            onSave={updateCraftingV2Webhook}
            title="Webhook Terpusat Crafting v2"
            description="Satu webhook untuk SEMUA hasil Crafting v2 — beda dari webhook pribadi v1. Wajib diisi sebelum v2 bisa dipakai."
          />
          <Disclosure title="Koreksi stok manual (v2) — bahan" hint="Pakai kalau stok bahan terpusat meleset dari kenyataan." badge={`${materials.length} bahan`}>
            <AdminStockTable items={materials} onSave={correctMaterialCentralStock} />
          </Disclosure>
        </>
      ),
    },
    {
      id: "harga",
      label: "Harga Barang",
      summary: `${sellableItems.length} barang`,
      icon: <Tag />,
      description: (
        <>
          Harga tiap barang yang dijual di Loker 8 — dipakai buat hitung Total pas &quot;Dibeli&quot;. Vest Biru ikut di sini, tapi angkanya itu tarif
          reimburse ke BOA Only (vestnya sendiri gratis ke pembeli).
        </>
      ),
      panel: <AdminPriceTable items={sellableItems} vestItemId={vestItem?._id} onSave={setItemPrice} />,
    },
    {
      id: "boa",
      label: "BOA Only",
      summary: recapHook ? "Webhook terhubung" : "Webhook kosong",
      icon: <Webhook />,
      alert: !recapHook,
      description: "Rekap jualan harian untuk anggota BOA Only.",
      panel: (
        <WebhookSettings
          currentUrl={boaOnlyRecapWebhookUrl}
          onSave={updateBoaOnlyRecapWebhook}
          title="Webhook Rekap BOA Only"
          description="Satu webhook untuk SEMUA rekap jualan harian BOA Only — tiap pesan tetap nampilin nama & foto orangnya masing-masing, jadi member baru otomatis ikut tanpa perlu nambah URL lagi."
        />
      ),
    },
  ];

  const hooks = [
    { label: "Loker 8", ok: loker8Hook },
    { label: "Crafting", ok: craftingHook },
    { label: "Rekap BOA Only", ok: recapHook },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengaturan Lanjutan"
        description="Setup satu kali — jarang perlu diubah. Perubahan di sini berlaku untuk semua orang."
      />

      <AdminSettingsShell
        tabs={tabs}
        initial={tab}
        footer={
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="v2-label">Webhook terpusat</p>
              <b className="v2-mono text-sm">{hooksOn}/3</b>
            </div>
            <ul className="space-y-1.5">
              {hooks.map((h) => (
                <li key={h.label} className="flex items-center justify-between gap-2 text-xs">
                  <span className="v2-muted-fg">{h.label}</span>
                  <StatusTag ok={h.ok} on="Terhubung" off="Kosong" />
                </li>
              ))}
            </ul>
          </div>
        }
      />
    </div>
  );
}
