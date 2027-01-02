export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { gamesOfCustomer, getChestSettings } from "@/lib/chests";
import { previewOnAir } from "@/lib/chests/obs";
import { whoPlays } from "@/lib/chests/door";
import { clientIp, rateLimited } from "@/lib/shipping/rateLimit";

/**
 * /juegos (público): lo que no cambia a cada rato. Lo del momento está en /api/juegos/yo.
 *   POST { key? }  → { mine: fichas y lo que ya jugó | null, admin }
 *                    admin = solo a un ADMIN: con qué se arman las pruebas (juega todo cuando quiera; los de mesa contra la computadora) y «Ver en OBS»
 * Cada juego se juega en su propia ruta: /api/cofres, /api/juegos/tren y las mesas en Cloudflare (/api/juegos/sala).
 */
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: NextRequest) {
  if (rateLimited(`juegos:${clientIp(request.headers)}`, 300, 60_000)) return json({ error: "Too many requests" }, 429);
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const auth = await getAuthenticatedUser();
  const user = auth.success && auth.user ? auth.user : null;
  const owner = user?.role === "ADMIN";
  const [who, settings, stage] = await Promise.all([whoPlays(user ? (user.id as number) : null, body.key), owner ? getChestSettings() : null, owner ? previewOnAir() : null]);
  // Dueño 2026-12-26: el admin juega todos los juegos las veces que quiera (pruebas: no guardan nada).
  const admin = settings ? { model: settings.model, prizeLevel: settings.prizeLevel, options: settings.options, stage } : null;
  return json({ mine: who && (await gamesOfCustomer(who.id)), admin });
}
