export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { markDelivery } from "@/lib/push/subscriptions";

/**
 * POST { c, s, k } → el teléfono `s` RECIBIÓ la notificación de la campaña `c` (lo manda el service worker al pintarla).
 * Solo marca la fila que ya existe (PushDelivery); repetirlo no cambia nada.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { c?: unknown; s?: unknown; k?: unknown } | null;
  await markDelivery(body?.c, body?.s, body?.k, "received").catch((error) => console.error("[push/ack]", error));
  return new NextResponse(null, { status: 204 });
}
