import { NextResponse } from "next/server";
import { lookupPostalCode } from "@/lib/shipping/postal";

/**
 * C.P. → estado y colonias oficiales (formulario de envío). Público.
 * Dinámica: lee el catálogo de Correos (PostalSettlement, consulta por índice); el CDN la guarda un día.
 * (Antes era ISR de 1 semana y se quedaban respuestas viejas de GeoNames.)
 */
export const dynamic = "force-dynamic";

const CACHE = { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=3600" };

export async function GET(_request: Request, { params }: { params: { cp: string } }) {
  const cp = String(params.cp ?? "").replace(/\D/g, "");
  if (cp.length !== 5) return NextResponse.json({ postalCode: cp, state: "", colonias: [], found: false }, { status: 400 });
  const info = await lookupPostalCode(cp);
  if (!info) return NextResponse.json({ postalCode: cp, state: "", colonias: [], found: false }, { headers: CACHE });
  return NextResponse.json({ ...info, found: info.colonias.length > 0 }, { headers: CACHE });
}
