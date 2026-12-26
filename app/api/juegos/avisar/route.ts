export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { playOfCode } from "@/lib/chests";
import { existingWebCustomerId } from "@/lib/profile/link";
import { followTurn } from "@/lib/push/gameTurn";
import { clientIp, rateLimited } from "@/lib/shipping/rateLimit";

/**
 * «Avísame cuando me toque». POST { code, endpoint } → liga este teléfono, que ya aceptó notificaciones, a quien va a jugar: el de su
 * código o, sin código, el de su sesión. Sin ninguno de los dos se desliga («¿No eres tú?»).
 */
export async function POST(request: NextRequest) {
  const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
  if (rateLimited(`avisar:${clientIp(request.headers)}`, 60, 60_000)) return json({ error: "Espera un minuto." }, 429);
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  let customerId: number | null = null;
  if (body.code) {
    customerId = (await playOfCode(body.code))?.customerId ?? null;
    if (!customerId) return json({ ok: false });
  } else {
    const auth = await getAuthenticatedUser();
    if (auth.success && auth.user) customerId = await existingWebCustomerId(auth.user.id as number);
  }
  const found = await followTurn(body.endpoint, customerId);
  return json({ ok: found && customerId !== null });
}
