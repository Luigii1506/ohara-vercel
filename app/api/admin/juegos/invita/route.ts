export const dynamic = "force-dynamic";
export const maxDuration = 30;

import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { ChestError } from "@/lib/chests/errors";
import { closeGuestRoom, guestRoom, pauseGuestRoom, setGuestRoom, startGuestRoom, obsGuestRoom, swapGuests, type Host } from "@/lib/chests/invita";

/**
 * /juegos → «Invita a jugar»: la sala privada del admin (lib/chests/invita.ts; solo ADMIN, lo cuida middleware.ts). Todo contesta { me, room }.
 *   POST { key }                             → cómo va (`key` = la llave de este teléfono en los juegos, para saber con quién juega el admin)
 *   POST { op: "set", id?, game, level, own?, people, bots? } → invitar, sacar, cambiar de juego, sus reglas (`own`, como una mesa) o cuántas computadoras, u «Otra vez»
 *   POST { op: "teams", id }                → «Cambiar parejas» (El corte de Sanji)
 *   POST { op: "start" | "pause" (stop) | "obs" (on: que salga en OBS) | "close", id }
 */
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: NextRequest) {
  const auth = await getAuthenticatedUser();
  if (!auth.success || auth.user?.role !== "ADMIN") return json({ error: "No autorizado" }, 403);
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const host: Host = { userId: auth.user.id, name: auth.user.name || "Ohara", avatarUrl: auth.user.image ?? null, key: body.key };
    if (body.op === "set") await setGuestRoom(host, body);
    else if (body.op === "start") await startGuestRoom(host, body.id);
    else if (body.op === "teams") await swapGuests(host, body.id);
    else if (body.op === "pause") await pauseGuestRoom(host, body.id, body.stop === true);
    else if (body.op === "obs") await obsGuestRoom(host, body.id, body.on === true);
    else if (body.op === "close") await closeGuestRoom(host, body.id);
    return json(await guestRoom(host));
  } catch (error) {
    if (error instanceof ChestError) return json({ error: error.message }, 409);
    console.error("[admin/juegos/invita]", error);
    return json({ error: "Algo falló. Intenta otra vez." }, 500);
  }
}
