export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { whoPlays } from "@/lib/chests/door";
import { followTurn } from "@/lib/push/gameTurn";
import { clientIp, rateLimited } from "@/lib/shipping/rateLimit";

/**
 * «Avísame cuando me toque». POST { key?, endpoint } → liga este teléfono, que ya aceptó notificaciones, a quien juega en él. Si no es nadie se
 * desliga («No soy yo»).
 */
export async function POST(request: NextRequest) {
  const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
  if (rateLimited(`avisar:${clientIp(request.headers)}`, 60, 60_000)) return json({ error: "Espera un minuto." }, 429);
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const auth = await getAuthenticatedUser();
  const customerId = (await whoPlays(auth.success && auth.user ? (auth.user.id as number) : null, body.key))?.id ?? null;
  const found = await followTurn(body.endpoint, customerId);
  return json({ ok: found && customerId !== null });
}
