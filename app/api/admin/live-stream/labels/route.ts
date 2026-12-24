import { NextRequest, NextResponse } from "next/server";
import { orderLabelsFor } from "@/lib/live-stream/orderLabelsServer";

/**
 * Etiquetas de órdenes del live para la Zebra (el middleware exige ADMIN en /api/admin/*).
 *   POST { orderIds: number[] } → { labels: OrderLabel[] } (en el mismo orden; máx. 200).
 */

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { orderIds?: unknown } | null;
  const orderIds = Array.isArray(body?.orderIds) ? body!.orderIds.map(Number).filter((id) => Number.isInteger(id) && id > 0) : [];
  if (!orderIds.length) return NextResponse.json({ error: "Sin órdenes" }, { status: 400 });
  const labels = await orderLabelsFor(orderIds);
  return NextResponse.json({ labels });
}
