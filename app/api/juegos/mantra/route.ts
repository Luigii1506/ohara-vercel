export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { mantraDeck } from "@/lib/chests/mantra";
import { clientIp, rateLimited } from "@/lib/shipping/rateLimit";

/**
 * Cartas para jugar «El Mantra de Enel» contra la computadora (`#prueba=1`): ahí las reglas corren en el teléfono, así que van con sus llaves.
 * Las de una mesa de verdad NUNCA pasan por aquí: Ohara se las manda directo a la sala (lib/chests/tables.ts).
 */
export async function GET(request: NextRequest) {
  const headers = { "Cache-Control": "no-store" };
  if (rateLimited(`mantra:${clientIp(request.headers)}`, 20, 60_000)) return NextResponse.json({ error: "Muchos intentos seguidos: espera un minuto." }, { status: 429, headers });
  try {
    const q = request.nextUrl.searchParams;
    return NextResponse.json({ lote: await mantraDeck(Number(q.get("d")), Number(q.get("n"))) }, { headers });
  } catch (error) {
    console.error("[juegos] mantra", error);
    return NextResponse.json({ error: "No se pudieron preparar las cartas." }, { status: 502, headers });
  }
}
