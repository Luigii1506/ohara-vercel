export const dynamic = "force-dynamic";
export const maxDuration = 60;

import { NextRequest, NextResponse } from "next/server";
import { expireClaims } from "@/lib/lists/claims";
import { recheckCancelledCheckouts, syncDueCartCheckouts } from "@/lib/lists/checkout";
import { prunePaymentEvents } from "@/lib/payments/events";

/**
 * Cada 2 min: suelta los carritos que vencieron sin pagarse (y lo que quedara
 * apartado o en espera: ya no hay apartados). También pasa al abrir la carpeta;
 * esto cubre las que nadie está viendo. Si no hay nada vencido es una lectura.
 *
 * Un carrito que abrió Mercado Pago solo se suelta aquí, después de preguntarle
 * a Mercado Pago si pagó (el aviso puede no llegar); y los cancelados se vuelven
 * a revisar por si el pago llegó tarde.
 */
async function run(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 500 });
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const paid = await syncDueCartCheckouts();
    const expired = await expireClaims(undefined, { mpChecked: true });
    const late = await recheckCancelledCheckouts();
    // Registro de dinero: se guarda 180 días (se limpia una vez por hora).
    const pruned = new Date().getUTCMinutes() < 2 ? await prunePaymentEvents() : 0;
    return NextResponse.json({ success: true, paid, expired, late, pruned });
  } catch (error) {
    console.error("❌ list-claims cron failed:", error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;
