export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { getChestSettings, openGame, playOfCode, playsOfCustomer } from "@/lib/chests";
import { turnOf } from "@/lib/chests/tables";
import { langFromRequest } from "@/lib/i18n/server";
import { tx } from "@/lib/i18n/lang";
import { existingWebCustomerId, linkedPalmstreetOf } from "@/lib/profile/link";
import { clientIp, rateLimited } from "@/lib/shipping/rateLimit";

/**
 * /juegos (público).
 *   GET            → { open: qué juego está abierto y si hay live, mine: mis partidas y mi turno (con sesión), admin }
 *                    admin = solo a un ADMIN: con qué se arman las pruebas (juega todo cuando quiera, sin turno ni live; los de mesa contra la computadora)
 *   POST { code }  → { open, game, name, status, turn, anytime }: lo mismo para quien entra con su código, sin cuenta
 * Cada juego se juega en su propia ruta: /api/cofres, /api/juegos/tren y las mesas en Cloudflare (/api/juegos/sala).
 */

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET() {
  const [open, auth] = await Promise.all([openGame(), getAuthenticatedUser()]);
  if (!auth.success || !auth.user) return json({ open, mine: null, admin: null });
  const customerId = await existingWebCustomerId(auth.user.id as number);
  const [plays, linked, turn, settings] = await Promise.all([
    customerId ? playsOfCustomer(customerId) : [],
    linkedPalmstreetOf(customerId),
    customerId ? turnOf(customerId, open.game, true) : null,
    auth.user.role === "ADMIN" ? getChestSettings() : null,
  ]);
  // Dueño 2026-12-26: el admin juega todos los juegos las veces que quiera, sin turno ni live (pruebas: no guardan nada).
  const admin = settings ? { model: settings.model, prizeLevel: settings.prizeLevel, options: settings.options } : null;
  return json({ open, mine: { plays, linked: linked.length > 0, turn }, admin });
}

export async function POST(request: NextRequest) {
  const lang = langFromRequest(request);
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const [open, play] = await Promise.all([openGame(), playOfCode(body.code)]);
  if (play) {
    const { game, name, status, turn, anytime } = play;
    return json({ open, game, name, status, turn, anytime });
  }
  // Solo cuentan los códigos equivocados: en la misma red del celular puede haber muchos compradores y a ninguno se le cierra la puerta.
  if (rateLimited(`juegos:${clientIp(request.headers)}`, 60, 60_000)) return json({ error: tx(lang, "Muchos intentos seguidos: espera un minuto.", "Too many tries in a row: wait a minute.") }, 429);
  return json({ error: tx(lang, "Ese código no existe o ya no sirve.", "That code doesn’t exist or no longer works.") }, 404);
}
