"use client";

import { useMemo, useState, useTransition } from "react";
import { ArrowDown, ArrowRight, Package, Search, Send, ShoppingCart, Trash2 } from "lucide-react";
import { Card } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Thumb } from "../kit/thumb";
import { PickerGrid, PickerTile } from "../kit/picker";
import { QtyStepper } from "../kit/stepper";
import { EmptyState, FieldLabel, InlineError, Receipt } from "../kit/states";
import { PhotoField } from "../kit/photo-field";
import { StockInput, StockModeSelect, manualRemaining, type StockMode } from "../kit/manual-stock";
import { cn } from "../../lib/utils";

export type CartEntity = { _id: string; name: string; imageUrl?: string; stock?: number };
type Row = { id: string; quantity: number; currentStock: number | "" };

export type StockCartSubmit = (payload: {
  keterangan: string;
  rows: { id: string; quantity: number; currentStock: number }[];
  photoUrl?: string;
  /** only set in manual mode */
  stockMode?: StockMode;
}) => Promise<{ message: string }>;

/** One deposit-or-withdraw cart, shared by bahan deposit/withdraw and loker 8
 *  deposit: pick tiles on the left, tune quantities on the right, and every
 *  row shows the stock before → after so a bad withdraw is obvious *before*
 *  it's sent. The cart panel sticks while you scroll the picker. */
export function StockCart({
  entities,
  noun,
  title,
  mode,
  defaultKeterangan,
  requireKeterangan,
  keteranganPlaceholder,
  emptyText,
  submit,
  manual,
}: {
  /** v1 "stok manual": members type their own stock instead of the app
   *  reading a central stock. `verb` is the past-tense action ("didepo"). */
  manual?: { verb: string };
  entities: CartEntity[];
  /** what a row is called: "bahan" / "barang" */
  noun: string;
  title: string;
  mode: "deposit" | "withdraw";
  defaultKeterangan: string;
  requireKeterangan: boolean;
  keteranganPlaceholder: string;
  emptyText: string;
  submit: StockCartSubmit;
}) {
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<Row[]>([]);
  const [keterangan, setKeterangan] = useState(defaultKeterangan);
  const [stockMode, setStockMode] = useState<StockMode>("sesudah");
  const [photoUrl, setPhotoUrl] = useState("");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  const byId = useMemo(() => new Map(entities.map((e) => [e._id, e])), [entities]);
  const cartIds = useMemo(() => new Set(cart.map((r) => r.id)), [cart]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entities;
    return entities.filter((e) => e.name.toLowerCase().includes(q));
  }, [entities, query]);

  function toggle(entity: CartEntity) {
    setSentMessage(null);
    setError("");
    setCart((c) => (c.some((r) => r.id === entity._id) ? c.filter((r) => r.id !== entity._id) : [...c, { id: entity._id, quantity: 1, currentStock: "" }]));
  }

  const remove = (id: string) => setCart((c) => c.filter((r) => r.id !== id));
  const setQty = (id: string, quantity: number) => setCart((c) => c.map((r) => (r.id === id ? { ...r, quantity } : r)));
  const setStock = (id: string, currentStock: number | "") => setCart((c) => c.map((r) => (r.id === id ? { ...r, currentStock } : r)));

  const overdrawn =
    mode === "withdraw" &&
    cart.some((r) => (manual ? manualRemaining(stockMode, r.currentStock, r.quantity, "out") : (byId.get(r.id)?.stock ?? 0) - r.quantity) < 0);
  const needKeterangan = requireKeterangan && !keterangan.trim();
  const canSubmit = cart.length > 0 && !needKeterangan;
  const hint =
    cart.length === 0 ? `Pilih ${noun} dulu` : needKeterangan ? "Isi keterangan dulu" : overdrawn ? "Ada stok yang bakal minus — cek lagi sebelum kirim" : "";

  function handleSubmit() {
    if (!canSubmit) return;
    setError("");
    setSentMessage(null);
    startTransition(async () => {
      try {
        const result = await submit({
          keterangan: keterangan.trim() || defaultKeterangan,
          rows: cart.map((r) => ({ id: r.id, quantity: r.quantity || 1, currentStock: r.currentStock === "" ? 0 : r.currentStock })),
          photoUrl: photoUrl || undefined,
          stockMode: manual ? stockMode : undefined,
        });
        setSentMessage(result.message);
        setCart([]);
        setKeterangan(defaultKeterangan);
        setPhotoUrl("");
      } catch (err: any) {
        setError(err?.message || "Gagal mencatat & mengirim webhook.");
      }
    });
  }

  if (entities.length === 0) {
    return <EmptyState icon={<Package className="h-6 w-6" />}>{emptyText}</EmptyState>;
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      <Card className="p-4 lg:col-span-2 lg:self-start">
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 v2-faint-fg" />
          <Input
            className="pl-10"
            placeholder={`Cari ${noun}... (Enter untuk pilih yang pertama)`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && filtered[0]) {
                e.preventDefault();
                if (!cartIds.has(filtered[0]._id)) toggle(filtered[0]);
                setQuery("");
              }
            }}
          />
        </div>
        <div className="v2-scroll v2-pickscroll">
          <PickerGrid>
            {filtered.map((e) => (
              <PickerTile key={e._id} selected={cartIds.has(e._id)} onClick={() => toggle(e)} imageUrl={e.imageUrl} name={e.name} meta={manual ? undefined : `Stok ${e.stock ?? 0}`} />
            ))}
          </PickerGrid>
          {filtered.length === 0 && <p className="v2-muted-fg py-6 text-center text-sm">Tidak ada {noun} yang cocok.</p>}
        </div>
        {cart.length > 0 && (
          <button
            type="button"
            className="v2-pop-in mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-[var(--v2-primary-soft)] py-2 text-[13px] font-semibold text-[var(--v2-primary-ink)] lg:hidden"
            onClick={() => document.getElementById("v2-stock-cart")?.scrollIntoView({ behavior: "smooth", block: "start" })}
          >
            <ShoppingCart className="h-4 w-4" /> Lihat cart ({cart.length}) <ArrowDown className="h-4 w-4" />
          </button>
        )}
      </Card>

      <Card className="v2-sticky space-y-4 p-5 lg:col-span-3" id="v2-stock-cart">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">{title}</h3>
          <span className={cn("v2-tag", cart.length > 0 && "is-primary")}>
            <ShoppingCart className="h-3.5 w-3.5" /> {cart.length} {noun}
          </span>
        </div>

        {cart.length === 0 ? (
          <EmptyState icon={<ShoppingCart className="h-6 w-6" />}>Klik {noun} di sebelah kiri — langsung masuk ke cart ini.</EmptyState>
        ) : (
          <div className="space-y-2">
            {cart.map((row) => {
              const entity = byId.get(row.id);
              if (!entity) return null;
              const current = entity.stock ?? 0;
              const after = manual
                ? manualRemaining(stockMode, row.currentStock, row.quantity, mode === "deposit" ? "in" : "out")
                : mode === "deposit"
                  ? current + row.quantity
                  : current - row.quantity;
              const bad = after < 0;
              return (
                <div key={row.id} className={cn("v2-line", bad && "is-bad")}>
                  <div className="flex min-w-[150px] flex-1 items-center gap-3">
                    <Thumb imageUrl={entity.imageUrl} alt={entity.name} size={40} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{entity.name}</p>
                      <p className={cn("v2-flow v2-mono", bad && "is-neg")}>
                        {manual ? (
                          <>
                            Stok akhir <b>{after}</b>
                          </>
                        ) : (
                          <>
                            {current} <ArrowRight className="inline h-3 w-3" /> <b>{after}</b>
                          </>
                        )}
                        {bad && " (minus!)"}
                      </p>
                    </div>
                  </div>
                  {manual && <StockInput value={row.currentStock} onChange={(v) => setStock(row.id, v)} label={`Stok kamu ${entity.name}`} />}
                  <QtyStepper small value={row.quantity} onChange={(n) => setQty(row.id, n)} label={`Jumlah ${entity.name}`} />
                  <button type="button" className="v2-icon-btn" onClick={() => remove(row.id)} aria-label={`Hapus ${entity.name} dari cart`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {manual && cart.length > 0 && <StockModeSelect value={stockMode} onChange={setStockMode} verb={manual.verb} extra="Berlaku untuk semua barang di cart." />}

        <div>
          <FieldLabel>Keterangan{requireKeterangan ? "" : " (opsional)"}</FieldLabel>
          <Input value={keterangan} onChange={(e) => setKeterangan(e.target.value)} placeholder={keteranganPlaceholder} />
        </div>

        <PhotoField label="Foto (opsional)" value={photoUrl} onChange={setPhotoUrl} />

        <div className="space-y-2">
          <Button key={canSubmit ? "ready" : "idle"} className={cn("w-full", canSubmit && "v2-ready")} size="lg" onClick={handleSubmit} loading={isPending} disabled={!canSubmit}>
            {!isPending && <Send />} Catat & Kirim{cart.length > 0 ? ` (${cart.length})` : ""}
          </Button>
          {hint && <p className={cn("text-center text-xs", overdrawn && canSubmit ? "font-semibold text-[var(--v2-down)]" : "v2-muted-fg")}>{hint}</p>}
        </div>

        <InlineError>{error}</InlineError>
        <Receipt message={sentMessage} />
      </Card>
    </div>
  );
}
