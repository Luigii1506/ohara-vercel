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
 *
 * Automático: cuando alguien se suscribe en el live, Palmstreet manda al chat
 * el aviso oficial `seller_subscription_created` (remitente del sistema
 * `live_show_system_uid`, con buyer_id/buyer_name/plan_name/seller_id) y
 * `ingest.ts` lo da de alta aquí (`recordVipSubscription`). OJO: NO confundir
 * con `live_subscribed` (lo manda el propio usuario: es "recordarme el live",
 * gratis) ni con la insignia `ext.subscriber_badge` de sus mensajes (el `ext`
 * lo arma el cliente: no es prueba).
 */

const PLATFORM = "palmstreet";
/** Tienda de Ohara en Palmstreet (seller_id de los avisos de suscripción). */
export const PALMSTREET_SELLER_ID = process.env.PALMSTREET_SELLER_ID || "fPmmCwg7jBPMX9eFgBIrQ40XxgC2";
const PALMSTREET_SYSTEM_UID = "live_show_system_uid";
/** createdBy de los VIPs dados de alta por una suscripción. */
export const VIP_AUTO_SOURCE = "Palmstreet (suscripción)";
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

// ─── Suscripciones automáticas ────────────────────────────────────────────

export type VipSubscription = {
  userId: string;
  username: string;
  plan: string | null;
  subscriptionId: string | null;
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
const asText = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

/**
 * Aviso oficial de suscripción a la tienda, o null. Solo cuenta si lo manda
 * el sistema de Palmstreet y es de NUESTRA tienda.
 */
export function parseSellerSubscription(payload: unknown): VipSubscription | null {
  const msg = asRecord(payload);
  const body = asRecord(msg?.body);
  if (!msg || !body || body.customEvent !== "seller_subscription_created") return null;
  if (msg.fromUserId !== PALMSTREET_SYSTEM_UID) return null;
  const exts = asRecord(body.customExts);
  if (!exts || exts.seller_id !== PALMSTREET_SELLER_ID) return null;
  const userId = asText(exts.buyer_id);
  const username = asText(exts.buyer_name);
  if (!userId || !username) return null;
  return {
    userId: userId.slice(0, 120),
    username: username.replace(/^@/, "").slice(0, 120),
    plan: asText(exts.plan_name),
    subscriptionId: asText(exts.subscription_id),
  };
}

/**
 * Alta (o reactivación) de un VIP por suscripción: quita el `until` si estaba
 * cancelado y le pega su userId si lo habían agregado solo por nombre.
 */
export async function recordVipSubscription(sub: VipSubscription) {
  const note = [sub.plan, sub.subscriptionId && `suscripción ${sub.subscriptionId}`].filter(Boolean).join(" · ") || null;
  const existing =
    (await prisma.liveStreamVip.findFirst({ where: { platform: PLATFORM, userId: sub.userId } })) ??
    (await prisma.liveStreamVip.findFirst({
      where: { platform: PLATFORM, userId: null, username: { equals: sub.username, mode: "insensitive" } },
    }));
  const vip = existing
    ? await prisma.liveStreamVip.update({
        where: { id: existing.id },
        data: { userId: sub.userId, username: sub.username, until: null, note },
      })
    : await prisma.liveStreamVip.create({
        data: { platform: PLATFORM, userId: sub.userId, username: sub.username, note, createdBy: VIP_AUTO_SOURCE },
      });
  invalidateVipCache();
  return { vip, created: !existing };
}
