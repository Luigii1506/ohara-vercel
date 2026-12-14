import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { jtPayload, type AddressInput } from "./address";
import { PLATFORM, pickAddress } from "./links";
import { addressesFor, buildParcel } from "./shipments";

/**
 * Envíos desde Pedidos (Ohara Studio → /studio/pedidos): cada CLIENTE con su
 * dirección (de cualquiera de sus cuentas de Palmstreet) y la guía de J&T armada
 * con las ventas que tiene sin enviar (stream, Mystery y carpeta juntas en una
 * caja). Al guardar el número de guía esas ventas quedan enviadas (la API llama
 * setShipped de lib/sales/center con `saleKeys`).
 *
 * El flujo viejo por live (lib/shipping/shipments: prepareGuide con liveId) sigue
 * para el panel completo del stream.
 */

export type BuyerShippingState =
  /** Dirección completa: lista para guía. */
  | "ready"
  /** La cambió por su link y había otra: el dueño la revisa antes de la guía. */
  | "review"
  /** Tenemos la de Palmstreet, falta lo que Palmstreet no da (teléfono, colonia). */
  | "extras"
  /** Nada todavía. */
  | "missing"
  /** Solo compró por la carpeta (sin cuenta de Palmstreet): sin link de /envio. */
  | "web";

export type BuyerShipping = {
  state: BuyerShippingState;
  /** Su cuenta de Palmstreet (para el link y su chat). */
  palmstreet: { buyerKey: string; username: string; userId: string | null } | null;
  address: (AddressInput & { verifiedBy: string; updatedAt: string }) | null;
  previous: AddressInput | null;
  /** La de Palmstreet (sin teléfono), solo ciudad y estado para la tarjeta. */
  base: { city: string; state: string } | null;
  /** Guía abierta en J&T sin número todavía. */
  shipment: { id: number; saleKeys: string[]; createdAt: string } | null;
};

type CustomerIdentities = { customerId: number; identities: { key: string; label: string }[] };

const psIdentities = (customer: CustomerIdentities) =>
  customer.identities
    .filter((identity) => identity.key.startsWith("ps:"))
    .map((identity) => {
      const buyerKey = identity.key.slice(3);
      return { buyerKey, username: identity.label.replace(/^@+/, ""), userId: buyerKey.startsWith("name:") ? null : buyerKey };
    });

/** Estado de envío de cada cliente (Map customerId → BuyerShipping). */
export async function shippingForCustomers(customers: CustomerIdentities[]) {
  const accounts = customers.flatMap((customer) => psIdentities(customer).map((ps) => ({ ...ps, customerId: customer.customerId })));
  const [addresses, snapshots, shipments] = await Promise.all([
    addressesFor(accounts.map(({ buyerKey, username }) => ({ buyerKey, username }))),
    accounts.length
      ? prisma.platformShippingSnapshot.findMany({
          where: { platform: PLATFORM, buyerKey: { in: accounts.map((a) => a.buyerKey) } },
          select: { buyerKey: true, city: true, state: true },
        })
      : Promise.resolve([]),
    accounts.length
      ? prisma.shipment.findMany({
          where: { platform: PLATFORM, buyerKey: { in: accounts.map((a) => a.buyerKey) }, status: "opened", NOT: { saleKeys: { isEmpty: true } } },
          orderBy: { id: "desc" },
          select: { id: true, buyerKey: true, saleKeys: true, createdAt: true },
        })
      : Promise.resolve([]),
  ]);

  const result = new Map<number, BuyerShipping>();
  for (const customer of customers) {
    const mine = psIdentities(customer);
    if (!mine.length) {
      result.set(customer.customerId, { state: "web", palmstreet: null, address: null, previous: null, base: null, shipment: null });
      continue;
    }
    const withAddress = mine.find((ps) => addresses.get(ps.buyerKey));
    const account = withAddress ?? mine[0];
    const row = withAddress ? addresses.get(withAddress.buyerKey)! : null;
    const snap = mine.map((ps) => snapshots.find((s) => s.buyerKey === ps.buyerKey)).find(Boolean) ?? null;
    const shipment = shipments.find((s) => mine.some((ps) => ps.buyerKey === s.buyerKey)) ?? null;
    result.set(customer.customerId, {
      state: row ? (row.pendingReview ? "review" : "ready") : snap ? "extras" : "missing",
      palmstreet: account,
      address: row
        ? { ...(pickAddress(row) as AddressInput), verifiedBy: row.verifiedBy, updatedAt: row.updatedAt.toISOString() }
        : null,
      previous: row?.pendingReview && row.previous ? (row.previous as AddressInput) : null,
      base: snap ? { city: snap.city, state: snap.state } : null,
      shipment: shipment ? { id: shipment.id, saleKeys: shipment.saleKeys, createdAt: shipment.createdAt.toISOString() } : null,
    });
  }
  return result;
}

const SALE_KEY_RE = /^(stream|mystery|folder):\d+$/;

/**
 * Arma la guía de J&T de un cliente con las ventas elegidas (una caja). Reutiliza
 * su guía abierta si ya había una (se reemplazan las ventas). La extensión la
 * escribe en J&T; «Realizar pedido» lo aprieta el dueño.
 */
export async function prepareSalesGuide(input: {
  customerId: number;
  keys: unknown;
  presetKey?: string | null;
  summary?: unknown;
  createdBy?: string | null;
}) {
  const keys = Array.isArray(input.keys) ? Array.from(new Set(input.keys.filter((k): k is string => typeof k === "string" && SALE_KEY_RE.test(k)))) : [];
  if (!keys.length) return { ok: false as const, error: "Elige qué ventas van en la caja." };
  const customer = await prisma.customer.findUnique({
    where: { id: input.customerId },
    select: { id: true, identities: { select: { key: true, label: true } } },
  });
  if (!customer) return { ok: false as const, error: "No encontré al cliente." };
  const info = (await shippingForCustomers([{ customerId: customer.id, identities: customer.identities }])).get(customer.id)!;
  if (!info.palmstreet) return { ok: false as const, error: "No tiene cuenta de Palmstreet: escribe su dirección en J&T a mano." };
  if (info.state === "review") return { ok: false as const, error: "Cambió su dirección por el link: acéptala antes de la guía." };
  if (!info.address) return { ok: false as const, error: "Falta su dirección completa (teléfono y colonia)." };

  const parcel = await buildParcel(input.presetKey);
  const address = pickAddress(info.address) as AddressInput;
  const orderIds = keys.filter((k) => !k.startsWith("folder:")).map((k) => Number(k.split(":")[1]));
  const orders = orderIds.length
    ? await prisma.liveStreamOrder.findMany({ where: { id: { in: orderIds } }, select: { id: true, orderNumber: true } })
    : [];
  const summary = (typeof input.summary === "string" ? input.summary : "").replace(/\s+/g, " ").trim().slice(0, 300) || "Pedido de Ohara TCG";
  const { buyerKey, username } = info.palmstreet;

  const data = {
    username,
    orderIds: orders.map((o) => o.id),
    saleKeys: keys,
    address: address as Prisma.InputJsonValue,
    parcel: parcel as unknown as Prisma.InputJsonValue,
    createdBy: input.createdBy ?? null,
  };
  const shipment = info.shipment
    ? await prisma.shipment.update({ where: { id: info.shipment.id }, data })
    : await prisma.shipment.create({ data: { platform: PLATFORM, buyerKey, liveId: null, ...data } });
  await prisma.shippingAddress.updateMany({ where: { platform: PLATFORM, buyerKey }, data: { lastUsedAt: new Date() } });

  const numbers = orders.map((o) => o.orderNumber).filter(Boolean) as string[];
  return {
    ok: true as const,
    shipmentId: shipment.id,
    payload: jtPayload({
      shipmentId: shipment.id,
      username,
      summary,
      address,
      parcel,
      orderRef: numbers.length ? numbers.join(",") : `OHARA-${shipment.id}`,
    }),
  };
}

/** Ventas de una guía (para marcarlas enviadas al poner su número). */
export async function saleKeysOfShipment(shipmentId: number) {
  const row = await prisma.shipment.findUnique({ where: { id: shipmentId }, select: { saleKeys: true } });
  return row?.saleKeys ?? [];
}
