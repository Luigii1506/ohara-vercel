import { NextRequest, NextResponse } from "next/server";
import { readLink, submitPersonal } from "@/lib/shipping/links";
import { clientIp, rateLimited } from "@/lib/shipping/rateLimit";
import { buyerErrors, buyerMessage } from "@/lib/shipping/address";
import { tx } from "@/lib/i18n/lang";
import { langFromRequest } from "@/lib/i18n/server";

/**
 * Link de envío (/envio/<token>). Público: quien tiene el link ve y cambia
 * SU dirección. GET = lo guardado; POST = guardar.
 */
export const dynamic = "force-dynamic";

const tokenOk = (token: string) => /^[A-Za-z0-9_-]{20,80}$/.test(token);

export async function GET(request: NextRequest, { params }: { params: { token: string } }) {
  const lang = langFromRequest(request);
  if (!tokenOk(params.token) || rateLimited(`envio-get:${clientIp(request.headers)}`, 60, 10 * 60 * 1000)) {
    return NextResponse.json({ error: tx(lang, "Link no válido", "Invalid link") }, { status: 404 });
  }
  const link = await readLink(params.token, true);
  if (!link)
    return NextResponse.json(
      { error: tx(lang, "Este link ya venció o no existe.", "This link has expired or doesn't exist.") },
      { status: 404 },
    );
  return NextResponse.json(link, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest, { params }: { params: { token: string } }) {
  const lang = langFromRequest(request);
  if (!tokenOk(params.token)) return NextResponse.json({ error: tx(lang, "Link no válido", "Invalid link") }, { status: 404 });
  if (rateLimited(`envio:${clientIp(request.headers)}`, 15, 10 * 60 * 1000)) {
    return NextResponse.json(
      { error: tx(lang, "Demasiados intentos. Espera unos minutos.", "Too many attempts. Wait a few minutes.") },
      { status: 429 },
    );
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: tx(lang, "Datos inválidos", "Invalid data") }, { status: 400 });
  const result = await submitPersonal(params.token, body);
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
