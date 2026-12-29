export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { arenaCards } from "@/lib/chests/crocodile";

/** GET → { cartas: [por color][{ n, c, src }] }: los dibujos de «Las arenas de Crocodile». Iguales para todos y sin nada secreto: los contesta el CDN. */
export async function GET() {
  try {
    return NextResponse.json({ cartas: await arenaCards() }, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400" } });
  } catch (error) {
    console.error("[juegos] crocodile", error);
    return NextResponse.json({ error: "No se pudieron preparar las cartas." }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
