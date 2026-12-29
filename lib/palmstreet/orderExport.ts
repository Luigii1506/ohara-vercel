import * as XLSX from "xlsx";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { ensureCustomers } from "@/lib/customers";
import { viewerKeyOf } from "@/lib/live-assistant/chat";
import { normalizePhone } from "@/lib/shipping/address";
import { guessColonia, MX_STATES } from "@/lib/shipping/platformImport";
import { lookupPostalCode } from "@/lib/shipping/postal";

/**
 * El export de órdenes del Seller Hub de Palmstreet (Orders → Export: POST
 * /oms/order/bundle/exportOrders → link firmado a un .xlsx). Es lo único de Palmstreet que trae el
 * TELÉFONO del comprador, y el historial completo (la lista del live solo trae el live actual).
 *
 * Llega de dos formas:
 *  - la extensión (0.10.0) lo pide sola y manda SOLO el link firmado; el servidor baja el archivo
 *    (`importOrderExportFromUrl`);
 *  - a mano: `npm run palmstreet:import-orders -- --file=export.xlsx [--dry]`.
 *
 * Qué hace (se puede repetir: no duplica):
 *  1. Historial: una fila por artículo en PlatformOrderRecord (estado, fecha, precio de lista). NO crea
 *     LiveStreamOrder: lo viejo no debe salir en la fila del live, Mystery ni Pedidos.
 *  2. Teléfono: en la dirección de Palmstreet del comprador (PlatformShippingSnapshot.phone). La guía usa
 *     el guardado y, si no hay, este (lib/shipping/merge.ts). Nunca pisa un ShippingAddress.
 *  3. Comprador sin dirección de Palmstreet: la crea con la de su último pedido con envío.
 *  4. Cada comprador queda como cliente (lib/customers).
 * Los correos del export son de reenvío (@privaterelay.palmstreet.com): no se guardan.
 */

const PLATFORM = "palmstreet";
const TZ = "America/Los_Angeles"; // la columna dice «PDT»; en invierno es PST (UTC-8)
const MAX_FILE_BYTES = 25_000_000;
/** Solo links firmados del bucket de exports de Palmstreet (nada de URLs arbitrarias). */
export const ORDER_EXPORT_URL_RE = /^https:\/\/storage\.googleapis\.com\/export-signed-file\/seller_hub\/orders\/[A-Za-z0-9_-]{1,120}\.xlsx\?[^\s#]{1,4000}$/;

const REQUIRED = ["Palmstreet UserName", "Order number", "Order Date(PDT)", "Item Title"] as const;

export type ExportRow = {
  username: string;
  orderNumber: string;
  orderedAt: Date;
  shipmentMethod: string | null;
  recipientName: string | null;
  phone: string | null;
  street: string | null;
  line2: string | null;
  city: string | null;
  stateCode: string | null;
  country: string | null;
  postalCode: string | null;
  itemTitle: string;
  sku: string | null;
  quantity: number;
  priceCents: number;
  shippingFeeCents: number;
  status: string | null;
  sellerNote: string | null;
  buyerNote: string | null;
};

const str = (value: unknown, max: number) => {
  if (value === null || value === undefined) return null;
  const text = String(value).replace(/\s+/g, " ").trim();
  return text ? text.slice(0, max) : null;
};
const cents = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.round(n * 100)) : 0;
};

/** Desfase de Los Ángeles (ms, negativo) en ese instante. */
function tzOffset(ts: number) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(ts));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second")) - Math.floor(ts / 1000) * 1000;
}

/** "2026-12-09 23:08:59" (hora de Los Ángeles) → instante real. */
export function pacificToDate(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const m = String(value ?? "").trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0));
  let utc = wall - tzOffset(wall);
  utc = wall - tzOffset(utc); // cambio de horario: recalcular con el desfase de ese instante
  return new Date(utc);
}

/** El .xlsx del export → filas limpias (solo la primera hoja: «All Orders(N)»). */
export function parseOrderExport(data: ArrayBuffer | Uint8Array): ExportRow[] {
  const book = XLSX.read(data instanceof Uint8Array ? data : new Uint8Array(data), { type: "array", cellDates: false });
  const sheet = book.Sheets[book.SheetNames[0]];
  if (!sheet) throw new Error("El archivo no tiene hojas");
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null, raw: false });
  if (raw.length && REQUIRED.some((col) => !(col in raw[0]))) {
    throw new Error(`No parece el export de órdenes de Palmstreet (faltan columnas: ${REQUIRED.filter((c) => !(c in raw[0])).join(", ")})`);
  }
  const rows: ExportRow[] = [];
  for (const r of raw) {
    const username = str(r["Palmstreet UserName"], 80)?.replace(/^@+/, "");
    const orderNumber = str(r["Order number"], 40);
    const itemTitle = str(r["Item Title"], 200) ?? "";
    const orderedAt = pacificToDate(r["Order Date(PDT)"]);
    if (!username || !orderNumber || !orderedAt) continue;
    const phone = normalizePhone(r["Recipient Phone Number"]);
    const quantity = Math.max(1, Math.min(9999, Math.round(Number(r["Quantity"]) || 1)));
    rows.push({
      username,
      orderNumber,
      orderedAt,
      shipmentMethod: str(r["Shipment Method"], 20),
      recipientName: str(r["Recipient Name"], 60),
      phone: phone.length === 10 ? phone : null,
      street: str(r["Street Line 1"], 160),
      line2: str(r["Street Line 2"], 160),
      city: str(r["City"], 80),
      stateCode: str(r["State"], 8)?.toUpperCase() ?? null,
      country: str(r["Country"], 4)?.toUpperCase() ?? null,
      postalCode: str(r["Zip/Postal Code"], 10)?.replace(/\D/g, "").slice(0, 5) || null,
      itemTitle,
      sku: str(r["SKU"], 80),
      quantity,
      priceCents: cents(r["Item Price"]),
      shippingFeeCents: cents(r["Shipping Fee"]),
      status: str(r["Order Status"], 40),
      sellerNote: str(r["Seller Order Note"], 500),
      buyerNote: str(r["Buyer Order Note"], 500),
    });
  }
  return rows;
}

export type OrderExportReport = {
  rows: number;
  orders: number;
  from: string | null;
  to: string | null;
  created: number;
  updated: number;
  unchanged: number;
  buyers: number;
  newCustomers: number;
  /** Órdenes que también vimos en el live (LiveStreamOrder con el mismo número). */
  matchedLive: number;
  phones: { saved: number; changed: number; same: number };
  /** Teléfono guardado (ShippingAddress) distinto al de Palmstreet: se queda el guardado. */
  phoneConflicts: string[];
  snapshotsCreated: number;
};

const lower = (text: string) => text.trim().replace(/^@+/, "").toLowerCase();

/** Guarda lo del export. Con `dry` solo cuenta lo que haría. */
export async function importOrderExport(rows: ExportRow[], options: { dry?: boolean } = {}): Promise<OrderExportReport> {
  const dry = Boolean(options.dry);
  const orderNumbers = Array.from(new Set(rows.map((r) => r.orderNumber)));
  const usernames = Array.from(new Set(rows.map((r) => r.username)));
  const times = rows.map((r) => +r.orderedAt).sort((a, b) => a - b);

  // userId de Palmstreet de cada usuario (las órdenes del live y las direcciones lo traen).
  const [liveUsers, snapUsers, liveOrders] = await Promise.all([
    prisma.liveStreamOrder.findMany({
      where: { platform: PLATFORM, userId: { not: null }, username: { in: usernames, mode: "insensitive" } },
      select: { username: true, userId: true },
      distinct: ["username", "userId"],
      orderBy: { id: "desc" },
    }),
    prisma.platformShippingSnapshot.findMany({
      where: { platform: PLATFORM, username: { in: usernames, mode: "insensitive" } },
    }),
    prisma.liveStreamOrder.findMany({
      where: { platform: PLATFORM, orderNumber: { in: orderNumbers } },
      select: { id: true, orderNumber: true, userId: true, username: true },
    }),
  ]);
  const userIdOf = new Map<string, string>();
  for (const o of liveOrders) if (o.userId) userIdOf.set(lower(o.username), o.userId);
  for (const s of snapUsers) if (s.userId && !userIdOf.has(lower(s.username))) userIdOf.set(lower(s.username), s.userId);
  for (const o of liveUsers) if (o.userId && !userIdOf.has(lower(o.username))) userIdOf.set(lower(o.username), o.userId);
  const keyOf = (username: string) => viewerKeyOf({ userId: userIdOf.get(lower(username)) ?? null, username });
  const liveIdBy = new Map(liveOrders.map((o) => [o.orderNumber!, o.id]));

  // ── 1. Historial ──
  const existing: { id: number; orderNumber: string; itemTitle: string; status: string | null; buyerKey: string; liveOrderId: number | null; sellerNote: string | null; buyerNote: string | null; quantity: number; priceCents: number }[] = [];
  for (let i = 0; i < orderNumbers.length; i += 1000) {
    existing.push(
      ...(await prisma.platformOrderRecord.findMany({
        where: { platform: PLATFORM, orderNumber: { in: orderNumbers.slice(i, i + 1000) } },
        select: { id: true, orderNumber: true, itemTitle: true, status: true, buyerKey: true, liveOrderId: true, sellerNote: true, buyerNote: true, quantity: true, priceCents: true },
      }))
    );
  }
  const before = new Map(existing.map((e) => [`${e.orderNumber}\u0000${e.itemTitle}`, e]));
  const toCreate: Prisma.PlatformOrderRecordCreateManyInput[] = [];
  const toUpdate: { id: number; data: Record<string, unknown> }[] = [];
  let unchanged = 0;
  const seen = new Set<string>();
  for (const r of rows) {
    const key = `${r.orderNumber}\u0000${r.itemTitle}`;
    if (seen.has(key)) continue; // la misma fila dos veces en el archivo
    seen.add(key);
    const record = {
      platform: PLATFORM,
      orderNumber: r.orderNumber,
      itemTitle: r.itemTitle,
      username: r.username,
      buyerKey: keyOf(r.username),
      orderedAt: r.orderedAt,
      quantity: r.quantity,
      priceCents: r.priceCents,
      shippingFeeCents: r.shippingFeeCents,
      shipmentMethod: r.shipmentMethod,
      status: r.status,
      recipientName: r.recipientName,
      city: r.city,
      stateCode: r.stateCode,
      postalCode: r.postalCode,
      sku: r.sku,
      buyerNote: r.buyerNote,
      sellerNote: r.sellerNote,
      liveOrderId: liveIdBy.get(r.orderNumber) ?? null,
    };
    const prev = before.get(key);
    if (!prev) {
      toCreate.push(record);
      continue;
    }
    const data: Record<string, unknown> = {};
    for (const field of ["status", "buyerKey", "liveOrderId", "sellerNote", "buyerNote", "quantity", "priceCents"] as const) {
      if (prev[field] !== record[field]) data[field] = record[field];
    }
    if (Object.keys(data).length) toUpdate.push({ id: prev.id, data });
    else unchanged += 1;
  }
  if (!dry) {
    for (let i = 0; i < toCreate.length; i += 500) {
      await prisma.platformOrderRecord.createMany({ data: toCreate.slice(i, i + 500), skipDuplicates: true });
    }
    for (let i = 0; i < toUpdate.length; i += 50) {
      await prisma.$transaction(toUpdate.slice(i, i + 50).map((u) => prisma.platformOrderRecord.update({ where: { id: u.id }, data: u.data })));
    }
  }

  // ── 4. Clientes ──
  const identityKeys = usernames.map((u) => `ps:${keyOf(u)}`);
  const known = await prisma.customerIdentity.count({ where: { key: { in: identityKeys } } });
  if (!dry) await ensureCustomers(usernames.map((u) => ({ key: `ps:${keyOf(u)}`, label: u })));

  // ── 2 y 3. Teléfono y dirección (del pedido más reciente de cada comprador) ──
  const latest = new Map<string, ExportRow>();
  const latestShipping = new Map<string, ExportRow>();
  const pending = new Map<string, number>();
  for (const r of rows) {
    const k = lower(r.username);
    if (r.phone && (!latest.has(k) || +r.orderedAt > +latest.get(k)!.orderedAt)) latest.set(k, r);
    const ships = r.shipmentMethod?.toLowerCase() !== "pickup" && r.street && r.postalCode?.length === 5 && (!r.country || r.country === "MX");
    if (ships && (!latestShipping.has(k) || +r.orderedAt > +latestShipping.get(k)!.orderedAt)) latestShipping.set(k, r);
    if (r.status === "Ready to Ship") pending.set(k, (pending.get(k) ?? 0) + 1);
  }
  const snapsBy = new Map<string, typeof snapUsers>();
  for (const s of snapUsers) snapsBy.set(lower(s.username), [...(snapsBy.get(lower(s.username)) ?? []), s]);
  const savedAddresses = await prisma.shippingAddress.findMany({
    where: { platform: PLATFORM, username: { in: usernames, mode: "insensitive" } },
    select: { username: true, phone: true },
  });
  const savedPhone = new Map(savedAddresses.filter((a) => a.phone).map((a) => [lower(a.username), a.phone]));

  const phones = { saved: 0, changed: 0, same: 0 };
  const phoneConflicts: string[] = [];
  let snapshotsCreated = 0;
  let lookups = 0;
  for (const username of usernames) {
    const k = lower(username);
    const phone = latest.get(k)?.phone ?? null;
    const stored = savedPhone.get(k);
    if (phone && stored && stored !== phone) phoneConflicts.push(`${username}: guardado …${stored.slice(-6)} · Palmstreet …${phone.slice(-6)}`);
    const snaps = snapsBy.get(k) ?? [];
    if (snaps.length) {
      for (const snap of snaps) {
        if (!phone || snap.phone === phone) {
          if (phone) phones.same += 1;
          continue;
        }
        if (snap.phone) phones.changed += 1;
        else phones.saved += 1;
        if (!dry) await prisma.platformShippingSnapshot.update({ where: { id: snap.id }, data: { phone } });
      }
      continue;
    }
    const ship = latestShipping.get(k);
    if (!ship) continue;
    snapshotsCreated += 1;
    if (phone) phones.saved += 1;
    if (dry) continue;
    let coloniaGuess: string | null = null;
    if (lookups < 60) {
      lookups += 1;
      const info = await lookupPostalCode(ship.postalCode!).catch(() => null);
      if (info) coloniaGuess = guessColonia(info.colonias, ship.line2, ship.street, ship.city) ?? "";
    }
    const buyerKey = keyOf(username);
    const data = {
      userId: userIdOf.get(k) ?? null,
      username,
      recipientName: ship.recipientName ?? "",
      street: ship.street!,
      line2: ship.line2,
      city: ship.city ?? "",
      stateCode: ship.stateCode,
      state: (ship.stateCode && MX_STATES[ship.stateCode]) || ship.stateCode || "",
      postalCode: ship.postalCode!,
      coloniaGuess,
      phone,
      pendingOrders: pending.get(k) ?? 0,
      // La fecha del pedido, no «ahora»: no debe parecer una lectura reciente de «Ready to ship».
      seenAt: ship.orderedAt,
    };
    await prisma.platformShippingSnapshot.upsert({
      where: { platform_buyerKey: { platform: PLATFORM, buyerKey } },
      create: { platform: PLATFORM, buyerKey, ...data },
      update: { phone },
    });
  }

  return {
    rows: rows.length,
    orders: orderNumbers.length,
    from: times.length ? new Date(times[0]).toISOString() : null,
    to: times.length ? new Date(times[times.length - 1]).toISOString() : null,
    created: toCreate.length,
    updated: toUpdate.length,
    unchanged,
    buyers: usernames.length,
    newCustomers: Math.max(0, new Set(identityKeys).size - known),
    matchedLive: orderNumbers.filter((n) => liveIdBy.has(n)).length,
    phones,
    phoneConflicts,
    snapshotsCreated,
  };
}

/** Lo que manda la extensión: el link firmado del export. El servidor lo baja y lo guarda. */
export async function importOrderExportFromUrl(url: unknown): Promise<OrderExportReport> {
  if (typeof url !== "string" || !ORDER_EXPORT_URL_RE.test(url)) throw new OrderExportError("Link de export inválido", 400);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  let buffer: ArrayBuffer;
  try {
    const res = await fetch(url, { signal: controller.signal, redirect: "error", cache: "no-store" });
    if (!res.ok) throw new OrderExportError(`Palmstreet respondió ${res.status} al bajar el export (¿link vencido?)`, 422);
    const length = Number(res.headers.get("content-length") ?? 0);
    if (length > MAX_FILE_BYTES) throw new OrderExportError("El export es demasiado grande", 413);
    buffer = await res.arrayBuffer();
    if (buffer.byteLength > MAX_FILE_BYTES) throw new OrderExportError("El export es demasiado grande", 413);
  } finally {
    clearTimeout(timer);
  }
  return importOrderExport(parseOrderExport(buffer));
}

export class OrderExportError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/** Compras del historial de Palmstreet que cuentan: todas menos las canceladas. */
export const NOT_CANCELED = { OR: [{ status: null }, { status: { not: "Canceled" } }] };

/** Cuentas (`buyerKey`) con al menos una compra en el historial de Palmstreet que no se canceló. */
export async function platformBuyerKeys(): Promise<Set<string>> {
  const rows = await prisma.platformOrderRecord.findMany({
    where: { platform: PLATFORM, ...NOT_CANCELED },
    select: { buyerKey: true },
    distinct: ["buyerKey"],
  });
  return new Set(rows.map((row) => row.buyerKey));
}

/** Historial de Palmstreet de un cliente (sus cuentas de Palmstreet). */
export async function platformHistoryOf(ps: { viewerKeys: string[]; names: string[] }, take = 300) {
  if (!ps.viewerKeys.length && !ps.names.length) return null;
  const where = {
    platform: PLATFORM,
    OR: [
      ...(ps.viewerKeys.length ? [{ buyerKey: { in: ps.viewerKeys } }] : []),
      ...(ps.names.length ? [{ username: { in: ps.names, mode: "insensitive" as const } }] : []),
    ],
  };
  const [rows, totals] = await Promise.all([
    prisma.platformOrderRecord.findMany({
      where,
      orderBy: { orderedAt: "desc" },
      take,
      select: { orderNumber: true, orderedAt: true, itemTitle: true, quantity: true, priceCents: true, status: true, shipmentMethod: true, liveOrderId: true },
    }),
    prisma.platformOrderRecord.findMany({ where, select: { orderNumber: true, quantity: true, priceCents: true, status: true, orderedAt: true } }),
  ]);
  if (!totals.length) return null;
  const live = totals.filter((t) => t.status !== "Canceled");
  return {
    orders: new Set(totals.map((t) => t.orderNumber)).size,
    /** Precio de lista (sin descuentos), sin canceladas. */
    listMxn: Math.round(live.reduce((sum, t) => sum + t.priceCents * t.quantity, 0) / 100),
    firstAt: new Date(Math.min(...totals.map((t) => +t.orderedAt))).toISOString(),
    lastAt: new Date(Math.max(...totals.map((t) => +t.orderedAt))).toISOString(),
    rows: rows.map((r) => ({
      orderNumber: r.orderNumber,
      orderedAt: r.orderedAt.toISOString(),
      itemTitle: r.itemTitle,
      quantity: r.quantity,
      priceMxn: r.priceCents / 100,
      status: r.status,
      pickup: r.shipmentMethod?.toLowerCase() === "pickup",
      seenLive: r.liveOrderId !== null,
    })),
  };
}
