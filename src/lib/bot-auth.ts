import { NextRequest, NextResponse } from "next/server";

/** Shared-secret auth for the bot-boa API routes — the bot has no browser
 *  session, so it authenticates with a static bearer token instead. */
export function checkBotAuth(req: NextRequest): NextResponse | null {
  const expected = process.env.BOA_BOT_SECRET;
  const auth = req.headers.get("authorization");
  if (!expected || auth !== `Bearer ${expected}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}
