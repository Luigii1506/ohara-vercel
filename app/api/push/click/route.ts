export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { markDelivery } from "@/lib/push/subscriptions";

/** POST { c, s, k } → alguien tocó la notificación de la campaña `c` en el teléfono `s` (lo manda el service worker). */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { c?: unknown; s?: unknown; k?: unknown } | null;
  await markDelivery(body?.c, body?.s, body?.k, "clicked").catch((error) => console.error("[push/click]", error));
  return new NextResponse(null, { status: 204 });
}
