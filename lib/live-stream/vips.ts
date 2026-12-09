import prisma from "@/lib/prisma";

/**
 * Clientes VIP del stream (suscriptores): sus órdenes se saltan la fila (ver
 * orderQueue.ts). Entre VIPs, va primero el que compró primero.
 *
 * Viven en la tabla LiveStreamVip y se agregan/quitan desde el panel
 * (Live Desk → Órdenes → 👑 VIPs, o el botón 👑 de una orden).
 *
 * Cada VIP se identifica por su `userId` de Palmstreet (no cambia aunque el
 * cliente se cambie el nombre); si no lo trae, se compara por nombre (sin
 * mayúsculas ni @). `until`: suscripción cancelada que sigue con acceso hasta
 * esa fecha; después deja de ser VIP sola.
 *
 * Al agregar o quitar a alguien, sus órdenes en la fila se reacomodan solas.
 */

const PLATFORM = "palmstreet";
/** La lista se relee a lo más cada 10 s (cada servidor tiene su copia). */
const CACHE_MS = 10_000;

export type LiveStreamVipRow = {
  id: number;
  userId: string | null;
  username: string;
  until: Date | null;
  note: string | null;
  createdBy: string | null;
  createdAt: Date;
};

export type Buyer = { userId?: string | null; username?: string | null };
export type VipMatcher = (buyer: Buyer) => boolean;

export const normalizeVipName = (value: string) => value.trim().replace(/^@/, "").toLowerCase();

/** Vigente: sin `until`, o hasta esa fecha. */
export const isVipActive = (vip: { until: Date | null }, now = Date.now()) =>
  !vip.until || now <= vip.until.getTime();

/**
 * "YYYY-MM-DD" → final de ese día en hora de México (lo que dice Palmstreet:
 * "Access until Dec 28"). null si viene vacío o no es fecha.
 */
export function parseVipUntil(value: unknown): Date | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return null;
  const date = new Date(`${value.trim()}T23:59:59-06:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function listVips(platform = PLATFORM): Promise<LiveStreamVipRow[]> {
  return prisma.liveStreamVip.findMany({
    where: { platform },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, userId: true, username: true, until: true, note: true, createdBy: true, createdAt: true },
  });
}

/**
 * Comparador: por userId cuando el VIP y el comprador lo traen; si no, por
 * nombre. Solo VIPs vigentes.
 */
export function makeVipMatcher(rows: LiveStreamVipRow[], now = Date.now()): VipMatcher {
  const active = rows.filter((vip) => isVipActive(vip, now));
  const ids = new Set(active.flatMap((vip) => (vip.userId ? [vip.userId] : [])));
  const namesWithoutId = new Set(active.filter((vip) => !vip.userId).map((vip) => normalizeVipName(vip.username)));
  const allNames = new Set(active.map((vip) => normalizeVipName(vip.username)));
  return (buyer) => {
    const name = buyer.username ? normalizeVipName(buyer.username) : null;
    if (buyer.userId) return ids.has(buyer.userId) || (name !== null && namesWithoutId.has(name));
    return name !== null && allNames.has(name);
  };
}

let cache: { at: number; rows: LiveStreamVipRow[] } | null = null;

/** Comparador con la lista actual (en caché ~10 s). */
export async function getVipMatcher(): Promise<VipMatcher> {
  if (!cache || Date.now() - cache.at > CACHE_MS) {
    cache = { at: Date.now(), rows: await listVips() };
  }
  return makeVipMatcher(cache.rows);
}

/** Tras agregar/quitar un VIP: que este servidor relea la lista ya. */
export function invalidateVipCache() {
  cache = null;
}
