import { NextRequest, NextResponse } from "next/server";
import { liveCustomerId } from "@/lib/customers";
import { MysteryError } from "@/lib/live-stream/mystery";
import { loadSales, mergeBuyers, SalesError, setPacked, setShipped, unmergeBuyer } from "@/lib/sales/center";

/**
 * Centro de ventas (/studio/pedidos). Solo ADMIN (middleware de /api/admin).
 *
 *   GET  ?days=30|90|365|all[&customer=<id>]         ventas + compradores (o solo un cliente)
 *   POST { op: "pack", keys, packed }                 empacado sí/no
 *   POST { op: "ship", keys, shipped, tracking? }     enviado sí/no (+ guía)
 *   POST { op: "merge", from, into }                  «Es la misma persona»
 *   POST { op: "unmerge", key }                       separar
 */

export const dynamic = "force-dynamic";

const DAY_OPTIONS = new Set([30, 90, 365]);

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("days");
  const days = raw === "all" ? null : DAY_OPTIONS.has(Number(raw)) ? Number(raw) : 90;
  const data = await loadSales(days);
  // ?customer=<id>: solo las de ese cliente (ficha en /studio/clientes).
  const customer = Number(request.nextUrl.searchParams.get("customer"));
  if (Number.isInteger(customer) && customer > 0) {
    const live = (await liveCustomerId(customer)) ?? customer;
    const key = `c:${live}`;
    return NextResponse.json({
      ...data,
      sales: data.sales.filter((sale) => sale.buyerKey === key),
      buyers: data.buyers.filter((buyer) => buyer.key === key),
    });
  }
  return NextResponse.json(data);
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
      default:
        return NextResponse.json({ error: "op: pack | ship | merge | unmerge" }, { status: 400 });
    }
  } catch (error) {
    if (error instanceof SalesError || error instanceof MysteryError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }
}
