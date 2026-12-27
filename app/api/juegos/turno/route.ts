export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { gameNoticeOf, playOfCode } from "@/lib/chests";
import { existingWebCustomerId } from "@/lib/profile/link";
import { clientIp, rateLimited } from "@/lib/shipping/rateLimit";

/**
 * El ícono de juego de la barra de arriba (dueño 2026-12-25: «que los lleve a la sala directo, o para poner su código»).
 *   POST { code? } → { notice, codeOk }: lo suyo por su cuenta o, si ahí no hay nada, por el código que guardó este navegador.
 *   POST { code, only: true } → solo lo de ese código (acaba de escribirlo).
 * POST para que el código no quede en ningún registro.
 */
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: NextRequest) {
  if (rateLimited(`turno:${clientIp(request.headers)}`, 900, 60_000)) return json({ error: "Espera un minuto." }, 429);
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const [auth, play] = await Promise.all([body.only ? null : getAuthenticatedUser(), body.code ? playOfCode(body.code) : null]);
  const own = auth?.success && auth.user ? await existingWebCustomerId(auth.user.id as number) : null;
  const byCode = play?.customerId ?? null;
  const notice = (own && (await gameNoticeOf(own, true))) || (byCode && byCode !== own ? await gameNoticeOf(byCode) : null) || null;
  return json({ notice, codeOk: byCode !== null });
}
