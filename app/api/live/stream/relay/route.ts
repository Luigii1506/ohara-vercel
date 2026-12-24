import { NextRequest, NextResponse } from "next/server";
import { authorizeLiveStreamIngest } from "@/lib/live-stream/auth";
import { takeRelayMessage } from "@/lib/tiktok/relay";

export const dynamic = "force-dynamic";

/**
 * Comentarios de TikTok → chat de Palmstreet (lib/tiktok/relay.ts). La extensión, en la página del broadcast del Seller
 * Hub, pregunta aquí qué escribir: `{ enabled, message, waitMs }` (message null = nada por ahora; waitMs = cuándo volver
 * a preguntar). Auth igual que el ingest: `Authorization: Bearer <LIVE_STREAM_INGEST_KEY | LIVE_DEVICE_KEY>`.
 */
export async function POST(request: NextRequest) {
  const denied = authorizeLiveStreamIngest(request);
  if (denied) return denied;
  try {
    return NextResponse.json(await takeRelayMessage());
  } catch (error) {
    console.error("[relay] falló", String(error));
    return NextResponse.json({ enabled: true, message: null, waitMs: 15_000, error: "relay" }, { status: 500 });
  }
}
