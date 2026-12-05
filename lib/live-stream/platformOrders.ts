import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import {
  isPlatformVoided,
  type PlatformOrder,
  type PlatformOrdersSnapshot,
} from "./types";

/**
 * Lista de órdenes del live leída de la API de la plataforma (Palmstreet:
 * GET /live/{liveId}/orders/merchant). La extensión la lee cada ~2 min.
 *
 * Cierra el hueco del aviso en vivo: si la extensión no estaba leyendo cuando
 * alguien compró (pestaña cerrada, sin internet, compras antes del live), la
 * orden se crea aquí con origin "backfill". Además mantiene al día el número
 * de orden y el estado de la orden/pago: si Palmstreet la cancela o reembolsa,
 * se marca y deja de contar.
 *
 * Idempotente: la orden se identifica por (platform, externalOrderId).
 */

const MAX_ORDERS = 1000;
const MAX_ITEMS = 50;
const ID_RE = /^[A-Za-z0-9_-]{1,120}$/;

const str = (value: unknown, max: number) =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;

const int = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? Math.round(value) : null;

const id = (value: unknown) => {
  const text = str(value, 120);
  return text && ID_RE.test(text) ? text : null;
};

/** Revalida lo que manda la extensión (nunca confiar en el cliente). */
export function sanitizeOrdersSnapshot(raw: unknown): PlatformOrdersSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Record<string, unknown>;
  if (!Array.isArray(data.orders)) return null;

  const orders: PlatformOrder[] = [];
  const seen = new Set<string>();
  for (const entry of data.orders.slice(0, MAX_ORDERS)) {
    if (!entry || typeof entry !== "object") continue;
    const order = entry as Record<string, unknown>;
    const orderId = id(order.orderId);
    if (!orderId || seen.has(orderId)) continue;
    seen.add(orderId);

    const customer = (order.customer && typeof order.customer === "object" ? order.customer : {}) as Record<string, unknown>;
    const items = (Array.isArray(order.items) ? order.items : []).slice(0, MAX_ITEMS).flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const row = item as Record<string, unknown>;
      return [
        {
          productId: id(row.productId),
          title: str(row.title, 300),
          quantity: Math.max(1, int(row.quantity) ?? 1),
          priceCents: int(row.priceCents),
          totalCents: int(row.totalCents),
        },
      ];
    });
    const createdAt = str(order.createdAt, 40);

    orders.push({
      orderId,
      orderNumber: str(order.orderNumber, 60),
      status: str(order.status, 40),
      paymentStatus: str(order.paymentStatus, 40),
      reason: str(order.reason, 300),
      createdAt: createdAt && !Number.isNaN(Date.parse(createdAt)) ? createdAt : null,
      saleType: str(order.saleType, 40),
      scenario: str(order.scenario, 40),
      stage: str(order.stage, 40),
      currency: str(order.currency, 10),
      totalCents: int(order.totalCents),
      customer: {
        userId: id(customer.userId),
        name: str(customer.name, 120),
        photoURL: str(customer.photoURL, 1000),
      },
      items,
    });
  }

  const total = int(data.total);
  return {
    total: total !== null && total >= 0 ? total : null,
    gmvCents: int(data.gmvCents),
    complete: data.complete === true,
    orders,
  };
}

export type OrderSyncResult = { seen: number; backfilled: number; updated: number; voided: number };

type HistoryEntry = { from?: string; status: string; at: string; by?: string | null };

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

function describe(order: PlatformOrder) {
  const items = order.items ?? [];
  const titles = items.map((item) => item.title).filter(Boolean) as string[];
  return {
    productName: (titles.length ? titles.join(" + ") : "(producto)").slice(0, 300),
    quantity: Math.max(1, items.reduce((sum, item) => sum + (item.quantity ?? 1), 0) || 1),
    productId: items.find((item) => item.productId)?.productId ?? null,
    totalCents:
      order.totalCents ??
      (items.length && items.every((item) => typeof item.totalCents === "number")
        ? items.reduce((sum, item) => sum + (item.totalCents ?? 0), 0)
        : null),
  };
}

const platformLabel = (order: { status?: string | null; paymentStatus?: string | null }) =>
  [order.status, order.paymentStatus].filter(Boolean).join(" / ") || "?";

export async function syncPlatformOrders(
  platform: string,
  liveId: string,
  snapshot: PlatformOrdersSnapshot,
  at: Date
): Promise<OrderSyncResult> {
  const result: OrderSyncResult = { seen: snapshot.orders.length, backfilled: 0, updated: 0, voided: 0 };
  if (!snapshot.orders.length) return result;

  const existing = await prisma.liveStreamOrder.findMany({
    where: { platform, externalOrderId: { in: snapshot.orders.map((order) => order.orderId) } },
  });
  const byId = new Map(existing.map((row) => [row.externalOrderId as string, row]));
  const nowIso = at.toISOString();

  for (const order of snapshot.orders) {
    const info = describe(order);
    const voided = isPlatformVoided({ platformStatus: order.status, paymentStatus: order.paymentStatus });
    const platformFields = {
      orderNumber: order.orderNumber ?? null,
      platformStatus: order.status ?? null,
      paymentStatus: order.paymentStatus ?? null,
      saleType: order.saleType ?? null,
    };
    let row = byId.get(order.orderId);

    if (!row) {
      const createdAt = order.createdAt ? new Date(Math.min(Date.parse(order.createdAt), at.getTime())) : at;
      try {
        await prisma.liveStreamOrder.create({
          data: {
            platform,
            liveId,
            origin: "backfill",
            username: order.customer?.name ?? "(desconocido)",
            userId: order.customer?.userId ?? null,
            avatarUrl: order.customer?.photoURL ?? null,
            productName: info.productName,
            quantity: info.quantity,
            externalOrderId: order.orderId,
            productId: info.productId,
            priceCents: info.totalCents,
            currency: order.currency ?? null,
            ...platformFields,
            platformData: order as unknown as Prisma.InputJsonValue,
            platformSyncedAt: at,
            status: voided ? "REJECTED" : "PENDING",
            statusHistory: voided
              ? [{ from: "PENDING", status: "REJECTED", at: nowIso, by: `Palmstreet: ${platformLabel(order)}` }]
              : [],
            createdAt,
          },
        });
        result.backfilled += 1;
        if (voided) result.voided += 1;
        continue;
      } catch (error) {
        // El aviso en vivo la acaba de crear en paralelo: actualizarla.
        if (!isUniqueViolation(error)) throw error;
        const fresh = await prisma.liveStreamOrder.findUnique({
          where: { platform_externalOrderId: { platform, externalOrderId: order.orderId } },
        });
        if (!fresh) continue;
        row = fresh;
      }
    }

    // Ya existe: actualizar solo si algo cambió.
    const changed =
      row.orderNumber !== platformFields.orderNumber ||
      row.platformStatus !== platformFields.platformStatus ||
      row.paymentStatus !== platformFields.paymentStatus ||
      row.saleType !== platformFields.saleType ||
      !row.platformData ||
      (row.priceCents === null && info.totalCents !== null);
    if (!changed) continue;

    const history = (Array.isArray(row.statusHistory) ? row.statusHistory : []) as HistoryEntry[];
    const statusChanged =
      row.platformStatus !== null &&
      (row.platformStatus !== platformFields.platformStatus || row.paymentStatus !== platformFields.paymentStatus);
    const wasVoided = isPlatformVoided(row);
    const nextHistory = [...history];
    let status = row.status;

    if (statusChanged) {
      nextHistory.push({
        from: row.status,
        status: row.status,
        at: nowIso,
        by: `Palmstreet: ${platformLabel({ status: row.platformStatus, paymentStatus: row.paymentStatus })} → ${platformLabel(order)}`,
      });
    }
    // Cancelada/reembolsada en la plataforma: si aún no se abrió, sale de la cola.
    if (voided && !wasVoided) {
      result.voided += 1;
      if (status === "PENDING" || status === "ACCEPTED") {
        nextHistory.push({ from: status, status: "REJECTED", at: nowIso, by: `Palmstreet: ${platformLabel(order)}` });
        status = "REJECTED";
      }
    }

    await prisma.liveStreamOrder.update({
      where: { id: row.id },
      data: {
        ...platformFields,
        platformData: order as unknown as Prisma.InputJsonValue,
        platformSyncedAt: at,
        status,
        statusHistory: nextHistory as unknown as Prisma.InputJsonValue,
        ...(row.priceCents === null && info.totalCents !== null ? { priceCents: info.totalCents } : {}),
        ...(!row.currency && order.currency ? { currency: order.currency } : {}),
        ...(!row.productId && info.productId ? { productId: info.productId } : {}),
        ...(!row.avatarUrl && order.customer?.photoURL ? { avatarUrl: order.customer.photoURL } : {}),
        ...(!row.liveId ? { liveId } : {}),
      },
    });
    result.updated += 1;
  }

  return result;
}
