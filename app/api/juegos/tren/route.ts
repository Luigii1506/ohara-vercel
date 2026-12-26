export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { ChestError } from "@/lib/chests";
import { driveTren, openTren, resumeTren, startTren } from "@/lib/chests/tren";
import { langFromRequest } from "@/lib/i18n/server";
import { tx, type Lang } from "@/lib/i18n/lang";
import { clientIp, rateLimited } from "@/lib/shipping/rateLimit";

/**
 * «El expreso del tesoro» (público; el código es la llave).
 *   POST op: open   { code }                            → la partida: nombre, estado, lo jugado y la carta
 *        op: start  { code }                            → «Jugar»: semilla, carta en juego y `seat`
 *        op: resume { code }                            → seguir una a medias (apaga un farol)
 *        op: drive  { code, seat, from, moves, ticks }  → lo nuevo, cada segundo; 409 { have } = manda desde ese movimiento
 */

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

const ERRORS: Record<string, (lang: Lang) => [string, number]> = {
  not_found: (lang) => [tx(lang, "Ese código no existe o ya no sirve.", "That code doesn’t exist or no longer works."), 404],
  started: (lang) => [tx(lang, "Esta partida ya empezó en otro lado. Recarga la página.", "This game already started somewhere else. Reload the page."), 409],
  moved: (lang) => [tx(lang, "Seguiste esta partida en otro lado.", "You kept playing this game somewhere else."), 410],
  offline: (lang) => [tx(lang, "Los juegos se juegan durante el live. Tu ficha te espera para el próximo.", "Games are played during the live. Your ticket is saved for the next one."), 409],
  closed: (lang) => [tx(lang, "Esta partida ya se cerró. Recarga para ver tu marcador.", "This game is closed. Reload to see your score."), 410],
};

export async function POST(request: NextRequest) {
  const lang = langFromRequest(request);
  const invalid = () => json({ error: tx(lang, "Petición inválida", "Invalid request") }, 400);
  try {
    if (rateLimited(`tren:${clientIp(request.headers)}`, 600, 60_000)) return json({ error: tx(lang, "Muchos intentos seguidos: espera un minuto.", "Too many tries in a row: wait a minute.") }, 429);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    switch (body.op) {
      case "open":
        return json({ play: await openTren(body.code) });
      case "start":
        return json({ play: await startTren(body.code) });
      case "resume":
        return json({ play: await resumeTren(body.code) });
      case "drive": {
        const result = await driveTren(body);
        return json(result, "have" in result ? 409 : 200);
      }
      default:
        return invalid();
    }
  } catch (error) {
    const known = error instanceof ChestError ? ERRORS[error.message] : null;
    if (known) {
      const [message, status] = known(lang);
      return json({ error: message }, status);
    }
    console.error("[juegos/tren]", error);
    return json({ error: tx(lang, "Algo falló", "Something went wrong") }, 500);
  }
}
