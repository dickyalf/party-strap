"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { createCraftingItem, updateCraftingItem, deleteCraftingItem, saveMaterial } from "@/app/actions/crafting";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./ui/dialog";
import { Thumb } from "./kit/thumb";
import { QtyStepper } from "./kit/stepper";
import { EmptyState, FieldLabel, InlineError } from "./kit/states";
import { PhotoField } from "./kit/photo-field";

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
  ingredients: [{ material: "", quantity: 1 }],
};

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
    <Card className="p-5">
      <h3 className="text-base font-semibold">Gambar & Berat Bahan</h3>
      <p className="v2-muted-fg mb-4 text-sm">Set sekali per bahan, otomatis kepakai di semua resep yang butuh bahan itu.</p>
      <div className="v2-picker-grid">
        {materials.map((m) => (
          <button key={m.name} type="button" className="v2-pick v2-ring" onClick={() => openEdit(m)}>
            <Thumb imageUrl={m.imageUrl} alt={m.name} size={44} />
            <span className="v2-pick-name">{m.name}</span>
            <span className="v2-pick-meta">{m.weightPerUnit != null ? `${m.weightPerUnit} kg` : "berat —"}</span>
          </button>
        ))}
      </div>
      {materials.length === 0 && <EmptyState>Belum ada bahan (tambah resep dulu).</EmptyState>}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-sm">
          <form onSubmit={handleSave} className="space-y-4">
            <DialogTitle className="!mb-0">Bahan &quot;{editing}&quot;</DialogTitle>
            <DialogDescription className="sr-only">Atur gambar dan berat bahan.</DialogDescription>
            <PhotoField label="Gambar" value={imageUrl} onChange={setImageUrl} compact />
            <div>
              <FieldLabel>Berat per unit (kg)</FieldLabel>
              <Input type="number" min={0} step="any" value={weightPerUnit} onChange={(e) => setWeightPerUnit(e.target.value === "" ? "" : Number(e.target.value))} />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                Batal
              </Button>
              <Button type="submit" loading={isPending}>
                Simpan
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

/** Admin: recipe CRUD + the material catalog. Same server actions and rules
 *  as the original; rebuilt as rows + a dialog form, with material-name
 *  autocomplete (a datalist of every known material) so a typo doesn't
 *  quietly create a new "ghost" material. */
export default function RecipeManager({ items, materials }: { items: CraftingItemView[]; materials: MaterialView[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);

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
      ingredients: item.ingredients.length > 0 ? item.ingredients.map((i) => ({ ...i })) : [{ material: "", quantity: 1 }],
    });
    setError("");
    setOpen(true);
  }

  function updateIngredient(index: number, patch: Partial<Ingredient>) {
    setForm((f) => ({ ...f, ingredients: f.ingredients.map((ing, i) => (i === index ? { ...ing, ...patch } : ing)) }));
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

  function handleDelete(id: string) {
    startTransition(async () => {
      await deleteCraftingItem(id);
      setConfirmId(null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold">Kelola Resep</h3>
            <p className="v2-muted-fg text-sm">{items.length} resep · khusus admin</p>
          </div>
          <Button onClick={openCreate}>
            <Plus /> Tambah Resep
          </Button>
        </div>

        {items.length === 0 ? (
          <EmptyState>Belum ada resep.</EmptyState>
        ) : (
          <div className="space-y-2">
            {items.map((item) => (
              <div key={item._id} className="v2-line">
                <Thumb imageUrl={item.imageUrl} alt={item.name} size={40} />
                <div className="min-w-[140px] flex-1">
                  <p className="text-sm font-semibold">{item.name}</p>
                  <p className="v2-muted-fg text-xs">
                    Hasil {item.batchYield}/craft{item.weightPerUnit != null ? ` · ${item.weightPerUnit} kg/item` : ""}
                  </p>
                </div>
                <div className="hidden min-w-0 flex-[2] flex-wrap gap-1.5 md:flex">
                  {item.ingredients.length === 0 ? (
                    <span className="v2-faint-fg text-xs">Belum ada bahan</span>
                  ) : (
                    item.ingredients.map((i) => (
                      <span key={i.material} className="v2-tag !h-6 !px-2.5 !text-[11.5px]">
                        {i.material} ×{i.quantity}
                      </span>
                    ))
                  )}
                </div>
                {confirmId === item._id ? (
                  <div className="v2-pop-in flex items-center gap-1.5">
                    <span className="text-xs font-semibold">Hapus?</span>
                    <Button size="sm" variant="destructive" loading={isPending} onClick={() => handleDelete(item._id)}>
                      <Check /> Ya
                    </Button>
                    <button type="button" className="v2-icon-btn is-neutral" onClick={() => setConfirmId(null)} aria-label="Batal hapus">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    <button type="button" className="v2-icon-btn is-neutral" onClick={() => openEdit(item)} aria-label={`Edit ${item.name}`}>
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button type="button" className="v2-icon-btn" onClick={() => setConfirmId(item._id)} aria-label={`Hapus ${item.name}`}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-w-xl">
            <form onSubmit={handleSubmit} className="space-y-5">
              <DialogTitle className="!mb-0">{editingId ? "Edit Resep" : "Tambah Resep"}</DialogTitle>
              <DialogDescription className="sr-only">Isi data resep crafting.</DialogDescription>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <FieldLabel>Nama barang</FieldLabel>
                  <Input placeholder="mis. VEST BIRU" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
                </div>
                <div>
                  <FieldLabel>Hasil per 1x craft</FieldLabel>
                  <QtyStepper value={form.batchYield} min={1} onChange={(n) => setForm((f) => ({ ...f, batchYield: Math.max(1, n) }))} label="Hasil per craft" />
                </div>
                <div>
                  <FieldLabel>Berat per item (kg, opsional)</FieldLabel>
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    value={form.weightPerUnit}
                    onChange={(e) => setForm((f) => ({ ...f, weightPerUnit: e.target.value === "" ? "" : Number(e.target.value) }))}
                  />
                </div>
                <div className="sm:col-span-2">
                  <PhotoField label="Gambar barang (opsional)" value={form.imageUrl} onChange={(url) => setForm((f) => ({ ...f, imageUrl: url }))} compact />
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <FieldLabel>Bahan (per 1x craft)</FieldLabel>
                  <Button type="button" size="sm" variant="outline" onClick={() => setForm((f) => ({ ...f, ingredients: [...f.ingredients, { material: "", quantity: 1 }] }))}>
                    <Plus /> Tambah bahan
                  </Button>
                </div>
                <datalist id="v2-material-names">
                  {allMaterials.map((m) => (
                    <option key={m.name} value={m.name} />
                  ))}
                </datalist>
                <div className="space-y-2">
                  {form.ingredients.map((ing, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <Input
                        list="v2-material-names"
                        placeholder="Nama bahan (mis. Metal)"
                        value={ing.material}
                        onChange={(e) => updateIngredient(index, { material: e.target.value })}
                        className="flex-1"
                      />
                      <QtyStepper small min={0} value={ing.quantity} onChange={(n) => updateIngredient(index, { quantity: Math.max(0, n) })} label={`Jumlah ${ing.material || "bahan"}`} />
                      <button
                        type="button"
                        className="v2-icon-btn"
                        onClick={() => setForm((f) => ({ ...f, ingredients: f.ingredients.filter((_, i) => i !== index) }))}
                        disabled={form.ingredients.length <= 1}
                        aria-label="Hapus bahan"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <p className="v2-faint-fg mt-2 text-xs">Gambar & berat tiap bahan diatur terpisah di panel &quot;Gambar & Berat Bahan&quot; di bawah.</p>
              </div>

              <InlineError>{error}</InlineError>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                  Batal
                </Button>
                <Button type="submit" loading={isPending}>
                  Simpan
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </Card>

      <MaterialGallery materials={allMaterials} />
    </div>
  );
}
