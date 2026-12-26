import { NextRequest, NextResponse } from "next/server";
import { watchPlay } from "@/lib/chests";
import { chestsDone } from "@/lib/chests/obs";
import { isLiveOverlayTokenValid } from "@/lib/live-overlay/token";

/**
 * Los juegos de Ohara chan dentro del overlay (con el token del overlay; OBS no tiene sesión).
 *   GET  ?token&play=<id>     → la partida para verla (nunca su código)
 *   POST { token, shownAt }   → OBS terminó de enseñarla: entra la que sigue o se quita
 */
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  if (!isLiveOverlayTokenValid(params.get("token"))) return json({ error: "Invalid overlay token" }, 401);
  const play = await watchPlay(Math.floor(Number(params.get("play"))) || 0);
  return play ? json({ play }) : json({ error: "Esa partida no existe" }, 404);
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as { token?: unknown; shownAt?: unknown };
  const token = typeof body.token === "string" ? body.token : null;
  if (!isLiveOverlayTokenValid(token)) return json({ error: "Invalid overlay token" }, 401);
  if (typeof body.shownAt !== "string") return json({ error: "Falta shownAt" }, 400);
  await chestsDone(token!, body.shownAt);
  return json({ ok: true });
}
