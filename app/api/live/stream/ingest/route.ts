import { NextRequest, NextResponse } from "next/server";
import { authorizeLiveStreamIngest } from "@/lib/live-stream/auth";
import { ingestLiveStreamBatch } from "@/lib/live-stream/ingest";
import { LIVE_STREAM_PLATFORMS, type IngestBody } from "@/lib/live-stream/types";

/**
 * Recibe lo que la extensión de Chrome lee del chat de la plataforma.
 *
 *   GET  /api/live/stream/ingest → { ok: true } si la llave es válida (botón
 *                                  "Probar conexión" de la extensión).
 *   POST /api/live/stream/ingest → { platform, liveId, frames: [...], stats }
 *
 * Auth: `Authorization: Bearer <LIVE_STREAM_INGEST_KEY | LIVE_DEVICE_KEY>`.
 */

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const denied = authorizeLiveStreamIngest(request);
  if (denied) return denied;
  return NextResponse.json({ ok: true });
}

export async function POST(request: NextRequest) {
  const denied = authorizeLiveStreamIngest(request);
  if (denied) return denied;

  let body: IngestBody;
  try {
    body = (await request.json()) as IngestBody;
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  if (!body || !(LIVE_STREAM_PLATFORMS as readonly string[]).includes(body.platform)) {
    return NextResponse.json({ error: "platform inválida" }, { status: 400 });
  }
  if (body.frames !== undefined && !Array.isArray(body.frames)) {
    return NextResponse.json({ error: "frames debe ser un arreglo" }, { status: 400 });
  }

  try {
    const result = await ingestLiveStreamBatch(body);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("[live-stream] ingest failed:", error);
    return NextResponse.json({ error: "No se pudo guardar el lote" }, { status: 500 });
  }
}
