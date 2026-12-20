import { NextRequest, NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongodb";
import { Member } from "@/models/Member";
import { checkBotAuth } from "@/lib/bot-auth";

/** Backs the Discord bot's `/add` — lets a boss_strap/admin add someone as
 *  Party Strap + BOA Only in one shot, find-or-create, without touching the
 *  web app. `callerDiscordId` is re-verified against Member.role here, not
 *  just trusted from the bot process — the shared-secret bearer auth
 *  (checkBotAuth) only proves the request came from the bot, not that the
 *  Discord user who ran the command is actually allowed to grant this. */
export async function POST(req: NextRequest) {
  const unauthorized = checkBotAuth(req);
  if (unauthorized) return unauthorized;

  const body = await req.json().catch(() => null);
  if (
    !body ||
    typeof body.callerDiscordId !== "string" ||
    typeof body.targetDiscordId !== "string" ||
    typeof body.targetUsername !== "string"
  ) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const explicitName = typeof body.targetName === "string" && body.targetName.trim() ? body.targetName.trim() : undefined;

  await dbConnect();

  const caller = await Member.findOne({ discordId: body.callerDiscordId }).lean<{ role?: string; accessStatus?: string }>();
  if (caller?.accessStatus || (caller?.role !== "boss_strap" && caller?.role !== "admin")) {
    return NextResponse.json({ error: "Cuma Boss Strap atau admin yang bisa pakai /add." }, { status: 403 });
  }

  let member = await Member.findOne({ discordId: body.targetDiscordId });
  let created = false;

  if (!member) {
    try {
      member = await Member.create({
        discordId: body.targetDiscordId,
        name: explicitName || body.targetUsername,
        username: body.targetUsername,
        role: "party_strap",
        isBoaOnly: true,
      });
      created = true;
    } catch (err: any) {
      // Two /add calls for the same brand-new user landed at once.
      if (err?.code === 11000) {
        member = await Member.findOne({ discordId: body.targetDiscordId });
      } else {
        throw err;
      }
    }
  }

  if (!member) {
    return NextResponse.json({ error: "Gagal menambahkan anggota." }, { status: 500 });
  }

  const alreadySet = member.role === "party_strap" && member.isBoaOnly;
  member.role = "party_strap";
  member.isBoaOnly = true;
  if (explicitName) member.name = explicitName;
  await member.save();

  return NextResponse.json({ name: member.name, created, alreadySet });
}
