import prisma from "@/lib/prisma";
import { viewerKeyOf } from "@/lib/live-assistant/chat";
import { siblingKeys, viewerKeyOfIdentity } from "@/lib/customers/index";
import type { OrderLabel } from "@/lib/live-stream/orderLabel";

/**
 * Datos de la etiqueta de cada orden (lib/live-stream/orderLabel.ts). El nombre real sale, como en las guías, de su
 * dirección de Palmstreet y si no, de la que nos dejó; también de sus otras cuentas de Palmstreet unidas en Clientes.
 */
export async function orderLabelsFor(orderIds: number[]): Promise<OrderLabel[]> {
  const ids = Array.from(new Set(orderIds.filter((id) => Number.isInteger(id) && id > 0))).slice(0, 200);
  if (!ids.length) return [];
  const orders = await prisma.liveStreamOrder.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      platform: true,
      username: true,
      userId: true,
      productName: true,
      quantity: true,
      createdAt: true,
      orderNumber: true,
      priceCents: true,
      currency: true,
    },
  });

  // Cuentas de Palmstreet de cada comprador (la suya + las unidas al mismo cliente).
  const ownKey = new Map(orders.map((order) => [order.id, viewerKeyOf(order)]));
  const siblings = await siblingKeys(Array.from(new Set(Array.from(ownKey.values(), (key) => `ps:${key}`))));
  const keysOf = (key: string) =>
    Array.from(new Set([key, ...(siblings.get(`ps:${key}`) ?? []).map(viewerKeyOfIdentity).filter((k): k is string => Boolean(k))]));
  const allKeys = Array.from(new Set(Array.from(ownKey.values()).flatMap(keysOf)));

  const [snapshots, saved] = await Promise.all([
    prisma.platformShippingSnapshot.findMany({
      where: { buyerKey: { in: allKeys } },
      select: { platform: true, buyerKey: true, recipientName: true, seenAt: true },
      orderBy: { seenAt: "desc" },
    }),
    prisma.shippingAddress.findMany({
      where: { buyerKey: { in: allKeys } },
      select: { platform: true, buyerKey: true, recipientName: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    }),
  ]);
  const firstName = (rows: { platform: string; buyerKey: string; recipientName: string }[], platform: string, keys: string[]) => {
    for (const key of keys) {
      const name = rows.find((row) => row.platform === platform && row.buyerKey === key)?.recipientName?.trim();
      if (name && name.length >= 3) return name;
    }
    return null;
  };

  const byId = new Map(orders.map((order) => [order.id, order]));
  return ids
    .map((id) => byId.get(id))
    .filter((order): order is NonNullable<typeof order> => Boolean(order))
    .map((order) => {
      const keys = keysOf(ownKey.get(order.id)!);
      return {
        orderId: order.id,
        username: order.username,
        // Palmstreet manda (como en las guías); si no, la que nos dejó.
        name: firstName(snapshots, order.platform, keys) ?? firstName(saved, order.platform, keys),
        productName: order.productName,
        quantity: order.quantity,
        createdAt: order.createdAt.toISOString(),
        orderNumber: order.orderNumber,
        priceCents: order.priceCents,
        currency: order.currency,
      };
    });
}
