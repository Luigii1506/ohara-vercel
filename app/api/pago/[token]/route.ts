export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getPublicCheckout, syncCheckoutFromMercadoPago } from "@/lib/lists/checkout";
import { langFromRequest } from "@/lib/i18n/server";
import { tx } from "@/lib/i18n/lang";

/**
 * GET → estado del link de pago (público, por token). Con `?sync=1` (al
 * regresar de Mercado Pago) primero confirma el pago con su API;
 * `payment_id` viene en la URL de regreso.
 */
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: NextRequest, { params }: { params: { token: string } }) {
  const lang = langFromRequest(request);
  try {
    const url = request.nextUrl;
    if (url.searchParams.get("sync") === "1") {
      try {
        await syncCheckoutFromMercadoPago(params.token, url.searchParams.get("payment_id"));
      } catch (error) {
        console.error("[pago] sync", error); // el aviso de Mercado Pago lo confirmará igual
      }
    }
    const checkout = await getPublicCheckout(params.token);
    if (!checkout) return NextResponse.json({ error: tx(lang, "Ese link de pago no existe", "That payment link doesn't exist") }, { status: 404, headers: NO_STORE });
    return NextResponse.json(checkout, { headers: NO_STORE });
  } catch (error) {
    console.error("[pago] get", error);
    return NextResponse.json({ error: tx(lang, "Error del servidor", "Server error") }, { status: 500, headers: NO_STORE });
  }
}
