export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { paymentEventsSummary } from "@/lib/payments/events";

/**
 * GET → registro de dinero de Mercado Pago (últimos 30 días): si llegan los
 * avisos, por dónde se confirmó cada pago y los últimos 40 movimientos.
 * Solo ADMIN (middleware de /api/admin). Lo usa «Ventas» → Ajustes de la carpeta.
 */
export async function GET() {
  try {
    return NextResponse.json(await paymentEventsSummary(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[payment-events] get", error);
    return NextResponse.json({ error: "No pude leer el registro" }, { status: 500 });
  }
}
