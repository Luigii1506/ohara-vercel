import { createHash, randomInt } from "node:crypto";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { getUsdMxnRate } from "@/lib/fx/usdMxn";
import {
  MYSTERY_GAP_MS,
  MYSTERY_REVEAL_MS,
  matchesMysteryProduct,
  mysteryTier,
  type LiveOverlayMystery,
  type MysteryReveal,
  type MysteryTier,
} from "@/lib/live-overlay/mystery";
import { LIVE_SANDBOX_LIVE_ID, isLiveSandbox } from "./sandbox";
import { isPlatformVoided } from "./types";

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
const MAX_PACKS_PER_ORDER = 20;
/** No se barren órdenes más viejas que esto (aunque el pool lleve más activo). */
const LOOKBACK_MS = 3 * 24 * 3600_000;
/** Margen para que el aviso llegue al overlay antes de que empiece. */
const LEAD_MS = 4_000;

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

const orderScope = (sandbox: boolean): Prisma.LiveStreamOrderWhereInput =>
  sandbox ? { liveId: LIVE_SANDBOX_LIVE_ID } : { OR: [{ liveId: null }, { liveId: { not: LIVE_SANDBOX_LIVE_ID } }] };

export const activeMysteryPool = () => prisma.mysteryPool.findFirst({ where: { status: "ACTIVE" }, orderBy: { activatedAt: "desc" } });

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

/** Saca la carta de UN sobre (o nada si ese sobre ya tenía carta). */
async function drawOne(
  pool: { id: number; priceMxn: number },
  order: DrawOrder,
  packIndex: number,
  rate: number | null,
  sandbox: boolean
) {
  return prisma.$transaction(
    async (tx) => {
      // Un sorteo a la vez por pool: el siguiente espera y ya no ve la carta que salió.
      await tx.$queryRaw`SELECT id FROM "MysteryPool" WHERE id = ${pool.id} FOR UPDATE`;
      const done = await tx.mysteryDraw.findUnique({
        where: { orderId_packIndex: { orderId: order.id, packIndex } },
        select: { id: true },
      });
      if (done) return null;

      const available = await tx.mysteryPoolCard.findMany({
        where: { poolId: pool.id, status: "AVAILABLE" },
        select: { id: true },
        orderBy: { id: "asc" },
      });
      const picked = available.length ? available[randomInt(available.length)] : null;
      const card = picked
        ? await tx.mysteryPoolCard.update({ where: { id: picked.id }, data: { status: "DRAWN" } })
        : null;

      const last = await tx.mysteryDraw.findFirst({
        where: { returnedAt: null, ...liveScope(sandbox) },
        orderBy: { revealAt: "desc" },
        select: { revealAt: true },
      });
      const now = Date.now();
      const revealAt = new Date(Math.max(now + LEAD_MS, last ? last.revealAt.getTime() + MYSTERY_REVEAL_MS + MYSTERY_GAP_MS : 0));

      const valueMxn = card ? await cardValueMxn(card.cardId, card.valueMxn, rate) : null;
      const tier: MysteryTier = card
        ? mysteryTier({ valueMxn, priceMxn: pool.priceMxn, rarity: card.rarity, alternateArt: card.alternateArt })
        : "normal";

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
  const pool = await activeMysteryPool();
  if (!pool?.activatedAt) return 0;
  const since = new Date(Math.max(pool.activatedAt.getTime(), Date.now() - LOOKBACK_MS));
  const orders = await prisma.liveStreamOrder.findMany({
    where: {
      platform: PLATFORM,
      createdAt: { gte: since },
      productName: { contains: pool.productMatch.trim(), mode: "insensitive" },
      ...orderScope(sandbox),
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: 300,
  });
  const candidates = orders.filter((o) => !isPlatformVoided(o) && matchesMysteryProduct(o.productName, pool.productMatch));
  if (!candidates.length) return 0;

  const drawn = await prisma.mysteryDraw.groupBy({
    by: ["orderId"],
    where: { orderId: { in: candidates.map((o) => o.id) } },
    _count: { _all: true },
  });
  const drawnCount = new Map(drawn.map((d) => [d.orderId, d._count._all]));
  const todo = candidates.filter((o) => (drawnCount.get(o.id) ?? 0) < Math.min(MAX_PACKS_PER_ORDER, Math.max(1, o.quantity)));
  if (!todo.length) return 0;

  const rate = await getUsdMxnRate()
    .then((r) => r.rate)
    .catch(() => null);
  let total = 0;
  for (const order of todo) {
    const packs = Math.min(MAX_PACKS_PER_ORDER, Math.max(1, order.quantity));
    const made: { revealAt: Date; cardName: string | null; cardCode: string | null }[] = [];
    for (let packIndex = 0; packIndex < packs; packIndex += 1) {
      const draw = await drawOne(pool, order, packIndex, rate, sandbox);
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
  return total;
}

// ─── Overlay ────────────────────────────────────────────────────────────────

/** Tablero + revelaciones en curso/por venir (o null si no hay nada que pintar). */
export async function getOverlayMystery(
  token: string
): Promise<{ mystery: LiveOverlayMystery; signature: string } | null> {
  const sandbox = token.endsWith("-sandbox");
  const now = Date.now();
  const [pool, draws] = await Promise.all([
    prisma.mysteryPool.findFirst({ where: { status: "ACTIVE", showBoard: true }, orderBy: { activatedAt: "desc" } }),
    prisma.mysteryDraw.findMany({
      where: { returnedAt: null, revealAt: { gte: new Date(now - MYSTERY_REVEAL_MS - 1000) }, ...liveScope(sandbox) },
      orderBy: { revealAt: "asc" },
      take: 40,
    }),
  ]);
  if (!pool && !draws.length) return null;

  let board: LiveOverlayMystery["board"] = null;
  if (pool) {
    const [remaining, total, available] = await Promise.all([
      prisma.mysteryPoolCard.count({ where: { poolId: pool.id, status: "AVAILABLE" } }),
      prisma.mysteryPoolCard.count({ where: { poolId: pool.id } }),
      prisma.mysteryPoolCard.findMany({
        where: { poolId: pool.id, status: "AVAILABLE" },
        select: { cardId: true, valueMxn: true, rarity: true, alternateArt: true },
      }),
    ]);
    const rate = await getUsdMxnRate()
      .then((r) => r.rate)
      .catch(() => null);
    const prices = await priceMap(available.map((c) => c.cardId));
    const hitsLeft = available.filter((c) => {
      const usd = c.cardId ? prices.get(c.cardId) : null;
      const valueMxn = c.valueMxn ?? (usd && rate ? Math.round(usd * rate) : null);
      return mysteryTier({ valueMxn, priceMxn: pool.priceMxn, rarity: c.rarity, alternateArt: c.alternateArt }) !== "normal";
    }).length;
    board = { name: pool.name, priceMxn: pool.priceMxn, remaining, total, hitsLeft };
  }

  const packsByOrder = new Map<number, number>();
  if (draws.length) {
    const orders = await prisma.liveStreamOrder.findMany({
      where: { id: { in: Array.from(new Set(draws.map((d) => d.orderId))) } },
      select: { id: true, quantity: true },
    });
    for (const o of orders) packsByOrder.set(o.id, Math.min(MAX_PACKS_PER_ORDER, Math.max(1, o.quantity)));
  }
  const priceOf = new Map<number, number>();
  for (const d of draws) {
    if (!priceOf.has(d.poolId)) {
      const p = await prisma.mysteryPool.findUnique({ where: { id: d.poolId }, select: { priceMxn: true } });
      priceOf.set(d.poolId, p?.priceMxn ?? 100);
    }
  }
  const reveals: MysteryReveal[] = draws.map((d) => ({
    id: d.id,
    revealAt: d.revealAt.toISOString(),
    username: d.username,
    avatarUrl: d.avatarUrl,
    card: d.cardName
      ? { name: d.cardName, code: d.cardCode ?? "", imageUrl: d.imageUrl, rarity: d.rarity, alternateArt: d.alternateArt }
      : null,
    // Solo se presume el valor si vale al menos el sobre.
    valueMxn: d.valueMxn != null && d.valueMxn >= (priceOf.get(d.poolId) ?? 100) ? d.valueMxn : null,
    tier: d.tier === "hit" || d.tier === "good" ? d.tier : "normal",
    pack: d.packIndex + 1,
    packs: packsByOrder.get(d.orderId) ?? d.packIndex + 1,
  }));
  const mystery = { board, reveals };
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
  const pools = await prisma.mysteryPool.findMany({ orderBy: [{ status: "asc" }, { createdAt: "desc" }] });
  const counts = await prisma.mysteryPoolCard.groupBy({ by: ["poolId", "status"], _count: { _all: true } });
  return pools.map((pool) => {
    const of = (status: string) => counts.find((c) => c.poolId === pool.id && c.status === status)?._count._all ?? 0;
    return { ...pool, available: of("AVAILABLE"), drawn: of("DRAWN") };
  });
}

/** El pool con sus cartas (agrupadas por carta) y el registro de lo que salió. */
export async function getMysteryPool(poolId: number) {
  const pool = await prisma.mysteryPool.findUnique({ where: { id: poolId } });
  if (!pool) throw new MysteryError("Ese pool no existe", 404);
  const [cards, draws, rate] = await Promise.all([
    prisma.mysteryPoolCard.findMany({ where: { poolId }, orderBy: { id: "asc" } }),
    prisma.mysteryDraw.findMany({ where: { poolId }, orderBy: { createdAt: "desc" }, take: 500 }),
    getUsdMxnRate()
      .then((r) => r.rate)
      .catch(() => null),
  ]);
  const prices = await priceMap(cards.map((c) => c.cardId));
  const orders = await prisma.liveStreamOrder.findMany({
    where: { id: { in: Array.from(new Set(draws.map((d) => d.orderId))) } },
    select: { id: true, orderNumber: true, platformStatus: true, paymentStatus: true, productName: true },
  });
  const orderOf = new Map(orders.map((o) => [o.id, o]));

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
    drawn: number;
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
        drawn: 0,
      };
      groups.set(key, group);
    }
    if (c.status === "AVAILABLE") group.available.push(c.id);
    else group.drawn += 1;
  }

  return {
    pool,
    rate,
    cards: Array.from(groups.values()).sort((a, b) => (b.valueMxn ?? 0) - (a.valueMxn ?? 0)),
    draws: draws.map((d) => {
      const order = orderOf.get(d.orderId);
      return {
        id: d.id,
        orderId: d.orderId,
        orderNumber: order?.orderNumber ?? null,
        voided: order ? isPlatformVoided(order) : false,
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

  if (input.id) return prisma.mysteryPool.update({ where: { id: input.id }, data });
  if (!data.name || !data.productMatch) throw new MysteryError("Falta nombre o texto del producto");
  return prisma.mysteryPool.create({
    data: {
      name: data.name as string,
      productMatch: data.productMatch as string,
      priceMxn: (data.priceMxn as number | undefined) ?? 100,
      showBoard: (data.showBoard as boolean | undefined) ?? false,
    },
  });
}

/** ACTIVE (pausa cualquier otro activo), DRAFT (pausado) o CLOSED. */
export async function setMysteryPoolStatus(poolId: number, status: "ACTIVE" | "DRAFT" | "CLOSED") {
  if (status === "ACTIVE") {
    const available = await prisma.mysteryPoolCard.count({ where: { poolId, status: "AVAILABLE" } });
    if (!available) throw new MysteryError("Carga cartas antes de activarlo", 409);
    return prisma.$transaction([
      prisma.mysteryPool.updateMany({ where: { status: "ACTIVE", id: { not: poolId } }, data: { status: "DRAFT" } }),
      prisma.mysteryPool.update({ where: { id: poolId }, data: { status: "ACTIVE", activatedAt: new Date() } }),
    ]);
  }
  return prisma.mysteryPool.update({ where: { id: poolId }, data: { status } });
}

export async function deleteMysteryPool(poolId: number) {
  const draws = await prisma.mysteryDraw.count({ where: { poolId } });
  if (draws) throw new MysteryError("Ya tiene sorteos: ciérralo en vez de borrarlo (el registro se queda)", 409);
  await prisma.mysteryPool.delete({ where: { id: poolId } });
}

/** Agrega `quantity` copias de una carta de la base. */
export async function addMysteryCards(poolId: number, cardId: number, quantity: number, valueMxn?: number | null) {
  const qty = Math.trunc(quantity);
  if (!(qty >= 1 && qty <= 200)) throw new MysteryError("Cantidad entre 1 y 200");
  const card = await prisma.card.findUnique({
    where: { id: cardId },
    select: { id: true, name: true, code: true, src: true, rarity: true, alternateArt: true },
  });
  if (!card) throw new MysteryError("Esa carta no existe", 404);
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
    })),
  });
}

/** Quita copias que aún no salen (las que salieron se quedan en el registro). */
export async function removeMysteryCards(poolId: number, ids: number[], count: number) {
  const pick = ids.slice(0, Math.max(0, Math.trunc(count)));
  if (!pick.length) return 0;
  const removed = await prisma.mysteryPoolCard.deleteMany({ where: { poolId, id: { in: pick }, status: "AVAILABLE" } });
  return removed.count;
}

export async function setMysteryCardValue(poolId: number, ids: number[], valueMxn: number | null) {
  const value = valueMxn != null && Number.isFinite(valueMxn) && valueMxn > 0 ? Math.round(valueMxn) : null;
  await prisma.mysteryPoolCard.updateMany({ where: { poolId, id: { in: ids } }, data: { valueMxn: value } });
}

/** Devuelve la carta de un sobre al pool (orden cancelada, error). El registro queda marcado. */
export async function returnMysteryDraw(drawId: number) {
  return prisma.$transaction(async (tx) => {
    const draw = await tx.mysteryDraw.findUnique({ where: { id: drawId } });
    if (!draw) throw new MysteryError("Ese sorteo no existe", 404);
    if (draw.returnedAt) return draw;
    if (draw.poolCardId) await tx.mysteryPoolCard.update({ where: { id: draw.poolCardId }, data: { status: "AVAILABLE" } });
    return tx.mysteryDraw.update({ where: { id: drawId }, data: { returnedAt: new Date() } });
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
