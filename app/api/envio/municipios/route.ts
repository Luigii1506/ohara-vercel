import { NextResponse } from "next/server";
import { placesOf } from "@/lib/shipping/places";
import { matchState } from "@/lib/shipping/states";

/**
 * Municipios y ciudades de un estado (catálogo de Correos), para el formulario de envío cuando el C.P. no está en el
 * catálogo. Público: es información pública, sin datos de nadie. El CDN la guarda un día.
 */
export const dynamic = "force-dynamic";

const CACHE = { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=3600" };

export async function GET(request: Request) {
  const state = matchState(new URL(request.url).searchParams.get("estado"));
  if (!state) return NextResponse.json({ state: null, places: [] }, { status: 400 });
  return NextResponse.json({ state, places: await placesOf(state) }, { headers: CACHE });
}
