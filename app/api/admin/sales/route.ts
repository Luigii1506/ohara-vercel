import { NextRequest, NextResponse } from "next/server";
import { liveCustomerId } from "@/lib/customers";
import { MysteryError } from "@/lib/live-stream/mystery";
import { loadSales, mergeBuyers, SalesError, setPacked, setShipped, unmergeBuyer } from "@/lib/sales/center";
import { prepareSalesGuide, saleKeysOfShipment } from "@/lib/shipping/salesShipping";
import { getShippingSettings, setTracking } from "@/lib/shipping/shipments";

/**
 * Centro de ventas (/studio/pedidos). Solo ADMIN (middleware de /api/admin).
 *
 *   GET  ?days=30|90|365|all[&customer=<id>]         ventas + compradores (o solo un cliente)
 *   POST { op: "pack", keys, packed }                 empacado sí/no
 *   POST { op: "ship", keys, shipped, tracking? }     enviado sí/no (+ guía)
 *   POST { op: "merge", from, into }                  «Es la misma persona»
 *   POST { op: "unmerge", key }                       separar
 *   POST { op: "guide", buyer: "c:<id>", keys, presetKey?, summary? }  guía de J&T con esas ventas (una caja)
 *   POST { op: "tracking", shipmentId, tracking }     número de guía → esas ventas quedan enviadas
 */

export const dynamic = "force-dynamic";

const DAY_OPTIONS = new Set([30, 90, 365]);

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("days");
  const days = raw === "all" ? null : DAY_OPTIONS.has(Number(raw)) ? Number(raw) : 90;
  const [data, settings] = await Promise.all([loadSales(days), getShippingSettings()]);
  const presets = settings.presets;
  // ?customer=<id>: solo las de ese cliente (ficha en /studio/clientes).
  const customer = Number(request.nextUrl.searchParams.get("customer"));
  if (Number.isInteger(customer) && customer > 0) {
    const live = (await liveCustomerId(customer)) ?? customer;
    const key = `c:${live}`;
    return NextResponse.json({
      ...data,
      presets,
      sales: data.sales.filter((sale) => sale.buyerKey === key),
      buyers: data.buyers.filter((buyer) => buyer.key === key),
    });
  }
  return NextResponse.json({ ...data, presets });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    switch (body.op) {
      case "pack":
        return NextResponse.json({ ok: true, count: await setPacked(body.keys, body.packed !== false) });
      case "ship":
        return NextResponse.json({ ok: true, count: await setShipped(body.keys, body.shipped !== false, body.tracking) });
      case "merge":
        await mergeBuyers(body.from, body.into);
        return NextResponse.json({ ok: true });
      case "unmerge":
        await unmergeBuyer(body.key);
        return NextResponse.json({ ok: true });
      case "guide": {
        const match = /^c:(\d+)$/.exec(String(body.buyer ?? ""));
        if (!match) return NextResponse.json({ error: "Cliente inválido" }, { status: 400 });
        const live = (await liveCustomerId(Number(match[1]))) ?? Number(match[1]);
        const result = await prepareSalesGuide({
          customerId: live,
          keys: body.keys,
          presetKey: typeof body.presetKey === "string" ? body.presetKey : null,
          summary: body.summary,
        });
        if (!result.ok) return NextResponse.json({ error: result.error }, { status: 422 });
        return NextResponse.json(result);
      }
      case "tracking": {
        const shipmentId = Number(body.shipmentId);
        if (!Number.isInteger(shipmentId) || shipmentId <= 0) return NextResponse.json({ error: "Guía inválida" }, { status: 400 });
        const tracking = typeof body.tracking === "string" ? body.tracking : "";
        const shipment = await setTracking(shipmentId, tracking);
        const keys = await saleKeysOfShipment(shipmentId);
        // Con número = enviadas (con esa guía); sin número = vuelven a «por enviar».
        if (keys.length) await setShipped(keys, Boolean(shipment.trackingNumber), shipment.trackingNumber ?? undefined);
        return NextResponse.json({ ok: true, trackingNumber: shipment.trackingNumber });
      }
      default:
        return NextResponse.json({ error: "op: pack | ship | merge | unmerge | guide | tracking" }, { status: 400 });
    }
  } catch (error) {
    if (error instanceof SalesError || error instanceof MysteryError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }
}
