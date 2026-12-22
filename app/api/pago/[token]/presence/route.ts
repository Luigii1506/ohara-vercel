export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { abandonCart, isCartPresence, touchCartPresence } from "@/lib/lists/checkout";
import { langFromRequest } from "@/lib/i18n/server";
import { tx } from "@/lib/i18n/lang";

/**
 * Carrito en pago (público, por token):
 *
 *   POST { state: "here" | "mp" | "left" } → la página de pago dice dónde anda
 *        el comprador; las cartas se le guardan solo mientras sigue (ver
 *        checkout.ts → touchCartPresence). `left` llega con sendBeacon.
 *   POST { state: "cancel" } → regresó a la carpeta sin pagar: se cancela el
 *        link, se sueltan las cartas y devuelve cuáles eran (para su carrito).
 */
const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: NextRequest, { params }: { params: { token: string } }) {
  const lang = langFromRequest(request);
  try {
    // sendBeacon manda texto plano: se lee a mano.
    const body = await request
      .text()
      .then((text) => (text ? JSON.parse(text) : {}))
      .catch(() => ({}));
    const state = body?.state;
    if (state === "cancel") {
      return NextResponse.json(await abandonCart(params.token), { headers: NO_STORE });
    }
    if (!isCartPresence(state)) return NextResponse.json({ error: tx(lang, "Estado inválido", "Invalid state") }, { status: 400, headers: NO_STORE });
    const held = await touchCartPresence(params.token, state);
    return NextResponse.json({ held }, { headers: NO_STORE });
  } catch (error) {
    console.error("[pago] presence", error);
    return NextResponse.json({ error: tx(lang, "Error del servidor", "Server error") }, { status: 500, headers: NO_STORE });
  }
}
