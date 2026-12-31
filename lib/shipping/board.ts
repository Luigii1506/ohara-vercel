import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { NOT_CANCELED } from "@/lib/palmstreet/orderExport";
import { handTypedOnly } from "@/lib/customers/handTyped";
import { kindOf } from "@/lib/customers";
import { loadSales, setShipped, type Sale, type SaleBuyer, type SaleChannel } from "@/lib/sales/center";
import { tracksPacking, unpackedOf } from "@/lib/sales/packing";
import { guideContent, guideRemarks, jtPayload, LIMITS, streetIncomplete, validateAddress, type AddressFieldErrors, type AddressInput, type JtGuidePayload, type Parcel, type ParcelPreset } from "./address";
import { jtBatchWorkbook } from "./jtExcel";
import { PLATFORM, pickAddress, upsertAddress } from "./links";
import { buildParcel, getShippingSettings } from "./shipments";
import { lookupPostalCode } from "./postal";
import { shippingForCustomers, snapshotAddress } from "./salesShipping";
import { foldColonia, matchColonia, suggestColonias, typoColonia, type ColoniaSuggestion } from "./colonia";
import { guideBlock, guideStateOf } from "./guideStatus";
import { addressConflict, addressPrint, chosenAddress, choiceOf, decisionPrint, olderOwnerAddresses, ownerAddressOf, ownerJson, palmstreetFirst, palmstreetNotes, type AddressChoice, type AddressConflict } from "./merge";
import { reviewInfo, type ReviewInfo } from "./review";
import { placeDiff, type PlaceField } from "./samePlace";
import { explainMissing, missingSummary, type AddressIssue } from "./addressDoctor";
import { coloniaChecks, currentCheck } from "./coloniaChecks";
import { coloniaInputKey, type ColoniaCheckView } from "./coloniaEvidence";
import { findColonia } from "./coloniaFinder";

/**
 * Pedidos → Envíos: el flujo de «Preparar órdenes» de Skydropx, con J&T.
 *
 *   Por preparar  — compradores con ventas sin enviar que no están en ninguna guía.
 *   Preparadas    — Shipment "prepared": caja (paquete guardado) + qué va dentro. La dirección
 *                   se resuelve al momento (guardada > la de Palmstreet), salvo que el dueño la
 *                   haya escrito para este envío ("manual").
 *   (Preparadas)  — Shipment "opened": ya se mandó a J&T (uno por uno o Excel); puede traer guía sin imprimir.
 *                   En la vista va en Preparadas: no hay etapa «En J&T» (dueño 2026-12-17).
 *                   «Número de pedido del cliente» = OHARA-<id>.
 *   Enviadas      — Shipment "created": la extensión (0.9.0) leyó «Pedidos en línea» de J&T, encontró
 *                   OHARA-<id> con su guía YA IMPRESA (o recogida) → esas ventas quedan enviadas con esa guía.
 *                   Guía a mano (`tracking`) también cuenta como enviada.
 *
 * «Realizar pedido» (genera el cobro) lo aprieta SIEMPRE el dueño en J&T.
 *
 * Guía suelta (Studio → Generar guía): `origin: "direct"`, para CUALQUIER cliente del directorio,
 * con o sin ventas. Sigue el mismo camino (Preparadas → Enviadas).
 */

export const JT_ORDER_PREFIX = "OHARA-";
export const jtOrderIdOf = (shipmentId: number) => `${JT_ORDER_PREFIX}${shipmentId}`;

const ACTIVE = ["prepared", "opened"];
const RECENT_SHIPPED_DAYS = 30;
const MS_DAY = 24 * 60 * 60 * 1000;

export type MissingField = "recipientName" | "phone" | "postalCode" | "colonia" | "street";
export type AddressSource = "saved" | "palmstreet" | "manual" | "none";

export type BoardDestination = {
  address: AddressInput | null;
  /** saved = guardada (link /envio o el dueño) · palmstreet = la de su pedido, sin teléfono · manual = escrita para este envío. */
  source: AddressSource;
  missing: MissingField[];
  /** Cambió su dirección por el link: el dueño la acepta antes de la guía. */
  review: boolean;
  /** Qué cambió (lib/shipping/review.ts), si hay que revisar. */
  change?: ReviewInfo | null;
  /** Lo que Ohara corrigió solo (línea 2 de Palmstreet, colonia con error de dedo). Vacío = nada. */
  fixes: string[];
  /** El dueño eligió otra dirección para sus guías (la que llenó o la suya): null = automático (Palmstreet manda). */
  chosen?: AddressChoice | null;
  /** Dos direcciones a lugares distintos y nadie ha dicho cuál es: ni «Lista» ni se manda a J&T (lib/shipping/merge.ts). */
  conflict?: AddressConflict | null;
};

export type BoardSale = {
  key: string;
  channel: SaleChannel;
  title: string;
  origin: string;
  quantity: number;
  amountMxn: number | null;
  at: string;
  imageUrl: string | null;
  orderNumber: string | null;
  packedAt: string | null;
  /** Cartas que faltan por empacar (solo Mystery y Carpeta se empacan en Ohara; el stream siempre 0). */
  unpacked: number;
  items: { name: string; code: string | null; imageUrl: string | null; valueMxn: number | null; spot: string | null }[];
};

type BoardPerson = {
  customerId: number | null;
  name: string;
  avatarUrl: string | null;
  palmstreet: { buyerKey: string; username: string; userId: string | null } | null;
  destination: BoardDestination;
};

export type BoardBuyer = BoardPerson & {
  customerId: number;
  sales: BoardSale[];
  totalMxn: number;
  newestAt: string;
  oldestAt: string;
};

export type CarrierStatus = "wait_print" | "printed" | "picked" | "cancelled";

export type BoardShipment = BoardPerson & {
  id: number;
  status: "prepared" | "opened" | "created";
  jtOrderId: string;
  sales: BoardSale[];
  totalMxn: number;
  parcel: Parcel;
  trackingNumber: string | null;
  carrierStatus: CarrierStatus | null;
  printedAt: string | null;
  pickedAt: string | null;
  freightMxn: number | null;
  createdAt: string;
  updatedAt: string;
};

export class BoardError extends Error {}

// ─── Dirección ─────────────────────────────────────────────────────────────

export function missingOf(address: AddressInput | null): MissingField[] {
  if (!address) return ["recipientName", "phone", "postalCode", "colonia", "street"];
  const missing: MissingField[] = [];
  if ((address.recipientName ?? "").trim().length < 3) missing.push("recipientName");
  if (!/^\d{10}$/.test(address.phone ?? "")) missing.push("phone");
  if (!/^\d{5}$/.test(address.postalCode ?? "")) missing.push("postalCode");
  if (!(address.colonia ?? "").trim()) missing.push("colonia");
  // Calle con letras y número exterior o «S/N» (no «72777», «19», «Calle secundaria Luis»).
  if (streetIncomplete(address.street)) missing.push("street");
  return missing;
}

/** «falta número exterior» cuando la calle sí está (no «falta calle»): lib/shipping/addressDoctor.ts. */
export const missingText = (missing: MissingField[], address: AddressInput | null = null) => missingSummary(missing, address);

type StoredAddress = AddressInput & { source?: AddressSource };

/** Con varias cuentas de Palmstreet, la dirección sale siempre de la misma (`BuyerShipping.snapshotKey`). */
const isMainSnapshot = (buyer: SaleBuyer, buyerKey: string, taken: Map<number, unknown>) =>
  buyer.shipping?.snapshotKey ? buyer.shipping.snapshotKey === buyerKey : !taken.has(buyer.customerId);

const psOf = (buyer: SaleBuyer) => {
  const ps = buyer.shipping?.palmstreet;
  if (ps) return ps;
  const identity = buyer.identities.find((i) => i.kind === "ps");
  if (!identity) return null;
  const buyerKey = identity.key.slice(3);
  return { buyerKey, username: identity.label.replace(/^@+/, ""), userId: buyerKey.startsWith("name:") ? null : buyerKey };
};

/** De qué se armó cada destino con Palmstreet (verifyColonias lo vuelve a juntar con el catálogo). */
const mergeSources = new WeakMap<BoardDestination, { snapshot: AddressInput; saved: AddressInput | null; others: AddressInput[] }>();

const changeOf = (buyer: SaleBuyer | null, used: AddressInput, saved: AddressInput, snapshot: AddressInput | null) =>
  buyer?.shipping?.state === "review" ? reviewInfo({ used, saved, snapshot, previous: buyer.shipping.previous, at: buyer.shipping.address?.updatedAt ?? null }) : null;

function destinationOf(
  buyer: SaleBuyer | null,
  snapshot: AddressInput | null,
  stored: StoredAddress | null,
  notes: string[] = []
): BoardDestination {
  if (stored?.source === "manual") {
    const address = pickAddress(stored) as AddressInput;
    return { address, source: "manual", missing: missingOf(address), review: false, fixes: [] };
  }
  const saved = buyer?.shipping?.address ? (pickAddress(buyer.shipping.address) as AddressInput) : null;
  // Palmstreet manda (lib/shipping/merge.ts): de lo guardado solo teléfono, correo y respaldo de colonia.
  const chosen = choiceOf(saved) && chosenAddress(saved, snapshot) ? choiceOf(saved) : null;
  if (snapshot) {
    const address = palmstreetFirst(snapshot, saved);
    const destination: BoardDestination = {
      address,
      source: saved ? "saved" : "palmstreet",
      missing: missingOf(address),
      review: Boolean(saved) && buyer?.shipping?.state === "review",
      change: saved ? changeOf(buyer, address, saved, snapshot) : null,
      // Lo corregido de la línea 2 solo cuenta si la guía usa la calle de Palmstreet (no la guardada).
      fixes: chosen ? [] : notes.filter(() => !saved || address.street === snapshot.street),
      chosen,
    };
    mergeSources.set(destination, { snapshot, saved, others: (buyer?.shipping?.others ?? []).map((o) => o.address) });
    return destination;
  }
  if (saved) {
    const address = chosenAddress(saved) ?? saved;
    return { address, source: "saved", missing: missingOf(address), review: buyer?.shipping?.state === "review", change: changeOf(buyer, address, saved, null), fixes: [], chosen };
  }
  if (stored && stored.street) {
    const address = pickAddress(stored) as AddressInput;
    return { address, source: stored.source ?? "saved", missing: missingOf(address), review: false, fixes: [] };
  }
  return { address: null, source: "none", missing: missingOf(null), review: false, fixes: [] };
}

// ─── Tablero ───────────────────────────────────────────────────────────────

const toBoardSale = (sale: Sale): BoardSale => ({
  key: sale.key,
  channel: sale.channel,
  title: sale.title,
  origin: sale.origin,
  quantity: sale.quantity,
  amountMxn: sale.amountMxn,
  at: sale.at,
  imageUrl: sale.imageUrl,
  orderNumber: sale.orderNumber,
  packedAt: sale.packedAt,
  unpacked: !tracksPacking(sale.channel)
    ? 0
    : sale.channel === "mystery"
      ? sale.items.filter((item) => !item.packed).length
      : sale.packedAt
        ? 0
        : sale.quantity,
  items: sale.items.map((item) => ({
    name: item.name,
    code: item.code,
    imageUrl: item.imageUrl,
    valueMxn: item.valueMxn,
    spot: item.spot,
  })),
});

const sumMxn = (sales: BoardSale[]) => Math.round(sales.reduce((total, sale) => total + (sale.amountMxn ?? 0), 0) * 100) / 100;

/** Nada que mandar: Mystery sin carta (reembolso) o sigue en la fila del live. */
const shippable = (sale: Sale) => !sale.shippedAt && sale.flag !== "no_card" && sale.flag !== "in_queue";

export async function loadShippingBoard() {
  const since = new Date(Date.now() - RECENT_SHIPPED_DAYS * MS_DAY);
  const [{ sales, buyers }, settings, rows] = await Promise.all([
    loadSales(365),
    getShippingSettings(),
    prisma.shipment.findMany({
      where: {
        platform: PLATFORM,
        AND: [
          // Las del flujo viejo por live no tienen ventas; las guías sueltas sí entran.
          { OR: [{ NOT: { saleKeys: { isEmpty: true } } }, { origin: DIRECT }] },
          { OR: [{ status: { in: ACTIVE } }, { status: "created", updatedAt: { gte: since } }] },
        ],
      },
      orderBy: { id: "desc" },
    }),
  ]);
  // Guías sueltas de clientes sin ventas en el año: también hay que saber quiénes son.
  const known = new Set(buyers.map((buyer) => buyer.customerId));
  const extraIds = Array.from(new Set(rows.map((row) => row.customerId).filter((id): id is number => id != null && !known.has(id))));
  if (extraIds.length) buyers.push(...(await buyersOf(extraIds)));

  const saleByKey = new Map(sales.map((sale) => [sale.key, sale]));
  const buyerById = new Map(buyers.map((buyer) => [buyer.customerId, buyer]));
  const buyerByPs = new Map<string, SaleBuyer>();
  for (const buyer of buyers) {
    for (const identity of buyer.identities) if (identity.kind === "ps") buyerByPs.set(identity.key.slice(3), buyer);
  }

  // Direcciones de Palmstreet (sin teléfono) de todos, en una consulta.
  const psKeys = Array.from(buyerByPs.keys());
  const snapshots = psKeys.length
    ? await prisma.platformShippingSnapshot.findMany({
        where: { platform: PLATFORM, buyerKey: { in: psKeys } },
        orderBy: { seenAt: "desc" },
      })
    : [];
  const snapshotByCustomer = new Map<number, AddressInput>();
  const notesByCustomer = new Map<number, string[]>();
  for (const snap of snapshots) {
    const buyer = buyerByPs.get(snap.buyerKey);
    if (buyer && isMainSnapshot(buyer, snap.buyerKey, snapshotByCustomer)) {
      snapshotByCustomer.set(buyer.customerId, snapshotAddress(snap));
      notesByCustomer.set(buyer.customerId, palmstreetNotes(snap));
    }
  }

  const person = (buyer: SaleBuyer | null, fallbackName: string, stored: StoredAddress | null): BoardPerson => ({
    customerId: buyer?.customerId ?? null,
    name: buyer?.name ?? fallbackName,
    avatarUrl: buyer?.avatarUrl ?? null,
    palmstreet: buyer ? psOf(buyer) : null,
    destination: destinationOf(
      buyer,
      buyer ? snapshotByCustomer.get(buyer.customerId) ?? null : null,
      stored,
      buyer ? notesByCustomer.get(buyer.customerId) : []
    ),
  });

  const inShipment = new Set<string>();
  const shipments: BoardShipment[] = [];
  for (const row of rows) {
    if (ACTIVE.includes(row.status)) row.saleKeys.forEach((key) => inShipment.add(key));
    const buyer = (row.customerId ? buyerById.get(row.customerId) : null) ?? buyerByPs.get(row.buyerKey) ?? null;
    const boardSales = row.saleKeys.map((key) => {
      const sale = saleByKey.get(key);
      return sale
        ? toBoardSale(sale)
        : ({ key, channel: key.split(":")[0] as SaleChannel, title: key, origin: "", quantity: 1, amountMxn: null, at: row.createdAt.toISOString(), imageUrl: null, orderNumber: null, packedAt: null, unpacked: 0, items: [] } as BoardSale);
    });
    shipments.push({
      ...person(buyer, row.username, (row.address ?? null) as StoredAddress | null),
      id: row.id,
      status: row.status as BoardShipment["status"],
      jtOrderId: jtOrderIdOf(row.id),
      sales: boardSales,
      totalMxn: sumMxn(boardSales),
      parcel: row.parcel as unknown as Parcel,
      trackingNumber: row.trackingNumber,
      carrierStatus: (row.carrierStatus as CarrierStatus | null) ?? null,
      printedAt: row.printedAt?.toISOString() ?? null,
      pickedAt: row.pickedAt?.toISOString() ?? null,
      freightMxn: row.freightMxn,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    });
  }

  const pending = new Map<number, Sale[]>();
  for (const sale of sales) {
    if (!shippable(sale) || inShipment.has(sale.key)) continue;
    const id = Number(sale.buyerKey.slice(2));
    const list = pending.get(id);
    if (list) list.push(sale);
    else pending.set(id, [sale]);
  }
  const todo: BoardBuyer[] = [];
  for (const [customerId, list] of Array.from(pending.entries())) {
    const buyer = buyerById.get(customerId);
    if (!buyer) continue;
    const boardSales = list.map(toBoardSale).sort((a, b) => b.at.localeCompare(a.at));
    todo.push({
      ...person(buyer, buyer.name, null),
      customerId,
      sales: boardSales,
      totalMxn: sumMxn(boardSales),
      newestAt: boardSales[0].at,
      oldestAt: boardSales[boardSales.length - 1].at,
    });
  }
  todo.sort((a, b) => b.newestAt.localeCompare(a.newestAt));
  await verifyColonias([...todo.map((b) => b.destination), ...shipments.filter((s) => s.status !== "created").map((s) => s.destination)]);

  /** Quién tiene ventas en Ohara (un Mystery que se quedó sin carta se reembolsa: no cuenta). */
  const boughtIds = Array.from(new Set(sales.filter((sale) => sale.flag !== "no_card").map((sale) => Number(sale.buyerKey.slice(2)))));
  return { todo, shipments, boughtIds, presets: settings.presets, defaults: settings.defaults, products: settings.products };
}

/**
 * Colonia contra el catálogo oficial de Correos (PostalSettlement): J&T solo acepta una de las de su C.P.
 * Si coincide, queda con el nombre oficial; si no, cuenta como «falta colonia» (no sale en el Excel y el
 * panel pide elegirla). Un C.P. que no está en el catálogo no se marca (no hay contra qué comparar).
 */
async function verifyColonias(destinations: BoardDestination[]) {
  const cps = Array.from(new Set(destinations.flatMap((d) => (d.address && /^\d{5}$/.test(d.address.postalCode) ? [d.address.postalCode] : []))));
  if (!cps.length) return;
  const rows = await prisma.postalSettlement
    .findMany({ where: { postalCode: { in: cps } }, select: { postalCode: true, name: true } })
    .catch(() => [] as { postalCode: string; name: string }[]);
  const byCp = new Map<string, string[]>();
  for (const row of rows) byCp.set(row.postalCode, [...(byCp.get(row.postalCode) ?? []), row.name]);
  for (const d of destinations) {
    const list = d.address ? byCp.get(d.address.postalCode) : undefined;
    if (!d.address) continue;
    const sources = mergeSources.get(d);
    if (!list) {
      if (sources) d.conflict = addressConflict(d.address, sources.snapshot, sources.saved, [], sources.others);
      continue;
    }
    if (sources) {
      d.address = palmstreetFirst(sources.snapshot, sources.saved, list);
      d.missing = missingOf(d.address);
      // Colonia con error de dedo que se corrigió sola («Fraccionamkento los pinos» → «Los Pinos»): se avisa.
      const typed = [sources.snapshot.colonia, sources.saved?.colonia].find((c) => c && c.trim());
      if (typed && !matchColonia(list, typed) && typoColonia(list, typed) === d.address.colonia) {
        d.fixes = [...d.fixes, `Colonia «${typed}» → «${d.address.colonia}» (error de dedo)`];
      }
    }
    const official = matchColonia(list, d.address.colonia);
    if (official) d.address = { ...d.address, colonia: official };
    else if (!d.missing.includes("colonia")) d.missing = [...d.missing, "colonia"];
    if (sources) d.conflict = addressConflict(d.address, sources.snapshot, sources.saved, list, sources.others);
  }
}

export type ShippingBoard = Awaited<ReturnType<typeof loadShippingBoard>>;

// ─── Clientes sin ventas (guía suelta / directorio) ────────────────────────

const DIRECT = "direct";

/** Un cliente como «comprador» del tablero (nombre, cuentas y su dirección), aunque no tenga ventas. */
async function buyersOf(customerIds: number[]): Promise<SaleBuyer[]> {
  if (!customerIds.length) return [];
  const customers = await prisma.customer.findMany({
    where: { id: { in: customerIds } },
    select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true } } },
  });
  const shipping = await shippingForCustomers(customers.map((c) => ({ customerId: c.id, identities: c.identities })));
  return customers.map((c) => ({
    key: `c:${c.id}`,
    customerId: c.id,
    name: c.name,
    avatarUrl: c.avatarUrl,
    contact: null,
    address: null,
    identities: c.identities.map((i) => ({ ...i, kind: kindOf(i.key) }) as SaleBuyer["identities"][number]),
    shipping: shipping.get(c.id) ?? null,
  }));
}

/** Destino de guía de varios clientes (Palmstreet manda + colonia oficial), como en el tablero. */
async function destinationsOf(buyers: SaleBuyer[]) {
  const byPs = new Map<string, SaleBuyer>();
  for (const buyer of buyers) for (const identity of buyer.identities) if (identity.kind === "ps") byPs.set(identity.key.slice(3), buyer);
  const keys = Array.from(byPs.keys());
  const snapshots = keys.length
    ? await prisma.platformShippingSnapshot.findMany({ where: { platform: PLATFORM, buyerKey: { in: keys } }, orderBy: { seenAt: "desc" } })
    : [];
  const snapshotOf = new Map<number, AddressInput>();
  const notesOf = new Map<number, string[]>();
  for (const snap of snapshots) {
    const buyer = byPs.get(snap.buyerKey);
    if (buyer && isMainSnapshot(buyer, snap.buyerKey, snapshotOf)) {
      snapshotOf.set(buyer.customerId, snapshotAddress(snap));
      notesOf.set(buyer.customerId, palmstreetNotes(snap));
    }
  }
  const result = new Map<number, BoardDestination>();
  for (const buyer of buyers) result.set(buyer.customerId, destinationOf(buyer, snapshotOf.get(buyer.customerId) ?? null, null, notesOf.get(buyer.customerId)));
  await verifyColonias(Array.from(result.values()));
  return result;
}

export type GuideDirectoryRow = {
  customerId: number;
  name: string;
  avatarUrl: string | null;
  palmstreet: { buyerKey: string; username: string; userId: string | null } | null;
  destination: BoardDestination;
  /** La colonia que buscó Ohara para esta dirección (qué encontró y con qué certeza); null = no se ha buscado. */
  colonia: ColoniaCheckView | null;
  /**
   * Por enviar (dueño 2026-12-20): SOLO cartas de Mystery y Carpeta que aún no se envían (lo de Empaque), estén o no
   * en una guía a medias. Lo que compran en el stream no cuenta.
   */
  pending: { count: number; totalMxn: number };
  /** Pedidos en el historial de Palmstreet (export) + ventas en Ohara. */
  orders: number;
  lastOrderAt: string | null;
  /** Ha comprado algo (o ya tiene una guía en curso). Los demás solo salen al buscarlos (dueño 2026-12-28). */
  bought: boolean;
};

/** Studio → Generar guía: los clientes con la dirección con la que saldría su guía. Quien no ha comprado va con `bought: false`. */
export async function loadGuideDirectory() {
  const [board, customers] = await Promise.all([
    loadShippingBoard(),
    prisma.customer.findMany({ where: { mergedIntoId: null }, select: { id: true, identities: { select: { key: true } } } }),
  ]);
  const typed = await handTypedOnly(customers);
  const todoBy = new Map(board.todo.map((buyer) => [buyer.customerId, buyer]));
  const buyers = await buyersOf(customers.map((c) => c.id).filter((id) => !typed.has(id)));
  const destinations = await destinationsOf(buyers.filter((b) => !todoBy.has(b.customerId)));

  const psKeys = buyers.flatMap((b) => b.identities.filter((i) => i.kind === "ps").map((i) => i.key.slice(3)));
  const history = psKeys.length
    ? await prisma.platformOrderRecord.groupBy({
        by: ["buyerKey"],
        where: { platform: PLATFORM, buyerKey: { in: psKeys }, ...NOT_CANCELED },
        _count: { orderNumber: true },
        _max: { orderedAt: true },
      })
    : [];
  const historyBy = new Map(history.map((h) => [h.buyerKey, h]));
  const checks = await coloniaChecks();
  const bought = new Set(board.boughtIds);

  const rows: GuideDirectoryRow[] = buyers.map((buyer) => {
    const todo = todoBy.get(buyer.customerId);
    const mine = board.shipments.filter((s) => s.customerId === buyer.customerId);
    const inProgress = mine.filter((s) => s.status === "prepared" || s.status === "opened");
    const unsent = [...(todo?.sales ?? []), ...inProgress.flatMap((s) => s.sales)].filter((s) => tracksPacking(s.channel));
    let orders = 0;
    let lastOrder = 0;
    for (const identity of buyer.identities) {
      const h = identity.kind === "ps" ? historyBy.get(identity.key.slice(3)) : undefined;
      if (!h) continue;
      orders += h._count.orderNumber;
      lastOrder = Math.max(lastOrder, h._max.orderedAt?.getTime() ?? 0);
    }
    if (todo) lastOrder = Math.max(lastOrder, Date.parse(todo.newestAt));
    const palmstreet = psOf(buyer);
    const destination = todo?.destination ?? destinations.get(buyer.customerId) ?? destinationOf(null, null, null);
    return {
      customerId: buyer.customerId,
      name: buyer.name,
      avatarUrl: buyer.avatarUrl,
      palmstreet,
      destination,
      colonia: palmstreet ? currentCheck(checks.get(palmstreet.buyerKey), destination) : null,
      pending: { count: unpackedOf(unsent), totalMxn: unsent.reduce((sum, s) => sum + (s.amountMxn ?? 0), 0) },
      orders: Math.max(orders, todo?.sales.length ?? 0),
      lastOrderAt: lastOrder ? new Date(lastOrder).toISOString() : null,
      bought: orders > 0 || bought.has(buyer.customerId) || inProgress.length > 0,
    };
  });
  rows.sort((a, b) => (b.lastOrderAt ?? "").localeCompare(a.lastOrderAt ?? "") || a.name.localeCompare(b.name));
  return { rows, shipments: board.shipments, presets: board.presets, products: board.products, defaults: board.defaults };
}

export type GuideDirectory = Awaited<ReturnType<typeof loadGuideDirectory>>;

// ─── Corregir la dirección de un cliente (Generar guía → «Corregir») ────────

export type AddressDoctor = {
  customerId: number;
  name: string;
  palmstreet: { buyerKey: string; username: string; userId: string | null } | null;
  /** Con esto saldría la guía AHORA (lo mismo que el directorio). */
  destination: BoardDestination;
  issues: AddressIssue[];
  /** Lo que dice su pedido de Palmstreet (ya interpretado) y las líneas tal cual las escribió. */
  fromPalmstreet: (AddressInput & { rawStreet: string; rawLine2: string | null; seenAt: string }) | null;
  /** La guardada en Ohara (su link, el formulario o el dueño). */
  saved: (AddressInput & { verifiedBy: string; updatedAt: string }) | null;
  /** Colonias oficiales (Correos) del C.P. con el que sale. */
  colonias: string[];
  /** De dónde sale la de la guía (palmstreet = automático, como siempre) y de cuándo es. */
  use: AddressOptionKey;
  usedAt: string | null;
  /** TODAS las demás que tenemos de él, también las incompletas (dueño 2026-12-30). */
  others: OtherAddress[];
  /** La colonia que buscó Ohara, con su evidencia. */
  coloniaCheck: ColoniaCheckView | null;
  /** Capa 2: lo probable, que el dueño confirma con un clic (nunca se aplica solo). */
  suggestions: {
    /** Colonias oficiales que se parecen a lo que escribió. */
    colonias: ColoniaSuggestion[];
    /** Lo que escribió es colonia de OTRO C.P. del mismo municipio (caso luisbalsi: 45136 → 45117). */
    postalCodes: { postalCode: string; colonia: string; why: string }[];
    /** La ciudad que escribió no es la del C.P. (puede ser C.P. mal escrito o solo su zona). */
    cityDoubt: string | null;
  };
};

export type AddressOptionKey = "palmstreet" | AddressChoice;
export type OtherAddress = {
  id: string;
  kind: AddressOptionKey | "older" | "before" | "account" | "guide";
  /** Solo de `account`. */
  username?: string;
  address: AddressInput;
  at: string | null;
  /** En qué lleva a otro lugar que la de la guía (vacío = parece la misma puerta). */
  diff: PlaceField[];
  /** Lo que le falta a ESTA (el teléfono no cuenta: se toma de las otras). */
  missing: MissingField[];
  /** Con «Mandar aquí» se elige tal cual; null = se guarda como «La que escribiste tú». */
  use: AddressOptionKey | null;
  /** La de Palmstreet: lo que escribió letra por letra en su pedido. */
  written?: { street: string; line2: string | null };
};

async function settlementsOf(postalCode: string) {
  if (!/^\d{5}$/.test(postalCode)) return [];
  return prisma.postalSettlement
    .findMany({ where: { postalCode }, select: { name: true, municipality: true, state: true, city: true }, orderBy: { name: "asc" } })
    .catch(() => [] as { name: string; municipality: string; state: string; city: string | null }[]);
}

/** ¿«Cdmx», «Tepatitlán», «Queretaro» es la ciudad de ese C.P.? Tolerante: abreviaturas y nombres cortos cuentan. */
function cityMatches(written: string, place: { municipality: string; city: string | null; state: string }) {
  const w = foldColonia(written);
  if (!w) return true;
  const names = [place.municipality, place.city ?? "", place.state].map(foldColonia).filter(Boolean);
  if (names.some((n) => n === w || n.startsWith(`${w} `) || w.startsWith(`${n} `) || n.includes(w) || w.includes(n))) return true;
  const cdmx = /ciudad de mexico|distrito federal/.test(foldColonia(place.state));
  return cdmx && /^(cdmx|df|ciudad de mexico|mexico df|cd mx|cd de mexico)$/.test(w);
}

/** El texto de colonia que escribió, ¿es colonia de otro C.P. del mismo municipio? (máx. 3) */
async function otherPostalCodes(place: { municipality: string; state: string }, current: string, texts: string[]) {
  if (!texts.length) return [];
  const rows = await prisma.postalSettlement
    .findMany({ where: { state: place.state, municipality: place.municipality, NOT: { postalCode: current } }, select: { postalCode: true, name: true } })
    .catch(() => [] as { postalCode: string; name: string }[]);
  const byCp = new Map<string, string[]>();
  for (const row of rows) byCp.set(row.postalCode, [...(byCp.get(row.postalCode) ?? []), row.name]);
  const found: { postalCode: string; colonia: string; why: string }[] = [];
  for (const text of texts) {
    for (const [postalCode, names] of Array.from(byCp.entries())) {
      const hit = typoColonia(names, text);
      if (hit && !found.some((f) => f.postalCode === postalCode)) {
        found.push({ postalCode, colonia: hit, why: `Escribió «${text}», que es colonia del C.P. ${postalCode}, no del ${current}` });
      }
    }
  }
  return found.slice(0, 3);
}

export async function loadAddressDoctor(customerIdRaw: unknown): Promise<AddressDoctor> {
  const customerId = Number(customerIdRaw);
  if (!Number.isInteger(customerId) || customerId <= 0) throw new BoardError("Elige un cliente.");
  const [buyer] = await buyersOf([customerId]);
  if (!buyer) throw new BoardError("No encontré a ese cliente.");
  const ps = psOf(buyer);
  const snapshotKey = buyer.shipping?.snapshotKey;
  const [destinations, snap, savedRow] = await Promise.all([
    destinationsOf([buyer]),
    snapshotKey
      ? prisma.platformShippingSnapshot.findUnique({ where: { platform_buyerKey: { platform: PLATFORM, buyerKey: snapshotKey } } })
      : Promise.resolve(null),
    ps ? prisma.shippingAddress.findUnique({ where: { platform_buyerKey: { platform: PLATFORM, buyerKey: ps.buyerKey } } }) : Promise.resolve(null),
  ]);
  const destination = destinations.get(customerId) ?? destinationOf(null, null, null);
  const fromPs = snap ? snapshotAddress(snap) : null;
  const saved = savedRow ? (pickAddress(savedRow) as AddressInput) : null;
  const settlements = destination.address ? await settlementsOf(destination.address.postalCode) : [];
  const colonias = Array.from(new Set(settlements.map((r) => r.name)));

  const use: AddressOptionKey = destination.chosen ?? "palmstreet";

  // ─── Capa 2: sugerencias ─────────────────────────────────────────────────
  const address = destination.address;
  const coloniaTexts = Array.from(
    new Set(
      [snap?.line2, fromPs?.colonia, saved?.colonia, saved?.references, fromPs?.references, ...(snap?.street.split(",").slice(1) ?? [])]
        .map((t) => (t ?? "").trim())
        .filter((t) => t.length >= 3 && !/^#?\s*\d+\s*[a-z]?$/i.test(t))
    )
  );
  const coloniaMissing = destination.missing.includes("colonia");
  const place = settlements[0] ?? null;
  // Con una elegida, la ciudad que cuenta es la de esa (no la de Palmstreet).
  const writtenCity = (destination.chosen ? address?.city : fromPs?.city || saved?.city) || "";
  const suggestions: AddressDoctor["suggestions"] = {
    colonias: coloniaMissing ? suggestColonias(colonias, coloniaTexts).filter((s) => s.name !== address?.colonia) : [],
    postalCodes: coloniaMissing && place && address ? await otherPostalCodes(place, address.postalCode, coloniaTexts) : [],
    cityDoubt:
      place && address && writtenCity && !cityMatches(writtenCity, place)
        ? `Escribió «${writtenCity}», pero el C.P. ${address.postalCode} es de ${place.municipality}${place.city && place.city !== place.municipality ? ` (${place.city})` : ""}, ${place.state}. Si es su zona, está bien; si no, el C.P. puede estar mal.`
        : null,
  };

  // ─── Todas sus direcciones (una para la guía) ───────────────────────────
  const coloniaCheck = ps ? currentCheck((await coloniaChecks([ps.buyerKey])).get(ps.buyerKey), destination) : null;
  const rowAt = savedRow?.updatedAt.toISOString() ?? null;
  const choose = (key: AddressChoice) => (saved ? chosenAddress({ ...saved, useAddress: key }, fromPs) : null);
  const automatic = fromPs ? palmstreetFirst(fromPs, saved ? { ...saved, useAddress: null } : null, use === "palmstreet" ? colonias : []) : null;
  type Candidate = Omit<OtherAddress, "diff" | "missing">;
  const candidates: Candidate[] = [];
  // La de Palmstreet va TAL COMO VIENE, sin rellenarla con lo guardado: rellena quedaba igual a otra y desaparecía
  // (dueño 2026-12-30: la buena era la de Palmstreet, incompleta, y no salía).
  if (fromPs && snap) {
    candidates.push({
      id: "palmstreet",
      kind: "palmstreet",
      address: fromPs,
      at: snap.seenAt.toISOString(),
      use: addressPrint(automatic) === addressPrint(fromPs) ? "palmstreet" : null,
      written: { street: snap.street, line2: snap.line2 },
    });
  }
  const savedNow = choose("saved");
  if (savedNow) candidates.push({ id: "saved", kind: "saved", address: savedNow, at: rowAt, use: "saved" });
  const ownerNow = choose("owner");
  if (ownerNow) candidates.push({ id: "owner", kind: "owner", address: ownerNow, at: rowAt, use: "owner" });
  olderOwnerAddresses(savedRow?.ownerAddress).forEach((a, i) => candidates.push({ id: `older-${i}`, kind: "older", address: a, at: null, use: null }));
  if (buyer.shipping?.previous) candidates.push({ id: "before", kind: "before", address: buyer.shipping.previous, at: null, use: null });
  (buyer.shipping?.others ?? []).forEach((o, i) => candidates.push({ id: `account-${i}`, kind: "account", username: o.username, address: o.address, at: null, use: null }));
  const others = await describeOthers(candidates, address, await sentAddresses(customerId));

  return {
    customerId,
    name: buyer.name,
    palmstreet: ps,
    destination,
    use,
    usedAt: use === "palmstreet" ? snap?.seenAt.toISOString() ?? rowAt : rowAt,
    others,
    coloniaCheck,
    suggestions,
    issues: destination.review ? [] : explainMissing(destination.address, destination.missing, { fromPalmstreet: destination.source !== "manual" && Boolean(fromPs) }),
    fromPalmstreet: fromPs && snap ? { ...fromPs, rawStreet: snap.street, rawLine2: snap.line2, seenAt: snap.seenAt.toISOString() } : null,
    saved: saved && savedRow ? { ...saved, verifiedBy: savedRow.verifiedBy, updatedAt: savedRow.updatedAt.toISOString() } : null,
    colonias,
  };
}

/** A dónde le mandamos antes (guías ya hechas), de la más nueva a la más vieja. */
async function sentAddresses(customerId: number) {
  const rows = await prisma.shipment.findMany({
    where: { customerId, status: "created" },
    select: { address: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  return rows.flatMap((row) => {
    const address = ownerAddressOf(row.address);
    return address ? [{ address, at: row.createdAt.toISOString() }] : [];
  });
}

/**
 * Sin repetir, con lo que le falta a cada una y en qué lleva a otro lugar. Las de guías ya hechas solo salen si ninguna
 * COMPLETA de las otras va a esa casa. Nombre y teléfono vacíos se toman de la que se usa (igual que al guardarla).
 */
async function describeOthers(candidates: Omit<OtherAddress, "diff" | "missing">[], used: AddressInput | null, sent: { address: AddressInput; at: string }[]): Promise<OtherAddress[]> {
  const all = [...candidates.map((c) => c.address), ...sent.map((s) => s.address)];
  const cps = Array.from(new Set(all.map((a) => a.postalCode).filter((cp) => /^\d{5}$/.test(cp))));
  const rows = cps.length
    ? await prisma.postalSettlement.findMany({ where: { postalCode: { in: cps } }, select: { postalCode: true, name: true } }).catch(() => [] as { postalCode: string; name: string }[])
    : [];
  const catalog = (cp: string) => rows.filter((r) => r.postalCode === cp).map((r) => r.name);

  const out: OtherAddress[] = [];
  const seen = new Set([addressPrint(used)]);
  const add = (c: Omit<OtherAddress, "diff" | "missing">) => {
    const list = catalog(c.address.postalCode);
    const official = matchColonia(list, c.address.colonia) ?? typoColonia(list, c.address.colonia);
    const address: AddressInput = {
      ...c.address,
      colonia: official ?? c.address.colonia,
      recipientName: c.address.recipientName || used?.recipientName || "",
      phone: c.address.phone || used?.phone || "",
      email: c.address.email || used?.email || null,
    };
    const print = addressPrint(address);
    if (seen.has(print)) return;
    seen.add(print);
    const missing = missingOf(address).filter((f) => f !== "phone");
    if (list.length && !official && !missing.includes("colonia")) missing.push("colonia");
    out.push({ ...c, address, missing, diff: used ? placeDiff(used, address, list) : [] });
  };
  candidates.forEach(add);
  sent.forEach((s, i) => {
    const near = [...(used && !missingOf(used).some((f) => f !== "phone") ? [used] : []), ...out.filter((o) => !o.missing.length).map((o) => o.address)];
    if (!near.some((a) => !placeDiff(a, s.address, catalog(s.address.postalCode)).length)) add({ id: `guide-${i}`, kind: "guide", address: s.address, at: s.at, use: null });
  });
  return out;
}

const plainKey = (text: unknown) =>
  String(text ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * El dueño corrige o completa la dirección de un cliente SIN hacer guía. Queda guardada para todas sus
 * guías (también la que ya tiene preparada: su destino se resuelve al momento). Si el C.P. que escribe
 * es otro que el de Palmstreet, se marca `fixesPalmstreetCp` y manda el suyo (con estado, ciudad y
 * colonia). `ignored` = lo que escribió pero no se usa porque lo manda Palmstreet.
 */
export async function saveCustomerAddress(input: { customerId: unknown; address: unknown }): Promise<
  | { ok: true; doctor: AddressDoctor; ignored: { field: string; yours: string; used: string }[] }
  | { ok: false; error: string; errors?: AddressFieldErrors }
> {
  const before = await loadAddressDoctor(input.customerId);
  const ps = before.palmstreet;
  if (!ps) throw new BoardError("No tiene cuenta de Palmstreet: escribe su dirección en su guía («Generar guía» → Corregir).");
  const raw = { ...((input.address ?? {}) as Record<string, unknown>) };
  // C.P. nuevo (p. ej. una sugerencia «¿su C.P. es 45117?»): estado y ciudad salen del catálogo de Correos.
  const cp = String(raw.postalCode ?? "").replace(/\D/g, "");
  if (/^\d{5}$/.test(cp) && cp !== before.destination.address?.postalCode) {
    const info = await lookupPostalCode(cp).catch(() => null);
    if (info?.state) raw.state = info.state;
    if (info?.city || info?.municipality) raw.city = info.city || info.municipality;
  }
  const valid = validatePatch(raw, before.destination.address);
  if (!valid.ok) return { ok: false, error: "Revisa los campos marcados.", errors: valid.errors };

  const saved = before.saved;
  if (before.use === "palmstreet" && saved && saved.verifiedBy !== "owner" && placeDiff(valid.address, saved, before.colonias).length) {
    // La que llenó el cliente es OTRA: no se pisa. Lo corregido queda como «La que escribiste tú».
    await prisma.shippingAddress.update({
      where: { platform_buyerKey: { platform: PLATFORM, buyerKey: ps.buyerKey } },
      data: { ownerAddress: ownerJson(valid.address, saved.ownerAddress, before.colonias) as unknown as Prisma.InputJsonValue, useAddress: "owner", useChosenPs: addressPrint(before.fromPalmstreet), ...REVIEWED },
    });
  } else if (before.use === "owner") {
    // Elegiste la tuya: corregir es corregir ESA (la que llenó no se toca).
    await prisma.shippingAddress.update({
      where: { platform_buyerKey: { platform: PLATFORM, buyerKey: ps.buyerKey } },
      data: { ownerAddress: ownerJson(valid.address, saved?.ownerAddress, before.colonias) as unknown as Prisma.InputJsonValue, ...REVIEWED },
    });
  } else {
    const row = await upsertAddress({ username: ps.username, userId: ps.userId }, valid.address, "owner");
    // Con una elegida no hay nada que corregirle a Palmstreet: va completa.
    const snapCp = before.use === "palmstreet" ? before.fromPalmstreet?.postalCode ?? null : null;
    const fixes = snapCp && valid.address.postalCode !== snapCp ? snapCp : null;
    if ((row.fixesPalmstreetCp ?? null) !== fixes) {
      await prisma.shippingAddress.update({ where: { id: row.id }, data: { fixesPalmstreetCp: fixes } });
    }
  }

  const doctor = await loadAddressDoctor(before.customerId);
  const used = doctor.destination.address;
  const ignored: { field: string; yours: string; used: string }[] = [];
  if (used) {
    for (const field of ["recipientName", "street", "postalCode", "state", "city", "colonia", "interior", "phone"] as const) {
      const yours = String(valid.address[field] ?? "");
      const now = String(used[field] ?? "");
      if (yours && plainKey(yours) !== plainKey(now)) ignored.push({ field, yours, used: now });
    }
  }
  return { ok: true, doctor, ignored };
}

/** Se corrige de a un dato: lo que ya faltaba y no tocó no estorba (completa la colonia aunque siga sin teléfono). */
function validatePatch(raw: Record<string, unknown>, current: AddressInput | null): ReturnType<typeof validateAddress> {
  const first = validateAddress(raw);
  if (first.ok || !current) return first;
  const filler: Partial<Record<keyof AddressInput, string>> = { recipientName: "Pendiente", phone: "5512345678", colonia: "Pendiente", street: "Pendiente 1", state: "Pendiente", city: "Pendiente" };
  const untouched = (Object.keys(first.errors) as (keyof AddressInput)[]).filter((f) => filler[f] && plainKey(raw[f]) === plainKey(current[f]));
  if (untouched.length !== Object.keys(first.errors).length) return first;
  const second = validateAddress({ ...raw, ...Object.fromEntries(untouched.map((f) => [f, filler[f]])) });
  return second.ok ? { ok: true, address: { ...second.address, ...Object.fromEntries(untouched.map((f) => [f, String(current[f] ?? "")])) } } : second;
}

/** Lo que el dueño tenía en pantalla (`seen`) debe ser lo que sale: si cambió mientras tanto, no se manda a ciegas. */
function sameAsSeen(destination: BoardDestination, seen: unknown) {
  if (!seen || typeof seen !== "object") return;
  if (addressPrint(seen as AddressInput) !== addressPrint(destination.address)) throw new BoardError("Su dirección acaba de cambiar. Ciérralo, ábrelo otra vez y revísala.");
}

const otherAccounts = async (customerId: number) => ((await buyersOf([customerId]))[0]?.shipping?.others ?? []).map((o) => o.address);

/** «Sí, es esta»: el dueño vio las direcciones y la de la guía es la buena. Se vuelve a preguntar solo si alguna cambia. */
export async function confirmAddress(input: { customerId: unknown; seen: unknown }) {
  const doctor = await loadAddressDoctor(input.customerId);
  if (!doctor.palmstreet || !doctor.destination.address) throw new BoardError("No tiene dirección que confirmar.");
  sameAsSeen(doctor.destination, input.seen);
  const where = { platform_buyerKey: { platform: PLATFORM, buyerKey: doctor.palmstreet.buyerKey } };
  // Sin nada guardado (dos cuentas de Palmstreet, dos casas): la decisión necesita dónde quedar.
  const row =
    (await prisma.shippingAddress.findUnique({ where })) ??
    (await upsertAddress({ username: doctor.palmstreet.username, userId: doctor.palmstreet.userId }, doctor.destination.address!, "owner"));
  const seen = doctor.use === "palmstreet" ? decisionPrint(doctor.fromPalmstreet, pickAddress(row) as AddressInput, await otherAccounts(doctor.customerId)) : addressPrint(doctor.fromPalmstreet);
  await prisma.shippingAddress.update({ where, data: { useChosenPs: seen, ...REVIEWED } });
  return { ok: true as const, doctor: await loadAddressDoctor(doctor.customerId) };
}

/** Elegir dirección = el dueño ya decidió: si el cliente había pedido un cambio desde /envio, queda revisado. */
const REVIEWED = { pendingReview: false, previous: Prisma.DbNull };

/**
 * Cuál dirección usan sus guías (dueño 2026-12-20, caso Ruisu): «palmstreet» = automático (como siempre), «saved» =
 * la que llenó, «owner» = la que escribiste tú. Queda para TODAS sus guías, también la preparada. Se guarda la huella
 * de Palmstreet de ese momento: si allá cambia, el panel avisa.
 * Con `address` = editar ESA y usarla (dueño: «seleccionar cualquiera de las 3 y editarlas»): «saved» reescribe la
 * que llenó; «owner» la tuya; «palmstreet» no se puede cambiar allá, así que lo corregido queda como la tuya (y la tuya de
 * antes, si iba a otro lugar, se conserva: `ownerJson`).
 */
export async function chooseCustomerAddress(input: { customerId: unknown; use: unknown; address?: unknown }): Promise<
  { ok: true; doctor: AddressDoctor } | { ok: false; error: string; errors?: AddressFieldErrors }
> {
  const before = await loadAddressDoctor(input.customerId);
  const ps = before.palmstreet;
  if (!ps) throw new BoardError("No tiene cuenta de Palmstreet: escribe su dirección en su guía.");
  const use = input.use === "saved" || input.use === "owner" ? input.use : input.use === "palmstreet" ? null : undefined;
  if (use === undefined) throw new BoardError("use: palmstreet | saved | owner");
  const where = { platform_buyerKey: { platform: PLATFORM, buyerKey: ps.buyerKey } };
  const row = await prisma.shippingAddress.findUnique({ where });
  const psPrint = addressPrint(before.fromPalmstreet);

  if (use === null && !input.address) {
    // Elegir Palmstreet también es decidir: no se vuelve a preguntar mientras ninguna cambie.
    const saved = row ? (pickAddress(row) as AddressInput) : null;
    if (row) await prisma.shippingAddress.update({ where, data: { useAddress: null, useChosenPs: decisionPrint(before.fromPalmstreet, saved, await otherAccounts(before.customerId)), ...REVIEWED } });
  } else if (use === "saved" && !input.address) {
    if (!row) return { ok: false, error: "No tiene dirección guardada." };
    await prisma.shippingAddress.update({ where, data: { useAddress: "saved", useChosenPs: psPrint, ...REVIEWED } });
  } else if (input.address) {
    // Nombre, teléfono y correo vacíos: los que ya tiene (los escribe J&T igual).
    const current = before.destination.address;
    const raw = { ...((input.address ?? {}) as Record<string, unknown>) };
    for (const field of ["recipientName", "phone", "email"] as const) {
      if (!String(raw[field] ?? "").trim() && current?.[field]) raw[field] = current[field];
    }
    const cp = String(raw.postalCode ?? "").replace(/\D/g, "");
    if (/^\d{5}$/.test(cp) && (!String(raw.state ?? "").trim() || !String(raw.city ?? "").trim())) {
      const info = await lookupPostalCode(cp).catch(() => null);
      if (info?.state && !String(raw.state ?? "").trim()) raw.state = info.state;
      if ((info?.city || info?.municipality) && !String(raw.city ?? "").trim()) raw.city = info.city || info.municipality;
    }
    // Sin teléfono de ningún lado también se guarda: se escribe en J&T (como en la guía).
    const noPhone = !String(raw.phone ?? "").trim();
    const valid = validateAddress(noPhone ? { ...raw, phone: "5512345678" } : raw);
    if (valid.ok && noPhone) valid.address.phone = "";
    if (!valid.ok) return { ok: false, error: "Revisa los campos marcados.", errors: valid.errors };
    if (use === "saved") {
      await upsertAddress({ username: ps.username, userId: ps.userId }, valid.address, "owner");
      await prisma.shippingAddress.update({ where, data: { useAddress: "saved", useChosenPs: psPrint, ...REVIEWED, fixesPalmstreetCp: null } });
    } else {
      // Sin guardada todavía: la fila nace con esta misma (el panel no la repite).
      if (!row) await upsertAddress({ username: ps.username, userId: ps.userId }, valid.address, "owner");
      await prisma.shippingAddress.update({
        where,
        data: { ownerAddress: ownerJson(valid.address, row?.ownerAddress, before.colonias) as unknown as Prisma.InputJsonValue, useAddress: "owner", useChosenPs: psPrint, ...REVIEWED },
      });
    }
  } else {
    if (!ownerAddressOf(row?.ownerAddress)) return { ok: false, error: "Escribe la dirección." };
    await prisma.shippingAddress.update({ where, data: { useAddress: "owner", useChosenPs: psPrint, ...REVIEWED } });
  }
  return { ok: true, doctor: await loadAddressDoctor(before.customerId) };
}

// ─── La colonia que falta (lib/shipping/coloniaFinder.ts) ───────────────────

/** Máximo por pedido: cada una tarda ~15–30 s (la página manda las siguientes sola). */
const COLONIA_BATCH = 4;

/**
 * Pone la colonia como «La que escribiste tú» (dueño 2026-12-28): la de Palmstreet y la que llenó quedan intactas. Nombre,
 * teléfono y correo van vacíos para que sigan saliendo de las otras (si después da otro teléfono, se usa ese).
 */
async function applyColonia(doctor: AddressDoctor, colonia: string) {
  const ps = doctor.palmstreet;
  const address = doctor.destination.address;
  if (!ps || !address) throw new BoardError("No tiene dirección que completar.");
  const where = { platform_buyerKey: { platform: PLATFORM, buyerKey: ps.buyerKey } };
  const row =
    (await prisma.shippingAddress.findUnique({ where })) ??
    (await upsertAddress({ username: ps.username, userId: ps.userId }, { ...address, colonia: "" }, "owner"));
  const next: AddressInput = { ...address, colonia };
  const owner = { ...next, recipientName: "", phone: "", email: null, useAddress: undefined, ownerAddress: undefined, fixesPalmstreetCp: undefined };
  await prisma.shippingAddress.update({
    where,
    data: { ownerAddress: ownerJson(owner, row.ownerAddress, doctor.colonias) as unknown as Prisma.InputJsonValue, useAddress: "owner", useChosenPs: addressPrint(doctor.fromPalmstreet) },
  });
  return {
    appliedPrint: addressPrint(ownerAddressOf(owner)),
    previous: { useAddress: row.useAddress, useChosenPs: row.useChosenPs, ownerAddress: row.ownerAddress } as unknown as Prisma.InputJsonValue,
  };
}

/** Lo que se busca de un cliente; null = no le falta la colonia o no se puede (sin dirección, en revisión). */
export async function coloniaQuestion(customerId: number) {
  const { destination, palmstreet: ps, fromPalmstreet } = await loadAddressDoctor(customerId);
  const address = destination.address;
  if (!ps || !address || destination.review || !destination.missing.includes("colonia")) return null;
  const [buyer] = await buyersOf([customerId]);
  return {
    ps,
    address,
    question: {
      buyerKeys: buyer.identities.filter((i) => i.kind === "ps").map((i) => i.key.slice(3)),
      recipientName: address.recipientName,
      street: address.street,
      postalCode: address.postalCode,
      hints: [fromPalmstreet?.rawLine2, address.colonia, address.references, ...address.street.split(",").slice(1)].filter((t): t is string => Boolean(t)),
    },
  };
}

/**
 * Busca la colonia de estos clientes y pone SOLO las de certeza alta; las demás quedan con su evidencia para que el dueño
 * decida. No toca a quien ya tiene colonia, a quien está en revisión ni la que el dueño quitó.
 */
export async function findMissingColonias(rawIds: unknown) {
  const ids = Array.from(new Set((Array.isArray(rawIds) ? rawIds : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))).slice(0, COLONIA_BATCH);
  if (!ids.length) throw new BoardError("Elige a quién buscarle la colonia.");
  const results = await Promise.all(
    ids.map(async (customerId): Promise<{ customerId: number; status: string }> => {
      const asked = await coloniaQuestion(customerId);
      if (!asked) return { customerId, status: "skipped" };
      const { ps, address, question } = asked;
      const where = { platform_buyerKey: { platform: PLATFORM, buyerKey: ps.buyerKey } };
      const inputKey = coloniaInputKey(address);
      const old = await prisma.addressColoniaCheck.findUnique({ where });
      if (old?.status === "undone" && old.inputKey === inputKey) return { customerId, status: "skipped" };
      const found = await findColonia(question);
      // Tardó: si mientras tanto cambió su dirección o ya tiene colonia, no se pisa.
      const now = await loadAddressDoctor(customerId);
      const still = now.destination.address;
      if (!still || now.destination.review || coloniaInputKey(still) !== inputKey || !now.destination.missing.includes("colonia")) return { customerId, status: "skipped" };
      // Con dos direcciones distintas primero se decide cuál es: se propone, no se pone sola.
      const auto = found.confidence === "high" && Boolean(found.colonia) && !now.destination.conflict;
      const applied = auto ? await applyColonia(now, found.colonia!) : null;
      const status = auto ? "auto" : found.colonia ? "review" : "unknown";
      const data = {
        inputKey,
        status,
        confidence: found.confidence,
        colonia: found.colonia,
        alternatives: found.alternatives,
        reason: found.reason,
        sources: found.evidence as unknown as Prisma.InputJsonValue,
        appliedPrint: applied?.appliedPrint ?? null,
        previous: applied?.previous ?? Prisma.DbNull,
      };
      await prisma.addressColoniaCheck.upsert({ where, create: { platform: PLATFORM, buyerKey: ps.buyerKey, ...data }, update: data });
      return { customerId, status };
    })
  ).catch((error: unknown) => {
    console.error("[colonias]", error);
    const text = error instanceof Error ? error.message : "";
    throw new BoardError(/credits|402/i.test(text) ? "Gemini se quedó sin saldo." : /429|quota/i.test(text) ? "Gemini pidió esperar un momento: inténtalo en un minuto." : "Gemini no contestó: inténtalo otra vez.");
  });
  return { results };
}

/** El dueño acepta la propuesta (o elige otra de la lista del C.P.). */
export async function acceptColonia(input: { customerId: unknown; colonia: unknown }) {
  const doctor = await loadAddressDoctor(input.customerId);
  const colonia = matchColonia(doctor.colonias, String(input.colonia ?? ""));
  if (!colonia || !doctor.palmstreet || !doctor.destination.address) throw new BoardError("Esa colonia no es de su C.P.");
  const where = { platform_buyerKey: { platform: PLATFORM, buyerKey: doctor.palmstreet.buyerKey } };
  const check = await prisma.addressColoniaCheck.findUnique({ where });
  if (!check || check.inputKey !== coloniaInputKey(doctor.destination.address)) throw new BoardError("Su dirección cambió: vuelve a buscar su colonia.");
  const applied = await applyColonia(doctor, colonia);
  await prisma.addressColoniaCheck.update({ where, data: { status: "accepted", colonia, ...applied } });
  return { ok: true as const, doctor: await loadAddressDoctor(doctor.customerId) };
}

/** «Deshacer»: regresa lo que había y no se vuelve a poner sola. */
export async function undoColonia(customerId: unknown) {
  const doctor = await loadAddressDoctor(customerId);
  if (!doctor.palmstreet || !doctor.coloniaCheck) throw new BoardError("No hay nada que deshacer.");
  const where = { platform_buyerKey: { platform: PLATFORM, buyerKey: doctor.palmstreet.buyerKey } };
  const [check, row] = await Promise.all([prisma.addressColoniaCheck.findUnique({ where }), prisma.shippingAddress.findUnique({ where })]);
  if (!check || !row || (check.status !== "auto" && check.status !== "accepted")) throw new BoardError("No hay nada que deshacer.");
  if (row.useAddress !== "owner" || addressPrint(ownerAddressOf(row.ownerAddress)) !== check.appliedPrint) throw new BoardError("Ya la editaste después: cámbiala en «Sus direcciones».");
  const before = (check.previous ?? {}) as { useAddress?: string | null; useChosenPs?: string | null; ownerAddress?: Prisma.JsonValue };
  await prisma.$transaction([
    prisma.shippingAddress.update({
      where,
      data: { useAddress: before.useAddress ?? null, useChosenPs: before.useChosenPs ?? null, ownerAddress: (before.ownerAddress as Prisma.InputJsonValue) ?? Prisma.DbNull },
    }),
    prisma.addressColoniaCheck.update({ where, data: { status: "undone", appliedPrint: null, previous: Prisma.DbNull } }),
  ]);
  return { ok: true as const, doctor: await loadAddressDoctor(doctor.customerId) };
}

/**
 * Studio → Generar guía. Abrir el panel NO guarda nada (dueño 2026-12-28: «no tiene caso que guardemos eso si no lo hemos
 * mandado a J&T»): `draftGuide` solo arma lo que se ve (dirección, paquete de siempre y lo de Mystery y Carpeta sin enviar) y
 * `sendGuide` crea la guía al dar «Llenar en J&T». Si tenía una caja preparada que nunca se mandó a J&T se usa esa, para no
 * duplicar; si ya está en J&T, sale una nueva.
 */
async function guideContext(customerIdRaw: unknown) {
  let customerId = Number(customerIdRaw);
  if (!Number.isInteger(customerId) || customerId <= 0) throw new BoardError("Elige un cliente.");
  // Si lo unieron con otro, va el vigente.
  for (let i = 0; i < 5; i += 1) {
    const row = await prisma.customer.findUnique({ where: { id: customerId }, select: { mergedIntoId: true } });
    if (!row) throw new BoardError("No encontré a ese cliente.");
    if (!row.mergedIntoId) break;
    customerId = row.mergedIntoId;
  }
  const board = await loadShippingBoard();
  const prepared = board.shipments.find((s) => s.customerId === customerId && s.status === "prepared") ?? null;
  const todo = board.todo.find((b) => b.customerId === customerId) ?? null;
  const [buyer] = await buyersOf([customerId]);
  if (!buyer) throw new BoardError("No encontré a ese cliente.");
  const own = (await destinationsOf([buyer])).get(customerId) ?? destinationOf(null, null, null);
  const ps = psOf(buyer);
  // Sin cuenta de Palmstreet la dirección vive en la caja: se conserva la que ya se le había escrito.
  const destination = !ps && !own.address && prepared ? prepared.destination : own;
  const sales = [...(prepared?.sales ?? []), ...(todo?.sales ?? []).filter((s) => tracksPacking(s.channel))];
  return { customerId, buyer, ps, destination, prepared, sales };
}

/** Lo que enseña el panel, SIN guardar nada (`id: 0`). */
export async function draftGuide(input: { customerId: unknown; presetKey?: unknown }): Promise<BoardShipment> {
  const { customerId, buyer, ps, destination, prepared, sales } = await guideContext(input.customerId);
  const now = new Date().toISOString();
  return {
    customerId,
    name: buyer.name,
    avatarUrl: buyer.avatarUrl,
    palmstreet: ps,
    destination,
    id: 0,
    status: "prepared",
    jtOrderId: "",
    sales,
    totalMxn: sumMxn(sales),
    parcel: prepared?.parcel ?? (await buildParcel(typeof input.presetKey === "string" ? input.presetKey : null)),
    trackingNumber: null,
    carrierStatus: null,
    printedAt: null,
    pickedAt: null,
    freightMxn: null,
    createdAt: now,
    updatedAt: now,
  };
}

/** «Llenar en J&T»: aquí sí se crea la guía, con lo que está en pantalla. Si algo no deja mandarla, no queda nada guardado. */
export async function sendGuide(input: { customerId: unknown; parcel?: unknown; keys?: unknown; address?: unknown; seen?: unknown; createdBy?: string | null }) {
  const { customerId, buyer, ps, destination: own, prepared, sales } = await guideContext(input.customerId);
  let destination = own;
  if (!ps && input.address) {
    const valid = validateAddress(input.address as Record<string, unknown>);
    if (!valid.ok) throw new BoardError("Revisa la dirección: le falta un dato.");
    destination = { address: valid.address, source: "manual", missing: missingOf(valid.address), review: false, fixes: [] };
  }
  sameAsSeen(destination, input.seen);
  const block = guideBlock(destination);
  if (block) throw new BoardError(block);
  const override = (input.parcel && typeof input.parcel === "object" ? input.parcel : {}) as Partial<Parcel>;
  const parcel = (await buildParcel(override.presetKey, override)) as unknown as Prisma.InputJsonValue;
  const allowed = new Set(sales.map((s) => s.key));
  const saleKeys = input.keys === undefined ? Array.from(allowed) : cleanKeys(input.keys).filter((key) => allowed.has(key));
  const data = { saleKeys, parcel, address: storedOf(destination) };
  const row = prepared
    ? await prisma.shipment.update({ where: { id: prepared.id }, data })
    : await prisma.shipment.create({
        data: {
          ...data,
          platform: PLATFORM,
          buyerKey: ps?.buyerKey ?? `c:${customerId}`,
          username: ps?.username ?? buyer.name,
          customerId,
          liveId: null,
          orderIds: [],
          origin: DIRECT,
          status: "prepared",
          createdBy: input.createdBy ?? null,
        },
      });
  try {
    return { id: row.id, payload: await fillShipment(row.id, input.seen) };
  } catch (error) {
    if (!prepared) await prisma.shipment.delete({ where: { id: row.id } }).catch(() => null);
    throw error;
  }
}

// ─── Preparar ──────────────────────────────────────────────────────────────

const SALE_KEY_RE = /^(stream|mystery|folder):\d+$/;
const cleanKeys = (raw: unknown) =>
  Array.isArray(raw) ? Array.from(new Set(raw.filter((k): k is string => typeof k === "string" && SALE_KEY_RE.test(k)))) : [];

const storedOf = (destination: BoardDestination): Prisma.InputJsonValue =>
  (destination.address ? { ...destination.address, source: destination.source } : { source: "none" }) as Prisma.InputJsonValue;

/**
 * Pasa compradores de «Por preparar» a «Preparadas» con un paquete. Sin `keys` van todas sus
 * ventas pendientes; si ya tenía un envío preparado, se le suman (una caja por comprador).
 */
export async function prepareShipments(input: {
  customerIds: unknown;
  presetKey?: unknown;
  keys?: unknown;
  createdBy?: string | null;
}) {
  const ids = Array.isArray(input.customerIds)
    ? Array.from(new Set(input.customerIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))).slice(0, 200)
    : [];
  if (!ids.length) throw new BoardError("Elige a quién preparar.");
  const board = await loadShippingBoard();
  const presetKey = typeof input.presetKey === "string" ? input.presetKey : null;
  const onlyKeys = ids.length === 1 ? cleanKeys(input.keys) : [];
  const parcel = await buildParcel(presetKey);
  const created: number[] = [];

  for (const customerId of ids) {
    const buyer = board.todo.find((b) => b.customerId === customerId);
    if (!buyer) continue;
    const keys = onlyKeys.length ? buyer.sales.map((s) => s.key).filter((k) => onlyKeys.includes(k)) : buyer.sales.map((s) => s.key);
    if (!keys.length) continue;
    const open = board.shipments.find((s) => s.customerId === customerId && s.status === "prepared");
    if (open) {
      await prisma.shipment.update({
        where: { id: open.id },
        data: { saleKeys: Array.from(new Set([...open.sales.map((s) => s.key), ...keys])) },
      });
      created.push(open.id);
      continue;
    }
    const ps = buyer.palmstreet;
    const row = await prisma.shipment.create({
      data: {
        platform: PLATFORM,
        buyerKey: ps?.buyerKey ?? `c:${customerId}`,
        username: ps?.username ?? buyer.name,
        customerId,
        liveId: null,
        orderIds: [],
        saleKeys: keys,
        status: "prepared",
        address: storedOf(buyer.destination),
        parcel: parcel as unknown as Prisma.InputJsonValue,
        createdBy: input.createdBy ?? null,
      },
    });
    created.push(row.id);
  }
  return { ids: created };
}

async function activeShipment(id: unknown) {
  const shipmentId = Number(id);
  if (!Number.isInteger(shipmentId) || shipmentId <= 0) throw new BoardError("Envío inválido.");
  const row = await prisma.shipment.findUnique({ where: { id: shipmentId } });
  if (!row || row.platform !== PLATFORM) throw new BoardError("No encontré el envío.");
  return row;
}

/** Cambia la caja, las medidas, lo que va dentro o la dirección (escrita por el dueño) de un envío. */
export async function updateShipment(input: {
  id: unknown;
  presetKey?: unknown;
  parcel?: unknown;
  keys?: unknown;
  address?: unknown;
}): Promise<{ ok: true } | { ok: false; error: string; errors?: AddressFieldErrors }> {
  const row = await activeShipment(input.id);
  if (!ACTIVE.includes(row.status)) throw new BoardError("Ese envío ya tiene guía.");
  const data: Prisma.ShipmentUpdateInput = {};

  if (input.presetKey !== undefined || input.parcel !== undefined) {
    const current = row.parcel as unknown as Parcel;
    const override = (input.parcel && typeof input.parcel === "object" ? input.parcel : {}) as Partial<Parcel>;
    const presetKey = typeof input.presetKey === "string" ? input.presetKey : current.presetKey;
    const changedPreset = typeof input.presetKey === "string" && input.presetKey !== current.presetKey;
    // Otra caja = sus medidas; lo que lleva adentro y las observaciones se quedan.
    const kept: Partial<Parcel> = { declared: current.declared, innerPackets: current.innerPackets, remarks: current.remarks, insured: current.insured };
    const parcel = await buildParcel(presetKey, changedPreset ? { ...kept, ...override } : { ...current, ...override });
    data.parcel = parcel as unknown as Prisma.InputJsonValue;
  }
  if (input.keys !== undefined) {
    const keys = cleanKeys(input.keys);
    if (!keys.length) throw new BoardError("Un envío necesita al menos una venta (o quítalo).");
    data.saleKeys = keys;
  }
  if (input.address !== undefined) {
    const valid = validateAddress((input.address ?? {}) as Record<string, unknown>);
    if (!valid.ok) return { ok: false, error: "Revisa los campos marcados.", errors: valid.errors };
    data.address = { ...valid.address, source: "manual" } as Prisma.InputJsonValue;
    // Si tiene cuenta de Palmstreet, queda guardada para la próxima.
    if (!row.buyerKey.startsWith("c:")) {
      await upsertAddress(
        { username: row.username, userId: row.buyerKey.startsWith("name:") ? null : row.buyerKey },
        valid.address,
        "owner"
      );
      data.address = { ...valid.address, source: "saved" } as Prisma.InputJsonValue;
    }
  }
  await prisma.shipment.update({ where: { id: row.id }, data });
  return { ok: true };
}

/** Lo regresa a «Por preparar» (no toca J&T: si ya se hizo la guía allá, cancélala allá). */
export async function removeShipment(id: unknown) {
  const row = await activeShipment(id);
  if (!ACTIVE.includes(row.status)) throw new BoardError("Ese envío ya tiene guía: usa «Quitar guía».");
  await prisma.shipment.update({ where: { id: row.id }, data: { status: "cancelled" } });
}

// ─── Mandar a J&T ──────────────────────────────────────────────────────────

const summaryOf = (sales: BoardSale[]) =>
  sales.map((sale) => `${sale.quantity > 1 ? `${sale.quantity}× ` : ""}${sale.title}`).join(" · ").slice(0, 300);

/**
 * Correo para la guía: el de su dirección; si no trae, el de su cuenta web (login) u otra
 * dirección del mismo cliente. J&T solo acepta 30 letras: uno más largo se avisa y no se pone.
 */
export async function guideEmails(shipments: BoardShipment[]) {
  const customerIds = Array.from(new Set(shipments.map((s) => s.customerId).filter((id): id is number => id != null)));
  const byCustomer = new Map<number, string>();
  if (!customerIds.length) return byCustomer;
  const identities = await prisma.customerIdentity.findMany({
    where: { customerId: { in: customerIds } },
    select: { customerId: true, key: true },
  });
  const userIds = identities.filter((i) => i.key.startsWith("u:")).map((i) => Number(i.key.slice(2))).filter(Number.isInteger);
  const psKeys = identities.filter((i) => i.key.startsWith("ps:")).map((i) => i.key.slice(3));
  const [users, addresses] = await Promise.all([
    userIds.length ? prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, email: true } }) : [],
    psKeys.length
      ? prisma.shippingAddress.findMany({ where: { platform: PLATFORM, buyerKey: { in: psKeys }, email: { not: null } }, select: { buyerKey: true, email: true } })
      : [],
  ]);
  const userEmail = new Map(users.map((u) => [`u:${u.id}`, u.email]));
  const addrEmail = new Map(addresses.map((a) => [`ps:${a.buyerKey}`, a.email as string]));
  for (const identity of identities) {
    if (byCustomer.has(identity.customerId)) continue;
    const email = addrEmail.get(identity.key) ?? userEmail.get(identity.key);
    if (email) byCustomer.set(identity.customerId, email);
  }
  return byCustomer;
}

function withEmail(address: AddressInput, fallback: string | undefined, notes: string[]): AddressInput {
  const email = (address.email || fallback || "").trim().toLowerCase();
  if (email.length > LIMITS.emailForGuide) notes.push(`Correo: ${email} es muy largo para J&T (máx. ${LIMITS.emailForGuide}); escríbelo tú si cabe o déjalo vacío.`);
  return { ...address, email: email || null };
}

/** El paquete como se mandó: guarda lo que se puso en «Contenido» para que Aduanas diga lo mismo que la guía. */
const sentParcel = (parcel: Parcel) => ({ ...parcel, sentContent: guideContent(parcel).text }) as unknown as Prisma.InputJsonValue;

function payloadFor(shipment: BoardShipment, address: AddressInput, notes: string[]): JtGuidePayload {
  const parcel = { ...shipment.parcel };
  const username = shipment.palmstreet?.username ?? shipment.name;
  // Observaciones: solo qué lleva y su valor (lo pone el dueño; aduana).
  // El número OHARA-… va en «Número de pedido del cliente».
  const declared = parcel.declared ?? [];
  const remarks = guideRemarks({ declared });
  if (remarks.truncated) notes.push("Observaciones: no cupo todo el contenido (J&T: 256 letras); revísalo.");
  parcel.remarks = remarks.text;
  return jtPayload({
    shipmentId: shipment.id,
    username,
    summary: summaryOf(shipment.sales),
    address,
    parcel,
    orderRef: shipment.jtOrderId,
    notes,
  });
}

async function shipmentsByIds(ids: number[]) {
  const board = await loadShippingBoard();
  return ids.map((id) => board.shipments.find((s) => s.id === id && ACTIVE.includes(s.status)) ?? null);
}

/** Uno por uno: arma lo que la extensión escribe en «Pedido individual» y lo deja «En J&T». */
export async function fillShipment(id: unknown, seen?: unknown) {
  const row = await activeShipment(id);
  const [shipment] = await shipmentsByIds([row.id]);
  if (!shipment) throw new BoardError("Ese envío ya no está pendiente.");
  const { destination } = shipment;
  sameAsSeen(destination, seen);
  const block = guideBlock(destination);
  if (block || !destination.address) throw new BoardError(block ?? "Falta su dirección.");
  const notes: string[] = [];
  if (destination.source === "palmstreet") notes.push("Dirección de su pedido en Palmstreet (no la ha confirmado).");
  if (destination.missing.includes("phone")) notes.push("Teléfono: escríbelo tú (no lo tenemos).");
  const emails = await guideEmails([shipment]);
  const address = withEmail(destination.address, shipment.customerId != null ? emails.get(shipment.customerId) : undefined, notes);
  const payload = payloadFor(shipment, address, notes);
  await prisma.shipment.update({
    where: { id: shipment.id },
    data: { status: "opened", address: storedOf(destination), parcel: sentParcel(shipment.parcel) },
  });
  return payload;
}

/**
 * Lote: el Excel de «Pedido múltiple» de J&T con los envíos completos (con teléfono y colonia;
 * J&T rechaza los demás). Los incluidos pasan a «En J&T».
 */
export async function batchShipments(rawIds: unknown) {
  const ids = Array.isArray(rawIds)
    ? Array.from(new Set(rawIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))).slice(0, 300)
    : [];
  if (!ids.length) throw new BoardError("Elige qué envíos van en el Excel.");
  const found = await shipmentsByIds(ids);
  const payloads: JtGuidePayload[] = [];
  const included: BoardShipment[] = [];
  const skipped: { id: number; name: string; reason: string }[] = [];
  const emails = await guideEmails(found.filter((s): s is BoardShipment => Boolean(s)));
  found.forEach((shipment, i) => {
    if (!shipment) return skipped.push({ id: ids[i], name: `#${ids[i]}`, reason: "ya no está pendiente" });
    const { destination } = shipment;
    if (guideStateOf(destination) === "review") return skipped.push({ id: shipment.id, name: shipment.name, reason: guideBlock(destination) ?? "revisa su dirección" });
    if (!destination.address || destination.missing.length) {
      return skipped.push({ id: shipment.id, name: shipment.name, reason: `falta ${missingText(destination.missing, destination.address)}` });
    }
    const address = withEmail(destination.address, shipment.customerId != null ? emails.get(shipment.customerId) : undefined, []);
    payloads.push(payloadFor(shipment, address, []));
    included.push(shipment);
  });
  if (!payloads.length) return { file: null, filename: null, count: 0, ids: [] as number[], skipped };
  const file = jtBatchWorkbook(payloads);
  await prisma.$transaction(
    included.map((shipment) =>
      prisma.shipment.update({ where: { id: shipment.id }, data: { status: "opened", address: storedOf(shipment.destination), parcel: sentParcel(shipment.parcel) } })
    )
  );
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
  return {
    file: file.toString("base64"),
    filename: `ohara-jt-${stamp}-${payloads.length}.xls`,
    count: payloads.length,
    ids: included.map((s) => s.id),
    skipped,
  };
}

// ─── Guía ──────────────────────────────────────────────────────────────────

async function markCreated(row: { id: number; saleKeys: string[] }, tracking: string, extra?: Prisma.ShipmentUpdateInput) {
  await prisma.shipment.update({ where: { id: row.id }, data: { status: "created", trackingNumber: tracking, ...(extra ?? {}) } });
  if (row.saleKeys.length) await setShipped(row.saleKeys, true, tracking);
}

/** Por si J&T no se pudo leer: el número de guía a mano. */
export async function setShipmentTracking(id: unknown, raw: unknown) {
  const row = await activeShipment(id);
  const tracking = String(raw ?? "").replace(/\s+/g, "").slice(0, 60);
  if (!tracking) throw new BoardError("Escribe el número de guía.");
  await markCreated(row, tracking);
}

/**
 * Regresa a «Preparadas»: desde «En J&T» (no se hizo el pedido) o desde «Enviadas»
 * (deshace la guía en Ohara; en J&T se cancela allá).
 */
export async function reopenShipment(id: unknown) {
  const row = await activeShipment(id);
  if (row.status === "opened") {
    await prisma.shipment.update({ where: { id: row.id }, data: { status: "prepared", trackingNumber: null } });
    return;
  }
  if (row.status !== "created") throw new BoardError("Ese envío no tiene guía.");
  await prisma.shipment.update({ where: { id: row.id }, data: { status: "prepared", trackingNumber: null, carrierStatus: null } });
  if (row.saleKeys.length) await setShipped(row.saleKeys, false);
}

/** Limpieza: ventas que ya se mandaron por fuera (antes de Ohara) → enviadas sin guía. */
export async function shipWithoutGuide(rawKeys: unknown) {
  const keys = cleanKeys(rawKeys);
  if (!keys.length) throw new BoardError("Elige qué ventas ya se enviaron.");
  return setShipped(keys, true);
}

// ─── Lo que dice J&T (extensión 0.9.0 → ingest { jtOrders }) ──────────────

export type JtOrderRecord = {
  customerOrderId: string;
  waybillNo: string | null;
  inputTime?: string | null;
  printTime?: string | null;
  pickTime?: string | null;
  cancelTime?: string | null;
  totalFreight?: number | string | null;
};

/** Las horas de J&T vienen sin zona; la página las pide con `timezone: GMT-8`. */
const jtTime = (value: unknown) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(value)) return null;
  const date = new Date(`${value.trim().replace(" ", "T")}-08:00`);
  return Number.isNaN(date.getTime()) ? null : date;
};

const carrierStatusOf = (rec: JtOrderRecord): CarrierStatus =>
  rec.cancelTime ? "cancelled" : rec.pickTime ? "picked" : rec.printTime ? "printed" : "wait_print";

/**
 * Cada guía de J&T con «Número de pedido del cliente» = OHARA-<id>: trae su número de guía
 * (→ ventas enviadas) y su estado. Cancelada en J&T → el envío regresa a «Preparadas».
 * Solo llegan números de pedido, guías, horas y costo: nada de direcciones.
 */
export async function applyJtOrders(raw: unknown) {
  const records = (Array.isArray(raw) ? raw : []).slice(0, 2000) as JtOrderRecord[];
  const byId = new Map<number, JtOrderRecord>();
  for (const rec of records) {
    const match = typeof rec?.customerOrderId === "string" ? /^OHARA-(\d+)$/i.exec(rec.customerOrderId.trim()) : null;
    if (!match) continue;
    const id = Number(match[1]);
    const prev = byId.get(id);
    // Si J&T tiene dos (una cancelada y la buena), manda la que no está cancelada.
    if (!prev || (prev.cancelTime && !rec.cancelTime)) byId.set(id, rec);
  }
  if (!byId.size) return { matched: 0, shipped: 0, cancelled: 0 };
  const rows = await prisma.shipment.findMany({ where: { id: { in: Array.from(byId.keys()) }, platform: PLATFORM } });
  let shipped = 0;
  let cancelled = 0;
  for (const row of rows) {
    const rec = byId.get(row.id)!;
    const status = carrierStatusOf(rec);
    const waybill = typeof rec.waybillNo === "string" ? rec.waybillNo.replace(/\s+/g, "").slice(0, 60) : "";
    const freight = Number(rec.totalFreight);
    const carrier: Prisma.ShipmentUpdateInput = {
      carrierStatus: status,
      carrierSyncedAt: new Date(),
      printedAt: jtTime(rec.printTime),
      pickedAt: jtTime(rec.pickTime),
      freightMxn: Number.isFinite(freight) && freight > 0 ? freight : null,
    };
    if (row.status === "cancelled") {
      // El dueño lo quitó en Ohara pero en J&T sigue: solo se apunta.
      await prisma.shipment.update({ where: { id: row.id }, data: carrier });
      continue;
    }
    if (status === "cancelled") {
      if (row.status === "created" && (!row.trackingNumber || row.trackingNumber === waybill)) {
        await prisma.shipment.update({ where: { id: row.id }, data: { ...carrier, status: "prepared", trackingNumber: null } });
        if (row.saleKeys.length) await setShipped(row.saleKeys, false);
        cancelled += 1;
      } else if (row.status === "opened") {
        await prisma.shipment.update({ where: { id: row.id }, data: { ...carrier, status: "prepared", trackingNumber: null } });
        cancelled += 1;
      }
      continue;
    }
    // Enviada = J&T ya la imprimió o la recogió (dueño 2026-12-17: «hasta que verdaderamente se envió»). Con guía pero
    // sin imprimir se queda en Preparadas con su número: el pedido existe, el paquete todavía no sale.
    const printed = status === "printed" || status === "picked";
    if (waybill && printed && (row.status !== "created" || row.trackingNumber !== waybill)) {
      await markCreated(row, waybill, carrier);
      shipped += 1;
    } else if (waybill && !printed && row.status !== "created") {
      await prisma.shipment.update({ where: { id: row.id }, data: { ...carrier, status: "opened", trackingNumber: waybill } });
    } else {
      await prisma.shipment.update({ where: { id: row.id }, data: carrier });
    }
  }
  return { matched: rows.length, shipped, cancelled };
}

export type { ParcelPreset };
