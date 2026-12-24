import { NextRequest, NextResponse } from "next/server";
import { authorizeLiveStreamIngest } from "@/lib/live-stream/auth";
import { takeRelayMessage } from "@/lib/tiktok/relay";
import { relayPushUrl } from "@/lib/tiktok/relayPush";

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
    // relayUrl: así la extensión se pasa al aviso instantáneo en cuanto puede (sin esperar su vuelta de 15 min).
    const body = await request.json().catch(() => ({}));
    const pushedUntil = typeof body?.pushedUntil === "number" ? body.pushedUntil : null;
    return NextResponse.json({ ...(await takeRelayMessage({ pushedUntil })), relayUrl: relayPushUrl() });
  } catch (error) {
    console.error("[relay] falló", String(error));
    return NextResponse.json({ enabled: true, message: null, waitMs: 15_000, error: "relay" }, { status: 500 });
  }
}
