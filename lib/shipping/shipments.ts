import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { siblingKeys } from "@/lib/customers";
import { isPlatformVoided } from "@/lib/live-stream/types";
import {
  cleanContentProducts,
  cleanDeclared,
  DEFAULT_CONTENT_PRODUCTS,
  DEFAULT_GUIDE,
  DEFAULT_PRESETS,
  defaultPreset,
  jtPayload,
  type AddressInput,
  type ContentProduct,
  type GuideDefaults,
  type Parcel,
  type ParcelPreset,
} from "./address";
import { buyerKeyOf, pendingDrafts, pickAddress, PLATFORM } from "./links";
import { chosenAddress, palmstreetAddress, palmstreetFirst } from "./merge";
import { needsReview } from "./review";
import { placeDiff } from "./samePlace";

/**
 * Guías: junta las compras de un comprador en un live, con su dirección y el
 * paquete, y arma lo que la extensión escribe en J&T. La guía la confirma el
 * dueño en J&T ("Realizar pedido"); aquí solo se guarda el número que le dio.
 */

// ─── Ajustes ───────────────────────────────────────────────────────────────

export type ShippingSettingsValue = { defaults: GuideDefaults; presets: ParcelPreset[]; products: ContentProduct[] };

/** «Mis productos» viven en la columna JSON `defaults` bajo esta llave (sin cambiar el esquema). */
const PRODUCTS_KEY = "contentProducts";

export async function getShippingSettings(): Promise<ShippingSettingsValue> {
  const row = await prisma.shippingSettings.findUnique({ where: { id: 1 } });
  const { [PRODUCTS_KEY]: storedProducts, ...stored } = (row?.defaults ?? {}) as Partial<GuideDefaults> & { [PRODUCTS_KEY]?: unknown };
  const defaults = { ...DEFAULT_GUIDE, ...stored };
  const presets = Array.isArray(row?.presets) && row.presets.length ? (row.presets as ParcelPreset[]) : DEFAULT_PRESETS;
  const products = Array.isArray(storedProducts) ? cleanContentProducts(storedProducts) : DEFAULT_CONTENT_PRODUCTS;
  return { defaults, presets, products };
}

const clampNum = (value: unknown, min: number, max: number, fallback: number) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : fallback;
};

/** Limpia los paquetes guardados: claves únicas, medidas en rango y UN solo principal. */
export function cleanPresets(raw: unknown[]): ParcelPreset[] {
  const used = new Set<string>();
  const list = (raw as Partial<ParcelPreset>[])
    .filter((p) => p && typeof p === "object")
    .slice(0, 20)
    .map((p, i) => {
      let key = String(p.key || "").replace(/[^a-z0-9-]/gi, "").toLowerCase().slice(0, 30) || `paquete-${i + 1}`;
      while (used.has(key)) key = `${key}-${i + 1}`.slice(0, 30);
      used.add(key);
      const content = String(p.content ?? "").replace(/\s+/g, " ").trim().slice(0, 20);
      return {
        key,
        label: String(p.label || `Paquete ${i + 1}`).replace(/\s+/g, " ").trim().slice(0, 40),
        weightKg: Math.round(clampNum(p.weightKg, 0.1, 30, 1) * 100) / 100,
        lengthCm: Math.round(clampNum(p.lengthCm, 1, 200, 20)),
        widthCm: Math.round(clampNum(p.widthCm, 1, 200, 15)),
        heightCm: Math.round(clampNum(p.heightCm, 1, 200, 5)),
        packaging: String(p.packaging || "Caja de cartón").slice(0, 30),
        ...(content ? { content } : {}),
        isDefault: Boolean(p.isDefault),
      };
    });
  if (!list.length) return DEFAULT_PRESETS;
  const firstDefault = list.findIndex((p) => p.isDefault);
  return list.map((p, i) => ({ ...p, isDefault: i === (firstDefault >= 0 ? firstDefault : 0) }));
}

export async function saveShippingSettings(input: { defaults?: Partial<GuideDefaults>; presets?: unknown; products?: unknown }) {
  const current = await getShippingSettings();
  const d = { ...current.defaults, ...(input.defaults ?? {}) };
  const defaults: GuideDefaults = {
    itemType: String(d.itemType || DEFAULT_GUIDE.itemType).slice(0, 40),
    content: String(d.content || DEFAULT_GUIDE.content).slice(0, 20),
    payment: d.payment === "PP_CASH" ? "PP_CASH" : "PP_PM",
    service: String(d.service || "EZ").slice(0, 10),
    insured: d.insured === "Sí" ? "Sí" : "No",
    remarks: String(d.remarks ?? "").slice(0, 256),
  };
  const presets = Array.isArray(input.presets) ? cleanPresets(input.presets) : current.presets;
  const products = Array.isArray(input.products) ? cleanContentProducts(input.products) : current.products;
  const stored = { ...defaults, [PRODUCTS_KEY]: products } as Prisma.InputJsonValue;
  await prisma.shippingSettings.upsert({
    where: { id: 1 },
    create: { id: 1, defaults: stored, presets: presets as Prisma.InputJsonValue },
    update: { defaults: stored, presets: presets as Prisma.InputJsonValue },
  });
  return { defaults, presets, products };
}

// ─── Compradores del live ──────────────────────────────────────────────────

type OrderRow = Awaited<ReturnType<typeof liveOrders>>[number];

async function liveOrders(liveId: string) {
  const rows = await prisma.liveStreamOrder.findMany({
    where: { platform: PLATFORM, liveId, status: { not: "REJECTED" } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      username: true,
      userId: true,
      avatarUrl: true,
      productName: true,
      quantity: true,
      priceCents: true,
      currency: true,
      status: true,
      orderNumber: true,
      platformStatus: true,
      paymentStatus: true,
      createdAt: true,
    },
  });
  return rows.filter((row) => !isPlatformVoided(row));
}

export const summaryOf = (orders: Pick<OrderRow, "quantity" | "productName">[]) =>
  orders.map((o) => `${o.quantity > 1 ? `${o.quantity}× ` : ""}${o.productName}`).join(" · ");

/** Direcciones de estos compradores (por llave, o por nombre si la llave cambió). */
export async function addressesFor(
  buyers: { buyerKey: string; username: string }[],
  options?: { skipSiblings?: boolean }
) {
  type Row = Awaited<ReturnType<typeof prisma.shippingAddress.findMany>>[number];
  if (!buyers.length) return new Map<string, Row>();
  // Otras cuentas de Palmstreet de la misma persona (lib/customers): su dirección también vale.
  const siblings = options?.skipSiblings
    ? new Map<string, string[]>()
    : await siblingKeys(buyers.map((b) => `ps:${b.buyerKey}`)).catch(() => new Map<string, string[]>());
  const otherKeys = (buyerKey: string) =>
    (siblings.get(`ps:${buyerKey}`) ?? []).filter((key) => key.startsWith("ps:")).map((key) => key.slice(3));
  const rows = await prisma.shippingAddress.findMany({
    where: {
      platform: PLATFORM,
      OR: [
        { buyerKey: { in: Array.from(new Set(buyers.flatMap((b) => [b.buyerKey, ...otherKeys(b.buyerKey)]))) } },
        { username: { in: buyers.map((b) => b.username), mode: "insensitive" } },
      ],
    },
  });
  const byKey = new Map<string, Row>();
  const byName = new Map<string, Row>();
  for (const r of rows) {
    if (!byKey.has(r.buyerKey)) byKey.set(r.buyerKey, r);
    const lower = r.username.toLowerCase();
    if (!byName.has(lower)) byName.set(lower, r);
  }
  const map = new Map<string, Row>();
  for (const buyer of buyers) {
    let row = byKey.get(buyer.buyerKey) ?? byName.get(buyer.username.toLowerCase());
    if (!row && !options?.skipSiblings) {
      for (const key of otherKeys(buyer.buyerKey)) {
        const hit = byKey.get(key);
        if (hit) {
          row = hit;
          break;
        }
      }
    }
    if (row) map.set(buyer.buyerKey, row);
  }
  return map;
}

export async function shippingOverview(liveId: string | null, options?: { addressesOnly?: boolean }) {
  if (options?.addressesOnly) {
    const [settings, drafts] = await Promise.all([getShippingSettings(), pendingDrafts()]);
    return { liveId: null, settings, drafts, buyers: [] };
  }
  const [orders, settings, drafts] = await Promise.all([
    liveId ? liveOrders(liveId) : Promise.resolve([] as OrderRow[]),
    getShippingSettings(),
    pendingDrafts(),
  ]);
  const groups = new Map<string, OrderRow[]>();
  for (const order of orders) {
    const key = buyerKeyOf({ userId: order.userId, username: order.username });
    const list = groups.get(key);
    if (list) list.push(order);
    else groups.set(key, [order]);
  }
  const buyers = Array.from(groups.entries()).map(([buyerKey, rows]) => ({ buyerKey, username: rows[0].username }));
  const [addresses, shipments, snaps] = await Promise.all([
    addressesFor(buyers),
    liveId && buyers.length
      ? prisma.shipment.findMany({
          where: { platform: PLATFORM, liveId, buyerKey: { in: buyers.map((b) => b.buyerKey) }, status: { not: "cancelled" } },
          orderBy: { id: "desc" },
        })
      : Promise.resolve([]),
    buyers.length ? prisma.platformShippingSnapshot.findMany({ where: { platform: PLATFORM, buyerKey: { in: buyers.map((b) => b.buyerKey) } } }) : Promise.resolve([]),
  ]);
  const snapByKey = new Map(snaps.map((s) => [s.buyerKey, palmstreetAddress(s)]));
  const shipmentByKey = new Map<string, (typeof shipments)[number]>();
  for (const s of shipments) {
    if (!shipmentByKey.has(s.buyerKey)) shipmentByKey.set(s.buyerKey, s);
  }

  return {
    liveId,
    settings,
    drafts,
    buyers: Array.from(groups.entries()).map(([buyerKey, rows]) => {
      const address = addresses.get(buyerKey) ?? null;
      const shipment = shipmentByKey.get(buyerKey) ?? null;
      return {
        buyerKey,
        username: rows[0].username,
        userId: rows.find((r) => r.userId)?.userId ?? null,
        avatarUrl: rows.find((r) => r.avatarUrl)?.avatarUrl ?? null,
        orders: rows.map((r) => ({
          id: r.id,
          productName: r.productName,
          quantity: r.quantity,
          priceCents: r.priceCents,
          currency: r.currency,
          status: r.status,
          orderNumber: r.orderNumber,
        })),
        totalCents: rows.reduce((sum, r) => sum + (r.priceCents ?? 0), 0),
        currency: rows.find((r) => r.currency)?.currency ?? null,
        summary: summaryOf(rows),
        address: address
          ? {
              ...pickAddress(address),
              verifiedBy: address.verifiedBy,
              updatedAt: address.updatedAt,
              lastUsedAt: address.lastUsedAt,
              pendingReview: needsReview(address, pickAddress(address) as AddressInput, snapByKey.get(buyerKey) ?? null),
            }
          : null,
        shipment: shipment
          ? {
              id: shipment.id,
              status: shipment.status,
              trackingNumber: shipment.trackingNumber,
              orderIds: shipment.orderIds,
              parcel: shipment.parcel as Parcel,
              createdAt: shipment.createdAt,
              updatedAt: shipment.updatedAt,
            }
          : null,
      };
    }),
  };
}

// ─── Preparar la guía ──────────────────────────────────────────────────────

/** El paquete: tamaño elegido (o el primero) + lo que se cambió a mano + valores por defecto de J&T. */
export async function buildParcel(presetKey?: string | null, override?: Partial<Parcel>): Promise<Parcel> {
  const settings = await getShippingSettings();
  const preset = settings.presets.find((p) => p.key === presetKey) ?? defaultPreset(settings.presets);
  const o = override ?? {};
  // Guía nueva: ya trae el producto fijo (el primero de «Mis productos»: 1 sobre con su valor).
  const fixed = settings.products[0];
  return {
    ...settings.defaults,
    ...(fixed && fixed.unitMxn > 0 ? { declared: [{ name: fixed.name, qty: 1, unitMxn: fixed.unitMxn }] } : {}),
    ...(preset.content ? { content: preset.content } : {}),
    presetKey: preset.key,
    weightKg: clampNum(o.weightKg ?? preset.weightKg, 0.1, 30, preset.weightKg),
    lengthCm: o.lengthCm === undefined ? preset.lengthCm : o.lengthCm,
    widthCm: o.widthCm === undefined ? preset.widthCm : o.widthCm,
    heightCm: o.heightCm === undefined ? preset.heightCm : o.heightCm,
    pieces: clampNum(o.pieces ?? 1, 1, 999, 1),
    ...(o.itemType ? { itemType: String(o.itemType) } : {}),
    ...(o.content ? { content: String(o.content).slice(0, 20) } : {}),
    ...(o.insured ? { insured: o.insured === "Sí" ? "Sí" : "No" } : {}),
    ...(o.remarks !== undefined ? { remarks: String(o.remarks).slice(0, 256) } : {}),
    ...(o.declared !== undefined ? { declared: cleanDeclared(o.declared) } : {}),
    ...(o.innerPackets !== undefined && o.innerPackets !== null
      ? { innerPackets: Math.round(clampNum(o.innerPackets, 0, 999, 0)) || null }
      : {}),
  };
}

export async function prepareGuide(input: {
  buyerKey: string;
  liveId: string;
  presetKey?: string | null;
  parcel?: Partial<Parcel>;
  createdBy?: string | null;
}) {
  const orders = (await liveOrders(input.liveId)).filter(
    (o) => buyerKeyOf({ userId: o.userId, username: o.username }) === input.buyerKey
  );
  if (!orders.length) return { ok: false as const, error: "Este comprador no tiene compras en el live." };
  const username = orders[0].username;
  const address = (await addressesFor([{ buyerKey: input.buyerKey, username }])).get(input.buyerKey);
  if (!address) return { ok: false as const, error: "Falta su dirección." };
  const psRow = await prisma.platformShippingSnapshot.findFirst({ where: { platform: PLATFORM, buyerKey: input.buyerKey }, orderBy: { seenAt: "desc" } });
  if (needsReview(address, pickAddress(address) as AddressInput, psRow ? palmstreetAddress(psRow) : null)) {
    return { ok: false as const, error: "Cambió su dirección por el link: revísala en «Por confirmar» antes de la guía." };
  }

  const parcel = await buildParcel(input.presetKey, input.parcel);
  const snapshot = chosenAddress(pickAddress(address) as AddressInput) ?? (pickAddress(address) as AddressInput);
  // Este flujo usa la guardada: si la que saldría en Generar guía va a otro lugar, no se manda desde aquí.
  if (psRow && placeDiff(palmstreetFirst(palmstreetAddress(psRow), pickAddress(address) as AddressInput), snapshot).length) {
    return { ok: false as const, error: "Su dirección de Palmstreet va a otro lugar: elige la buena en Studio → Generar guía y haz ahí su guía." };
  }
  const orderIds = orders.map((r) => r.id);

  const existing = await prisma.shipment.findFirst({
    where: { platform: PLATFORM, liveId: input.liveId, buyerKey: input.buyerKey, status: "opened" },
    orderBy: { id: "desc" },
  });
  const data = {
    username,
    orderIds,
    address: snapshot as Prisma.InputJsonValue,
    parcel: parcel as unknown as Prisma.InputJsonValue,
    createdBy: input.createdBy ?? null,
  };
  const shipment = existing
    ? await prisma.shipment.update({ where: { id: existing.id }, data })
    : await prisma.shipment.create({ data: { platform: PLATFORM, buyerKey: input.buyerKey, liveId: input.liveId, ...data } });
  await prisma.shippingAddress.update({ where: { id: address.id }, data: { lastUsedAt: new Date() } });

  const numbers = orders.map((r) => r.orderNumber).filter(Boolean) as string[];
  const orderRef = numbers.length ? numbers.join(",") : `OHARA-${shipment.id}`;
  return {
    ok: true as const,
    shipmentId: shipment.id,
    payload: jtPayload({ shipmentId: shipment.id, username, summary: summaryOf(orders), address: snapshot, parcel, orderRef }),
  };
}

export async function setTracking(shipmentId: number, trackingNumber: string | null) {
  const clean = String(trackingNumber ?? "").replace(/\s+/g, "").slice(0, 60);
  return prisma.shipment.update({
    where: { id: shipmentId },
    data: { trackingNumber: clean || null, status: clean ? "created" : "opened" },
  });
}

export async function cancelShipment(shipmentId: number) {
  return prisma.shipment.update({ where: { id: shipmentId }, data: { status: "cancelled" } });
}
