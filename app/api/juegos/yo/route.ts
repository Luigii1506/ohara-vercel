export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { ChestError } from "@/lib/chests/errors";
import { enter, findPlayer, leave, suggestPlayers, whoPlays } from "@/lib/chests/door";
import { joinByLink, roomByLink } from "@/lib/chests/link";
import { roomsSocketUrl, salaToken } from "@/lib/chests/room";
import { acceptBet, joinQuick, mySala } from "@/lib/chests/sala";
import { langFromRequest } from "@/lib/i18n/server";
import { tx } from "@/lib/i18n/lang";
import { clientIp, rateLimited } from "@/lib/shipping/rateLimit";

/**
 * Quién es este teléfono en los juegos y cómo va la sala para él (dueño 2026-12-27). Lo preguntan /juegos y el ícono de arriba.
 * `key` = la llave que guarda el teléfono (lib/chests/door.ts); con su cuenta y Palmstreet vinculado no hace falta.
 *   POST { key? }                  → { who, sala, lobby }: lobby = con qué se conecta para que se sepa que está adentro
 *   POST { op: "suggest", name }   → { people: [{ name, was, avatarUrl }] }: opciones mientras escribe
 *   POST { op: "find", name }      → { found: { name, was, avatarUrl } | null }: «¿Eres tú?»
 *   POST { op: "enter", name, key} → { key, in } o { key, in: false, number }: que lo escriba en el chat
 *   POST { op: "leave", key }      → «No soy yo»
 *   POST { op: "quick", key, id }  → «Yo»: entra al juego rápido
 *   POST { op: "bet", id, amount } → acepta entrar a su mesa con esos Berries (póker); solo con su cuenta
 *   POST { op: "room", key, link }         → { room }: la sala privada de ese link (lib/chests/link.ts); null = ya no existe
 *   POST { op: "join", key, link, name? }  → { key, in }: entra con ese nombre, o como quien ya es este teléfono
 */
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: NextRequest) {
  const lang = langFromRequest(request);
  const ip = clientIp(request.headers);
  const wait = () => json({ error: tx(lang, "Muchos intentos seguidos: espera un minuto.", "Too many tries in a row: wait a minute.") }, 429);
  // Muchos teléfonos salen por la misma dirección (datos del celular): el tope es alto.
  if (rateLimited(`yo:${ip}`, 1500, 60_000)) return wait();
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    // Con cada letra: su propio tope, y si se pasa solo se queda sin opciones.
    if (body.op === "suggest") return json({ people: rateLimited(`opciones:${ip}`, 600, 60_000) ? [] : await suggestPlayers(body.name) });
    if (body.op === "find" || body.op === "enter") {
      if (rateLimited(`nombre:${ip}`, 90, 60_000)) return wait();
      return json(body.op === "find" ? { found: await findPlayer(body.name) } : await enter(body.name, body.key));
    }
    if (body.op === "leave") {
      await leave(body.key);
      return json({ ok: true });
    }
    const auth = await getAuthenticatedUser();
    const userId = auth.success && auth.user ? (auth.user.id as number) : null;
    const who = await whoPlays(userId, body.key);
    if (body.op === "room") return json({ room: await roomByLink(body.link, who, userId) });
    if (body.op === "join") {
      if (rateLimited(`link:${ip}`, 60, 60_000)) return wait();
      return json(await joinByLink(body.link, { who, key: body.key, name: body.name }));
    }
    if (body.op === "quick") {
      if (!who) return json({ error: tx(lang, "Escribe primero tu usuario.", "Enter your username first.") }, 401);
      await joinQuick(Math.floor(Number(body.id)) || 0, who.id);
    }
    if (body.op === "bet") {
      if (!who?.own) return json({ error: tx(lang, "Entra con tu cuenta vinculada para apostar Berries.", "Sign in with your linked account to bet Berries.") }, 401);
      await acceptBet(body.id, who.id, body.amount);
    }
    if (!who) return json({ who: null, sala: null, lobby: null });
    const url = roomsSocketUrl();
    return json({ who: { name: who.name, avatarUrl: who.avatarUrl, own: who.own, guest: who.guest }, sala: await mySala(who.id, who.own, userId), lobby: url && `${url}/lobby/ws?t=${salaToken(who.id, who.door)}` });
  } catch (error) {
    if (error instanceof ChestError && body.op === "bet") return json({ error: tx(lang, "La mesa cambió o ya no te alcanzan los Berries. Revisa y vuelve a intentar.", "The table changed or you no longer have enough Berries. Check and try again.") }, 409);
    if (error instanceof ChestError)
      return json({ error: body.op === "join" ? (error.message === "no_name" ? tx(lang, "Escribe tu nombre.", "Type your name.") : tx(lang, "Ese link ya no sirve. Pide uno nuevo.", "That link no longer works. Ask for a new one.")) : error.message === "not_found" ? tx(lang, "No conocemos ese usuario.", "We don’t know that username.") : tx(lang, "Se llenó antes. Sigues en la fila.", "It filled up first. You’re still in line."), full: body.op === "quick" }, 409);
    console.error("[juegos/yo]", error);
    return json({ error: tx(lang, "Algo falló. Intenta otra vez.", "Something went wrong. Try again.") }, 500);
  }
}
