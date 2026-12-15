import { NextRequest, NextResponse } from "next/server";
import { authorizeLiveStreamIngest } from "@/lib/live-stream/auth";
import { ingestLiveStreamBatch } from "@/lib/live-stream/ingest";
import { saveProductStock } from "@/lib/live-stream/productStock";
import { saveRecordings } from "@/lib/live-stream/recordings";
import { savePlatformAddresses } from "@/lib/shipping/platformImport";
import { applyJtOrders } from "@/lib/shipping/board";
import { LIVE_STREAM_PLATFORMS, type IngestBody } from "@/lib/live-stream/types";

/**
 * Recibe lo que la extensión de Chrome lee del chat de la plataforma.
 *
 *   GET  /api/live/stream/ingest → { ok: true } si la llave es válida (botón
 *                                  "Probar conexión" de la extensión).
 *   POST /api/live/stream/ingest → { platform, liveId, frames: [...], stats }
 *                                  o { platform, recordings: [{ url, … }] }
 *                                  o { platform, stock: { complete, products } }
 *                                  o { platform, shippingAddresses: { complete, buyers } }
 *                                  o { platform, jtOrders: { records } } (guías OHARA-… de J&T, lib/shipping/board)
 *
 * Auth: `Authorization: Bearer <LIVE_STREAM_INGEST_KEY | LIVE_DEVICE_KEY>`.
 */

export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 4_000_000;

export async function GET(request: NextRequest) {
  const denied = authorizeLiveStreamIngest(request);
  if (denied) return denied;
  return NextResponse.json({ ok: true });
}

export async function POST(request: NextRequest) {
  const denied = authorizeLiveStreamIngest(request);
  if (denied) return denied;

  // Vercel corta los cuerpos > 4.5 MB; la extensión manda lotes de ~0.5 MB.
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Lote demasiado grande" }, { status: 413 });
  }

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
  if (body.liveId !== undefined && body.liveId !== null && !/^[A-Za-z0-9_-]{1,120}$/.test(String(body.liveId))) {
    return NextResponse.json({ error: "liveId inválido" }, { status: 400 });
  }

  // Repeticiones (portal del vendedor): no tocan el live ni su latido.
  if (Array.isArray(body.recordings)) {
    try {
      const recordings = await saveRecordings(body.platform, body.recordings);
      return NextResponse.json({ ok: true, recordings });
    } catch (error) {
      console.error("[live-stream] recordings failed:", error);
      return NextResponse.json({ error: "No se pudieron guardar las repeticiones" }, { status: 500 });
    }
  }

  // Stock de los productos (Listings del portal): tampoco toca el live.
  if (body.stock && typeof body.stock === "object") {
    try {
      const stock = await saveProductStock(body.platform, body.stock);
      return NextResponse.json({ ok: true, stock });
    } catch (error) {
      console.error("[live-stream] stock failed:", error);
      return NextResponse.json({ error: "No se pudo guardar el stock" }, { status: 500 });
    }
  }

  // Direcciones de «Ready to ship» (portal): tampoco tocan el live.
  if (body.shippingAddresses && typeof body.shippingAddresses === "object") {
    try {
      const saved = await savePlatformAddresses(body.platform, body.shippingAddresses);
      return NextResponse.json({ ok: true, shippingAddresses: saved });
    } catch (error) {
      console.error("[live-stream] shipping addresses failed:", error);
      return NextResponse.json({ error: "No se pudieron guardar las direcciones" }, { status: 500 });
    }
  }

  // Guías de J&T («Pedidos en línea», extensión 0.9.0): número de guía y estado de cada OHARA-<id>.
  const jtOrders = (body as { jtOrders?: { records?: unknown } }).jtOrders;
  if (jtOrders && typeof jtOrders === "object") {
    try {
      return NextResponse.json({ ok: true, jtOrders: await applyJtOrders(jtOrders.records) });
    } catch (error) {
      console.error("[live-stream] jt orders failed:", error);
      return NextResponse.json({ error: "No se pudieron guardar las guías de J&T" }, { status: 500 });
    }
  }

  try {
    const result = await ingestLiveStreamBatch(body);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("[live-stream] ingest failed:", error);
    return NextResponse.json({ error: "No se pudo guardar el lote" }, { status: 500 });
  }
}
