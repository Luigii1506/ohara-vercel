export const dynamic = "force-dynamic";
export const maxDuration = 60;

import { NextRequest, NextResponse } from "next/server";
import { R2BrowserError, listR2Files } from "@/lib/r2/browser";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Studio → Archivos (solo ADMIN: middleware de /api/admin). Solo lectura.
 *   GET ?folder=videos/ → todo lo de la carpeta · carpeta grande (cards/): ?q=OP12-041&cursor=…
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  try {
    const result = await listR2Files({ folder: params.get("folder"), q: params.get("q"), cursor: params.get("cursor") });
    return NextResponse.json(result, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof R2BrowserError) return NextResponse.json({ error: error.message }, { status: error.status, headers: NO_STORE });
    console.error("[admin/r2-files] GET", error);
    return NextResponse.json({ error: "No pudimos leer R2" }, { status: 500, headers: NO_STORE });
  }
}
