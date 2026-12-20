import { NextRequest, NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongodb";
import { AppSetting } from "@/models/AppSetting";
import { checkBotAuth } from "@/lib/bot-auth";

/** Tracks the single Discord message ID the FiveM "BOA tag" monitor keeps
 *  editing in place, so it survives bot-boa restarts. No admin check
 *  needed — it's the bot's own periodic timer, not a user action. */
export async function GET(req: NextRequest) {
  const unauthorized = checkBotAuth(req);
  if (unauthorized) return unauthorized;

  await dbConnect();
  const setting = await AppSetting.findOne({ key: "global" }).lean<{ fivemMonitorMessageId?: string }>();
  return NextResponse.json({ messageId: setting?.fivemMonitorMessageId || null });
}

export async function POST(req: NextRequest) {
  const unauthorized = checkBotAuth(req);
  if (unauthorized) return unauthorized;

  const body = await req.json().catch(() => null);
  if (!body || typeof body.messageId !== "string") {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  await dbConnect();
  await AppSetting.findOneAndUpdate(
    { key: "global" },
    { key: "global", fivemMonitorMessageId: body.messageId },
    { upsert: true },
  );
  return NextResponse.json({ ok: true });
}
