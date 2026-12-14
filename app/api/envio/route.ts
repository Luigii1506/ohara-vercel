import { NextRequest, NextResponse } from "next/server";
import { submitOpen } from "@/lib/shipping/links";
import { clientIp, rateLimited } from "@/lib/shipping/rateLimit";

/**
 * Formulario abierto de envío (/envio). Público, sin código.
 * POST { username, mode: "extras", phone, colonia, … } (o la dirección completa)
 * → { token }. Ver submitOpen en lib/shipping/links.
 */
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (rateLimited(`envio:${clientIp(request.headers)}`, 15, 10 * 60 * 1000)) {
    return NextResponse.json({ error: "Demasiados intentos. Espera unos minutos." }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  const result = await submitOpen(body);
  if (!result.ok) return NextResponse.json({ error: result.error ?? "Revisa los campos marcados.", errors: result.errors ?? {} }, { status: 422 });
  return NextResponse.json(result);
}
