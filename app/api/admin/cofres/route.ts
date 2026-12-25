export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { setChestsOnAir } from "@/lib/chests/obs";
import { ChestError, chestBoard, giftPlays, previewProduct, removePlay, saveChestSettings, watchPlay } from "@/lib/chests";

/**
 * Studio → Cofres (solo ADMIN, lo cuida middleware.ts).
 *   GET ?live=<liveId>   → tabla del live, ajustes y lives con partidas
 *   GET ?play=<id>       → una partida con todo lo que pasó (el juego la repite o la sigue en vivo)
 *   GET ?product=<texto> → qué productos recientes atrapa ese texto
 *   POST op: settings | gift { customerIds, source, liveId } | remove { id }
 *           | obs { playId | null, auto, sound } → qué sale en OBS (lib/chests/obs.ts)
 */

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const fail = (error: unknown) => {
  if (error instanceof ChestError) return json({ error: error.message }, 409);
  console.error("[admin/cofres]", error);
  return json({ error: "Algo falló" }, 500);
};

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    if (params.has("play")) {
      const play = await watchPlay(Math.floor(Number(params.get("play"))) || 0);
      return play ? json({ play }) : json({ error: "Esa partida no existe" }, 404);
    }
    if (params.has("product")) return json({ products: await previewProduct(params.get("product") ?? "") });
    return json(await chestBoard(params.get("live")));
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    switch (body.op) {
      case "settings":
        return json({ settings: await saveChestSettings(body) });
      case "gift":
        return json({ made: await giftPlays({ customerIds: body.customerIds, source: body.source, liveId: body.liveId }) });
      case "remove":
        await removePlay(Math.floor(Number(body.id)));
        return json({ ok: true });
      case "obs":
        return json({ onAir: await setChestsOnAir({ playId: body.playId, auto: body.auto, sound: body.sound }) });
      default:
        return json({ error: "Operación desconocida" }, 400);
    }
  } catch (error) {
    return fail(error);
  }
}
