"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { dbConnect } from "@/lib/mongodb";
import { Member } from "@/models/Member";
import { isPartyStrapAdmin, requirePartyStrapAdmin } from "@/lib/party-strap-auth";
import { normalizeName } from "@/lib/member-names";

// Gate for ensureRosterMember — NamePicker's "+ Tambah nama baru" is used
// across the sell/registry forms, so anyone with a real, approved role can
// add a roster entry. Just "pending" is excluded.
async function requireMember() {
  const session = await getServerSession(authOptions);
  const role = (session?.user as any)?.role;
  if (role === "pending" || !role) throw new Error("Unauthorized");
  return session;
}

/** Unlike every other Member flag, boss_strap (not just true admin) can set
 *  this one — it's a Party Strap-only concern (who gets Vest Biru free +
 *  reimbursed vs. who pays full price). */
export async function setMemberDrugFlag(memberId: string, isDrugMember: boolean) {
  await requirePartyStrapAdmin();

  await dbConnect();
  await Member.findByIdAndUpdate(memberId, { isDrugMember: !!isDrugMember });

  revalidatePath("/admin");
  revalidatePath("/jualan");
}

const assignableRoleSchema = z.enum(["pending", "party_strap", "boss_strap"]);

/** Admin/boss_strap assigns a Party Strap role to a Discord-login member —
 *  the web equivalent of the Discord bot's /add command. Only "pending",
 *  "party_strap", "boss_strap" are assignable here; "member" and "admin" are
 *  legacy BOA-side values. BOA Only follows the role: party_strap is always
 *  BOA Only, every other role clears it (boss_strap already has full access
 *  through its admin powers), so it is never a separate setting. */
export async function setMemberRole(memberId: unknown, role: unknown): Promise<ActionResult> {
  await requirePartyStrapAdmin();
  const id = memberIdSchema.safeParse(memberId);
  const parsedRole = assignableRoleSchema.safeParse(role);
  if (!id.success || !parsedRole.success) return fail("Data tidak valid — muat ulang halaman.");

  await dbConnect();
  const doc = await Member.findById(id.data, "role accessStatus").lean<{ role?: string; accessStatus?: string } | null>();
  if (!doc) return fail("Anggota tidak ditemukan — muat ulang halaman.");
  if (doc.role === "admin") return fail("Role admin dikelola di BOA — tidak bisa diubah dari sini.");
  // Changing the role of a blocked account would look like it did something
  // while the person is still locked out — make the admin lift the block first.
  if (doc.accessStatus) return fail(`Akun ini sedang ${doc.accessStatus === "rejected" ? "ditolak" : "dinonaktifkan"} — aktifkan kembali dulu sebelum mengubah role-nya.`);

  await Member.updateOne({ _id: id.data }, { $set: { role: parsedRole.data, isBoaOnly: parsedRole.data === "party_strap" } });

  revalidatePath("/v2/admin/roles");
  revalidatePath("/v2/admin");
  revalidatePath("/admin");
  return { ok: true };
}

const webhookUrlSchema = z
  .string()
  .trim()
  .refine((v) => v === "" || v.startsWith("https://discord.com/api/webhooks/") || v.startsWith("https://discordapp.com/api/webhooks/"), {
    message: "Harus URL webhook Discord yang valid (https://discord.com/api/webhooks/...)",
  });

/** Self-service — a BOA Only member manages their OWN webhook URL, not
 *  something an admin sets for them, since each of them posts crafting
 *  notices to their own personal channel/vault tracking. Acts on whichever
 *  Member the current session's discordId resolves to, never an arbitrary
 *  memberId passed in from the client. */
export async function updateOwnCraftingWebhook(url: unknown) {
  const session = await getServerSession(authOptions);
  const discordId = (session?.user as any)?.id;
  const isBoaOnly = (session?.user as any)?.isBoaOnly;
  const role = (session?.user as any)?.role;
  if (!discordId || (!isBoaOnly && !isPartyStrapAdmin(role))) throw new Error("Unauthorized");

  const parsed = webhookUrlSchema.parse(url);

  await dbConnect();
  await Member.findOneAndUpdate({ discordId }, { craftingWebhookUrl: parsed });

  revalidatePath("/crafting");
}

/** Same self-service pattern as updateOwnCraftingWebhook, but for a
 *  separate field — Loker 8 deposit/withdraw notices go to a different
 *  Discord channel than bahan (WD) notices, so each BOA Only member sets
 *  the two independently. */
export async function updateOwnLoker8Webhook(url: unknown) {
  const session = await getServerSession(authOptions);
  const discordId = (session?.user as any)?.id;
  const isBoaOnly = (session?.user as any)?.isBoaOnly;
  const role = (session?.user as any)?.role;
  if (!discordId || (!isBoaOnly && !isPartyStrapAdmin(role))) throw new Error("Unauthorized");

  const parsed = webhookUrlSchema.parse(url);

  await dbConnect();
  await Member.findOneAndUpdate({ discordId }, { loker8WebhookUrl: parsed });

  revalidatePath("/loker8");
}

const nameSchema = z.string().trim().min(1, "Nama wajib diisi");

/** Finds-or-creates a roster entry by name (case-insensitive), for the
 *  "+ Tambah anggota baru" option in the Nama picker. Any active member can
 *  call this — adding a crew name is a routine part of selling/depositing,
 *  not an admin-only action. */
export async function ensureRosterMember(name: unknown) {
  await requireMember();
  const parsedName = nameSchema.parse(name);

  await dbConnect();
  const escaped = parsedName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const existing = await Member.findOne({ name: new RegExp(`^${escaped}$`, "i") }).lean<{
    _id: string;
    name: string;
  }>();
  if (existing) return { _id: String(existing._id), name: existing.name };

  const created = await Member.create({ name: parsedName, role: "pending" });
  revalidatePath("/");
  return { _id: String(created._id), name: created.name };
}

// ---------------------------------------------------------------------------
// Duplicate names — admin tools for the "Nama Ganda" page. History elsewhere
// (sales, vest distributions, weapon registry, activity) stores names as plain
// text, never a Member _id, so merging/deleting/renaming a Member never breaks
// those rows; it only fixes lookups that go through the Member collection.
// ---------------------------------------------------------------------------

const memberIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "ID tidak valid");

/** Expected failures come back as a value, not a throw: Next redacts the
 *  message of anything thrown from a server action in production, so the
 *  admin would only ever see a generic error instead of the actual reason. */
export type ActionResult = { ok: true } | { ok: false; error: string };
const fail = (error: string): ActionResult => ({ ok: false, error });

async function siblingsOf(member: { _id: unknown; name: string }) {
  const key = normalizeName(member.name);
  const all = await Member.find({}, "name").lean<{ _id: unknown; name: string }[]>();
  return all.filter((m) => String(m._id) !== String(member._id) && normalizeName(m.name) === key);
}

function revalidateMemberPages() {
  revalidatePath("/v2/admin/nama-ganda");
  revalidatePath("/v2/admin/roles");
  revalidatePath("/v2/admin");
  revalidatePath("/v2/jualan/jual");
  revalidatePath("/v2/jualan/registry");
  revalidatePath("/admin");
}

/** Folds a roster-only entry (no Discord login) into another Member with the
 *  same name — typically the real Discord account — then deletes the roster
 *  entry. Carries over the things only the roster entry might have: the
 *  anak-drug flag, vest personalStock and webhook URLs (never overwriting what
 *  the target already has). A Discord account itself can't be the source. */
export async function mergeDuplicateMember(sourceId: unknown, targetId: unknown): Promise<ActionResult> {
  await requirePartyStrapAdmin();
  const ids = z.object({ s: memberIdSchema, t: memberIdSchema }).safeParse({ s: sourceId, t: targetId });
  if (!ids.success) return fail("Data tidak valid — muat ulang halaman.");
  const { s: sId, t: tId } = ids.data;
  if (sId === tId) return fail("Pilih dua data yang berbeda.");

  await dbConnect();
  const [source, target] = await Promise.all([Member.findById(sId), Member.findById(tId)]);
  if (!source || !target) return fail("Data tidak ditemukan — mungkin sudah dirapikan. Muat ulang halaman.");
  if (normalizeName(source.name) !== normalizeName(target.name)) return fail("Nama kedua data sudah tidak sama — muat ulang halaman.");
  if (source.discordId) return fail("Akun Discord tidak bisa digabung ke data lain. Ganti namanya, atau hapus kalau belum disetujui.");

  const set: Record<string, unknown> = {};
  if (source.isDrugMember && !target.isDrugMember) set.isDrugMember = true;
  if (source.craftingWebhookUrl && !target.craftingWebhookUrl) set.craftingWebhookUrl = source.craftingWebhookUrl;
  if (source.loker8WebhookUrl && !target.loker8WebhookUrl) set.loker8WebhookUrl = source.loker8WebhookUrl;

  const merged: Record<string, number> = { ...((target.personalStock as Record<string, number>) ?? {}) };
  for (const [itemId, qty] of Object.entries((source.personalStock as Record<string, number>) ?? {})) {
    const n = Number(qty) || 0;
    if (n !== 0) merged[itemId] = (Number(merged[itemId]) || 0) + n;
  }
  if (JSON.stringify(merged) !== JSON.stringify(target.personalStock ?? {})) set.personalStock = merged;

  if (Object.keys(set).length > 0) await Member.updateOne({ _id: target._id }, { $set: set });
  await Member.deleteOne({ _id: source._id });

  revalidateMemberPages();
  return { ok: true };
}

/** Deletes one of several same-name Members. Roster-only entries can always
 *  go. A Discord account only if it was never approved (role "pending") and
 *  isn't the caller's own — an approved account has a role and access, so
 *  change its role or rename it instead. */
export async function deleteDuplicateMember(memberId: unknown): Promise<ActionResult> {
  const session = await requirePartyStrapAdmin();
  const parsed = memberIdSchema.safeParse(memberId);
  if (!parsed.success) return fail("Data tidak valid — muat ulang halaman.");

  await dbConnect();
  const doc = await Member.findById(parsed.data).lean<{ _id: unknown; name: string; discordId?: string; role?: string } | null>();
  if (!doc) return fail("Data tidak ditemukan — mungkin sudah dirapikan. Muat ulang halaman.");
  if ((await siblingsOf(doc)).length === 0) return fail("Nama ini sudah tidak ganda — tidak ada yang perlu dihapus.");

  if (doc.discordId) {
    if (doc.discordId === (session?.user as any)?.id) return fail("Tidak bisa menghapus akunmu sendiri.");
    if (doc.role !== "pending") return fail("Akun Discord ini sudah disetujui. Ubah role-nya jadi Pending dulu, atau ganti namanya.");
  }

  await Member.deleteOne({ _id: doc._id });
  revalidateMemberPages();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Closing or removing a Discord login (Role Pengguna page)
// ---------------------------------------------------------------------------

/** The only roles this app manages. "admin" and the legacy "member" live in
 *  BOA, which shares this collection — blocking or deleting those from here
 *  would cut someone off from the other app. */
const MANAGEABLE_ROLES = new Set(["pending", "party_strap", "boss_strap"]);

type ManageTarget = { _id: unknown; name: string; discordId?: string; role?: string; accessStatus?: string };

/** Loads the account an admin wants to block/remove and refuses the ones that
 *  must stay out of reach: roster-only entries (no login — "Nama Ganda" handles
 *  those), the caller's own account, BOA-managed roles. */
async function loadManageable(session: Awaited<ReturnType<typeof requirePartyStrapAdmin>>, memberId: unknown) {
  const parsed = memberIdSchema.safeParse(memberId);
  if (!parsed.success) return { ok: false as const, error: "Data tidak valid — muat ulang halaman." };

  await dbConnect();
  const doc = await Member.findById(parsed.data, "name discordId role accessStatus").lean<ManageTarget | null>();
  if (!doc) return { ok: false as const, error: "Akun tidak ditemukan — mungkin sudah dihapus. Muat ulang halaman." };
  if (!doc.discordId) return { ok: false as const, error: "Ini data roster tanpa login Discord — rapikan lewat halaman Nama Ganda." };
  if (doc.discordId === (session?.user as any)?.id) return { ok: false as const, error: "Tidak bisa dilakukan pada akunmu sendiri." };
  if (doc.role === "admin") return { ok: false as const, error: "Role admin dikelola di BOA — tidak bisa diubah dari sini." };
  if (!MANAGEABLE_ROLES.has(doc.role ?? "")) return { ok: false as const, error: "Akun ini milik BOA — kelola dari BOA." };
  return { ok: true as const, doc };
}

const accessActionSchema = z.enum(["reject", "disable", "restore"]);

/** Closes or reopens one account's access, keeping its role and history:
 *   - "reject"  — a still-Pending sign-up is turned down. It leaves the
 *                 approval queue and the person sees "Pendaftaran ditolak"
 *                 instead of being able to ask again by simply logging in.
 *   - "disable" — an approved account is switched off.
 *   - "restore" — undoes either; a rejected account is Pending again, a
 *                 disabled one gets its old role back.
 *  Takes effect on the person's next request (the session re-reads the
 *  account every time), no re-login needed. */
export async function setMemberAccess(memberId: unknown, action: unknown): Promise<ActionResult> {
  const session = await requirePartyStrapAdmin();
  const act = accessActionSchema.safeParse(action);
  if (!act.success) return fail("Aksi tidak dikenal — muat ulang halaman.");
  const target = await loadManageable(session, memberId);
  if (!target.ok) return fail(target.error);
  const { doc } = target;

  if (act.data === "restore") {
    if (doc.accessStatus) await Member.updateOne({ _id: doc._id }, { $unset: { accessStatus: 1 } });
  } else if (act.data === "reject") {
    if (doc.role !== "pending") return fail("Hanya akun yang masih Pending yang bisa ditolak. Untuk akun yang sudah punya akses, pilih Nonaktifkan.");
    await Member.updateOne({ _id: doc._id }, { $set: { accessStatus: "rejected" } });
  } else {
    if (doc.role === "pending") return fail("Akun Pending belum punya akses. Pilih Tolak kalau kamu tidak ingin menyetujuinya.");
    await Member.updateOne({ _id: doc._id }, { $set: { accessStatus: "disabled" } });
  }

  revalidateMemberPages();
  return { ok: true };
}

/** Permanently removes a Discord login. Sales, activity, registry and vest
 *  history stay (they store names/Discord IDs as text), but what lives on the
 *  account itself goes: vest personalStock, the anak-drug flag, webhook URLs.
 *  If the person logs in again they start over as a new Pending account.
 *  Switching access off ("disable"/"reject") is the reversible alternative. */
export async function deleteMemberAccount(memberId: unknown): Promise<ActionResult> {
  const session = await requirePartyStrapAdmin();
  const target = await loadManageable(session, memberId);
  if (!target.ok) return fail(target.error);

  await Member.deleteOne({ _id: target.doc._id });
  revalidateMemberPages();
  return { ok: true };
}

/** Changes a Member's display name — from the Role Pengguna page, or on
 *  "Nama Ganda" to split two real people who share one name. Admin and
 *  boss_strap only. Refuses a name some other Member already has (ignoring
 *  case/spacing). Past records (sales, vest, registry, activity) keep the old
 *  spelling because they store names as text; the account's own session picks
 *  up the new name on its next request. */
export async function renameMember(memberId: unknown, newName: unknown): Promise<ActionResult> {
  await requirePartyStrapAdmin();
  const id = memberIdSchema.safeParse(memberId);
  const nm = nameSchema.safeParse(newName);
  if (!id.success) return fail("Data tidak valid — muat ulang halaman.");
  if (!nm.success) return fail("Nama wajib diisi.");
  const name = nm.data.replace(/\s+/g, " ");

  await dbConnect();
  const doc = await Member.findById(id.data).lean<{ _id: unknown; name: string } | null>();
  if (!doc) return fail("Data tidak ditemukan — mungkin sudah dirapikan. Muat ulang halaman.");

  const key = normalizeName(name);
  const all = await Member.find({}, "name").lean<{ _id: unknown; name: string }[]>();
  if (all.some((m) => String(m._id) !== String(doc._id) && normalizeName(m.name) === key)) {
    return fail(`Nama "${name}" sudah dipakai orang lain. Pilih nama yang berbeda.`);
  }

  await Member.updateOne({ _id: doc._id }, { $set: { name } });
  revalidateMemberPages();
  return { ok: true };
}
