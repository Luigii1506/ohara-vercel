export const dynamic = "force-dynamic";
export const maxDuration = 30;

import { NextRequest, NextResponse } from "next/server";
import { ChestError } from "@/lib/chests/errors";
import { isFromRoom, roomsSocketUrl, type RoomPlace } from "@/lib/chests/room";
import { saveSacrifices } from "@/lib/chests/sacrifices";
import { syncSala } from "@/lib/chests/sala";
import { beginTable, finishTable, saveTaps } from "@/lib/chests/tables";
import { tickTorneos } from "@/lib/chests/torneo";

/**
 * Las salas de los juegos de mesa (cloudflare-juegos/).
 *   GET  → { url } a dónde se conecta el teléfono
 *   POST → SOLO la sala (Bearer JUEGOS_SECRET): { op: "begin" | "finish", id, seats, places, registro, sacrificios } de una mesa, o { op: "gente" }: alguien entró o
 *          se fue y hay que acomodar. 409 = no insistas.
 */

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export const GET = () => json({ url: roomsSocketUrl() });

export async function POST(request: NextRequest) {
  if (!isFromRoom(request.headers.get("authorization"))) return json({ error: "No autorizado" }, 401);
  try {
    const body = (await request.json()) as { op?: string; id?: number; seats?: string[]; places?: RoomPlace[]; registro?: unknown; sacrificios?: unknown };
    const id = Number(body.id);
    const seats = Array.isArray(body.seats) ? body.seats.map(String) : [];
    let kept = true;
    if (body.op === "begin") await beginTable(id, seats);
    else if (body.op === "finish") {
      await finishTable(id, seats, body.places ?? []);
      // Lo de revisar trampas va aparte: si falla, los lugares y los Berries ya quedaron.
      await saveTaps(id, seats, body.registro).catch((error) => console.error("[juegos/sala] toques", error));
      kept = await saveSacrifices(id, seats, body.sacrificios).then(() => true, (error) => (console.error("[juegos/sala] sacrificios", error), false));
    }
    else if (body.op !== "gente") return json({ error: "Operación desconocida" }, 400);
    await syncSala();
    await tickTorneos(); // si era de un torneo: quién pasa y la partida que sigue
    // Es un récord: si no se guardó, la sala insiste. Repetir lo demás no hace nada dos veces.
    return kept ? json({ ok: true }) : json({ error: "No se guardaron los sacrificios" }, 500);
  } catch (error) {
    if (error instanceof ChestError) return json({ error: error.message }, 409);
    console.error("[juegos/sala]", error);
    return json({ error: "Algo falló" }, 500);
  }
}
