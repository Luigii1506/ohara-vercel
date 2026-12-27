import { NextRequest, NextResponse } from "next/server";
import { customerLabelsFor, orderLabelsFor } from "@/lib/live-stream/orderLabelsServer";

/**
 * Etiquetas para la Zebra (el middleware exige ADMIN en /api/admin/*).
 *   POST { orderIds: number[] }    → { labels } de órdenes del live (en el mismo orden; máx. 200).
 *   POST { customerIds: number[] } → { labels } de clientes sin compra (Studio → Clientes): fecha y hora de ahora.
 *        + account (opcional): si tiene varias cuentas, con cuál sale (la que se encontró en el buscador del live).
 */

export const dynamic = "force-dynamic";

const idsOf = (value: unknown) => (Array.isArray(value) ? value.map(Number).filter((id) => Number.isInteger(id) && id > 0) : []);

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { orderIds?: unknown; customerIds?: unknown; account?: unknown } | null;
  const customerIds = idsOf(body?.customerIds);
  if (customerIds.length) return NextResponse.json({ labels: await customerLabelsFor(customerIds, typeof body?.account === "string" ? body.account : null) });
  const orderIds = idsOf(body?.orderIds);
  if (!orderIds.length) return NextResponse.json({ error: "Sin órdenes" }, { status: 400 });
  return NextResponse.json({ labels: await orderLabelsFor(orderIds) });
}
