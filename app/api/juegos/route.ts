export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { gameOfCode, playsOfCustomer } from "@/lib/chests";
import { langFromRequest } from "@/lib/i18n/server";
import { tx } from "@/lib/i18n/lang";
import { existingWebCustomerId, linkedPalmstreetOf } from "@/lib/profile/link";
import { clientIp, rateLimited } from "@/lib/shipping/rateLimit";

/**
 * /juegos (público).
 *   GET            → mis partidas de todos los juegos (con sesión)
 *   POST { code }  → de qué juego es ese código (cada juego se juega en su propia ruta: /api/cofres y /api/juegos/tren)
 */

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET() {
  const auth = await getAuthenticatedUser();
  if (!auth.success || !auth.user) return json({ plays: [], linked: false }, 401);
  const customerId = await existingWebCustomerId(auth.user.id as number);
  const [plays, linked] = await Promise.all([customerId ? playsOfCustomer(customerId) : [], linkedPalmstreetOf(customerId)]);
  return json({ plays, linked: linked.length > 0 });
}

export async function POST(request: NextRequest) {
  const lang = langFromRequest(request);
  if (rateLimited(`juegos:${clientIp(request.headers)}`, 30, 60_000)) {
    return json({ error: tx(lang, "Muchos intentos seguidos: espera un minuto.", "Too many tries in a row: wait a minute.") }, 429);
  }
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const game = await gameOfCode(body.code);
  return game ? json({ game }) : json({ error: tx(lang, "Ese código no existe o ya no sirve.", "That code doesn’t exist or no longer works.") }, 404);
}
