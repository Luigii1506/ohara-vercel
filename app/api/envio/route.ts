import { NextRequest, NextResponse } from "next/server";
import { submitOpen } from "@/lib/shipping/links";
import { clientIp, rateLimited } from "@/lib/shipping/rateLimit";
import { buyerErrors, buyerMessage } from "@/lib/shipping/address";
import { tx } from "@/lib/i18n/lang";
import { langFromRequest } from "@/lib/i18n/server";

/**
 * Formulario abierto de envío (/envio). Público, sin código.
 * POST { username, mode: "extras", phone, colonia, … } (o la dirección completa)
 * → { token }. Ver submitOpen en lib/shipping/links.
 */
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const lang = langFromRequest(request);
  if (rateLimited(`envio:${clientIp(request.headers)}`, 15, 10 * 60 * 1000)) {
    return NextResponse.json(
      { error: tx(lang, "Demasiados intentos. Espera unos minutos.", "Too many attempts. Wait a few minutes.") },
      { status: 429 },
    );
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: tx(lang, "Datos inválidos", "Invalid data") }, { status: 400 });
  const result = await submitOpen(body);
  if (!result.ok)
    return NextResponse.json(
      {
        error: buyerMessage(lang, result.error ?? "Revisa los campos marcados."),
        errors: buyerErrors(lang, result.errors),
      },
      { status: 422 },
    );
  return NextResponse.json(result);
}
