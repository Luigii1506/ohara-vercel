export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { publicTorneo, publicTorneos } from "@/lib/chests/torneo/publico";

/**
 * Torneos (público: /juegos → Bracket). Es igual para todos: lo contesta el CDN.
 *   GET      → { active: las llaves que se están jugando, past: los que ya pasaron con quién ganó }
 *   GET ?id= → la llave de uno
 */
const json = (body: unknown, status = 200, keep = 4) => NextResponse.json(body, { status, headers: { "Cache-Control": status === 200 ? `public, max-age=0, s-maxage=${keep}, stale-while-revalidate=30` : "no-store" } });

export async function GET(request: NextRequest) {
  try {
    const id = request.nextUrl.searchParams.get("id");
    if (!id) return json(await publicTorneos());
    const view = await publicTorneo(Math.floor(Number(id)) || 0);
    return view ? json(view, 200, view.status === "DONE" ? 60 : 4) : json({ error: "Not found" }, 404);
  } catch (error) {
    console.error("[juegos/torneos]", error);
    return json({ error: "Error" }, 500);
  }
}
