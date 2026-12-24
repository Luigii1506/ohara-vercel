export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { clientIp, rateLimited } from "@/lib/shipping/rateLimit";
import { removeSubscription } from "@/lib/push/subscriptions";

/** POST { endpoint } → este teléfono ya no recibe notificaciones (público: solo quien tiene el endpoint lo sabe). */
export async function POST(request: Request) {
  if (rateLimited(`push-unsub:${clientIp(request.headers)}`, 30, 60_000)) return NextResponse.json({ error: "Demasiados intentos" }, { status: 429 });
  const body = (await request.json().catch(() => null)) as { endpoint?: unknown } | null;
  try {
    await removeSubscription(body?.endpoint);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[push/unsubscribe]", error);
    return NextResponse.json({ error: "No se pudo" }, { status: 500 });
  }
}
