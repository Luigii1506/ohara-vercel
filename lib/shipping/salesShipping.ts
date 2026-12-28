import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { jtPayload, LIMITS, type AddressInput } from "./address";
import { PLATFORM, pickAddress } from "./links";
import { addressesFor, buildParcel } from "./shipments";
import { lookupPostalCode, matchColonia } from "./postal";
import { addressConflict, chosenAddress, effectivePostalCode, palmstreetAddress, palmstreetFirst } from "./merge";
import { needsReview } from "./review";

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
  /** Cuál de sus cuentas de Palmstreet da la dirección (siempre la misma en la tabla, el panel y la guía). */
  snapshotKey: string | null;
  /** Las direcciones de sus OTRAS cuentas unidas: si van a otro lugar, se pregunta. */
  others: { username: string; address: AddressInput }[];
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
  const buyerKeys = accounts.map((a) => a.buyerKey);
  const [addresses, snapshots, shipments] = await Promise.all([
    // Ya tenemos todas las identidades de cada cliente en `customers`, no hace falta re-consultar siblingKeys.
    addressesFor(
      accounts.map(({ buyerKey, username }) => ({ buyerKey, username })),
      { skipSiblings: true }
    ),
    buyerKeys.length
      ? prisma.platformShippingSnapshot.findMany({
          where: { platform: PLATFORM, buyerKey: { in: buyerKeys } },
        })
      : Promise.resolve([]),
    buyerKeys.length
      ? prisma.shipment.findMany({
          where: { platform: PLATFORM, buyerKey: { in: buyerKeys }, status: "opened", NOT: { saleKeys: { isEmpty: true } } },
          orderBy: { id: "desc" },
          select: { id: true, buyerKey: true, saleKeys: true, createdAt: true },
        })
      : Promise.resolve([]),
  ]);

  const snapByKey = new Map(snapshots.map((s) => [s.buyerKey, s]));
  const shipmentByKey = new Map<string, (typeof shipments)[number]>();
  for (const s of shipments) {
    if (!shipmentByKey.has(s.buyerKey)) shipmentByKey.set(s.buyerKey, s);
  }

  const result = new Map<number, BuyerShipping>();
  for (const customer of customers) {
    const mine = psIdentities(customer);
    if (!mine.length) {
      result.set(customer.customerId, { state: "web", palmstreet: null, address: null, previous: null, snapshotKey: null, others: [], base: null, shipment: null });
      continue;
    }
    // Con varias cuentas: la guardada más reciente y la lectura más reciente de Palmstreet (empate = la de esa misma cuenta).
    const withAddress = mine
      .flatMap((ps) => (addresses.get(ps.buyerKey) ? [{ ps, row: addresses.get(ps.buyerKey)! }] : []))
      .filter((x, i, all) => all.findIndex((y) => y.row.id === x.row.id) === i)
      .sort((a, b) => +b.row.updatedAt - +a.row.updatedAt || a.row.id - b.row.id);
    const account = withAddress[0]?.ps ?? mine[0];
    const row = withAddress[0]?.row ?? null;
    const snaps = mine
      .flatMap((ps) => (snapByKey.get(ps.buyerKey) ? [{ ps, snap: snapByKey.get(ps.buyerKey)! }] : []))
      .sort((a, b) => +b.snap.seenAt - +a.snap.seenAt || Number(b.ps.buyerKey === account.buyerKey) - Number(a.ps.buyerKey === account.buyerKey) || a.snap.id - b.snap.id);
    const snap = snaps[0]?.snap ?? null;
    const others = [
      ...snaps.slice(1).map((x) => ({ username: x.ps.username, address: palmstreetAddress(x.snap) })),
      ...withAddress.slice(1).map((x) => {
        const saved = pickAddress(x.row) as AddressInput;
        return { username: x.ps.username, address: chosenAddress(saved) ?? saved };
      }),
    ];
    const review = Boolean(row && needsReview(row, pickAddress(row) as AddressInput, snap ? palmstreetAddress(snap) : null));
    let shipment: (typeof shipments)[number] | null = null;
    for (const ps of mine) {
      const hit = shipmentByKey.get(ps.buyerKey);
      if (hit && (!shipment || hit.id > shipment.id)) shipment = hit;
    }
    result.set(customer.customerId, {
      state: row ? (review ? "review" : "ready") : snap ? "extras" : "missing",
      palmstreet: account,
      address: row
        ? { ...(pickAddress(row) as AddressInput), verifiedBy: row.verifiedBy, updatedAt: row.updatedAt.toISOString() }
        : null,
      previous: review && row?.previous ? (row.previous as AddressInput) : null,
      snapshotKey: snap?.buyerKey ?? null,
      others,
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

  // Sin dirección confirmada: la de su pedido en Palmstreet (sin teléfono: el dueño lo escribe en J&T).
  let address: AddressInput;
  const notes: string[] = [];
  // Palmstreet manda (lib/shipping/merge.ts): de lo guardado solo teléfono, correo y respaldo de colonia.
  const saved = info.address ? (pickAddress(info.address) as AddressInput) : null;
  const psRow = info.snapshotKey ? await prisma.platformShippingSnapshot.findUnique({ where: { platform_buyerKey: { platform: PLATFORM, buyerKey: info.snapshotKey } } }) : null;
  const fromPlatform = psRow ? snapshotAddress(psRow) : null;
  if (fromPlatform) {
    const catalog = (await lookupPostalCode(effectivePostalCode(fromPlatform.postalCode, saved)).catch(() => null))?.colonias ?? [];
    address = palmstreetFirst(fromPlatform, saved, catalog);
    if (addressConflict(address, fromPlatform, saved, catalog, info.others.map((o) => o.address))) {
      return { ok: false as const, error: "Tiene direcciones que llevan a lugares distintos: elige la buena en Studio → Generar guía." };
    }
    if (!saved) notes.push("Dirección de su pedido en Palmstreet (no la ha confirmado).");
    if (!address.phone) notes.push("Teléfono: no lo tenemos (falta el export de órdenes de Palmstreet), escríbelo tú.");
    if (!address.colonia || (catalog.length && !matchColonia(catalog, address.colonia))) notes.push("Colonia: elígela tú (no es una de las de su C.P.).");
  } else if (saved) {
    address = chosenAddress(saved) ?? saved;
  } else {
    return { ok: false as const, error: "Falta su dirección: mándale su link o escríbela tú." };
  }
  const orderIds = keys.filter((k) => !k.startsWith("folder:")).map((k) => Number(k.split(":")[1]));
  const [parcel, orders] = await Promise.all([
    buildParcel(input.presetKey),
    orderIds.length
      ? prisma.liveStreamOrder.findMany({ where: { id: { in: orderIds } }, select: { id: true, orderNumber: true } })
      : Promise.resolve([]),
  ]);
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
      notes,
    }),
  };
}

/** Una dirección de Palmstreet (PlatformShippingSnapshot) en forma de guía, sin teléfono. */
export const snapshotAddress = palmstreetAddress;

/** Ventas de una guía (para marcarlas enviadas al poner su número). */
export async function saleKeysOfShipment(shipmentId: number) {
  const row = await prisma.shipment.findUnique({ where: { id: shipmentId }, select: { saleKeys: true } });
  return row?.saleKeys ?? [];
}
