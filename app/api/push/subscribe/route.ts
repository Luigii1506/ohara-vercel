export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { langFromRequest } from "@/lib/i18n/server";
import { clientIp, rateLimited } from "@/lib/shipping/rateLimit";
import { PushInputError, saveSubscription } from "@/lib/push/subscriptions";

const NO_STORE = { "Cache-Control": "private, no-store" };

/**
 * POST { subscription, topics?, standalone?, oldEndpoint?, keepUser? } → guarda este teléfono (público).
 * Con sesión queda ligado a la cuenta (Berries); sin sesión, solo mensajes de Studio. Ver lib/push/subscriptions.ts.
 */
export async function POST(request: Request) {
  if (rateLimited(`push-sub:${clientIp(request.headers)}`, 30, 60_000))
    return NextResponse.json({ error: "Demasiados intentos" }, { status: 429, headers: NO_STORE });
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400, headers: NO_STORE });
  }
  try {
    const auth = await getAuthenticatedUser();
    const requestedLang = body.lang === "en" || body.lang === "es" ? body.lang : langFromRequest(request);
    const result = await saveSubscription({
      subscription: body.subscription,
      topics: body.topics,
      standalone: body.standalone,
      oldEndpoint: body.oldEndpoint,
      keepUser: body.keepUser === true,
      lang: requestedLang,
      timeZone: request.headers.get("x-tz"),
      userAgent: request.headers.get("user-agent") ?? "",
      userId: auth.success && auth.user ? (auth.user.id as number) : null,
    });
    return NextResponse.json({ ok: true, ...result }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof PushInputError) return NextResponse.json({ error: error.message }, { status: 400, headers: NO_STORE });
    console.error("[push/subscribe]", error);
    return NextResponse.json({ error: "No se pudo" }, { status: 500, headers: NO_STORE });
  }
}
