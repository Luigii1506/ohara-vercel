import prisma from "@/lib/prisma";
import { fichasOf } from "@/lib/chests/fichaProducts";
import { readSala } from "@/lib/chests/plan";
import { viewerKeyOf } from "@/lib/live-assistant/chat";
import { liveCustomerId, siblingKeys, viewerKeyOfIdentity } from "@/lib/customers/index";
import { shortLabelName, type OrderLabel } from "@/lib/live-stream/orderLabel";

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
      productId: true,
      priceCents: true,
      quantity: true,
      status: true,
      lastOpenedAt: true,
      createdAt: true,
    },
  });
  const { products } = await readSala();

  // Cuentas de Palmstreet de cada comprador (la suya + las unidas al mismo cliente).
  const ownKey = new Map(orders.map((order) => [order.id, viewerKeyOf(order)]));
  const siblings = await siblingKeys(Array.from(new Set(Array.from(ownKey.values(), (key) => `ps:${key}`))));
  const keysOf = (key: string) =>
    Array.from(new Set([key, ...(siblings.get(`ps:${key}`) ?? []).map(viewerKeyOfIdentity).filter((k): k is string => Boolean(k))]));
  const allKeys = Array.from(new Set(Array.from(ownKey.values()).flatMap(keysOf)));

  const nameOf = await shortNamesFor(allKeys);

  const byId = new Map(orders.map((order) => [order.id, order]));
  return ids
    .map((id) => byId.get(id))
    .filter((order): order is NonNullable<typeof order> => Boolean(order))
    .map((order) => {
      const keys = keysOf(ownKey.get(order.id)!);
      return {
        orderId: order.id,
        username: order.username,
        // Palmstreet manda (como en las guías); si no, la que nos dejó. Solo «Juan P.»: el completo no sale del servidor.
        name: nameOf(order.platform, keys),
        createdAt: order.createdAt.toISOString(),
        bought: true,
        dispatchedAt: order.status === "OPENED" ? (order.lastOpenedAt?.toISOString() ?? null) : null,
        fichas: fichasOf(order, products),
      };
    });
}

/**
 * Nombre corto de una persona para la etiqueta, buscando en sus cuentas de Palmstreet en orden: su dirección de
 * Palmstreet manda (como en las guías) y si no, la que nos dejó. Solo «Juan P.»: el completo no sale del servidor.
 */
async function shortNamesFor(allKeys: string[]) {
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

  return (platform: string, keys: string[]) =>
    shortLabelName(firstName(snapshots, platform, keys) ?? firstName(saved, platform, keys));
}

/**
 * Etiqueta de cualquier cliente, sin compra (Studio → Clientes; dueño 2026-12-25): su @ de Palmstreet (la cuenta con
 * id antes que la de solo nombre) o, si no tiene, el nombre de su ficha; su nombre corto y la fecha y hora de AHORA.
 * `orderId` = el id del cliente (lo que se marca como impreso en el navegador). Un cliente unido se resuelve al vivo.
 * `account` = la cuenta de Palmstreet con la que se le encontró, si tiene varias.
 */
export async function customerLabelsFor(customerIds: number[], account: string | null = null): Promise<OrderLabel[]> {
  const ids = Array.from(new Set(customerIds.filter((id) => Number.isInteger(id) && id > 0))).slice(0, 200);
  if (!ids.length) return [];
  const live = new Map<number, number>();
  for (const id of ids) {
    const to = await liveCustomerId(id);
    if (to) live.set(id, to);
  }
  const customers = await prisma.customer.findMany({
    where: { id: { in: Array.from(new Set(live.values())) } },
    select: { id: true, name: true, identities: { select: { key: true, label: true }, orderBy: { createdAt: "asc" } } },
  });
  const byId = new Map(customers.map((customer) => [customer.id, customer]));
  const psOf = (customer: (typeof customers)[number]) =>
    customer.identities
      .filter((identity) => identity.key.startsWith("ps:"))
      // La de id de Palmstreet primero (la de «name:» es la vieja por nombre).
      .sort((a, b) => Number(b.key === account) - Number(a.key === account) || Number(a.key.startsWith("ps:name:")) - Number(b.key.startsWith("ps:name:")));
  const allKeys = customers.flatMap((customer) => psOf(customer).map((identity) => viewerKeyOfIdentity(identity.key)!));
  const nameOf = await shortNamesFor(Array.from(new Set(allKeys)));
  const now = new Date().toISOString();

  return ids.flatMap((id) => {
    const customer = byId.get(live.get(id) ?? 0);
    if (!customer) return [];
    const ps = psOf(customer);
    const username = (ps[0]?.label || customer.name || customer.identities[0]?.label || "").trim();
    if (!username) return [];
    return [
      {
        orderId: id,
        username,
        name: nameOf("palmstreet", ps.map((identity) => viewerKeyOfIdentity(identity.key)!)),
        createdAt: now,
      },
    ];
  });
}
