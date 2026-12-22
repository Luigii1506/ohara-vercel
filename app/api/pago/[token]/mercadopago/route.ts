export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { ClaimError } from "@/lib/lists/claims";
import { startMercadoPago } from "@/lib/lists/checkout";
import { MercadoPagoError } from "@/lib/payments/mercadopago";
import { tx } from "@/lib/i18n/lang";
import { langFromRequest } from "@/lib/i18n/server";

/** POST → link de Checkout Pro para pagar este cobro (se crea una vez y se reutiliza). */
const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: NextRequest, { params }: { params: { token: string } }) {
  const lang = langFromRequest(request);
  try {
    const { url } = await startMercadoPago(params.token, request.nextUrl.origin);
    return NextResponse.json({ url }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof ClaimError || error instanceof MercadoPagoError) {
      const message = error instanceof MercadoPagoError ? tx(lang, "Mercado Pago no respondió. Intenta otra vez en un momento.", "Mercado Pago didn't respond. Try again in a moment.") : error.message;
      return NextResponse.json({ error: message }, { status: error.status, headers: NO_STORE });
    }
    console.error("[pago] mercadopago", error);
    return NextResponse.json({ error: tx(lang, "Error del servidor", "Server error") }, { status: 500, headers: NO_STORE });
  }
}
