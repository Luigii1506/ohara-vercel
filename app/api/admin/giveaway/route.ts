export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { GiveawayError, addGiveawayTime, cancelGiveaway, endGiveaway, giveawayBoard, setGiveawayWinners, showGiveaway, showGiveawayWinners, startGiveaway } from "@/lib/giveaway";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Studio → Giveaway (solo ADMIN: middleware de /api/admin). GET y cada POST regresan cómo va.
 *   POST { op: "start", winners, durationSec, show } · { op: "show", show } · { op: "winners", winners } · { op: "time", sec } · { op: "draw" } ·
 *        { op: "cancel" } · { op: "winners_on_air", id, show }
 */
export async function GET() {
  try {
    return NextResponse.json(await giveawayBoard(), { headers: NO_STORE });
  } catch (error) {
    console.error("[admin/giveaway] GET", error);
    return NextResponse.json({ error: "No pudimos cargar el giveaway" }, { status: 500, headers: NO_STORE });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (body.op === "start") await startGiveaway(body);
    else if (body.op === "show") await showGiveaway(body.show === true);
    else if (body.op === "winners") await setGiveawayWinners(body.winners);
    else if (body.op === "time") await addGiveawayTime(body.sec);
    else if (body.op === "draw") await endGiveaway();
    else if (body.op === "cancel") await cancelGiveaway();
    else if (body.op === "winners_on_air") await showGiveawayWinners(body.id, body.show === true);
    else throw new GiveawayError("Operación desconocida.");
    return NextResponse.json(await giveawayBoard(), { headers: NO_STORE });
  } catch (error) {
    if (error instanceof GiveawayError) return NextResponse.json({ error: error.message }, { status: error.status, headers: NO_STORE });
    console.error("[admin/giveaway] POST", error);
    return NextResponse.json({ error: "No pudimos guardar el cambio" }, { status: 500, headers: NO_STORE });
  }
}
