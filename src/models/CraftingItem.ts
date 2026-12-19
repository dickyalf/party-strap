import { Schema, model, models, type InferSchemaType } from "mongoose";

// Raw material name (e.g. "Metal", "Boar", "RUSTY ARMOR") + how much of it
// one craft action of the parent item consumes. Free-form string rather
// than a reference to a separate Material collection — the source
// spreadsheet only ever used materials as plain row labels, no other data
// (images, stock) attached to them, so a whole extra collection would be
// overhead for nothing.
const CraftingIngredientSchema = new Schema(
  {
    material: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const CraftingItemSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    imageUrl: { type: String, trim: true },
    // How many of `name` one craft action produces — e.g. 5 for "1 craft =
    // 5 vest", 1 for items crafted one at a time. The calculator divides
    // the desired quantity by this to work out how many craft actions
    // (and therefore how much total material/time) are actually needed.
    batchYield: { type: Number, required: true, default: 1, min: 1 },
    ingredients: { type: [CraftingIngredientSchema], default: [] },
    // kg per single crafted unit — optional since it's not always known
    // right away; the calculator just omits "Total Berat Hasil" if unset.
    weightPerUnit: { type: Number, min: 0 },
    // Loker 8 sell price per unit — only set for items that actually get
    // sold out of Loker 8. Drives the "Harga"/"Total" lines that show up on
    // a Withdraw with reason "Dibeli".
    price: { type: Number, min: 0 },
    // Marks this as a firearm for Loker 8 purposes — a Withdraw with reason
    // "Dibeli" requires one serial number per unit sold for these, but not
    // for ammo/vests/etc.
    isWeapon: { type: Boolean, default: false },
    // Vests — each member's own personal item, not Loker 8 shared stock.
    // Excluded from Deposit entirely; still withdrawable (decrements the
    // member's own persisted personalStock instead of the manually-typed
    // Loker 8 figure) but never shows up in the Discord message.
    isPersonal: { type: Boolean, default: false },
    // Loker 8 v2 ONLY — the real, centralized, always-current stock count.
    // v1 never reads or writes this (it has each user re-type the figure
    // by hand every time); v2 Deposit/Withdraw increment/decrement it
    // automatically, and admins can correct it directly if something got
    // mis-recorded.
    centralStock: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export type CraftingItemDoc = InferSchemaType<typeof CraftingItemSchema>;

export const CraftingItem = models.CraftingItem || model("CraftingItem", CraftingItemSchema);
