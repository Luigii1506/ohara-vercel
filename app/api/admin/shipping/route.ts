import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import prisma from "@/lib/prisma";
import { getCurrentLiveId } from "@/lib/live-stream/orderQueue";
import { validateAddress } from "@/lib/shipping/address";
import { confirmDraftForBuyer, createPersonalLink, upsertAddress } from "@/lib/shipping/links";
import {
  cancelShipment,
  prepareGuide,
  saveShippingSettings,
  setTracking,
  shippingOverview,
} from "@/lib/shipping/shipments";

/**
 * Envíos del live (/admin/live-stream → Envíos). Solo ADMIN (middleware).
 *  GET ?liveId=                 compradores del live con dirección y guía, pendientes, ajustes.
 *  POST op=link                 link personal para un comprador → { url }
 *  POST op=save_address         el dueño escribe/corrige una dirección
 *  POST op=confirm_draft        el dueño confirma una dirección del formulario abierto
 *  POST op=delete_draft         descarta una pendiente
 *  POST op=guide                prepara la guía → { payload } para la extensión (llena J&T)
 *  POST op=tracking             guarda el número de guía
 *  POST op=cancel_guide         cancela la guía en Ohara
 *  POST op=settings             paquete por defecto y tamaños
 */
export const dynamic = "force-dynamic";

const buyerOf = (body: Record<string, unknown>) => ({
  userId: typeof body.userId === "string" && body.userId ? body.userId : null,
  username: String(body.username ?? "").replace(/^@+/, "").trim(),
});

export async function GET(request: NextRequest) {
  const requested = request.nextUrl.searchParams.get("liveId");
  const liveId = requested && requested !== "all" ? requested : await getCurrentLiveId();
  return NextResponse.json(await shippingOverview(liveId), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  switch (body.op) {
    case "link": {
      const buyer = buyerOf(body);
      if (!buyer.username) return NextResponse.json({ error: "Falta el comprador" }, { status: 400 });
      const token = await createPersonalLink(buyer);
      const origin = request.headers.get("origin") || request.nextUrl.origin;
      return NextResponse.json({ url: `${origin}/envio/${token}` });
    }
    case "save_address": {
      const buyer = buyerOf(body);
      if (!buyer.username) return NextResponse.json({ error: "Falta el comprador" }, { status: 400 });
      const valid = validateAddress((body.address ?? {}) as Record<string, unknown>);
      if (!valid.ok) return NextResponse.json({ error: "Revisa los campos marcados.", errors: valid.errors }, { status: 422 });
      await upsertAddress(buyer, valid.address, "owner");
      return NextResponse.json({ ok: true });
    }
    case "confirm_draft": {
      const buyer = buyerOf(body);
      const result = await confirmDraftForBuyer(Number(body.linkId), buyer);
      return NextResponse.json(result, { status: result.ok ? 200 : 409 });
    }
    case "delete_draft": {
      await prisma.shippingLink.deleteMany({ where: { id: Number(body.linkId), buyerKey: null, confirmedAt: null } });
      return NextResponse.json({ ok: true });
    }
    case "guide": {
      const session = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
      const result = await prepareGuide({
        buyerKey: String(body.buyerKey ?? ""),
        liveId: String(body.liveId ?? ""),
        presetKey: typeof body.presetKey === "string" ? body.presetKey : null,
        parcel: (body.parcel ?? {}) as Record<string, never>,
        createdBy: session?.name ?? session?.email ?? null,
      });
      return NextResponse.json(result, { status: result.ok ? 200 : 409 });
    }
    case "tracking": {
      const shipment = await setTracking(Number(body.shipmentId), typeof body.trackingNumber === "string" ? body.trackingNumber : null);
      return NextResponse.json({ ok: true, status: shipment.status, trackingNumber: shipment.trackingNumber });
    }
    case "cancel_guide": {
      await cancelShipment(Number(body.shipmentId));
      return NextResponse.json({ ok: true });
    }
    case "settings": {
      const saved = await saveShippingSettings({
        defaults: (body.defaults ?? undefined) as Record<string, never> | undefined,
        presets: body.presets,
      });
      return NextResponse.json({ ok: true, settings: saved });
    }
    default:
      return NextResponse.json({ error: "Operación desconocida" }, { status: 400 });
  }
}
