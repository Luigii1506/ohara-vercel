export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { clientIp, rateLimited } from "@/lib/shipping/rateLimit";
import { countClick } from "@/lib/push/subscriptions";

/** POST { c } → alguien tocó la notificación de la campaña `c` (lo manda el service worker; solo cuenta, sin quién). */
export async function POST(request: Request) {
  if (rateLimited(`push-click:${clientIp(request.headers)}`, 20, 60_000)) return new NextResponse(null, { status: 204 });
  const body = (await request.json().catch(() => null)) as { c?: unknown } | null;
  await countClick(body?.c).catch((error) => console.error("[push/click]", error));
  return new NextResponse(null, { status: 204 });
}
