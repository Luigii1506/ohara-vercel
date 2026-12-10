export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { handleMercadoPagoPaymentId } from "@/lib/lists/checkout";
import { verifyWebhookSignature } from "@/lib/payments/mercadopago";

/**
 * Avisos de Mercado Pago (configurar en Tus integraciones → Webhooks, evento
 * "Pagos"): https://www.oharatcg.com/api/payments/mercadopago/webhook
 *
 * Solo trae el id del pago: lo pedimos a su API con nuestro token (eso no se
 * puede falsificar) y lo aplicamos al cobro (lib/lists/checkout.ts). Si hay
 * MERCADOPAGO_WEBHOOK_SECRET, además se valida la firma x-signature.
 * Responde 200 rápido; si algo falla responde 500 para que Mercado Pago reintente.
 */
export async function POST(request: NextRequest) {
  const url = request.nextUrl;
  const body = await request.json().catch(() => ({}) as Record<string, unknown>);
  const type = String(body?.type ?? url.searchParams.get("type") ?? url.searchParams.get("topic") ?? "");
  const dataId = String(
    (body?.data as { id?: unknown } | undefined)?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? ""
  );

  const signature = verifyWebhookSignature({
    signature: request.headers.get("x-signature"),
    requestId: request.headers.get("x-request-id"),
    dataId: url.searchParams.get("data.id") ?? (dataId || null),
  });
  if (signature === false) return NextResponse.json({ error: "firma inválida" }, { status: 401 });

  if (type !== "payment" || !/^\d{1,24}$/.test(dataId)) {
    return NextResponse.json({ ok: true, ignored: true }); // merchant_order, pruebas, etc.
  }
  try {
    const result = await handleMercadoPagoPaymentId(dataId);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("[mercadopago webhook]", error);
    return NextResponse.json({ error: "no pude procesar el pago" }, { status: 500 });
  }
}
