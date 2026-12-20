import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import prisma from "@/lib/prisma";
import { getCurrentLiveId } from "@/lib/live-stream/orderQueue";
import { validateAddress } from "@/lib/shipping/address";
import { confirmQueue } from "@/lib/shipping/confirmQueue";
import { formSubmissions } from "@/lib/shipping/formLog";
import { confirmDraftForBuyer, createPersonalLink, linkAsks, linkSubmission, markAddressReviewed, personalLinkFor, upsertAddress } from "@/lib/shipping/links";
import {
  cancelShipment,
  prepareGuide,
  saveShippingSettings,
  setTracking,
  shippingOverview,
} from "@/lib/shipping/shipments";

/**
 * Envíos del live (/studio/en-vivo/stream → Envíos). Solo ADMIN (middleware).
 *  GET ?liveId=                 compradores del live con dirección y guía, pendientes, ajustes.
 *  GET ?view=confirm            «Por confirmar»: a quién mandarle su link (lib/shipping/confirmQueue).
 *  GET ?view=form               «Llenaron el formulario»: cada envío de /envio y a quién se unió.
 *  POST op=link_submission      el dueño une un envío del formulario con un usuario { linkId, username }
 *  POST op=link                 link personal: el vivo (mismo link) o uno nuevo; fresh=true anula el anterior → { url, reused, message }
 *  POST op=links                { buyers: [{ username, userId }] } → { links: [{ username, url, message }] }
 *  POST op=review_ok            el dueño revisó un cambio de dirección hecho por link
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

/**
 * Mensaje para el chat de Palmstreet (plantilla del dueño 2026-12-16). Lleva saltos de línea: la extensión lo
 * pone directo en la caja (no teclea Enter) y el link queda solo en su renglón para que se pueda tocar.
 */
const linkMessage = (username: string, url: string, asks: string[] | null = null) => {
  // Capa 3 (dueño 2026-12-20): decir EXACTAMENTE qué falta, así no llena todo ni pone algo que no es.
  const list = asks?.length ? (asks.length === 1 ? asks[0] : `${asks.slice(0, -1).join(", ")} y ${asks[asks.length - 1]}`) : null;
  return [
    `Hola @${username} 👋 Para mandarte tus compras necesito confirmar tus datos de envío:`,
    ...(list ? ["", `Solo me falta: ${list}.`] : []),
    "",
    "LINK:",
    url,
    "",
    list
      ? "Es tu link personal (no lo compartas), vence en 7 días. Ahí ves tus datos tapados y solo llenas lo que falta. ¡Gracias!"
      : "Es tu link personal (no lo compartas), vence en 7 días. Ahí ves tus datos tapados, los confirmas y agregas tu teléfono. ¡Gracias!",
  ].join("\n");
};

export async function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.get("view") === "form") {
    return NextResponse.json({ rows: await formSubmissions() }, { headers: { "Cache-Control": "no-store" } });
  }
  if (request.nextUrl.searchParams.get("view") === "confirm") {
    return NextResponse.json({ rows: await confirmQueue() }, { headers: { "Cache-Control": "no-store" } });
  }
  if (request.nextUrl.searchParams.get("mode") === "addresses") {
    return NextResponse.json(await shippingOverview(null, { addressesOnly: true }), { headers: { "Cache-Control": "no-store" } });
  }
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
      // Por defecto el mismo link vivo (copiar otra vez no anula el que ya se mandó); fresh = uno nuevo.
      const { token, reused } = body.fresh === true ? { token: await createPersonalLink(buyer), reused: false } : await personalLinkFor(buyer);
      const origin = request.headers.get("origin") || request.nextUrl.origin;
      const url = `${origin}/envio/${token}`;
      const asks = await linkAsks(buyer).catch(() => null);
      return NextResponse.json({ url, reused, asks, message: linkMessage(buyer.username, url, asks) });
    }
    case "links": {
      // Varios a la vez («Copiar links» de la libreta): el link vivo de cada uno o uno nuevo.
      const list = Array.isArray(body.buyers) ? (body.buyers as Record<string, unknown>[]).slice(0, 200) : [];
      const origin = request.headers.get("origin") || request.nextUrl.origin;
      const links = [];
      for (const raw of list) {
        const buyer = buyerOf(raw ?? {});
        if (!buyer.username) continue;
        const { token } = await personalLinkFor(buyer);
        const url = `${origin}/envio/${token}`;
        const asks = await linkAsks(buyer).catch(() => null);
        links.push({ username: buyer.username, url, message: linkMessage(buyer.username, url, asks) });
      }
      return NextResponse.json({ links });
    }
    case "link_submission": {
      const result = await linkSubmission(Number(body.linkId), String(body.username ?? ""));
      if (!result.ok) return NextResponse.json({ error: result.error }, { status: 422 });
      return NextResponse.json(result);
    }
    case "review_ok": {
      const buyerKey = String(body.buyerKey ?? "");
      if (!buyerKey) return NextResponse.json({ error: "Falta el comprador" }, { status: 400 });
      await markAddressReviewed(buyerKey);
      return NextResponse.json({ ok: true });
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
