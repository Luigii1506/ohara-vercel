import { NextRequest, NextResponse } from "next/server";
import { authorizeLiveStreamIngest } from "@/lib/live-stream/auth";
import { readPluginChat } from "@/lib/live-stream/pluginChat";

export const dynamic = "force-dynamic";

/**
 * El chat junto (Palmstreet + TikTok) para el plugin de Chrome: `GET ?liveId=<id>&after=<id del último que ya tiene>` →
 * `{ items, events }` (`events` = compras, giveaways ganados, propinas, suscriptores y regalos de TikTok). Misma llave que el ingest (`Authorization: Bearer <LIVE_STREAM_INGEST_KEY | LIVE_DEVICE_KEY>`).
 */
export async function GET(request: NextRequest) {
  const denied = authorizeLiveStreamIngest(request);
  if (denied) return denied;
  const liveId = request.nextUrl.searchParams.get("liveId") ?? "";
  const after = Number(request.nextUrl.searchParams.get("after") ?? 0);
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(liveId) || !Number.isSafeInteger(after) || after < 0 || after > 2_147_483_647) {
    return NextResponse.json({ error: "Pedido inválido" }, { status: 400 });
  }
  try {
    return NextResponse.json(await readPluginChat(liveId, after), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[plugin-chat] falló", String(error));
    return NextResponse.json({ error: "No se pudo leer el chat" }, { status: 500 });
  }
}
