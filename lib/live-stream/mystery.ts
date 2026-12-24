import { createHash, randomInt } from "node:crypto";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { getUsdMxnRate } from "@/lib/fx/usdMxn";
import {
  MYSTERY_GAP_MS,
  MYSTERY_MAX_REVEAL_MS,
  matchesMysteryProduct,
  mysteryLeadMs,
  MYSTERY_PRODUCT_RARITY,
  isMysteryProduct,
  mysteryTier,
  mysteryTiming,
  normalizeMysteryVideos,
  normalizeMysteryLayout,
  isMysteryImage,
  MYSTERY_MAX_IDLES,
  MYSTERY_VIDEO_SLOTS,
  type LiveOverlayMystery,
  type MysteryReveal,
  type MysteryShowcaseCard,
  type MysteryTier,
  type MysteryVideo,
  type MysteryVideoSlot,
  type MysteryVideos,
  type MysteryLayout,
} from "@/lib/live-overlay/mystery";
import { listProductStock } from "./productStock";
import { LIVE_SANDBOX_LIVE_ID, isLiveSandbox } from "./sandbox";
import { LIVE_STREAM_ONLINE_MS, isPlatformVoided } from "./types";
import { RESERVED_KEY_PREFIX, priceOf } from "@/lib/lists/claims";

/**
 * Mystery packs (live 24/7 de Ohara chan).
 *
 * - Pool = cartas reales que el dueño cargó (una fila por copia física).
 * - Cada orden del producto del pool activo (nombre que contiene
 *   `productMatch`, hecha después de activarlo) saca `quantity` cartas al azar
 *   de las que quedan: una carta que salió no vuelve (salvo que el dueño la
 *   devuelva, p. ej. por una cancelación).
 * - Sorteo seguro: se bloquea la fila del pool (FOR UPDATE) y se elige con
 *   crypto.randomInt; (orderId, packIndex) es único, así que reintentar o
 *   procesar dos veces el mismo lote nunca saca dos cartas para el mismo sobre.
 * - Cada sobre recibe su hora de revelado (en fila, una tras otra) y la orden
 *   pasa a OPENED sola (nadie la despacha en el live 24/7).
 * - Sandbox: las órdenes de `sandbox-local` solo se sortean en local y solo se
 *   ven en el overlay de prueba; el real nunca las ve (ni al revés).
 */

const PLATFORM = "palmstreet";
/** Tope de sobres por orden (una orden rara de 500 no congela la fila). */
const MAX_PACKS_PER_ORDER = 100;
/** No se barren órdenes más viejas que esto (aunque el pool lleve más activo). */
const LOOKBACK_MS = 7 * 24 * 3600_000;
/** Órdenes por corrida (un atraso grande se termina en las siguientes, sin timeout). */
const ORDERS_PER_RUN = 60;
/** Margen para que el aviso llegue al overlay antes de que empiece. */
const LEAD_MS = 4_000;
/** Candado de la fila de revelados (dos sorteos no chocan de hora). Cada sobre sale UNA sola vez: nunca se repite. */
const QUEUE_LOCK = 7_243_001;
/** Lo que ocupa un sobre en la fila (su revelado + el respiro). */
const slotOf = (draw: { durationMs: number }) => draw.durationMs + MYSTERY_GAP_MS;

export class MysteryError extends Error {
  constructor(
    message: string,
    readonly status = 400
  ) {
    super(message);
    this.name = "MysteryError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** Filtro de "mundo": el sandbox solo ve lo suyo y producción nunca lo ve. */
const liveScope = (sandbox: boolean): Prisma.MysteryDrawWhereInput =>
  sandbox ? { liveId: LIVE_SANDBOX_LIVE_ID } : { OR: [{ liveId: null }, { liveId: { not: LIVE_SANDBOX_LIVE_ID } }] };

/**
 * Compras de prueba de /studio/mystery → Overlay: viven en el mundo sandbox
 * (ventas, resultados, salud, empaque y la carpeta nunca las ven), sin orden
 * real (orderId negativo) y sin carta del pool (poolCardId null). `platform`
 * dice a dónde van: "test" = solo la vista previa; "test-obs" = también OBS.
 */
export const MYSTERY_TEST_PLATFORMS = ["test", "test-obs"];
const testScope: Prisma.MysteryDrawWhereInput = { liveId: LIVE_SANDBOX_LIVE_ID, platform: { in: MYSTERY_TEST_PLATFORMS } };

/** Lo que pinta un overlay: el de OBS también ve las pruebas mandadas a OBS. */
const overlayScope = (sandbox: boolean): Prisma.MysteryDrawWhereInput =>
  sandbox
    ? liveScope(true)
    : { OR: [{ liveId: null }, { liveId: { not: LIVE_SANDBOX_LIVE_ID } }, { liveId: LIVE_SANDBOX_LIVE_ID, platform: "test-obs" }] };

const orderScope = (sandbox: boolean): Prisma.LiveStreamOrderWhereInput =>
  sandbox ? { liveId: LIVE_SANDBOX_LIVE_ID } : { OR: [{ liveId: null }, { liveId: { not: LIVE_SANDBOX_LIVE_ID } }] };

export const activeMysteryPool = () => prisma.mysteryPool.findFirst({ where: { status: "ACTIVE" }, orderBy: { activatedAt: "desc" } });

/**
 * El pool que reciben las compras: el activo o, si no hay, el que se pausó solo
 * por agotarse (las compras que aún lleguen quedan "sin carta" para
 * reembolsarlas y el overlay lo avisa: nadie paga y queda ignorado). Sigue
 * así hasta que el dueño le mueva (activar otro, pausar o cerrar a mano).
 */
export async function receivingMysteryPool() {
  const candidates = await prisma.mysteryPool.findMany({
    where: { OR: [{ status: "ACTIVE" }, { status: "DRAFT", soldOutAt: { not: null } }] },
    orderBy: [{ activatedAt: "desc" }, { soldOutAt: "desc" }],
    take: 10,
  });
  const active = candidates.find((p) => p.status === "ACTIVE");
  if (active) return active;
  return (
    candidates
      .filter((p) => p.status === "DRAFT" && p.soldOutAt != null)
      .sort((a, b) => (b.soldOutAt?.getTime() ?? 0) - (a.soldOutAt?.getTime() ?? 0))[0] ?? null
  );
}

/** La fila de revelados (dentro del candado): siguiente hora libre. */
async function queueState(tx: Prisma.TransactionClient, sandbox: boolean, now: number, leadMs = LEAD_MS) {
  // Lo que puede seguir en pantalla o en fila (ningún sobre dura más de MYSTERY_MAX_REVEAL_MS).
  const recent = await tx.mysteryDraw.findMany({
    where: { returnedAt: null, revealAt: { gte: new Date(now - MYSTERY_MAX_REVEAL_MS - MYSTERY_GAP_MS) }, ...overlayScope(sandbox) },
    orderBy: [{ revealAt: "desc" }, { id: "desc" }],
    take: 1,
    select: { revealAt: true, durationMs: true },
  });
  const last = recent[0];
  return { at: Math.max(now + leadMs, last ? last.revealAt.getTime() + slotOf(last) : 0) };
}

/**
 * Cierra huecos en la fila: si se devolvieron sobres que aún no se revelaban
 * (orden cancelada de 30 sobres), los que venían detrás se recorren para que
 * el stream no se quede minutos sin nada. Nunca mueve uno que ya empezó.
 */
export async function compactRevealQueue(sandbox: boolean) {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${QUEUE_LOCK})`;
      const now = Date.now();
      const started = await tx.mysteryDraw.findFirst({
        where: { returnedAt: null, revealAt: { lte: new Date(now) }, ...liveScope(sandbox) },
        orderBy: { revealAt: "desc" },
        select: { revealAt: true, durationMs: true },
      });
      const pending = await tx.mysteryDraw.findMany({
        where: { returnedAt: null, revealAt: { gt: new Date(now) }, ...liveScope(sandbox) },
        orderBy: [{ revealAt: "asc" }, { id: "asc" }],
        select: { id: true, revealAt: true, durationMs: true },
        take: 500,
      });
      let at = Math.max(now + LEAD_MS, started ? started.revealAt.getTime() + slotOf(started) : 0);
      let moved = 0;
      for (const draw of pending) {
        // Solo se adelanta (nunca se atrasa lo que ya estaba anunciado).
        if (draw.revealAt.getTime() > at) {
          await tx.mysteryDraw.update({ where: { id: draw.id }, data: { revealAt: new Date(at) } });
          moved += 1;
          at += slotOf(draw);
        } else at = draw.revealAt.getTime() + slotOf(draw);
      }
      return moved;
    },
    { timeout: 15_000 }
  );
}

/** El overlay de OBS confirma que mostró un revelado (hasta la carta). */
export async function markMysteryRevealShown(drawId: number, sandbox: boolean) {
  const res = await prisma.mysteryDraw.updateMany({
    where: { id: drawId, shownAt: null, ...liveScope(sandbox) },
    data: { shownAt: new Date() },
  });
  return res.count > 0;
}

// ─── Sorteo ─────────────────────────────────────────────────────────────────

type DrawOrder = {
  id: number;
  platform: string;
  liveId: string | null;
  username: string;
  userId: string | null;
  avatarUrl: string | null;
};

async function cardValueMxn(cardId: number | null, manual: number | null, rate: number | null) {
  if (manual != null && manual > 0) return manual;
  if (!cardId || !rate) return null;
  const card = await prisma.card.findUnique({ where: { id: cardId }, select: { marketPrice: true } });
  const usd = card?.marketPrice == null ? null : Number(card.marketPrice);
  return usd && usd > 0 ? Math.round(usd * rate) : null;
}

/** Llave de la reserva del pool en la carpeta («Reservada para <pool>»). */
const reservedKeyOf = (poolId: number) => `${RESERVED_KEY_PREFIX}mystery-${poolId}`;
const RESERVED_CONTACT = "Reserva del pool de Mystery (no cobrar)";

/**
 * La carpeta es el inventario físico: cuando la carta de un pool sale en un
 * sobre, su lugar queda VENDIDO (la reserva pasa a pagada, al precio con que
 * se apartó) y dice a quién le salió. Solo cartas cargadas desde su lugar
 * (`listCardId`); el sandbox nunca toca la carpeta.
 */
export async function markFolderSold(tx: Prisma.TransactionClient, poolId: number, listCardId: number | null, buyer: string) {
  if (!listCardId) return;
  const claim = await tx.userListClaim.findFirst({
    where: { listCardId, guestKey: reservedKeyOf(poolId), status: "ACTIVE" },
    select: { id: true, price: true },
  });
  const now = new Date();
  if (claim) {
    await tx.userListClaim.update({
      where: { id: claim.id },
      data: { status: "PAID", closedAt: now, contact: `Mystery: le salió a @${buyer}`.slice(0, 120) },
    });
  }
  await tx.userListCard.updateMany({
    where: { id: listCardId, isSold: false },
    data: { isSold: true, soldAt: now, soldPrice: claim?.price ?? null },
  });
}

/** Lo contrario (sobre devuelto/cancelado): la carta vuelve a su lugar, reservada para el pool. */
export async function unmarkFolderSold(tx: Prisma.TransactionClient, poolId: number, listCardId: number | null) {
  if (!listCardId) return;
  const claim = await tx.userListClaim.findFirst({
    where: { listCardId, guestKey: reservedKeyOf(poolId), status: "PAID" },
    select: { id: true },
  });
  // Solo si la vendió el sorteo (no una venta que el dueño hizo a mano).
  if (!claim) return;
  await tx.userListClaim.update({ where: { id: claim.id }, data: { status: "ACTIVE", closedAt: null, contact: RESERVED_CONTACT } });
  await tx.userListCard.updateMany({ where: { id: listCardId }, data: { isSold: false, soldAt: null, soldPrice: null } });
}

/** Saca la carta de UN sobre (o nada si ese sobre ya tenía carta). */
async function drawOne(
  pool: { id: number; priceMxn: number; status: string },
  order: DrawOrder,
  packIndex: number,
  rate: number | null,
  sandbox: boolean,
  videos: MysteryVideos | null
) {
  return prisma.$transaction(
    async (tx) => {
      // Un sorteo a la vez por pool: el siguiente espera y ya no ve la carta que salió.
      await tx.$queryRaw`SELECT id FROM "MysteryPool" WHERE id = ${pool.id} FOR UPDATE`;
      // Y la fila de revelados (las repeticiones también la mueven).
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${QUEUE_LOCK})`;
      const done = await tx.mysteryDraw.findUnique({
        where: { orderId_packIndex: { orderId: order.id, packIndex } },
        select: { id: true },
      });
      if (done) return null;

      // Un pool pausado por agotarse solo registra "sin carta" (aunque el dueño
      // ya esté cargando cartas nuevas: eso empieza cuando le da Activar).
      const available =
        pool.status === "ACTIVE"
          ? await tx.mysteryPoolCard.findMany({
              // Si el dueño vendió o perdió la carta en la carpeta, ya no sale. Tampoco
              // si alguien más la está pagando o ya la pagó en la carpeta (sin la
              // reserva del pool no debería pasar: es la segunda red contra vender dos veces).
              where: {
                poolId: pool.id,
                status: "AVAILABLE",
                OR: [
                  { listCardId: null },
                  {
                    listCard: {
                      isSold: false,
                      isMissing: false,
                      claims: {
                        none: {
                          status: { in: ["ACTIVE", "PAID"] },
                          OR: [{ guestKey: null }, { NOT: { guestKey: { startsWith: RESERVED_KEY_PREFIX } } }],
                        },
                      },
                    },
                  },
                ],
              },
              select: { id: true },
              orderBy: { id: "asc" },
            })
          : [];
      const picked = available.length ? available[randomInt(available.length)] : null;
      const card = picked
        ? await tx.mysteryPoolCard.update({ where: { id: picked.id }, data: { status: "DRAWN" } })
        : null;
      if (card && !sandbox) await markFolderSold(tx, pool.id, card.listCardId, order.username);

      const now = Date.now();
      // Con reposos: aviso suficiente para que la acción en curso termine (nunca se corta).
      const queue = await queueState(tx, sandbox, now, mysteryLeadMs(videos));
      const revealAt = new Date(queue.at);

      const valueMxn = card ? await cardValueMxn(card.cardId, card.valueMxn, rate) : null;
      const tier: MysteryTier = card
        ? mysteryTier({ valueMxn, priceMxn: pool.priceMxn, rarity: card.rarity, alternateArt: card.alternateArt })
        : "normal";
      // Cada sobre, el ciclo completo: venta → apertura → carta y reacción (decisión del dueño 2026-12-15).
      const timing = mysteryTiming(videos, { tier, hasCard: Boolean(card) });

      return tx.mysteryDraw.create({
        data: {
          poolId: pool.id,
          poolCardId: card?.id ?? null,
          cardName: card?.name ?? null,
          cardCode: card?.code ?? null,
          imageUrl: card?.imageUrl ?? null,
          rarity: card?.rarity ?? null,
          alternateArt: card?.alternateArt ?? null,
          orderId: order.id,
          packIndex,
          platform: order.platform,
          liveId: order.liveId,
          username: order.username,
          userId: order.userId,
          avatarUrl: order.avatarUrl,
          valueMxn,
          tier,
          revealAt,
          introMs: timing.introMs,
          cardMs: timing.cardMs,
          durationMs: timing.durationMs,
        },
      });
    },
    { timeout: 15_000 }
  );
}

const historyOf = (raw: Prisma.JsonValue | null) => (Array.isArray(raw) ? raw : []);

/**
 * Procesador (después de cada lote del ingest y en el sandbox): saca carta a
 * cada sobre de las órdenes del pool activo que aún no la tienen. Devuelve
 * cuántas cartas salieron (0 = nada nuevo).
 */
export async function drawMysteryForOrders({ sandbox = isLiveSandbox() }: { sandbox?: boolean } = {}) {
  const pool = await receivingMysteryPool();
  if (!pool?.activatedAt) return 0;
  const since = new Date(Math.max(pool.activatedAt.getTime(), Date.now() - LOOKBACK_MS));
  // Primero solo lo mínimo de TODAS las órdenes de la ventana (en un live 24/7
  // son cientos: si se cortara en N, las nuevas nunca sacarían carta).
  const light = await prisma.liveStreamOrder.findMany({
    where: {
      platform: PLATFORM,
      createdAt: { gte: since },
      productName: { contains: pool.productMatch.trim(), mode: "insensitive" },
      ...orderScope(sandbox),
    },
    select: { id: true, quantity: true, productName: true, platformStatus: true, paymentStatus: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: 20_000,
  });
  const candidates = light.filter((o) => !isPlatformVoided(o) && matchesMysteryProduct(o.productName, pool.productMatch));
  if (!candidates.length) return 0;

  const drawn = await prisma.mysteryDraw.groupBy({
    by: ["orderId"],
    where: { orderId: { in: candidates.map((o) => o.id) } },
    _count: { _all: true },
  });
  const drawnCount = new Map(drawn.map((d) => [d.orderId, d._count._all]));
  const todoIds = candidates
    .filter((o) => (drawnCount.get(o.id) ?? 0) < Math.min(MAX_PACKS_PER_ORDER, Math.max(1, o.quantity)))
    .slice(0, ORDERS_PER_RUN)
    .map((o) => o.id);
  if (!todoIds.length) return 0;
  const todo = await prisma.liveStreamOrder.findMany({ where: { id: { in: todoIds } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });

  const rate = await getUsdMxnRate()
    .then((r) => r.rate)
    .catch(() => null);
  // Los tiempos de cada sobre salen de los videos que haya al sortearlo.
  const settings = await getMysterySettings();
  // El sandbox local se pinta en la vista previa, que siempre enseña los videos que haya.
  const videos = (sandbox || settings.videosEnabled) && Object.keys(settings.videos).length ? settings.videos : null;
  let total = 0;
  for (const order of todo) {
    const packs = Math.min(MAX_PACKS_PER_ORDER, Math.max(1, order.quantity));
    const made: { revealAt: Date; cardName: string | null; cardCode: string | null }[] = [];
    for (let packIndex = 0; packIndex < packs; packIndex += 1) {
      const draw = await drawOne(pool, order, packIndex, rate, sandbox, videos);
      if (draw) made.push(draw);
    }
    if (!made.length) continue;
    total += made.length;

    // La orden queda abierta sola (nadie la despacha en el live 24/7) y con
    // TODAS sus cartas en la nota, para el envío (se rehace: dos lotes a la vez
    // pueden repartirse los sobres de la misma orden).
    const all = await prisma.mysteryDraw.findMany({
      where: { orderId: order.id, returnedAt: null },
      orderBy: { packIndex: "asc" },
      select: { cardName: true, cardCode: true, revealAt: true },
    });
    const lastReveal = all.reduce((max, d) => (d.revealAt > max ? d.revealAt : max), made[made.length - 1].revealAt);
    const cards = all.map((d) => (d.cardName ? `${d.cardCode} ${d.cardName}` : "sin carta (pool vacío)")).join(", ");
    const now = new Date();
    const current = await prisma.liveStreamOrder.findUnique({
      where: { id: order.id },
      select: { status: true, statusHistory: true, note: true },
    });
    if (!current) continue;
    const base = (current.note ?? "").replace(/\s*(·\s*)?Mystery: .*$/, "").trim();
    const note = [base, `Mystery: ${cards}`].filter(Boolean).join(" · ").slice(0, 900);
    await prisma.liveStreamOrder.update({
      where: { id: order.id },
      data:
        current.status === "PENDING"
          ? {
              note,
              status: "OPENED",
              openedCount: packs,
              lastOpenedAt: lastReveal,
              statusHistory: [
                ...historyOf(current.statusHistory),
                { from: "PENDING", status: "OPENED", at: now.toISOString(), by: "Mystery" },
              ].slice(-50) as Prisma.InputJsonValue,
            }
          : { note },
    });
  }

  // Se acabaron: el pool se pausa solo (el overlay muestra «¡Agotado!").
  if (total && pool.status === "ACTIVE") {
    const left = await prisma.mysteryPoolCard.count({ where: { poolId: pool.id, status: "AVAILABLE" } });
    if (!left) {
      await prisma.mysteryPool.updateMany({ where: { id: pool.id, status: "ACTIVE" }, data: { status: "DRAFT", soldOutAt: new Date() } });
    }
  }
  return total;
}

/**
 * Órdenes canceladas o reembolsadas en la plataforma: su carta regresa sola al
 * pool (y un sobre "sin carta" queda resuelto). Corre con cada lista de
 * órdenes de la extensión (~2 min). Devuelve cuántas regresaron.
 */
export async function returnVoidedMysteryDraws() {
  const draws = await prisma.mysteryDraw.findMany({
    where: { returnedAt: null, createdAt: { gte: new Date(Date.now() - 30 * 24 * 3600_000) } },
    select: { id: true, orderId: true, poolCardId: true },
    take: 2000,
  });
  if (!draws.length) return 0;
  const orders = await prisma.liveStreamOrder.findMany({
    where: { id: { in: Array.from(new Set(draws.map((d) => d.orderId))) } },
    select: { id: true, platformStatus: true, paymentStatus: true },
  });
  const voided = new Set(orders.filter((o) => isPlatformVoided(o)).map((o) => o.id));
  let returned = 0;
  for (const draw of draws.filter((d) => voided.has(d.orderId))) {
    await returnMysteryDraw(draw.id, draw.poolCardId ? "cancelada" : "reembolsada");
    returned += 1;
  }
  if (returned) {
    // Sus revelados ya no van: la fila se recorre (en los dos mundos, es barato).
    await compactRevealQueue(false);
    await compactRevealQueue(true);
  }
  return returned;
}

// ─── Ajustes: videos de Ohara chan ─────────────────────────────────────────

const SETTINGS_ID = 1;

export async function getMysterySettings() {
  const row = await prisma.mysterySettings.findUnique({ where: { id: SETTINGS_ID } });
  // La franja vive en el mismo JSON que los videos (`videos.layout`): sin columna nueva.
  const raw = row?.videos && typeof row.videos === "object" ? (row.videos as Record<string, unknown>).layout : null;
  return { videosEnabled: row?.videosEnabled ?? false, videos: normalizeMysteryVideos(row?.videos), layout: normalizeMysteryLayout(raw) };
}

/** JSON a guardar: los videos + la franja (cada setter reescribe el JSON completo). */
const settingsJson = (videos: MysteryVideos, layout: MysteryLayout) =>
  ({ ...videos, layout } as unknown as Prisma.InputJsonValue);

/** Dónde va Mystery en OBS: todo el lienzo o una franja (live normal: la cámara abajo). */
export async function setMysteryLayout(input: unknown) {
  const { videos, layout, videosEnabled } = await getMysterySettings();
  const next = normalizeMysteryLayout({ ...layout, ...(input && typeof input === "object" ? input : {}) });
  const json = settingsJson(videos, next);
  await prisma.mysterySettings.upsert({
    where: { id: SETTINGS_ID },
    create: { id: SETTINGS_ID, videos: json, videosEnabled },
    update: { videos: json },
  });
  return next;
}

const msOf = (value: unknown, max: number) => {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n) : null;
};

/**
 * Pone (o quita con url = null) el video de un momento. `durationMs` la mide
 * el admin en el navegador; `tearAtMs` (solo apertura) = cuándo se rompe el
 * sobre. Sin url: solo actualiza esos tiempos del video que ya está.
 */
export async function setMysteryVideo(
  slot: string,
  url: string | null | undefined,
  timing: { durationMs?: unknown; tearAtMs?: unknown } = {}
) {
  if (!(MYSTERY_VIDEO_SLOTS as readonly string[]).includes(slot)) throw new MysteryError("Momento de video desconocido");
  const ok = slot === "idle" ? /^https:\/\/[^\s]+\.(mp4|webm|png|jpe?g|webp)(\?[^\s]*)?$/i : /^https:\/\/[^\s]+\.(mp4|webm)(\?[^\s]*)?$/i;
  if (url && !ok.test(url)) {
    throw new MysteryError(slot === "idle" ? "El reposo debe ser un link https a .mp4, .webm o una imagen (.png/.jpg/.webp)" : "El video debe ser un link https a .mp4 o .webm");
  }
  const { videos, videosEnabled, layout } = await getMysterySettings();
  const key = slot as MysteryVideoSlot;
  if (url === null) delete videos[key];
  else {
    const current = videos[key];
    // Link nuevo = video nuevo (sin los tiempos del anterior); sin link = ajustar el que está.
    const base = url && url !== current?.url ? { url } : current;
    if (!base) throw new MysteryError("Primero sube el video", 409);
    const next: MysteryVideo = { ...base };
    const durationMs = msOf(timing.durationMs, 120_000);
    if (durationMs) next.durationMs = durationMs;
    if (key === "opening" && timing.tearAtMs !== undefined) {
      const tear = msOf(timing.tearAtMs, 120_000);
      if (tear === null) delete next.tearAtMs;
      else next.tearAtMs = tear;
    }
    if (url && isMysteryImage(url)) delete next.durationMs;
    videos[key] = next;
  }
  const json = settingsJson(videos, layout);
  await prisma.mysterySettings.upsert({
    where: { id: SETTINGS_ID },
    create: { id: SETTINGS_ID, videos: json, videosEnabled },
    update: { videos: json },
  });
}

/**
 * Reposos al azar (sin audio; se encadenan). `remove` = quitar ese link; si ya está, solo ajusta su
 * duración; si no, lo agrega al final. `order` = la lista completa en otro orden (mismos links).
 */
export async function setMysteryIdle(input: { url?: unknown; durationMs?: unknown; remove?: unknown; clear?: unknown }) {
  const { videos, videosEnabled, layout } = await getMysterySettings();
  let idles = [...(videos.idles ?? [])];
  if (input.clear === true) idles = [];
  else {
    const url = typeof input.url === "string" ? input.url.trim() : "";
    if (!/^https:\/\/[^\s]+\.(mp4|webm)(\?[^\s]*)?$/i.test(url)) throw new MysteryError("Cada reposo debe ser un link https a .mp4 o .webm");
    const durationMs = msOf(input.durationMs, 120_000);
    const at = idles.findIndex((v) => v.url === url);
    if (input.remove === true) idles = idles.filter((v) => v.url !== url);
    else if (at >= 0) idles[at] = { ...idles[at], ...(durationMs ? { durationMs } : {}) };
    else {
      if (idles.length >= MYSTERY_MAX_IDLES) throw new MysteryError(`Máximo ${MYSTERY_MAX_IDLES} reposos`);
      idles.push({ url, ...(durationMs ? { durationMs } : {}) });
    }
  }
  const next: MysteryVideos = { ...videos };
  if (idles.length) next.idles = idles;
  else delete next.idles;
  const json = settingsJson(next, layout);
  await prisma.mysterySettings.upsert({
    where: { id: SETTINGS_ID },
    create: { id: SETTINGS_ID, videos: json, videosEnabled },
    update: { videos: json },
  });
  return idles.length;
}

export async function setMysteryVideosEnabled(enabled: boolean) {
  await prisma.mysterySettings.upsert({
    where: { id: SETTINGS_ID },
    create: { id: SETTINGS_ID, videosEnabled: enabled },
    update: { videosEnabled: enabled },
  });
}

// ─── Overlay ────────────────────────────────────────────────────────────────

/** Tablero + revelaciones en curso/por venir (o null si no hay nada que pintar). */
export async function getOverlayMystery(
  token: string
): Promise<{ mystery: LiveOverlayMystery; signature: string } | null> {
  const sandbox = token.endsWith("-sandbox");
  const now = Date.now();
  const [pool, draws, settings] = await Promise.all([
    receivingMysteryPool(),
    prisma.mysteryDraw.findMany({
      where: { returnedAt: null, revealAt: { gte: new Date(now - MYSTERY_MAX_REVEAL_MS - 1000) }, ...overlayScope(sandbox) },
      orderBy: { revealAt: "asc" },
      take: 40,
    }),
    getMysterySettings(),
  ]);
  // La vista previa (sandbox) siempre enseña los videos que haya; OBS solo con la capa prendida.
  const videos = (sandbox || settings.videosEnabled) && Object.keys(settings.videos).length ? settings.videos : null;
  const showPool = pool && (pool.showBoard || pool.showShowcase);
  if (!showPool && !draws.length && !videos) return null;

  let board: LiveOverlayMystery["board"] = null;
  let showcase: LiveOverlayMystery["showcase"] = null;
  const orderIds = draws.length ? Array.from(new Set(draws.map((d) => d.orderId))) : [];
  const [all, rate, orders] = await Promise.all([
    pool && showPool
      ? prisma.mysteryPoolCard.findMany({
          // Las que faltan por revisar no se anuncian (todavía no pueden salir).
          where: { poolId: pool.id, status: { in: ["AVAILABLE", "DRAWN"] } },
          select: { cardId: true, name: true, code: true, imageUrl: true, valueMxn: true, rarity: true, alternateArt: true, status: true },
          orderBy: { id: "asc" },
        })
      : Promise.resolve([]),
    pool && showPool
      ? getUsdMxnRate()
          .then((r) => r.rate)
          .catch(() => null)
      : Promise.resolve(null),
    orderIds.length
      ? prisma.liveStreamOrder.findMany({
          where: { id: { in: orderIds } },
          select: { id: true, quantity: true },
        })
      : Promise.resolve([]),
  ]);

  if (pool && showPool) {
    const available = all.filter((c) => c.status === "AVAILABLE");
    const total = all.length;
    const remaining = available.length;
    const prices = await priceMap(all.map((c) => c.cardId));
    const tierOf = (c: (typeof all)[number]) => {
      const usd = c.cardId ? prices.get(c.cardId) : null;
      const valueMxn = c.valueMxn ?? (usd && rate ? Math.round(usd * rate) : null);
      return { tier: mysteryTier({ valueMxn, priceMxn: pool.priceMxn, rarity: c.rarity, alternateArt: c.alternateArt }), valueMxn };
    };
    const hitsLeft = available.filter((c) => tierOf(c).tier === "hit").length;
    if (pool.showBoard) board = { name: pool.name, priceMxn: pool.priceMxn, remaining, total, hitsLeft };

    if (pool.showShowcase && total) {
      // TODAS las cartas distintas del pool (el dueño las quiere siempre en el
      // carrusel, aunque ya hayan salido: `left` 0 = se marca "Ya salió").
      // Primero los hits, luego las buenas, luego el resto (máx. 24).
      const groups = new Map<string, MysteryShowcaseCard & { value: number }>();
      for (const c of all) {
        const key = `${c.cardId ?? `${c.code}|${c.name}`}`;
        const inPool = c.status === "AVAILABLE" ? 1 : 0;
        const group = groups.get(key);
        if (group) group.left += inPool;
        else {
          const { tier, valueMxn } = tierOf(c);
          groups.set(key, {
            key,
            name: c.name,
            code: c.code,
            imageUrl: c.imageUrl,
            tier,
            left: inPool,
            value: valueMxn ?? 0,
            ...(c.rarity === MYSTERY_PRODUCT_RARITY ? { product: true } : {}),
          });
        }
      }
      const rank = { hit: 0, good: 1, normal: 2 } as const;
      showcase = Array.from(groups.values())
        .sort((a, b) => rank[a.tier] - rank[b.tier] || b.value - a.value)
        .slice(0, 24)
        .map(({ value: _value, ...card }) => card);
    }
  }

  const packsByOrder = new Map<number, number>();
  for (const o of orders) packsByOrder.set(o.id, Math.min(MAX_PACKS_PER_ORDER, Math.max(1, o.quantity)));
  // Compras de prueba (sin orden): cuántos sobres trae por sus propios sorteos.
  for (const d of draws) {
    if (d.orderId < 0) packsByOrder.set(d.orderId, Math.max(packsByOrder.get(d.orderId) ?? 1, d.packIndex + 1));
  }
  const reveals: MysteryReveal[] = draws.map((d) => ({
    id: d.id,
    revealAt: d.revealAt.toISOString(),
    username: d.username,
    avatarUrl: d.avatarUrl,
    card: d.cardName
      ? { name: d.cardName, code: d.cardCode ?? "", imageUrl: d.imageUrl, rarity: d.rarity, alternateArt: d.alternateArt }
      : null,
    // Siempre se enseña el valor: el comprador toma captura de su carta y su precio.
    valueMxn: d.valueMxn,
    tier: d.tier === "hit" || d.tier === "good" ? d.tier : "normal",
    pack: d.packIndex + 1,
    packs: packsByOrder.get(d.orderId) ?? d.packIndex + 1,
    introMs: d.introMs,
    cardMs: d.cardMs,
    durationMs: d.durationMs,
  }));
  // Franja solo si está prendida (todo el lienzo = como siempre, sin campo).
  const layout = settings.layout.mode === "band" ? settings.layout : null;
  const mystery: LiveOverlayMystery = { board, showcase, reveals, videos, ...(layout ? { layout } : {}) };
  const signature = createHash("sha1").update(JSON.stringify(mystery)).digest("hex").slice(0, 10);
  return { mystery, signature };
}

async function priceMap(cardIds: (number | null)[]) {
  const ids = Array.from(new Set(cardIds.filter((id): id is number => typeof id === "number")));
  if (!ids.length) return new Map<number, number>();
  const cards = await prisma.card.findMany({ where: { id: { in: ids } }, select: { id: true, marketPrice: true } });
  return new Map(cards.filter((c) => c.marketPrice != null).map((c) => [c.id, Number(c.marketPrice)]));
}

// ─── Admin ──────────────────────────────────────────────────────────────────

export async function listMysteryPools() {
  const [pools, counts, stock] = await Promise.all([
    prisma.mysteryPool.findMany({ orderBy: [{ status: "asc" }, { createdAt: "desc" }] }),
    prisma.mysteryPoolCard.groupBy({ by: ["poolId", "status"], _count: { _all: true } }),
    listProductStock(PLATFORM),
  ]);
  const countMap = new Map<string, number>(counts.map((c) => [`${c.poolId}:${c.status}`, c._count._all]));
  return pools.map((pool) => {
    const of = (status: string) => countMap.get(`${pool.id}:${status}`) ?? 0;
    // Productos de Palmstreet cuyo nombre contiene el texto del pool (null = aún no hay lectura).
    const matched = stock.filter((p) => matchesMysteryProduct(p.title, pool.productMatch));
    const palmstreet = stock.length
      ? { quantity: matched.reduce((sum, p) => sum + p.quantity, 0), products: matched.map((p) => ({ title: p.title, quantity: p.quantity })) }
      : null;
    return { ...pool, available: of("AVAILABLE"), unverified: of("UNVERIFIED"), drawn: of("DRAWN"), palmstreet };
  });
}

/** Carga inicial de /studio/mystery compartiendo pools, conteos y stock con health (evita 4 queries duplicados). */
export async function getMysteryDashboard(overlayToken: string | null) {
  const [poolsRaw, counts, stock, settings] = await Promise.all([
    prisma.mysteryPool.findMany({ orderBy: [{ status: "asc" }, { createdAt: "desc" }] }),
    prisma.mysteryPoolCard.groupBy({ by: ["poolId", "status"], _count: { _all: true } }),
    listProductStock(PLATFORM),
    getMysterySettings(),
  ]);
  const countMap = new Map<string, number>(counts.map((c) => [`${c.poolId}:${c.status}`, c._count._all]));
  const pools = poolsRaw.map((pool) => {
    const of = (status: string) => countMap.get(`${pool.id}:${status}`) ?? 0;
    const matched = stock.filter((p) => matchesMysteryProduct(p.title, pool.productMatch));
    const palmstreet = stock.length
      ? { quantity: matched.reduce((sum, p) => sum + p.quantity, 0), products: matched.map((p) => ({ title: p.title, quantity: p.quantity })) }
      : null;
    return { ...pool, available: of("AVAILABLE"), unverified: of("UNVERIFIED"), drawn: of("DRAWN"), palmstreet };
  });
  const health = await getMysteryHealth(overlayToken, { pools: poolsRaw, countMap, stock });
  return { pools, settings, health };
}

const SPOT_SELECT = { id: true, page: true, row: true, column: true, list: { select: { id: true, name: true } } } as const;
type SpotRow = { id: number; page: number | null; row: number | null; column: number | null; list: { id: number; name: string } };
const spotOf = (lc: SpotRow | null | undefined) =>
  lc ? { listCardId: lc.id, listId: lc.list.id, listName: lc.list.name, page: lc.page, row: lc.row, column: lc.column } : null;

/** El pool con sus cartas (agrupadas por carta) y el registro de lo que salió. */
export async function getMysteryPool(poolId: number) {
  const [pool, cards, draws, rate, reserved] = await Promise.all([
    prisma.mysteryPool.findUnique({ where: { id: poolId } }),
    prisma.mysteryPoolCard.findMany({ where: { poolId }, orderBy: { id: "asc" }, include: { listCard: { select: SPOT_SELECT } } }),
    prisma.mysteryDraw.findMany({
      where: { poolId, NOT: testScope },
      orderBy: { createdAt: "desc" },
      take: 500,
      include: { poolCard: { select: { cardId: true, listCard: { select: SPOT_SELECT } } } },
    }),
    getUsdMxnRate()
      .then((r) => r.rate)
      .catch(() => null),
    // Dónde está cada carta en la carpeta: reservas del dueño para este pool
    // (`reserved:mystery-<poolId>`, ver lib/lists/claims.ts).
    prisma.userListClaim.findMany({
      where: { guestKey: `${RESERVED_KEY_PREFIX}mystery-${poolId}` },
      select: {
        status: true,
        listCard: { select: { cardId: true, page: true, row: true, column: true, list: { select: { id: true, name: true } } } },
      },
    }),
  ]);
  if (!pool) throw new MysteryError("Ese pool no existe", 404);
  const drawOrderIds = draws.length ? Array.from(new Set(draws.map((d) => d.orderId))) : [];
  const [prices, orders] = await Promise.all([
    priceMap(cards.map((c) => c.cardId)),
    drawOrderIds.length
      ? prisma.liveStreamOrder.findMany({
          where: { id: { in: drawOrderIds } },
          select: {
            id: true,
            orderNumber: true,
            externalOrderId: true,
            platformStatus: true,
            paymentStatus: true,
            saleType: true,
            productName: true,
            quantity: true,
            priceCents: true,
            currency: true,
            firstPurchase: true,
            origin: true,
            status: true,
            userId: true,
            createdAt: true,
          },
        })
      : Promise.resolve([]),
  ]);
  const orderOf = new Map(orders.map((o) => [o.id, o]));
  const spotsOf = new Map<number, { listId: number; listName: string; page: number | null; row: number | null; column: number | null }[]>();
  for (const r of reserved) {
    const lc = r.listCard;
    const list = spotsOf.get(lc.cardId) ?? [];
    list.push({ listId: lc.list.id, listName: lc.list.name, page: lc.page, row: lc.row, column: lc.column });
    spotsOf.set(lc.cardId, list);
  }
  // A quién le salió cada copia (para la cuadrícula).
  const winnerOf = new Map<number, { username: string; at: string; returned: boolean }>();
  for (const d of draws) {
    if (d.poolCardId && !winnerOf.has(d.poolCardId)) {
      winnerOf.set(d.poolCardId, { username: d.username, at: d.createdAt.toISOString(), returned: d.returnedAt != null });
    }
  }

  // Agrupar copias iguales (misma carta y valor) para la vista.
  type Group = {
    key: string;
    cardId: number | null;
    name: string;
    code: string;
    imageUrl: string | null;
    rarity: string | null;
    alternateArt: string | null;
    valueMxn: number | null;
    manualValue: boolean;
    tier: MysteryTier;
    available: number[];
    /** Copias cargadas que falta revisar en físico (no salen en sorteos). */
    pending: number[];
    drawn: number;
    winners: { username: string; at: string }[];
  };
  const groups = new Map<string, Group>();
  for (const c of cards) {
    const key = `${c.cardId ?? `${c.code}|${c.name}`}|${c.valueMxn ?? ""}`;
    let group = groups.get(key);
    if (!group) {
      const usd = c.cardId ? prices.get(c.cardId) : undefined;
      const valueMxn = c.valueMxn ?? (usd && rate ? Math.round(usd * rate) : null);
      group = {
        key,
        cardId: c.cardId,
        name: c.name,
        code: c.code,
        imageUrl: c.imageUrl,
        rarity: c.rarity,
        alternateArt: c.alternateArt,
        valueMxn,
        manualValue: c.valueMxn != null,
        tier: mysteryTier({ valueMxn, priceMxn: pool.priceMxn, rarity: c.rarity, alternateArt: c.alternateArt }),
        available: [],
        pending: [],
        drawn: 0,
        winners: [],
      };
      groups.set(key, group);
    }
    if (c.status === "AVAILABLE") group.available.push(c.id);
    else if (c.status === "UNVERIFIED") group.pending.push(c.id);
    else {
      group.drawn += 1;
      const w = winnerOf.get(c.id);
      if (w && !w.returned) group.winners.push({ username: w.username, at: w.at });
    }
  }

  // Revisión física: cada copia que aún no sale, con su lugar en la carpeta y
  // las alertas (misma carta varias veces, mismo código en otra versión,
  // mismo personaje). Ordenada como se recorre la carpeta.
  const live = cards.filter((c) => c.status !== "DRAWN");
  const countBy = (keyOf: (c: (typeof cards)[number]) => string) => {
    const m = new Map<string, Set<string>>();
    for (const c of live) {
      const k = keyOf(c);
      const set = m.get(k) ?? new Set<string>();
      set.add(`${c.id}|${c.cardId ?? ""}`);
      m.set(k, set);
    }
    return m;
  };
  const sameCard = countBy((c) => `${c.cardId ?? `${c.code}|${c.name}`}`);
  const versionsOf = new Map<string, Set<string>>();
  for (const c of live) versionsOf.set(c.code, (versionsOf.get(c.code) ?? new Set()).add(String(c.cardId ?? c.name)));
  const codesOfName = new Map<string, Set<string>>();
  for (const c of live) codesOfName.set(c.name, (codesOfName.get(c.name) ?? new Set()).add(c.code));
  const review = live
    .map((c) => {
      const tier = groups.get(`${c.cardId ?? `${c.code}|${c.name}`}|${c.valueMxn ?? ""}`)?.tier ?? "normal";
      const flags: ("same_card" | "same_code" | "same_name")[] = [];
      // Varios sobres sellados iguales es lo normal: sin avisos de repetidas.
      if (c.rarity !== MYSTERY_PRODUCT_RARITY) {
        if ((sameCard.get(`${c.cardId ?? `${c.code}|${c.name}`}`)?.size ?? 0) > 1) flags.push("same_card");
        if ((versionsOf.get(c.code)?.size ?? 0) > 1) flags.push("same_code");
        if ((codesOfName.get(c.name)?.size ?? 0) > 1) flags.push("same_name");
      }
      return {
        id: c.id,
        status: c.status,
        verifiedAt: c.verifiedAt?.toISOString() ?? null,
        name: c.name,
        code: c.code,
        imageUrl: c.imageUrl,
        rarity: c.rarity,
        alternateArt: c.alternateArt,
        valueMxn: c.valueMxn ?? (c.cardId && rate && prices.get(c.cardId) ? Math.round(prices.get(c.cardId)! * rate) : null),
        tier,
        spot: spotOf(c.listCard),
        flags,
      };
    })
    .sort(
      (a, b) =>
        (a.spot ? 0 : 1) - (b.spot ? 0 : 1) ||
        (a.spot?.listId ?? 0) - (b.spot?.listId ?? 0) ||
        (a.spot?.page ?? 0) - (b.spot?.page ?? 0) ||
        (a.spot?.row ?? 0) - (b.spot?.row ?? 0) ||
        (a.spot?.column ?? 0) - (b.spot?.column ?? 0) ||
        a.id - b.id
    );

  return {
    pool,
    rate,
    review,
    cards: Array.from(groups.values()).sort((a, b) => (b.valueMxn ?? 0) - (a.valueMxn ?? 0)),
    draws: draws.map((d) => {
      const order = orderOf.get(d.orderId);
      return {
        id: d.id,
        orderId: d.orderId,
        orderNumber: order?.orderNumber ?? null,
        voided: order ? isPlatformVoided(order) : false,
        order: order
          ? {
              externalOrderId: order.externalOrderId,
              productName: order.productName,
              quantity: order.quantity,
              paidMxn: order.priceCents != null && (order.currency ?? "MXN") === "MXN" ? order.priceCents / 100 : null,
              price: order.priceCents != null ? `${(order.priceCents / 100).toLocaleString("es-MX")} ${order.currency ?? ""}`.trim() : null,
              platformStatus: order.platformStatus,
              paymentStatus: order.paymentStatus,
              saleType: order.saleType,
              firstPurchase: order.firstPurchase,
              origin: order.origin,
              queueStatus: order.status,
              buyerId: order.userId,
              createdAt: order.createdAt.toISOString(),
            }
          : null,
        rarity: d.rarity,
        alternateArt: d.alternateArt,
        shownAt: d.shownAt?.toISOString() ?? null,
        replays: d.replays,
        // El lugar exacto de esa copia; los pools viejos (sin lugar) caen al de la reserva por carta.
        spots: d.poolCard?.listCard
          ? [spotOf(d.poolCard.listCard)!]
          : d.poolCard?.cardId
            ? (spotsOf.get(d.poolCard.cardId) ?? [])
            : [],
        packedAt: d.packedAt?.toISOString() ?? null,
        packIndex: d.packIndex,
        username: d.username,
        avatarUrl: d.avatarUrl,
        cardName: d.cardName,
        cardCode: d.cardCode,
        imageUrl: d.imageUrl,
        valueMxn: d.valueMxn,
        tier: d.tier,
        liveId: d.liveId,
        revealAt: d.revealAt.toISOString(),
        returnedAt: d.returnedAt?.toISOString() ?? null,
        returnReason: d.returnReason,
        createdAt: d.createdAt.toISOString(),
      };
    }),
  };
}

const clean = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");

export async function saveMysteryPool(input: {
  id?: number;
  name?: unknown;
  productMatch?: unknown;
  priceMxn?: unknown;
  showBoard?: unknown;
  showShowcase?: unknown;
}) {
  const data: Prisma.MysteryPoolUpdateInput = {};
  if (input.name !== undefined) {
    const name = clean(input.name, 80);
    if (!name) throw new MysteryError("Ponle nombre al pool");
    data.name = name;
  }
  if (input.productMatch !== undefined) {
    const match = clean(input.productMatch, 80);
    if (match.length < 3) throw new MysteryError("El texto del producto debe tener al menos 3 letras (ej. «Mystery Pack»)");
    data.productMatch = match;
  }
  if (input.priceMxn !== undefined) {
    const price = Math.round(Number(input.priceMxn));
    if (!Number.isFinite(price) || price < 1 || price > 100_000) throw new MysteryError("Precio inválido");
    data.priceMxn = price;
  }
  if (input.showBoard !== undefined) data.showBoard = input.showBoard === true;
  if (input.showShowcase !== undefined) data.showShowcase = input.showShowcase === true;

  if (input.id) return prisma.mysteryPool.update({ where: { id: input.id }, data });
  if (!data.name || !data.productMatch) throw new MysteryError("Falta nombre o texto del producto");
  return prisma.mysteryPool.create({
    data: {
      name: data.name as string,
      productMatch: data.productMatch as string,
      priceMxn: (data.priceMxn as number | undefined) ?? 100,
      showBoard: (data.showBoard as boolean | undefined) ?? false,
      showShowcase: (data.showShowcase as boolean | undefined) ?? false,
    },
  });
}

/** ACTIVE (pausa cualquier otro activo), DRAFT (pausado) o CLOSED. */
export async function setMysteryPoolStatus(poolId: number, status: "ACTIVE" | "DRAFT" | "CLOSED") {
  if (status === "ACTIVE") {
    const [available, unverified] = await Promise.all([
      prisma.mysteryPoolCard.count({ where: { poolId, status: "AVAILABLE" } }),
      prisma.mysteryPoolCard.count({ where: { poolId, status: "UNVERIFIED" } }),
    ]);
    if (unverified) {
      throw new MysteryError(
        `Faltan ${unverified} carta${unverified === 1 ? "" : "s"} por revisar en físico (Revisión física). Si alguna no está, quítala del pool.`,
        409
      );
    }
    if (!available) throw new MysteryError("Carga cartas antes de activarlo", 409);
    return prisma.$transaction([
      prisma.mysteryPool.updateMany({ where: { status: "ACTIVE", id: { not: poolId } }, data: { status: "DRAFT" } }),
      prisma.mysteryPool.updateMany({ where: { soldOutAt: { not: null }, id: { not: poolId } }, data: { soldOutAt: null } }),
      // activatedAt = la PRIMERA vez: al reactivarlo (tras pausarlo a mano)
      // también salen las compras que llegaron mientras estaba pausado (el
      // panel las enlista antes; las que ya resolvió se marcan «Ignorar»).
      prisma.mysteryPool.update({
        where: { id: poolId },
        data: { status: "ACTIVE", activatedAt: (await prisma.mysteryPool.findUnique({ where: { id: poolId }, select: { activatedAt: true } }))?.activatedAt ?? new Date(), soldOutAt: null },
      }),
    ]);
  }
  return prisma.mysteryPool.update({ where: { id: poolId }, data: { status, soldOutAt: null } });
}

export async function deleteMysteryPool(poolId: number) {
  await prisma.mysteryDraw.deleteMany({ where: { poolId, ...testScope } });
  const draws = await prisma.mysteryDraw.count({ where: { poolId } });
  if (draws) throw new MysteryError("Ya tiene sorteos: ciérralo en vez de borrarlo (el registro se queda)", 409);
  await prisma.mysteryPool.delete({ where: { id: poolId } });
}

/** Agrega `quantity` copias de una carta de la base. */
/**
 * La carpeta es el inventario: si la carta está en la carpeta con la que se
 * armó el pool (sin vender ni marcada faltante), cada copia tiene que entrar
 * DESDE su lugar, nunca del catálogo. Así una carta que la carpeta tiene 1 vez
 * no entra 2 veces al pool (pasó con Yamato ST09-012 el 2026-12-18: carpeta +
 * catálogo, se vendió dos veces). Pool sin cartas de carpeta = no aplica.
 * Devuelve el aviso por carta (las que no están en esa carpeta no salen).
 */
async function catalogCopyBlocked(poolId: number, cardIds: number[]) {
  const out = new Map<number, string>();
  const ids = Array.from(new Set(cardIds));
  if (!ids.length) return out;
  const linked = await prisma.mysteryPoolCard.findMany({
    where: { poolId, listCardId: { not: null } },
    select: { listCard: { select: { listId: true } } },
  });
  const folders = Array.from(new Set(linked.map((c) => c.listCard?.listId).filter((id): id is number => id != null)));
  if (!folders.length) return out;
  const rows = await prisma.userListCard.findMany({
    where: { cardId: { in: ids }, listId: { in: folders }, isSold: false, isMissing: false },
    select: { cardId: true, page: true, list: { select: { name: true } }, card: { select: { name: true, code: true } } },
    orderBy: { id: "asc" },
  });
  for (const row of rows) {
    if (out.has(row.cardId)) continue;
    const where = `${row.list.name}${row.page ? `, pág. ${row.page}` : ""}`;
    out.set(
      row.cardId,
      `${row.card.name} ${row.card.code} está en tu carpeta (${where}): agrégala desde la carpeta, no del catálogo. ` +
        "Si tienes otra copia, ponla en la carpeta primero."
    );
  }
  return out;
}

export async function addMysteryCards(poolId: number, cardId: number, quantity: number, valueMxn?: number | null) {
  const qty = Math.trunc(quantity);
  if (!(qty >= 1 && qty <= 200)) throw new MysteryError("Cantidad entre 1 y 200");
  const card = await prisma.card.findUnique({
    where: { id: cardId },
    select: { id: true, name: true, code: true, src: true, rarity: true, alternateArt: true },
  });
  if (!card) throw new MysteryError("Esa carta no existe", 404);
  const blocked = (await catalogCopyBlocked(poolId, [card.id])).get(card.id);
  if (blocked) throw new MysteryError(blocked, 409);
  const manual = valueMxn != null && Number.isFinite(valueMxn) && valueMxn > 0 ? Math.round(valueMxn) : null;
  await prisma.mysteryPoolCard.createMany({
    data: Array.from({ length: qty }, () => ({
      poolId,
      cardId: card.id,
      name: card.name,
      code: card.code,
      imageUrl: card.src,
      rarity: card.rarity,
      alternateArt: card.alternateArt,
      valueMxn: manual,
      // Sin lugar en una carpeta: igual hay que confirmarla en la mano.
      status: "UNVERIFIED",
    })),
  });
}

/**
 * Premios que no son cartas (sobres sellados de una expansión, etc.): nombre,
 * código corto opcional (sale grande en el overlay), imagen por link, valor en MXN
 * OPCIONAL (sin valor no sale «Vale ≈ $» en el overlay ni en /mystery; dueño
 * 2026-12-20) y cuántos hay. Entran listos para salir (el dueño escribió la cantidad que
 * tiene en la mano); no tienen lugar en una carpeta.
 */
export async function addMysteryProduct(
  poolId: number,
  input: { name?: unknown; code?: unknown; imageUrl?: unknown; valueMxn?: unknown; quantity?: unknown }
) {
  const name = clean(input.name, 80);
  const code = clean(input.code, 24).toUpperCase();
  const imageUrl = clean(input.imageUrl, 600);
  // Vacío / 0 = sin valor (no se muestra precio).
  const rawValue = input.valueMxn == null || input.valueMxn === "" ? 0 : Math.round(Number(input.valueMxn));
  const valueMxn = rawValue > 0 ? rawValue : null;
  const qty = Math.trunc(Number(input.quantity));
  if (name.length < 2) throw new MysteryError("Escribe el nombre (p. ej. «Sobre OP-13»)");
  if (!/^https:\/\/\S+$/i.test(imageUrl)) throw new MysteryError("La imagen debe ser un link https");
  if (!Number.isFinite(rawValue) || rawValue < 0 || rawValue > 100_000) throw new MysteryError("El valor en pesos no es válido");
  if (!(qty >= 1 && qty <= 200)) throw new MysteryError("Cantidad entre 1 y 200");
  const pool = await prisma.mysteryPool.findUnique({ where: { id: poolId }, select: { status: true } });
  if (!pool) throw new MysteryError("Ese pool no existe", 404);
  if (pool.status === "CLOSED") throw new MysteryError("Este pool está cerrado", 409);
  const now = new Date();
  await prisma.mysteryPoolCard.createMany({
    data: Array.from({ length: qty }, () => ({
      poolId,
      cardId: null,
      name,
      code,
      imageUrl,
      rarity: MYSTERY_PRODUCT_RARITY,
      alternateArt: null,
      valueMxn,
      status: "AVAILABLE",
      verifiedAt: now,
    })),
  });
  return qty;
}

/** Quita copias que aún no salen (las que salieron se quedan en el registro). */
export async function removeMysteryCards(poolId: number, ids: number[], count: number) {
  const pick = ids.slice(0, Math.max(0, Math.trunc(count)));
  if (!pick.length) return 0;
  // Con el candado del pool: no se borra una carta a la mitad de un sorteo.
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "MysteryPool" WHERE id = ${poolId} FOR UPDATE`;
    const gone = await tx.mysteryPoolCard.findMany({
      where: { poolId, id: { in: pick }, status: { in: ["AVAILABLE", "UNVERIFIED"] } },
      select: { id: true, listCardId: true },
    });
    if (!gone.length) return 0;
    await tx.mysteryPoolCard.deleteMany({ where: { id: { in: gone.map((c) => c.id) } } });
    // La carta vuelve a estar libre en la carpeta.
    const listCardIds = gone.map((c) => c.listCardId).filter((id): id is number => id !== null);
    if (listCardIds.length) {
      await tx.userListClaim.updateMany({
        where: { listCardId: { in: listCardIds }, status: "ACTIVE", guestKey: reservedKeyOf(poolId) },
        data: { status: "RELEASED", closedAt: new Date() },
      });
    }
    return gone.length;
  });
}

/**
 * Pool terminado (pausado o cerrado): las cartas que no salieron se quitan del
 * pool y vuelven a estar libres en su carpeta. Un pool activo no (se venderían).
 */
export async function releaseMysteryLeftovers(poolId: number) {
  const pool = await prisma.mysteryPool.findUnique({ where: { id: poolId }, select: { status: true } });
  if (!pool) throw new MysteryError("Ese pool no existe", 404);
  if (pool.status === "ACTIVE") throw new MysteryError("Pausa o cierra el pool antes de regresar sus cartas a la carpeta", 409);
  const left = await prisma.mysteryPoolCard.findMany({
    where: { poolId, status: { in: ["AVAILABLE", "UNVERIFIED"] } },
    select: { id: true },
  });
  return removeMysteryCards(poolId, left.map((c) => c.id), left.length);
}

/**
 * Revisión física: el dueño confirma que tiene la copia en la mano (pasa a
 * AVAILABLE y puede salir) o lo deshace (vuelve a UNVERIFIED: ya no sale).
 */
export async function verifyMysteryCards(poolId: number, ids: number[], verified: boolean) {
  if (!ids.length) return 0;
  if (verified) {
    // Copias del catálogo (sin lugar) de una carta que SÍ está en la carpeta: no se
    // confirman; la copia de verdad entra desde su lugar.
    const loose = await prisma.mysteryPoolCard.findMany({
      where: { poolId, id: { in: ids }, status: "UNVERIFIED", listCardId: null, cardId: { not: null } },
      select: { cardId: true },
    });
    const blocked = await catalogCopyBlocked(poolId, loose.map((c) => c.cardId!));
    const first = Array.from(blocked.values())[0];
    if (first) throw new MysteryError(first, 409);
  }
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "MysteryPool" WHERE id = ${poolId} FOR UPDATE`;
    const r = await tx.mysteryPoolCard.updateMany({
      where: { poolId, id: { in: ids }, status: verified ? "UNVERIFIED" : "AVAILABLE" },
      data: verified ? { status: "AVAILABLE", verifiedAt: new Date() } : { status: "UNVERIFIED", verifiedAt: null },
    });
    return r.count;
  });
}

/** Lista de empaque: marcar que la carta de ese sobre ya se separó para el comprador. */
export async function packMysteryDraw(drawId: number, packed: boolean) {
  const r = await prisma.mysteryDraw.updateMany({
    where: { id: drawId, poolCardId: { not: null }, returnedAt: null },
    data: { packedAt: packed ? new Date() : null },
  });
  if (!r.count) throw new MysteryError("Ese sobre no tiene carta para empacar", 409);
}

/** «Empacar todo» de un comprador (o deshacerlo): varios sobres de una vez. */
export async function packMysteryDraws(drawIds: number[], packed: boolean) {
  if (!drawIds.length) throw new MysteryError("Elige qué empacar");
  const r = await prisma.mysteryDraw.updateMany({
    where: { id: { in: drawIds }, poolCardId: { not: null }, returnedAt: null, packedAt: packed ? null : { not: null } },
    data: { packedAt: packed ? new Date() : null },
  });
  return r.count;
}

/** Carpetas del dueño (inventario físico) para elegir de dónde armar el pool. */
export async function listFoldersForMystery(userId: number | null) {
  // Sin id de usuario en la sesión: las carpetas de los ADMIN (el inventario de la tienda).
  const lists = await prisma.userList.findMany({
    where: { isCollection: false, ...(userId ? { userId } : { user: { role: "ADMIN" } }) },
    select: { id: true, name: true, _count: { select: { cards: true } } },
    orderBy: { updatedAt: "desc" },
    take: 100,
  });
  return lists.map((l) => ({ id: l.id, name: l.name, cards: l._count.cards }));
}

/**
 * Cartas de una carpeta para cargarlas al pool desde su lugar exacto.
 * `state`: libre | apartada (alguien la apartó) | vendida | falta | en_pool | varias (fila con cantidad > 1).
 */
export async function listFolderCardsForMystery(listId: number, query: string) {
  const q = query.trim();
  const code = q.toUpperCase().replace(/\s+/g, "");
  const [list, rows, rate] = await Promise.all([
    prisma.userList.findUnique({ where: { id: listId }, select: { id: true, name: true } }),
    prisma.userListCard.findMany({
      where: {
        listId,
        ...(q
          ? { card: { OR: [{ code: { contains: code, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] } }
          : {}),
      },
      orderBy: [{ page: "asc" }, { row: "asc" }, { column: "asc" }, { id: "asc" }],
      // Toda la carpeta (el armador filtra y suma en el navegador).
      take: q ? 300 : 3000,
      select: {
        id: true,
        page: true,
        row: true,
        column: true,
        quantity: true,
        isSold: true,
        isMissing: true,
        card: { select: { id: true, name: true, code: true, src: true, rarity: true, alternateArt: true, region: true, marketPrice: true } },
        claims: { where: { status: { in: ["ACTIVE", "WAITING", "PAID"] } }, select: { guestKey: true, name: true } },
        mysteryCard: { select: { poolId: true, status: true } },
      },
    }),
    getUsdMxnRate()
      .then((r) => r.rate)
      .catch(() => null),
  ]);
  if (!list) throw new MysteryError("Esa carpeta no existe", 404);
  return {
    list,
    cards: rows.map((r) => {
      const usd = r.card.marketPrice != null ? Number(r.card.marketPrice) : null;
      const state = r.isSold
        ? "vendida"
        : r.mysteryCard
          ? "en_pool"
          : r.isMissing
            ? "falta"
            : r.claims.length
              ? "apartada"
              : r.quantity > 1
                ? "varias"
                : "libre";
      return {
        listCardId: r.id,
        page: r.page,
        row: r.row,
        column: r.column,
        quantity: r.quantity,
        cardId: r.card.id,
        name: r.card.name,
        code: r.card.code,
        imageUrl: r.card.src,
        rarity: r.card.rarity,
        alternateArt: r.card.alternateArt,
        region: r.card.region,
        valueMxn: usd && rate ? Math.round(usd * rate) : null,
        state,
        claimedBy: r.claims[0]?.name ?? null,
        inPool: r.mysteryCard ? r.mysteryCard.poolId : null,
      };
    }),
  };
}

/**
 * Carga copias al pool desde su lugar exacto en la carpeta y las aparta ahí
 * («Reservada para <pool>»: nadie más la aparta). Entran por revisar.
 * Rechaza todo si alguna no está libre (vendida, falta, apartada, ya en un
 * pool, o una fila con varias copias: sepáralas en la carpeta).
 */
export async function addMysteryCardsFromList(poolId: number, listCardIds: number[]) {
  const ids = Array.from(new Set(listCardIds));
  if (!ids.length) throw new MysteryError("Elige cartas de la carpeta");
  const pool = await prisma.mysteryPool.findUnique({ where: { id: poolId }, select: { id: true, name: true } });
  if (!pool) throw new MysteryError("Ese pool no existe", 404);
  return prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM "MysteryPool" WHERE id = ${poolId} FOR UPDATE`;
      // Bloquear las filas de la carpeta: nadie las aparta mientras se cargan.
      await tx.$queryRaw`SELECT id FROM "UserListCard" WHERE id IN (${Prisma.join(ids)}) FOR UPDATE`;
      const rows = await tx.userListCard.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          listId: true,
          quantity: true,
          isSold: true,
          isMissing: true,
          page: true,
          row: true,
          column: true,
          customPrice: true,
          customCurrency: true,
          card: { select: { id: true, name: true, code: true, src: true, rarity: true, alternateArt: true, midPrice: true, marketPrice: true, priceCurrency: true } },
          claims: { where: { status: { in: ["ACTIVE", "WAITING", "PAID"] } }, select: { id: true } },
          mysteryCard: { select: { id: true } },
        },
      });
      if (rows.length !== ids.length) throw new MysteryError("Alguna carta ya no está en la carpeta", 404);
      const where = (r: (typeof rows)[number]) => `${r.card.code} (pág. ${r.page ?? "?"} fila ${r.row ?? "?"} col. ${r.column ?? "?"})`;
      for (const r of rows) {
        if (r.mysteryCard) throw new MysteryError(`${where(r)} ya está en un pool`, 409);
        if (r.isSold) throw new MysteryError(`${where(r)} ya se vendió`, 409);
        if (r.isMissing) throw new MysteryError(`${where(r)} está marcada como faltante`, 409);
        if (r.claims.length) throw new MysteryError(`${where(r)} está apartada`, 409);
        if (r.quantity !== 1) throw new MysteryError(`${where(r)} tiene ${r.quantity} copias en un solo lugar: sepáralas en la carpeta`, 409);
      }
      const now = new Date();
      // La carpeta es el inventario: lo que viene de ahí entra listo para salir.
      // Solo si la misma carta queda 2+ veces en el pool (lo de Mr.2: dos filas,
      // una carta física) se pide confirmar a mano.
      const cardIds = rows.map((r) => r.card.id);
      const already = await tx.mysteryPoolCard.groupBy({
        by: ["cardId"],
        where: { poolId, cardId: { in: cardIds }, status: { not: "DRAWN" } },
        _count: { _all: true },
      });
      const copies = new Map<number, number>(already.map((g) => [g.cardId as number, g._count._all]));
      for (const id of cardIds) copies.set(id, (copies.get(id) ?? 0) + 1);
      const poolName = pool.name.slice(0, 40);
      const reservedKey = reservedKeyOf(poolId);
      await tx.mysteryPoolCard.createMany({
        data: rows.map((r) => {
          const repeated = (copies.get(r.card.id) ?? 0) > 1;
          return {
            poolId,
            cardId: r.card.id,
            name: r.card.name,
            code: r.card.code,
            imageUrl: r.card.src,
            rarity: r.card.rarity,
            alternateArt: r.card.alternateArt,
            listCardId: r.id,
            status: repeated ? "UNVERIFIED" : "AVAILABLE",
            verifiedAt: repeated ? null : now,
          };
        }),
      });
      await tx.userListClaim.createMany({
        data: rows.map((r) => {
          const { price, currency } = priceOf(r);
          return {
            listId: r.listId,
            listCardId: r.id,
            userId: null,
            guestKey: reservedKey,
            name: poolName,
            contact: RESERVED_CONTACT,
            status: "ACTIVE",
            activatedAt: now,
            price: price === null ? null : new Prisma.Decimal(price),
            currency,
          };
        }),
      });
      return rows.length;
    },
    { maxWait: 20_000, timeout: 20_000 }
  );
}

export async function setMysteryCardValue(poolId: number, ids: number[], valueMxn: number | null) {
  const value = valueMxn != null && Number.isFinite(valueMxn) && valueMxn > 0 ? Math.round(valueMxn) : null;
  await prisma.mysteryPoolCard.updateMany({ where: { poolId, id: { in: ids } }, data: { valueMxn: value } });
}

/** Devuelve la carta de un sobre al pool (orden cancelada, error). El registro queda marcado. */
export async function returnMysteryDraw(drawId: number, reason: "manual" | "cancelada" | "reembolsada" = "manual") {
  const found = await prisma.mysteryDraw.findUnique({ where: { id: drawId }, select: { poolId: true } });
  if (!found) throw new MysteryError("Ese sorteo no existe", 404);
  return prisma.$transaction(async (tx) => {
    // Mismo candado que el sorteo: dos devoluciones a la vez (botón + aviso de
    // Palmstreet) no pueden regresar dos veces una carta que ya volvió a salir.
    await tx.$queryRaw`SELECT id FROM "MysteryPool" WHERE id = ${found.poolId} FOR UPDATE`;
    const draw = await tx.mysteryDraw.findUnique({ where: { id: drawId } });
    if (!draw) throw new MysteryError("Ese sorteo no existe", 404);
    if (draw.returnedAt) return draw;
    if (draw.poolCardId) {
      const back = await tx.mysteryPoolCard.update({ where: { id: draw.poolCardId }, data: { status: "AVAILABLE" } });
      await unmarkFolderSold(tx, draw.poolId, back.listCardId);
      // Se había pausado solo por agotarse y regresó una carta: vuelve a vender.
      await tx.mysteryPool.updateMany({
        where: { id: draw.poolId, status: "DRAFT", soldOutAt: { not: null } },
        data: { status: "ACTIVE", soldOutAt: null },
      });
    }
    return tx.mysteryDraw.update({
      where: { id: drawId },
      data: { returnedAt: new Date(), returnReason: draw.poolCardId ? reason : "reembolsada" },
    });
  });
}

/**
 * El dueño ya resolvió a mano una compra que llegó sin sorteo (la reembolsó o
 * se la dio): queda registrada como "ignorada" y nunca saca carta después.
 */
export async function dismissMysteryOrder(orderId: number) {
  const order = await prisma.liveStreamOrder.findUnique({ where: { id: orderId } });
  if (!order) throw new MysteryError("Esa orden no existe", 404);
  const pools = await prisma.mysteryPool.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, productMatch: true } });
  const pool = pools.find((p) => matchesMysteryProduct(order.productName, p.productMatch));
  if (!pool) throw new MysteryError("Esa orden no es de ningún pool", 409);
  const now = new Date();
  const packs = Math.min(MAX_PACKS_PER_ORDER, Math.max(1, order.quantity));
  await prisma.mysteryDraw.createMany({
    data: Array.from({ length: packs }, (_, packIndex) => ({
      poolId: pool.id,
      orderId: order.id,
      packIndex,
      platform: order.platform,
      liveId: order.liveId,
      username: order.username,
      userId: order.userId,
      avatarUrl: order.avatarUrl,
      revealAt: now,
      shownAt: now,
      returnedAt: now,
      returnReason: "ignorada",
    })),
    skipDuplicates: true,
  });
}

/** Sandbox: borra los sorteos de prueba y regresa sus cartas al pool. */
export async function resetSandboxMysteryDraws() {
  const draws = await prisma.mysteryDraw.findMany({ where: { liveId: LIVE_SANDBOX_LIVE_ID }, select: { id: true, poolCardId: true, returnedAt: true } });
  const cardIds = draws.filter((d) => d.poolCardId && !d.returnedAt).map((d) => d.poolCardId!);
  await prisma.$transaction([
    prisma.mysteryPoolCard.updateMany({ where: { id: { in: cardIds } }, data: { status: "AVAILABLE" } }),
    prisma.mysteryDraw.deleteMany({ where: { id: { in: draws.map((d) => d.id) } } }),
  ]);
  return draws.length;
}

/** Buscar cartas de la base para cargarlas al pool (código o nombre). */
export async function searchCardsForMystery(query: string, region: string | null) {
  const q = query.trim();
  if (q.length < 2) return [];
  const code = q.toUpperCase().replace(/\s+/g, "");
  const looksLikeCode = /^[A-Z]{1,4}\d{0,3}-?\d{0,3}$/.test(code) && /\d/.test(code);
  const cards = await prisma.card.findMany({
    where: {
      ...(looksLikeCode ? { code: { contains: code, mode: "insensitive" } } : { name: { contains: q, mode: "insensitive" } }),
      ...(region ? { region } : {}),
    },
    select: {
      id: true,
      name: true,
      code: true,
      src: true,
      rarity: true,
      alternateArt: true,
      region: true,
      marketPrice: true,
      sets: { take: 1, select: { set: { select: { title: true } } } },
    },
    orderBy: [{ code: "asc" }, { id: "asc" }],
    take: 60,
  });
  return cards.map((c) => ({
    id: c.id,
    name: c.name,
    code: c.code,
    imageUrl: c.src,
    rarity: c.rarity,
    alternateArt: c.alternateArt,
    region: c.region,
    setTitle: c.sets[0]?.set.title ?? null,
    marketPriceUsd: c.marketPrice == null ? null : Number(c.marketPrice),
  }));
}

// ─── Salud del live 24/7 (panel de /studio/mystery) ─────────────────────────

/** Una lectura del stock más vieja que esto ya no es confiable (extensión cerrada). */
const STOCK_STALE_MS = 15 * 60_000;

/**
 * Stock en Palmstreet vs cartas del pool que recibe las compras.
 *  - over:  Palmstreet puede vender más sobres que cartas → esas compras saldrían
 *           "sin carta" (reembolso). Lo grave.
 *  - under: Palmstreet se agota antes que el pool (sobran cartas sin vender).
 *  - no_match: ningún producto de Palmstreet contiene el texto del pool.
 *  - no_data: la extensión aún no ha leído los Listings.
 * La lectura es de hace unos minutos: las cartas que salieron DESPUÉS de leerla
 * se suman al pool para comparar contra la misma hora.
 */
export type MysteryStockCheck = {
  poolId: number;
  poolName: string;
  productMatch: string;
  state: "ok" | "over" | "under" | "no_match" | "no_data";
  stale: boolean;
  seenAt: string | null;
  palmstreet: number;
  pool: number;
  diff: number;
  products: { title: string; quantity: number; availability: string | null; visibility: string | null }[];
};

type PreloadedStockContext = {
  pools?: Awaited<ReturnType<typeof prisma.mysteryPool.findMany>>;
  countMap?: Map<string, number>;
  stock?: Awaited<ReturnType<typeof listProductStock>>;
};

export async function getMysteryStockCheck(preloaded?: PreloadedStockContext): Promise<MysteryStockCheck | null> {
  const pool = preloaded?.pools
    ? preloaded.pools.find((p) => p.status === "ACTIVE") ??
      preloaded.pools
        .filter((p) => p.status === "DRAFT" && p.soldOutAt != null)
        .sort((a, b) => (b.soldOutAt?.getTime() ?? 0) - (a.soldOutAt?.getTime() ?? 0))[0] ??
      null
    : await receivingMysteryPool();
  if (!pool) return null;
  const [stock, available] = await Promise.all([
    preloaded?.stock ? Promise.resolve(preloaded.stock) : listProductStock(PLATFORM),
    preloaded?.countMap
      ? Promise.resolve(preloaded.countMap.get(`${pool.id}:AVAILABLE`) ?? 0)
      : prisma.mysteryPoolCard.count({ where: { poolId: pool.id, status: "AVAILABLE" } }),
  ]);
  const base = { poolId: pool.id, poolName: pool.name, productMatch: pool.productMatch, pool: available };
  if (!stock.length) return { ...base, state: "no_data", stale: true, seenAt: null, palmstreet: 0, diff: 0, products: [] };
  const seen = new Date(Math.max(...stock.map((p) => p.seenAt.getTime())));
  const stale = Date.now() - seen.getTime() > STOCK_STALE_MS;
  const matched = stock.filter((p) => matchesMysteryProduct(p.title, pool.productMatch));
  const products = matched.map((p) => ({ title: p.title, quantity: p.quantity, availability: p.availability, visibility: p.visibility }));
  if (!matched.length) return { ...base, state: "no_match", stale, seenAt: seen.toISOString(), palmstreet: 0, diff: 0, products };
  const palmstreet = matched.reduce((sum, p) => sum + p.quantity, 0);
  const drawnSince = await prisma.mysteryDraw.count({
    where: { poolId: pool.id, poolCardId: { not: null }, returnedAt: null, createdAt: { gt: seen } },
  });
  const diff = palmstreet - (available + drawnSince);
  return { ...base, state: diff > 0 ? "over" : diff < 0 ? "under" : "ok", stale, seenAt: seen.toISOString(), palmstreet, diff, products };
}

/** Una compra del producto que no sacó carta (no había pool recibiendo). */
export type MysteryUnhandledOrder = { id: number; username: string; productName: string; quantity: number; createdAt: string };

/**
 * Lo que el dueño tiene que ver al volver (nadie está en el live 24/7):
 *  - compras del producto de algún pool que no sacaron carta (pool pausado a
 *    mano o cerrado: el sistema no decide por él → revisar y reembolsar),
 *  - revelados que el overlay nunca mostró ni en sus repeticiones,
 *  - si la extensión (lector del chat) y el overlay de OBS siguen vivos.
 */
export async function getMysteryHealth(overlayToken: string | null, preloaded?: PreloadedStockContext) {
  // (overlayToken = getLiveOverlayToken(): en el sandbox ya trae "-sandbox")
  const sandbox = isLiveSandbox();
  const since = new Date(Date.now() - LOOKBACK_MS);
  const pools = preloaded?.pools ?? (await prisma.mysteryPool.findMany({ select: { productMatch: true } }));
  const needles = Array.from(new Set(pools.map((p) => p.productMatch.trim()).filter(Boolean)));

  const loadUnhandled = async (): Promise<MysteryUnhandledOrder[]> => {
    if (!needles.length) return [];
    const orders = await prisma.liveStreamOrder.findMany({
      where: {
        platform: PLATFORM,
        createdAt: { gte: since },
        OR: needles.map((n) => ({ productName: { contains: n, mode: "insensitive" as const } })),
        ...orderScope(sandbox),
      },
      select: { id: true, username: true, productName: true, quantity: true, createdAt: true, platformStatus: true, paymentStatus: true },
      orderBy: { createdAt: "desc" },
      take: 300,
    });
    const candidates = orders.filter((o) => !isPlatformVoided(o) && needles.some((n) => matchesMysteryProduct(o.productName, n)));
    if (!candidates.length) return [];
    const withDraws = new Set(
      (
        await prisma.mysteryDraw.findMany({
          where: { orderId: { in: candidates.map((o) => o.id) } },
          select: { orderId: true },
          distinct: ["orderId"],
        })
      ).map((d) => d.orderId)
    );
    return candidates
      .filter((o) => !withDraws.has(o.id))
      .slice(0, 50)
      .map((o) => ({ id: o.id, username: o.username, productName: o.productName, quantity: o.quantity, createdAt: o.createdAt.toISOString() }));
  };

  const [unhandled, missedReveals, live, overlay, stock] = await Promise.all([
    loadUnhandled(),
    prisma.mysteryDraw.count({
      where: {
        returnedAt: null,
        shownAt: null,
        revealAt: { lt: new Date(Date.now() - MYSTERY_MAX_REVEAL_MS) },
        createdAt: { gte: new Date(Date.now() - 7 * 24 * 3600_000) },
        ...liveScope(sandbox),
        NOT: testScope, // las pruebas se ven en un iframe: nunca se confirman
      },
    }),
    sandbox
      ? Promise.resolve(null)
      : prisma.liveStreamLive.findFirst({
          // La extensión de Chrome = Palmstreet (los lives de TikTok llegan por el worker).
          where: { platform: "palmstreet", liveId: { not: LIVE_SANDBOX_LIVE_ID } },
          orderBy: { lastSeenAt: "desc" },
          select: { liveId: true, lastSeenAt: true, endedAt: true },
        }),
    overlayToken
      ? prisma.liveOverlayState.findUnique({
          where: { token: overlayToken },
          select: { mainSeenAt: true },
        })
      : Promise.resolve(null),
    getMysteryStockCheck(preloaded).catch(() => null),
  ]);
  return {
    unhandled,
    missedReveals,
    stock,
    extension: live ? { liveId: live.liveId, lastSeenAt: live.lastSeenAt.toISOString(), endedAt: live.endedAt?.toISOString() ?? null } : null,
    overlaySeenAt: overlay?.mainSeenAt?.toISOString() ?? null,
  };
}

// ─── Compras de prueba (/studio/mystery → Overlay) ─────────────────────────

export type MysteryTestTier = "random" | MysteryTier | "empty" | "product";
const TEST_TIERS: MysteryTestTier[] = ["random", "normal", "good", "hit", "empty", "product"];
/** Las pruebas viejas se borran solas (no estorban en la fila de la vista previa). */
const TEST_KEEP_MS = 10 * 60_000;
const TEST_NAMES = [
  "luffy_fan", "zoro_sensei", "nami_money", "sanji_cook", "usopp_king", "chopper_md", "robin_reads", "franky_super",
  "brook_yohoho", "jinbe_wave", "law_room", "ace_fire", "shanks_red", "hancock_love", "yamato_oni", "kid_magnet",
];

type TestCard = {
  name: string;
  code: string;
  imageUrl: string | null;
  rarity: string | null;
  alternateArt: string | null;
  valueMxn: number | null;
  tier: MysteryTier;
};

/** Cartas para las pruebas: las del pool (sin tocarlas) o, si está vacío, unas del catálogo. */
/** La carta que el dueño eligió para la prueba (pestaña Overlay → «Elegir carta»). */
type TestPick = { code: string; name: string; alternateArt: string | null };

const testPickOf = (value: unknown): TestPick | null => {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (typeof v.code !== "string" || typeof v.name !== "string" || !v.code.trim() || !v.name.trim()) return null;
  return { code: v.code.slice(0, 40), name: v.name.slice(0, 200), alternateArt: typeof v.alternateArt === "string" ? v.alternateArt.slice(0, 80) : null };
};

async function testCardsFor(pool: { id: number; priceMxn: number }, only?: TestPick | null): Promise<TestCard[]> {
  const rate = await getUsdMxnRate()
    .then((r) => r.rate)
    .catch(() => null);
  const inPool = await prisma.mysteryPoolCard.findMany({
    where: { poolId: pool.id, ...(only ? { code: only.code, name: only.name, alternateArt: only.alternateArt } : {}) },
    select: { cardId: true, name: true, code: true, imageUrl: true, rarity: true, alternateArt: true, valueMxn: true },
    take: only ? 1 : 400,
  });
  if (only && !inPool.length) throw new MysteryError("Esa carta ya no está en el pool", 404);
  type Row = Omit<TestCard, "tier" | "valueMxn"> & { cardId: number | null; manual: number | null };
  let rows: Row[] = [];
  let prices = new Map<number, number>();
  if (inPool.length) {
    prices = await priceMap(inPool.map((c) => c.cardId));
    rows = inPool.map(({ valueMxn, ...c }) => ({ ...c, manual: valueMxn }));
  } else {
    const where: Prisma.CardWhereInput = { marketPrice: { gt: 0 }, src: { not: "" } };
    const total = await prisma.card.count({ where });
    const cards = await prisma.card.findMany({
      where,
      select: { id: true, name: true, code: true, src: true, rarity: true, alternateArt: true, marketPrice: true },
      skip: total > 80 ? randomInt(total - 80) : 0,
      take: 80,
    });
    for (const c of cards) if (c.marketPrice != null) prices.set(c.id, Number(c.marketPrice));
    rows = cards.map((c) => ({ cardId: c.id, name: c.name, code: c.code, imageUrl: c.src, rarity: c.rarity, alternateArt: c.alternateArt, manual: null }));
  }
  return rows.map((c) => {
    const usd = c.cardId ? prices.get(c.cardId) : null;
    const valueMxn = c.manual != null && c.manual > 0 ? c.manual : usd && rate ? Math.round(usd * rate) : null;
    return {
      name: c.name,
      code: c.code,
      imageUrl: c.imageUrl,
      rarity: c.rarity,
      alternateArt: c.alternateArt,
      valueMxn,
      tier: mysteryTier({ valueMxn, priceMxn: pool.priceMxn, rarity: c.rarity, alternateArt: c.alternateArt }),
    };
  });
}

async function pruneMysteryTests() {
  await prisma.mysteryDraw.deleteMany({ where: { ...testScope, revealAt: { lt: new Date(Date.now() - TEST_KEEP_MS) } } });
}

/**
 * Compras falsas para ver las animaciones: `buyers` compras seguidas de `packs`
 * sobres cada una. Van a la fila de la vista previa (y, con `obs`, también al
 * overlay de OBS, detrás de lo real). No sacan cartas del pool, no crean
 * órdenes, no salen en Ventas, Resultados, Empaque ni salud.
 */
export async function createMysteryTestPurchases(input: {
  poolId: number;
  buyers?: unknown;
  packs?: unknown;
  tier?: unknown;
  obs?: unknown;
  /** Una carta exacta del pool (sale con su nivel real): 1 compra de 1 sobre. */
  card?: unknown;
}) {
  const clamp = (v: unknown, max: number) => Math.min(max, Math.max(1, Math.trunc(Number(v ?? 1)) || 1));
  const chosen = testPickOf(input.card);
  const buyers = chosen ? 1 : clamp(input.buyers, 10);
  const packs = chosen ? 1 : clamp(input.packs, 10);
  if (buyers * packs > 30) throw new MysteryError("Máximo 30 sobres por prueba");
  const tier = chosen ? "random" : TEST_TIERS.includes(input.tier as MysteryTestTier) ? (input.tier as MysteryTestTier) : "random";
  const obs = input.obs === true;
  const pool = await prisma.mysteryPool.findUnique({ where: { id: input.poolId }, select: { id: true, priceMxn: true } });
  if (!pool) throw new MysteryError("Ese pool no existe", 404);
  if (obs) {
    // Al aire, una prueba en OBS parecería que regalamos una carta/producto que no salió (decisión del dueño).
    const onAir = await prisma.liveStreamLive.count({
      where: { endedAt: null, lastSeenAt: { gte: new Date(Date.now() - LIVE_STREAM_ONLINE_MS) }, liveId: { not: LIVE_SANDBOX_LIVE_ID } },
    });
    if (onAir) throw new MysteryError("Estás al aire: prueba solo en la vista previa (en OBS parecería que esa carta salió de verdad)", 409);
    const pending = await prisma.mysteryDraw.count({ where: { returnedAt: null, revealAt: { gt: new Date() }, ...liveScope(false) } });
    if (pending) throw new MysteryError("Hay sobres reales en la fila de OBS: espera a que salgan para probar ahí", 409);
  }
  await pruneMysteryTests();

  const [settings, cards] = await Promise.all([getMysterySettings(), tier === "empty" ? Promise.resolve([]) : testCardsFor(pool, chosen)]);
  if (tier !== "empty" && !cards.length) throw new MysteryError("No encontré cartas para la prueba", 409);
  const products = cards.filter((c) => isMysteryProduct(c));
  if (tier === "product" && !products.length)
    throw new MysteryError("Este pool no tiene productos: agrégalos en Agregar → Sobres y productos", 409);
  const configured = Object.keys(settings.videos).length ? settings.videos : null;
  // Mismos tiempos que pintará el overlay: la vista previa siempre con videos; OBS solo si están prendidos.
  const videos = obs && !settings.videosEnabled ? null : configured;
  const pick = (): TestCard | null => {
    if (tier === "empty") return null;
    // Un producto al azar del pool, con su nivel real (según el valor que le pusiste).
    if (tier === "product") return products[randomInt(products.length)];
    const matching = tier === "random" ? cards : cards.filter((c) => c.tier === tier);
    const from = matching.length ? matching : cards; // sin una de ese nivel: cualquiera con ese efecto
    const card = from[randomInt(from.length)];
    return tier === "random" ? card : { ...card, tier };
  };

  const created = await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${QUEUE_LOCK})`;
      const now = Date.now();
      // Las de OBS van detrás de todo lo que pinta OBS.
      const lead = mysteryLeadMs(videos);
      const preview = await queueState(tx, true, now, lead);
      let at = Math.max(preview.at, obs ? (await queueState(tx, false, now, lead)).at : 0);
      let count = 0;
      const offset = randomInt(TEST_NAMES.length);
      for (let b = 0; b < buyers; b += 1) {
        const orderId = -(randomInt(1, 2_000_000_000));
        const username = TEST_NAMES[(offset + b) % TEST_NAMES.length];
        for (let packIndex = 0; packIndex < packs; packIndex += 1) {
          const card = pick();
          const cardTier: MysteryTier = card?.tier ?? "normal";
          const timing = mysteryTiming(videos, { tier: cardTier, hasCard: Boolean(card) });
          await tx.mysteryDraw.create({
            data: {
              poolId: pool.id,
              poolCardId: null,
              cardName: card?.name ?? null,
              cardCode: card?.code ?? null,
              imageUrl: card?.imageUrl ?? null,
              rarity: card?.rarity ?? null,
              alternateArt: card?.alternateArt ?? null,
              orderId,
              packIndex,
              platform: obs ? "test-obs" : "test",
              liveId: LIVE_SANDBOX_LIVE_ID,
              username,
              valueMxn: card?.valueMxn ?? null,
              tier: cardTier,
              revealAt: new Date(at),
              introMs: timing.introMs,
              cardMs: timing.cardMs,
              durationMs: timing.durationMs,
            },
          });
          at += timing.durationMs + MYSTERY_GAP_MS;
          count += 1;
        }
      }
      return count;
    },
    { timeout: 15_000 }
  );
  return { created, obs };
}

/** La fila de pruebas (lo que va saliendo o falta) para la pestaña Overlay. */
export async function listMysteryTests() {
  await pruneMysteryTests();
  const draws = await prisma.mysteryDraw.findMany({
    where: { ...testScope, revealAt: { gte: new Date(Date.now() - MYSTERY_MAX_REVEAL_MS - 1000) } },
    orderBy: [{ revealAt: "asc" }, { id: "asc" }],
    take: 60,
    select: {
      id: true,
      orderId: true,
      packIndex: true,
      platform: true,
      username: true,
      cardName: true,
      cardCode: true,
      imageUrl: true,
      tier: true,
      valueMxn: true,
      revealAt: true,
      introMs: true,
      cardMs: true,
      durationMs: true,
    },
  });
  const packs = new Map<number, number>();
  for (const d of draws) packs.set(d.orderId, Math.max(packs.get(d.orderId) ?? 1, d.packIndex + 1));
  return draws
    .filter((d) => d.revealAt.getTime() + d.durationMs > Date.now())
    .map((d) => ({ ...d, obs: d.platform === "test-obs", packs: packs.get(d.orderId) ?? 1, revealAt: d.revealAt.toISOString() }));
}

/** Borra todas las pruebas (también las que iban a OBS). Dice si había alguna en OBS. */
export async function clearMysteryTests() {
  const obs = await prisma.mysteryDraw.count({ where: { ...testScope, platform: "test-obs" } });
  const r = await prisma.mysteryDraw.deleteMany({ where: testScope });
  return { deleted: r.count, obs: obs > 0 };
}
