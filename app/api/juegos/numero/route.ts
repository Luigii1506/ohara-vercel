export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { openDoor } from "@/lib/chests/door";
import { clientIp, rateLimited } from "@/lib/shipping/rateLimit";

/**
 * Entrar desde el chat (lib/chests/door.ts). POST { key? } → { state: "waiting", key, number, expiresAt, tried } o { state: "in", code }.
 * `key` la guarda el teléfono; sin ella (o si ya venció) se le da un número nuevo.
 */
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: NextRequest) {
  // Muchos teléfonos salen por la misma dirección (datos del celular): el tope es alto.
  if (rateLimited(`numero:${clientIp(request.headers)}`, 240, 60_000)) return json({ error: "Espera un minuto." }, 429);
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    return json(await openDoor(body.key));
  } catch (error) {
    console.error("[juegos/numero]", error);
    return json({ error: "Algo falló" }, 500);
  }
}
