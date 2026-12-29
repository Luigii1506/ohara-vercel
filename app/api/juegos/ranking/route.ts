export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { publicMatches, publicPlayer, publicRanking } from "@/lib/chests/rankingServer";

/**
 * Ranking de los juegos (público, lib/chests/rankingServer.ts). Es igual para todos: lo contesta el CDN.
 *   GET ?game=<juego>&range=siempre|semana|live                      → la tabla, las marcas y los récords (sin `game`, todos juntos)
 *   GET ?matches=1&game=&range=&who=<usuario>&before=<última que ve> → el historial, de 20 en 20
 *   GET ?player=<usuario>                                            → cómo le ha ido a alguien
 */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": status === 200 ? "public, max-age=0, s-maxage=20, stale-while-revalidate=60" : "no-store" } });
  try {
    if (q.has("matches")) return json(await publicMatches(q.get("game"), q.get("range"), q.get("who"), q.get("before")));
    if (q.has("player")) {
      const player = await publicPlayer(q.get("player")!.slice(0, 80));
      return player ? json(player) : json({ error: "Not found" }, 404);
    }
    return json(await publicRanking(q.get("game"), q.get("range")));
  } catch (error) {
    console.error("[juegos/ranking]", error);
    return json({ error: "Error" }, 500);
  }
}
