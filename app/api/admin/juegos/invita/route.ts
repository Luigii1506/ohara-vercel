export const dynamic = "force-dynamic";
export const maxDuration = 30;

import { NextRequest, NextResponse } from "next/server";
import { ChestError } from "@/lib/chests/errors";
import { bossOfGuests, closeGuestRoom, guestRoom, hostOf, pauseGuestRoom, setGuestRoom, startGuestRoom, obsGuestRoom, camGuestRoom, swapGuests } from "@/lib/chests/invita";

/**
 * /juegos → «Invita a jugar»: la sala privada del admin (lib/chests/invita.ts; solo ADMIN, lo cuida middleware.ts). Todo contesta { me, room }.
 *   POST { key }                             → cómo va (`key` = la llave de este teléfono en los juegos, para saber con quién juega el admin)
 *   POST { op: "set", id?, game, level, own?, people, seen?, bots?, boss? } → invitar, sacar, cambiar de juego, sus reglas (`own`, como una mesa) o cuántas computadoras, u «Otra vez»
 *   POST { op: "teams", id }                → «Cambiar parejas» (El corte de Sanji)
 *   POST { op: "boss", id, place }          → «Que sea Imu» (los de uno contra todos): quién va contra todos, también una computadora
 *   POST { op: "start" | "pause" (stop) | "obs" (on: que salga en OBS) | "cam" (cam: "auto", "arriba" o el color de alguien: a quién sigue la cámara en OBS) | "close", id }
 */
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const host = await hostOf(body.key);
  if (!host) return json({ error: "No autorizado" }, 403);
  try {
    if (body.op === "set") await setGuestRoom(host, body);
    else if (body.op === "start") await startGuestRoom(host, body.id);
    else if (body.op === "teams") await swapGuests(host, body.id);
    else if (body.op === "boss") await bossOfGuests(host, body.id, body.place);
    else if (body.op === "pause") await pauseGuestRoom(host, body.id, body.stop === true);
    else if (body.op === "obs") await obsGuestRoom(host, body.id, body.on === true);
    else if (body.op === "cam") await camGuestRoom(host, body.id, body.cam);
    else if (body.op === "close") await closeGuestRoom(host, body.id);
    return json(await guestRoom(host));
  } catch (error) {
    if (error instanceof ChestError) return json({ error: error.message }, 409);
    console.error("[admin/juegos/invita]", error);
    return json({ error: "Algo falló. Intenta otra vez." }, 500);
  }
}
