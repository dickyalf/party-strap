import { NextRequest, NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongodb";
import { Member } from "@/models/Member";
import { checkBotAuth } from "@/lib/bot-auth";

/** Resolves a Discord user to their registered claim name and role, so the
 *  bot can enforce the same "must be an approved member" gate the web app's
 *  own login does — without ever touching the database itself. */
export async function GET(req: NextRequest) {
  const unauthorized = checkBotAuth(req);
  if (unauthorized) return unauthorized;

  const discordId = req.nextUrl.searchParams.get("discordId");
  if (!discordId) {
    return NextResponse.json({ error: "Missing discordId" }, { status: 400 });
  }

  await dbConnect();
  const member = await Member.findOne({ discordId }).lean<{ name?: string; role?: string; isBrangkas?: boolean; accessStatus?: string }>();
  if (!member) {
    return NextResponse.json({ found: false });
  }

  return NextResponse.json({
    found: true,
    name: member.name,
    // An account an admin rejected/deactivated keeps its stored role (so
    // re-enabling restores it) but must not pass the bot's approval gate —
    // same mapping the web login applies (see lib/auth.ts).
    role: member.accessStatus ? "pending" : member.role,
    isBrangkas: !!member.isBrangkas,
  });
}

/** Find-or-create version, used by /list and the list-panel buttons —
 *  listing shouldn't be gated on approval, so a never-seen Discord user gets
 *  a roster-only Member created on the spot (role "pending") instead of
 *  being turned away. Defaults the name to their Discord username, unless an
 *  explicit `name` is given (the list-panel's "first time" modal asks for a
 *  real name instead). An admin can still rename them properly from the
 *  Anggota page afterward either way; nothing here is a name Production
 *  entries stay tied to, so renaming later doesn't touch past listings. */
export async function POST(req: NextRequest) {
  const unauthorized = checkBotAuth(req);
  if (unauthorized) return unauthorized;

  const body = await req.json().catch(() => null);
  if (!body || typeof body.discordId !== "string" || typeof body.username !== "string") {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const explicitName = typeof body.name === "string" && body.name.trim() ? body.name.trim() : undefined;

  await dbConnect();
  let member = await Member.findOne({ discordId: body.discordId }).lean<{ name?: string; role?: string }>();
  let created = false;

  if (!member) {
    try {
      const doc = await Member.create({
        discordId: body.discordId,
        name: explicitName || body.username,
        username: body.username,
        role: "pending",
      });
      member = { name: doc.name, role: doc.role };
      created = true;
    } catch (err: any) {
      // Two /list calls from the same brand-new user landed at once.
      if (err?.code === 11000) {
        member = await Member.findOne({ discordId: body.discordId }).lean<{ name?: string; role?: string }>();
      } else {
        throw err;
      }
    }
  }

  if (!member) {
    return NextResponse.json({ error: "Gagal membuat data anggota" }, { status: 500 });
  }

  return NextResponse.json({ name: member.name, role: member.role, created });
}
