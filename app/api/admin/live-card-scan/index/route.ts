export const dynamic = "force-dynamic";
export const maxDuration = 30;

import { NextRequest, NextResponse } from "next/server";
import { buildScanIndex, missingScanEmbeddings, saveScanEmbeddings, scanIndexVersion } from "@/lib/cards/scanIndex";
import { SCAN_EMBED_MODEL } from "@/lib/cards/scanEmbedding";

/**
 * Índice de huellas del escáner (solo cartas US).
 *  GET            → binario (`decodeScanIndex`), con ETag: el navegador lo guarda y solo lo baja si cambió.
 *  GET ?missing=1[&before=id] → cartas US sin huella (o con otra imagen): el navegador las calcula y las manda.
 *  POST { model, items: [{ cardId, src, vector: base64 int8 }] } → las guarda.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  if (params.get("missing") === "1") {
    const limit = Math.min(500, Math.max(1, Number(params.get("limit")) || 200));
    const before = Number(params.get("before"));
    return NextResponse.json(
      {
        model: SCAN_EMBED_MODEL,
        ...(await missingScanEmbeddings(SCAN_EMBED_MODEL, limit, Number.isInteger(before) && before > 0 ? before : undefined)),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
  const etag = `"${await scanIndexVersion()}"`;
  if (request.headers.get("if-none-match") === etag) {
    return new NextResponse(null, { status: 304, headers: { ETag: etag, "Cache-Control": "private, no-cache" } });
  }
  const body = await buildScanIndex();
  return new NextResponse(new Uint8Array(body), {
    headers: { "Content-Type": "application/octet-stream", ETag: etag, "Cache-Control": "private, no-cache" },
  });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const items = Array.isArray(body?.items) ? body.items.slice(0, 100) : [];
  if (!items.length) return NextResponse.json({ error: "Sin huellas" }, { status: 400 });
  try {
    const saved = await saveScanEmbeddings(String(body.model ?? ""), items);
    return NextResponse.json({ saved });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? "No se pudieron guardar" }, { status: 400 });
  }
}
