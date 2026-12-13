import { NextRequest, NextResponse } from "next/server";
import { getMysteryResults } from "@/lib/live-stream/mysteryResults";

/** Público: resultados de los mystery packs (/mystery). Solo lo que ya salió en el stream. */
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const pool = Math.trunc(Number(request.nextUrl.searchParams.get("pool")));
  try {
    const results = await getMysteryResults(Number.isFinite(pool) && pool > 0 ? pool : null);
    return NextResponse.json(results, { headers: { "Cache-Control": "public, s-maxage=10, stale-while-revalidate=30" } });
  } catch (error) {
    console.error("[mystery results]", error);
    return NextResponse.json({ error: "No se pudo" }, { status: 500 });
  }
}
