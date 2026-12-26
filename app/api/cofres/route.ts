export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { ChestError, openPlay, pickChest, startPlay, touchPlay } from "@/lib/chests";
import { langFromRequest } from "@/lib/i18n/server";
import { tx } from "@/lib/i18n/lang";
import { clientIp, rateLimited } from "@/lib/shipping/rateLimit";

/**
 * «Los dos cofres» (público). Mis partidas: /api/juegos.
 *   POST op: open  { code }          → la partida: nombre, estado, lo jugado y qué Ohara chan atiende
 *        op: start { code }          → «Jugar»
 *        op: pick  { code, round, i, wait } → abrir un cofre; la llave se sortea aquí, después de elegir
 *        op: here  { code }          → sigue con el juego abierto
 * El código es la llave: quien lo tiene juega, con o sin cuenta (el dueño se lo manda a quien no ha vinculado).
 */

const NO_STORE = { "Cache-Control": "no-store" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

export async function POST(request: NextRequest) {
  const lang = langFromRequest(request);
  const ip = clientIp(request.headers);
  const missing = () => json({ error: tx(lang, "Ese código no existe o ya no sirve.", "That code doesn’t exist or no longer works.") }, 404);
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (rateLimited(`cofres:${ip}`, 240, 60_000)) return json({ error: tx(lang, "Muchos intentos seguidos: espera un minuto.", "Too many tries in a row: wait a minute.") }, 429);
    switch (body.op) {
      case "open": {
        const play = await openPlay(body.code);
        return play ? json({ play }) : missing();
      }
      case "start":
        return (await startPlay(body.code)) ? json({ ok: true }) : missing();
      case "here":
        await touchPlay(body.code);
        return json({ ok: true });
      case "pick": {
        const round = Math.floor(Number(body.round));
        if ((body.i !== 0 && body.i !== 1) || !Number.isInteger(round) || round < 1) return json({ error: tx(lang, "Petición inválida", "Invalid request") }, 400);
        return json({ pick: await pickChest(body.code, round, body.i, Number(body.wait)) });
      }
      default:
        return json({ error: tx(lang, "Petición inválida", "Invalid request") }, 400);
    }
  } catch (error) {
    if (error instanceof ChestError) {
      if (error.message === "not_found") return missing();
      if (error.message === "offline") return json({ error: tx(lang, "Los juegos se juegan durante el live. Tu ficha te espera para el próximo.", "Games are played during the live. Your ticket is saved for the next one.") }, 409);
      return json({ error: tx(lang, "La partida cambió en otro lugar. Recarga la página.", "This game moved on somewhere else. Reload the page.") }, 409);
    }
    console.error("[cofres]", error);
    return json({ error: tx(lang, "Algo falló", "Something went wrong") }, 500);
  }
}
