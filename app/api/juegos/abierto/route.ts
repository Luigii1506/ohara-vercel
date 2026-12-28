export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { gameSign } from "@/lib/chests";

/** GET → { on, online, game, guests }: ¿la sala está abierta?, ¿hay live?, ¿qué se juega?, ¿hay invitados a una sala privada? Lo pregunta toda la web cada minuto, por eso lo contesta el CDN. */
export async function GET() {
  return NextResponse.json(await gameSign(), { headers: { "Cache-Control": "public, max-age=0, s-maxage=15, stale-while-revalidate=60" } });
}
