export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { memoramaDeck } from "@/lib/chests/memorama";
import { clientIp, rateLimited } from "@/lib/shipping/rateLimit";

/** Cartas para jugar «Los recuerdos de Pudding» contra la computadora (`#prueba=1`). Las de una mesa de verdad las manda Ohara a la sala (lib/chests/tables.ts). */
export async function GET(request: NextRequest) {
  const headers = { "Cache-Control": "no-store" };
  if (rateLimited(`memorama:${clientIp(request.headers)}`, 20, 60_000)) return NextResponse.json({ error: "Muchos intentos seguidos: espera un minuto." }, { status: 429, headers });
  try {
    return NextResponse.json({ lote: await memoramaDeck() }, { headers });
  } catch (error) {
    console.error("[juegos] memorama", error);
    return NextResponse.json({ error: "No se pudieron preparar las cartas." }, { status: 502, headers });
  }
}
