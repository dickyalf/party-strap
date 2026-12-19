"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Input, Text, Button, Select } from "rizzui";
import { PiMagnifyingGlassBold, PiPlusBold, PiTrashBold, PiUserDuotone } from "react-icons/pi";
import {
  addWeaponRegistryEntry,
  deleteWeaponRegistryEntry,
  fetchWeaponRegistry,
  searchWeaponRegistryAction,
} from "@/app/actions/weapon-registry";
import NamePicker from "@/components/name-picker";

type WeaponItem = { _id: string; name: string };
type RegistryEntry = {
  _id: string;
  itemName: string;
  serialNumber: string;
  ownerName: string;
  source: "withdraw" | "manual";
  createdAt: string;
};
type Registrar = { discordId: string; name: string };

function formatDate(iso: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

function EntryTable({
  entries,
  onDelete,
  deletingId,
}: {
  entries: RegistryEntry[];
  onDelete: (id: string) => void;
  deletingId: string | null;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-gray-100">
      <table className="w-full text-left text-sm">
        <thead className="bg-gray-50 text-xs uppercase text-gray-500">
          <tr>
            <th className="px-3 py-2">Senjata</th>
            <th className="px-3 py-2">Serial Number</th>
            <th className="px-3 py-2">Pemilik</th>
            <th className="px-3 py-2">Sumber</th>
            <th className="px-3 py-2">Tanggal</th>
            <th className="px-3 py-2" />
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry._id} className="border-t border-gray-50">
              <td className="px-3 py-2">{entry.itemName}</td>
              <td className="px-3 py-2 font-mono text-xs">{entry.serialNumber}</td>
              <td className="px-3 py-2">{entry.ownerName}</td>
              <td className="px-3 py-2">
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    entry.source === "manual" ? "bg-amber-100 text-amber-700" : "bg-primary/10 text-primary"
                  }`}
                >
                  {entry.source === "manual" ? "Manual" : "Withdraw"}
                </span>
              </td>
              <td className="px-3 py-2 text-gray-500">{formatDate(entry.createdAt)}</td>
              <td className="px-3 py-2 text-right">
                <button
                  type="button"
                  onClick={() => onDelete(entry._id)}
                  disabled={deletingId === entry._id}
                  className="rounded-md p-1.5 text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                  aria-label={`Hapus ${entry.serialNumber}`}
                >
                  <PiTrashBold size={16} />
                </button>
              </td>
            </tr>
          ))}
          {entries.length === 0 && (
            <tr>
              <td colSpan={6} className="px-3 py-8 text-center text-sm text-gray-400">
                Tidak ada data.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

/** Search + manual backfill for weapon/serial/owner history. Automatic
 *  entries (source: "withdraw") come from recordWithdrawAndNotify whenever
 *  a weapon is sold; manual ones fill in whatever the crew already had
 *  tracked in a spreadsheet before this existed.
 *
 *  Two independent things share this page: search (ALWAYS unrestricted —
 *  finding who owns a given serial is the whole point of a search tool)
 *  and the default LIST (personal — only entries you registered — unless
 *  you're an admin, who gets a "Semua Registrar"/pick-one filter instead). */
export default function WeaponRegistry({
  weapons,
  initialEntries,
  memberNames,
  isAdmin,
  registrars,
}: {
  weapons: WeaponItem[];
  initialEntries: RegistryEntry[];
  memberNames: string[];
  isAdmin: boolean;
  registrars: Registrar[];
}) {
  const router = useRouter();

  // Manual add form
  const [showForm, setShowForm] = useState(false);
  const [itemId, setItemId] = useState(weapons[0]?._id ?? "");
  const [serialNumber, setSerialNumber] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Search (unrestricted, separate from the list below)
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<RegistryEntry[] | null>(null);
  const [isSearching, startSearchTransition] = useTransition();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Personal/admin list
  const [entries, setEntries] = useState(initialEntries);
  const [selectedRegistrarId, setSelectedRegistrarId] = useState("");
  const [isListPending, startListTransition] = useTransition();

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    debounceRef.current = setTimeout(() => {
      startSearchTransition(async () => {
        const results = await searchWeaponRegistryAction(q);
        setSearchResults(results);
      });
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [searchQuery]);

  function handleRegistrarChange(registrarId: string) {
    setSelectedRegistrarId(registrarId);
    startListTransition(async () => {
      const result = await fetchWeaponRegistry(registrarId || undefined);
      setEntries(result);
    });
  }

  const listScopeLabel = !isAdmin
    ? "Saya"
    : selectedRegistrarId
      ? registrars.find((r) => r.discordId === selectedRegistrarId)?.name ?? "Seseorang"
      : "Semua Registrar";

  function handleAdd() {
    if (!itemId || !serialNumber.trim() || !ownerName.trim()) return;
    setError("");
    startTransition(async () => {
      try {
        await addWeaponRegistryEntry({ itemId, serialNumber: serialNumber.trim(), ownerName: ownerName.trim() });
        setSerialNumber("");
        setOwnerName("");
        router.refresh();
      } catch (err: any) {
        setError(err?.message || "Gagal menyimpan.");
      }
    });
  }

  function handleDelete(id: string) {
    setDeletingId(id);
    startTransition(async () => {
      try {
        await deleteWeaponRegistryEntry(id);
        setEntries((es) => es.filter((e) => e._id !== id));
        setSearchResults((res) => (res ? res.filter((e) => e._id !== id) : res));
      } catch (err: any) {
        setError(err?.message || "Gagal menghapus.");
      } finally {
        setDeletingId(null);
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Input
          prefix={<PiMagnifyingGlassBold className="h-4 w-4 text-gray-400" />}
          placeholder="Cari serial number, nama pemilik, atau senjata (semua data)..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="sm:w-96"
        />
        <Button variant={showForm ? "outline" : "solid"} onClick={() => setShowForm((s) => !s)}>
          <PiPlusBold className="me-1.5 h-4 w-4" /> Tambah Manual
        </Button>
      </div>

      {showForm && (
        <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-0 p-4">
          <Text className="text-sm font-medium text-gray-700">
            Backfill data lama dari Excel — pilih senjata, isi serial number & nama pemiliknya.
          </Text>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select
              label="Senjata"
              options={weapons.map((w) => ({ label: w.name, value: w._id }))}
              value={itemId}
              onChange={(v: any) => setItemId(v)}
              getOptionValue={(o: any) => o.value}
              displayValue={(v: any) => weapons.find((w) => w._id === v)?.name ?? ""}
            />
            <Input
              label="Serial Number"
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder="Contoh: ABC123"
            />
            <NamePicker label="Nama Pemilik" value={ownerName} onChange={setOwnerName} names={memberNames} />
          </div>
          <Button onClick={handleAdd} isLoading={isPending} disabled={!itemId || !serialNumber.trim() || !ownerName.trim()}>
            Simpan
          </Button>
          {error && <Text className="text-sm text-red-600">{error}</Text>}
        </div>
      )}

      {searchResults !== null ? (
        <div className="space-y-2">
          <Text className="text-sm font-medium text-gray-700">
            Hasil Pencarian {isSearching && <span className="text-gray-400">(mencari...)</span>}
          </Text>
          <Text className="text-xs text-gray-400">Pencarian mencakup SEMUA data, bukan cuma punya kamu.</Text>
          <EntryTable entries={searchResults} onDelete={handleDelete} deletingId={deletingId} />
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Text className="text-sm font-medium text-gray-700">Registry — {listScopeLabel}</Text>
            {isAdmin && (
              <div className="flex items-center gap-2 sm:w-64">
                <PiUserDuotone className="h-4 w-4 shrink-0 text-gray-400" />
                <Select
                  className="w-full"
                  options={[
                    { label: "Semua Registrar", value: "" },
                    ...registrars.map((r) => ({ label: r.name, value: r.discordId })),
                  ]}
                  value={selectedRegistrarId}
                  onChange={(v: any) => handleRegistrarChange(v)}
                  getOptionValue={(o: any) => o.value}
                  displayValue={() => listScopeLabel}
                  disabled={isListPending}
                />
              </div>
            )}
          </div>
          <div className={`transition-opacity ${isListPending ? "opacity-60" : ""}`}>
            <EntryTable entries={entries} onDelete={handleDelete} deletingId={deletingId} />
          </div>
        </div>
      )}
    </div>
  );
}
