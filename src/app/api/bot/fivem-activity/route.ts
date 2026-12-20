import { NextRequest, NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongodb";
import { PlayerActivityLog } from "@/models/PlayerActivityLog";
import { checkBotAuth } from "@/lib/bot-auth";
import { vestWeekKey, vestWeekRangeUtc, jakartaMonthKey, jakartaMonthRangeUtc } from "@/lib/jakarta-time";

const WINDOW_MINUTES = 10;

/** Called every 10-minute FiveM check (and manual "Update Now" clicks) with
 *  the BOA-tagged names seen online right then — one credited window per
 *  name, upserted so a manual click landing in the same window as the
 *  scheduled check doesn't double-count it. This is the durable backing
 *  store for "Ticket v2" (bot-boa's fivem-monitor.ts), since the bot's own
 *  live playtime counter is in-memory and resets on restart. */
export async function POST(req: NextRequest) {
  const unauthorized = checkBotAuth(req);
  if (unauthorized) return unauthorized;

  const body = await req.json().catch(() => null);
  if (!body || !Array.isArray(body.names) || typeof body.windowStart !== "string") {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const windowStart = new Date(body.windowStart);
  if (Number.isNaN(windowStart.getTime())) {
    return NextResponse.json({ error: "Invalid windowStart" }, { status: 400 });
  }

  await dbConnect();
  await Promise.all(
    (body.names as unknown[])
      .filter((n): n is string => typeof n === "string" && n.trim().length > 0)
      .map((name) =>
        PlayerActivityLog.updateOne(
          { name, windowStart },
          { $setOnInsert: { name, windowStart } },
          { upsert: true },
        ),
      ),
  );
  return NextResponse.json({ ok: true });
}

/** Ticket v2's read side — accumulated names + total minutes (credited
 *  windows x 10) for "this week" (Monday 00:00 WIB, same boundary Vest
 *  Biru's weekly claim uses) or "this month" (1st 00:00 WIB), sorted by
 *  most time first. */
export async function GET(req: NextRequest) {
  const unauthorized = checkBotAuth(req);
  if (unauthorized) return unauthorized;

  const period = req.nextUrl.searchParams.get("period");
  if (period !== "week" && period !== "month") {
    return NextResponse.json({ error: "period must be 'week' or 'month'" }, { status: 400 });
  }

  const now = new Date();
  const { start, end } =
    period === "week" ? vestWeekRangeUtc(vestWeekKey(now)) : jakartaMonthRangeUtc(jakartaMonthKey(now));

  await dbConnect();
  // Grouped and sorted by Mongo itself (not pulled row-by-row into Node) —
  // with months of 10-minute windows across every tracked player, the old
  // find-all-then-count-in-JS approach was shipping thousands of raw rows
  // over the wire on every click.
  const grouped = await PlayerActivityLog.aggregate<{ _id: string; windows: number }>([
    { $match: { windowStart: { $gte: start, $lt: end } } },
    { $group: { _id: "$name", windows: { $sum: 1 } } },
    { $sort: { windows: -1 } },
  ]);

  const players = grouped.map((g) => ({ name: g._id, totalMinutes: g.windows * WINDOW_MINUTES }));

  return NextResponse.json({ players });
}
