import { Schema, model, models, type InferSchemaType } from "mongoose";

// Raw materials (Metal, Coal, Boar, ...) are shared across many recipes —
// keeping their images here (keyed by name) means setting one once makes it
// show up everywhere that material is used as an ingredient, instead of
// having to re-attach an image per recipe per material.
const MaterialSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    imageUrl: { type: String, trim: true },
    // kg per single unit — the calculator multiplies this by however many
    // of this material a craft run actually needs, to show total weight.
    weightPerUnit: { type: Number, min: 0 },
    // Crafting v2 ONLY — the real, centralized, always-current stock count.
    // v1 never reads/writes this (each user re-types their own stock by
    // hand every time); v2's craft action decrements it automatically, and
    // admins can correct it directly if something got mis-recorded.
    centralStock: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export type MaterialDoc = InferSchemaType<typeof MaterialSchema>;

export const Material = models.Material || model("Material", MaterialSchema);
