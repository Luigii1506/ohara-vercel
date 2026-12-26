export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { gameSign } from "@/lib/chests";

/** GET → { online, on, game }: ¿hay juego ahorita? Lo pregunta toda la web cada minuto, por eso lo contesta el CDN. */
export async function GET() {
  return NextResponse.json(await gameSign(), { headers: { "Cache-Control": "public, max-age=0, s-maxage=15, stale-while-revalidate=60" } });
}
