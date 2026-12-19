export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { handleMercadoPagoPaymentId } from "@/lib/lists/checkout";
import { verifyWebhookSignature } from "@/lib/payments/mercadopago";
import { logPaymentEvent } from "@/lib/payments/events";

/**
 * Avisos de Mercado Pago (configurar en Tus integraciones → Webhooks, evento
 * "Pagos"): https://www.oharatcg.com/api/payments/mercadopago/webhook (con www:
 * sin www responde 307 y Mercado Pago no sigue redirecciones).
 *
 * Solo trae el id del pago: lo pedimos a su API con nuestro token (eso no se
 * puede falsificar) y lo aplicamos al cobro (lib/lists/checkout.ts). Si hay
 * MERCADOPAGO_WEBHOOK_SECRET, además se valida la firma x-signature.
 * Responde 200 rápido; si algo falla responde 500 para que Mercado Pago reintente.
 *
 * Cada aviso queda en el registro de dinero (`PaymentEvent`, «Ventas» → Ajustes):
 * aceptado, ignorado (otro tipo de aviso o copia en formato viejo IPN) o rechazado
 * (firma), sin guardar la firma.
 */
export async function POST(request: NextRequest) {
  const url = request.nextUrl;
  const body = await request.json().catch(() => ({}) as Record<string, unknown>);
  const type = String(body?.type ?? url.searchParams.get("type") ?? url.searchParams.get("topic") ?? "");
  const action = typeof body?.action === "string" ? body.action : null;
  const dataId = String(
    (body?.data as { id?: unknown } | undefined)?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? ""
  );
  const shortId = dataId.slice(0, 40) || null;

  // Formato viejo (IPN): `?topic=payment&id=…` sin `type` ni `data.id`. Mercado Pago lo manda COPIA de cada aviso
  // nuevo al notification_url del cobro y lo firma distinto (nuestra firma nunca le cuadra). No se procesa: el aviso
  // nuevo del mismo pago sí trae firma válida (y si faltara, la revisión automática lo confirma). Solo queda anotado.
  const legacyTopic = url.searchParams.get("topic") ?? (typeof body?.topic === "string" ? body.topic : null);
  if (!body?.type && !url.searchParams.get("type") && !url.searchParams.get("data.id") && legacyTopic) {
    await logPaymentEvent({
      source: "webhook",
      outcome: "ignored",
      topic: `ipn:${legacyTopic}`.slice(0, 60),
      action,
      signature: null,
      httpStatus: 200,
      paymentId: shortId,
      detail: "Copia en formato viejo de Mercado Pago (IPN): se usa el aviso nuevo, que sí trae firma",
    });
    return NextResponse.json({ ok: true, ignored: true, legacy: true });
  }

  const signature = verifyWebhookSignature({
    signature: request.headers.get("x-signature"),
    requestId: request.headers.get("x-request-id"),
    dataId: url.searchParams.get("data.id") ?? (dataId || null),
  });
  const signatureLabel = signature === null ? "none" : signature ? "ok" : "bad";
  if (signature === false) {
    await logPaymentEvent({
      source: "webhook",
      outcome: "rejected",
      topic: type || null,
      action,
      signature: "bad",
      httpStatus: 401,
      paymentId: shortId,
      detail: request.headers.get("x-signature")
        ? "La firma no coincide: la clave secreta de Mercado Pago no es la de Vercel (MERCADOPAGO_WEBHOOK_SECRET)"
        : "Llegó sin firma",
    });
    return NextResponse.json({ error: "firma inválida" }, { status: 401 });
  }

  if (type !== "payment" || !/^\d{1,24}$/.test(dataId)) {
    await logPaymentEvent({
      source: "webhook",
      outcome: "ignored",
      topic: type || null,
      action,
      signature: signatureLabel,
      httpStatus: 200,
      paymentId: shortId,
      detail: type === "payment" ? "Id de pago inválido" : `Aviso de tipo «${type || "sin tipo"}»: solo se procesan los de «Pagos»`,
    });
    return NextResponse.json({ ok: true, ignored: true }); // merchant_order, pruebas, etc.
  }
  try {
    const result = await handleMercadoPagoPaymentId(dataId); // queda en el registro adentro
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("[mercadopago webhook]", error);
    await logPaymentEvent({
      source: "webhook",
      outcome: "error",
      topic: type,
      action,
      signature: signatureLabel,
      httpStatus: 500,
      paymentId: shortId,
      detail: `No se pudo pedir el pago a Mercado Pago: ${(error as Error)?.message ?? "error"}`,
    });
    return NextResponse.json({ error: "no pude procesar el pago" }, { status: 500 });
  }
}
