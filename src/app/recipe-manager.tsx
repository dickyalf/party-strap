"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Button, Input, Modal, Text, ActionIcon } from "rizzui";
import { PiPlusBold, PiTrashBold, PiPencilSimpleBold, PiPackageDuotone } from "react-icons/pi";
import { createCraftingItem, updateCraftingItem, deleteCraftingItem, saveMaterial } from "@/app/actions/crafting";
import ImageUploadField from "./image-upload-field";

type Ingredient = { material: string; quantity: number };
type CraftingItemView = {
  _id: string;
  name: string;
  imageUrl?: string;
  batchYield: number;
  weightPerUnit?: number;
  ingredients: Ingredient[];
};
type MaterialView = { name: string; imageUrl?: string; weightPerUnit?: number };

const EMPTY_FORM = {
  name: "",
  imageUrl: "",
  batchYield: 1,
  weightPerUnit: "" as number | "",
  ingredients: [{ material: "", quantity: 0 }],
};

// No dark: classes anywhere in this file, deliberately — the gray-* scale
// already flips value under [data-theme="dark"] (see theme-shell.tsx), so
// plain "border-gray-200 bg-gray-0" etc. already renders correctly in both
// themes on its own.
function Thumb({ imageUrl, alt, size = 32 }: { imageUrl?: string; alt: string; size?: number }) {
  if (imageUrl) {
    return (
      <Image
        src={imageUrl}
        alt={alt}
        width={size}
        height={size}
        unoptimized
        className="rounded-md border border-gray-200 object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <div
      className="flex items-center justify-center rounded-md border border-gray-200 bg-gray-50 text-gray-300"
      style={{ width: size, height: size }}
    >
      <PiPackageDuotone />
    </div>
  );
}

function MaterialGallery({ materials }: { materials: MaterialView[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [editing, setEditing] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState("");
  const [weightPerUnit, setWeightPerUnit] = useState<number | "">("");

  function openEdit(material: MaterialView) {
    setEditing(material.name);
    setImageUrl(material.imageUrl || "");
    setWeightPerUnit(material.weightPerUnit ?? "");
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    startTransition(async () => {
      await saveMaterial({
        name: editing,
        imageUrl,
        weightPerUnit: weightPerUnit === "" ? undefined : weightPerUnit,
      });
      setEditing(null);
      router.refresh();
    });
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-gray-0">
      <div className="border-b border-gray-100 p-4">
        <Text className="font-medium">Gambar & Berat Bahan (Admin)</Text>
        <Text className="text-sm text-gray-500">
          Set sekali per bahan, otomatis kepakai di semua resep yang butuh bahan itu.
        </Text>
      </div>
      <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-4 md:grid-cols-6">
        {materials.map((m) => (
          <button
            key={m.name}
            type="button"
            onClick={() => openEdit(m)}
            className="flex flex-col items-center gap-1.5 rounded-lg border border-gray-200 p-2 text-center hover:border-gray-300 hover:bg-gray-50"
          >
            <Thumb imageUrl={m.imageUrl} alt={m.name} size={40} />
            <Text className="line-clamp-1 text-xs">{m.name}</Text>
            {m.weightPerUnit != null && <Text className="text-[10px] text-gray-400">{m.weightPerUnit} kg</Text>}
          </button>
        ))}
        {materials.length === 0 && (
          <Text className="col-span-full py-4 text-center text-sm text-gray-400">
            Belum ada bahan (tambah resep dulu).
          </Text>
        )}
      </div>

      <Modal isOpen={!!editing} onClose={() => setEditing(null)} size="sm">
        <form onSubmit={handleSave} className="p-6">
          <Text className="mb-4 text-lg font-semibold">Bahan &quot;{editing}&quot;</Text>
          <ImageUploadField label="Gambar" value={imageUrl} onChange={setImageUrl} />
          <Input
            type="number"
            label="Berat per Unit (kg)"
            min={0}
            step="any"
            value={weightPerUnit}
            onChange={(e) => setWeightPerUnit(e.target.value === "" ? "" : Number(e.target.value))}
            className="mt-4"
          />
          <div className="mt-6 flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => setEditing(null)}>
              Batal
            </Button>
            <Button type="submit" isLoading={isPending}>
              Simpan
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function RecipeManager({
  items,
  materials,
}: {
  items: CraftingItemView[];
  materials: MaterialView[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState("");

  // Union of every material name already used across all recipes, plus
  // whatever's already in Material (in case one got orphaned by a recipe
  // edit) — this is what MaterialGallery renders as "the material catalog".
  const allMaterials = useMemo(() => {
    const byName = new Map<string, MaterialView>();
    for (const m of materials) byName.set(m.name, m);
    for (const item of items) {
      for (const ing of item.ingredients) {
        if (!byName.has(ing.material)) byName.set(ing.material, { name: ing.material });
      }
    }
    return Array.from(byName.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [materials, items]);

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError("");
    setOpen(true);
  }

  function openEdit(item: CraftingItemView) {
    setEditingId(item._id);
    setForm({
      name: item.name,
      imageUrl: item.imageUrl || "",
      batchYield: item.batchYield,
      weightPerUnit: item.weightPerUnit ?? "",
      ingredients: item.ingredients.length > 0 ? item.ingredients.map((i) => ({ ...i })) : [{ material: "", quantity: 0 }],
    });
    setError("");
    setOpen(true);
  }

  function updateIngredient(index: number, patch: Partial<Ingredient>) {
    setForm((f) => ({
      ...f,
      ingredients: f.ingredients.map((ing, i) => (i === index ? { ...ing, ...patch } : ing)),
    }));
  }

  function addIngredientRow() {
    setForm((f) => ({ ...f, ingredients: [...f.ingredients, { material: "", quantity: 0 }] }));
  }

  function removeIngredientRow(index: number) {
    setForm((f) => ({ ...f, ingredients: f.ingredients.filter((_, i) => i !== index) }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const payload = {
      name: form.name,
      imageUrl: form.imageUrl,
      batchYield: form.batchYield,
      weightPerUnit: form.weightPerUnit === "" ? undefined : form.weightPerUnit,
      ingredients: form.ingredients.filter((ing) => ing.material.trim().length > 0),
    };
    startTransition(async () => {
      try {
        if (editingId) {
          await updateCraftingItem(editingId, payload);
        } else {
          await createCraftingItem(payload);
        }
        setOpen(false);
        router.refresh();
      } catch (err: any) {
        setError(err?.message || "Gagal menyimpan resep.");
      }
    });
  }

  function handleDelete(id: string, name: string) {
    if (!confirm(`Hapus resep "${name}"?`)) return;
    startTransition(async () => {
      await deleteCraftingItem(id);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-gray-200 bg-gray-0">
        <div className="flex items-center justify-between border-b border-gray-100 p-4">
          <Text className="font-medium">Kelola Resep (Admin)</Text>
          <Button onClick={openCreate}>
            <PiPlusBold className="me-1.5 h-4 w-4" /> Tambah Resep
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-3">Barang</th>
                <th className="px-4 py-3">Hasil/Craft</th>
                <th className="px-4 py-3">Berat/Item</th>
                <th className="px-4 py-3">Bahan</th>
                <th className="px-4 py-3">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item._id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50/60">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Thumb imageUrl={item.imageUrl} alt={item.name} />
                      {item.name}
                    </div>
                  </td>
                  <td className="px-4 py-3">{item.batchYield}</td>
                  <td className="px-4 py-3 text-gray-500">
                    {item.weightPerUnit != null ? `${item.weightPerUnit} kg` : "-"}
                  </td>
                  <td className="px-4 py-3 text-gray-500">
                    {item.ingredients.map((i) => `${i.material} x${i.quantity}`).join(", ") || "-"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <ActionIcon variant="outline" size="sm" onClick={() => openEdit(item)} aria-label="Edit resep">
                        <PiPencilSimpleBold className="h-4 w-4" />
                      </ActionIcon>
                      <ActionIcon
                        variant="outline"
                        size="sm"
                        color="danger"
                        onClick={() => handleDelete(item._id, item.name)}
                        disabled={isPending}
                        aria-label="Hapus resep"
                      >
                        <PiTrashBold className="h-4 w-4" />
                      </ActionIcon>
                    </div>
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-gray-400">
                    Belum ada resep.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <Modal isOpen={open} onClose={() => setOpen(false)} size="lg">
          <form onSubmit={handleSubmit} className="max-h-[85vh] overflow-y-auto p-6">
            <Text className="mb-4 text-lg font-semibold">{editingId ? "Edit Resep" : "Tambah Resep"}</Text>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Nama Barang"
                placeholder="mis. VEST BIRU"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                required
              />
              <Input
                type="number"
                label="Hasil per 1x Craft"
                min={1}
                value={form.batchYield}
                onChange={(e) => setForm((f) => ({ ...f, batchYield: Math.max(1, Number(e.target.value) || 1) }))}
                required
              />
              <Input
                type="number"
                label="Berat per Item (kg, opsional)"
                min={0}
                step="any"
                value={form.weightPerUnit}
                onChange={(e) =>
                  setForm((f) => ({ ...f, weightPerUnit: e.target.value === "" ? "" : Number(e.target.value) }))
                }
              />
              <div className="sm:col-span-2">
                <ImageUploadField
                  label="Gambar Barang (opsional)"
                  value={form.imageUrl}
                  onChange={(url) => setForm((f) => ({ ...f, imageUrl: url }))}
                />
              </div>
            </div>

            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between">
                <Text className="text-sm font-medium text-gray-700">Bahan (per 1x craft)</Text>
                <Button type="button" size="sm" variant="outline" onClick={addIngredientRow}>
                  <PiPlusBold className="me-1 h-3.5 w-3.5" /> Tambah Bahan
                </Button>
              </div>
              <div className="space-y-2">
                {form.ingredients.map((ing, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <Input
                      placeholder="Nama bahan (mis. Metal)"
                      value={ing.material}
                      onChange={(e) => updateIngredient(index, { material: e.target.value })}
                      className="flex-1"
                    />
                    <Input
                      type="number"
                      placeholder="Jumlah"
                      min={0}
                      value={ing.quantity}
                      onChange={(e) => updateIngredient(index, { quantity: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-28"
                    />
                    <ActionIcon
                      type="button"
                      variant="outline"
                      color="danger"
                      onClick={() => removeIngredientRow(index)}
                      disabled={form.ingredients.length <= 1}
                      aria-label="Hapus bahan"
                    >
                      <PiTrashBold className="h-4 w-4" />
                    </ActionIcon>
                  </div>
                ))}
              </div>
              <Text className="mt-2 text-xs text-gray-400">
                Gambar & berat tiap bahan diatur terpisah di panel &quot;Gambar & Berat Bahan&quot; di bawah, biar 1
                bahan yang dipakai di banyak resep cukup di-set sekali.
              </Text>
            </div>

            {error && <Text className="mt-4 text-sm text-red-600">{error}</Text>}

            <div className="mt-6 flex justify-end gap-3">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" isLoading={isPending}>
                Simpan
              </Button>
            </div>
          </form>
        </Modal>
      </div>

      <MaterialGallery materials={allMaterials} />
    </div>
  );
}
