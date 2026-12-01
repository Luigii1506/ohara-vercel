import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { fetchOnePiecePrices, type TcgcsvPriceSnapshot } from "./tcgcsv";
import type { PricingEntry } from "./tcgplayerClient";
import { evaluatePriceAlerts } from "./tcgplayerAlerts";

/**
 * Sync masivo de precios de TCGplayer (cartas y sellados de One Piece).
 *
 * Fuente: tcgcsv.com (ver ./tcgcsv.ts). Se descarga TODO One Piece una vez y
 * se cruza en memoria contra los `tcgplayerProductId` ya linkeados. Si un
 * producto no aparece en tcgcsv se deja su precio como está (nunca se borra).
 */

const UPDATE_CHUNK = 500;
const LOG_CHUNK = 1000;

type SyncOptions = {
  onlyWatchlisted?: boolean;
  /** Snapshot ya descargado, para reusarlo entre cartas y productos. */
  snapshot?: TcgcsvPriceSnapshot;
};

type RoundedPrices = {
  market: number | null;
  mid: number | null;
  low: number | null;
  high: number | null;
};

type PriceUpdate = RoundedPrices & { id: number };

type StoredPrices = {
  marketPrice: Prisma.Decimal | null;
  midPrice?: Prisma.Decimal | null;
  lowPrice: Prisma.Decimal | null;
  highPrice: Prisma.Decimal | null;
};

export const roundedPrice = (value?: number | null) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.round((value + Number.EPSILON) * 100) / 100
    : null;

const toRoundedPrices = (pricing: PricingEntry): RoundedPrices => ({
  // Solo el Market Price real (basado en ventas). Si TCGplayer no lo tiene se
  // guarda null: NUNCA lo rellenamos con el Listed Median (un solo listado
  // inflado se veía como "Market price" de $192k). El median va en `mid`.
  market: roundedPrice(pricing.marketPrice),
  mid: roundedPrice(pricing.midPrice),
  low: roundedPrice(pricing.lowPrice),
  high: roundedPrice(pricing.highPrice),
});

const sameDecimal = (current: Prisma.Decimal | null, incoming: number | null) =>
  current === null || incoming === null
    ? current === incoming
    : current.equals(incoming.toFixed(2));

const pricesChanged = (
  stored: StoredPrices,
  incoming: RoundedPrices,
  includeMid: boolean
) =>
  !sameDecimal(stored.marketPrice, incoming.market) ||
  !sameDecimal(stored.lowPrice, incoming.low) ||
  !sameDecimal(stored.highPrice, incoming.high) ||
  (includeMid && !sameDecimal(stored.midPrice ?? null, incoming.mid));

const toProductId = (value: string | null) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const decimalParam = (value: number | null) =>
  value === null ? null : value.toFixed(2);

const valuesList = (rows: PriceUpdate[]) =>
  Prisma.join(
    rows.map(
      (r) =>
        Prisma.sql`(${r.id}::int, ${decimalParam(r.market)}::numeric, ${decimalParam(r.mid)}::numeric, ${decimalParam(r.low)}::numeric, ${decimalParam(r.high)}::numeric)`
    )
  );

/**
 * Un UPDATE ... FROM (VALUES ...) por cada 500 filas, en vez de un UPDATE por
 * carta: miles de filas en segundos y sin transacciones gigantes (Neon cortaba
 * la conexión con las transacciones grandes).
 */
async function bulkUpdateCards(rows: PriceUpdate[], now: Date) {
  for (let i = 0; i < rows.length; i += UPDATE_CHUNK) {
    const chunk = rows.slice(i, i + UPDATE_CHUNK);
    await prisma.$executeRaw`
      UPDATE "Card" AS c SET
        "marketPrice" = v.market,
        "midPrice" = v.mid,
        "lowPrice" = v.low,
        "highPrice" = v.high,
        "priceCurrency" = COALESCE(c."priceCurrency", 'USD'),
        "priceUpdatedAt" = ${now},
        "updatedAt" = ${now}
      FROM (VALUES ${valuesList(chunk)}) AS v(id, market, mid, low, high)
      WHERE c.id = v.id`;
  }
}

async function bulkUpdateProducts(rows: PriceUpdate[], now: Date) {
  for (let i = 0; i < rows.length; i += UPDATE_CHUNK) {
    const chunk = rows.slice(i, i + UPDATE_CHUNK);
    await prisma.$executeRaw`
      UPDATE "Product" AS p SET
        "marketPrice" = v.market,
        "lowPrice" = v.low,
        "highPrice" = v.high,
        "priceCurrency" = COALESCE(p."priceCurrency", 'USD'),
        "priceUpdatedAt" = ${now},
        "updatedAt" = ${now}
      FROM (VALUES ${valuesList(chunk)}) AS v(id, market, mid, low, high)
      WHERE p.id = v.id`;
  }
}

/** Cartas con historial ya registrado después de que tcgcsv generó el snapshot. */
async function cardsLoggedForSnapshot(snapshot: TcgcsvPriceSnapshot) {
  if (!snapshot.sourceUpdatedAt) return new Set<number>();
  const rows = await prisma.cardPriceLog.findMany({
    where: {
      source: "TCGplayer",
      collectedAt: { gte: snapshot.sourceUpdatedAt },
    },
    distinct: ["cardId"],
    select: { cardId: true },
  });
  return new Set(rows.map((r) => r.cardId));
}

const snapshotSummary = (snapshot: TcgcsvPriceSnapshot) => ({
  sourceUpdatedAt: snapshot.sourceUpdatedAt?.toISOString() ?? null,
  groupsFailed: snapshot.groupsFailed,
});

export async function syncTcgplayerPrices(options: SyncOptions = {}) {
  const where: Prisma.CardWhereInput = { tcgplayerProductId: { not: null } };
  if (options.onlyWatchlisted) where.isWatchlisted = true;

  const cards = await prisma.card.findMany({
    where,
    select: {
      id: true,
      tcgplayerProductId: true,
      marketPrice: true,
      midPrice: true,
      lowPrice: true,
      highPrice: true,
    },
  });

  if (!cards.length) {
    return {
      cardsProcessed: 0,
      cardsUpdated: 0,
      cardsWithoutPrice: 0,
      logsCreated: 0,
      alertsTriggered: 0,
    };
  }

  const snapshot = options.snapshot ?? (await fetchOnePiecePrices());
  const now = new Date();
  const updates: PriceUpdate[] = [];
  const logs: Prisma.CardPriceLogCreateManyInput[] = [];
  let cardsWithoutPrice = 0;
  // Idempotente: las cartas que ya tienen historial de ESTE snapshot de tcgcsv
  // (re-run manual, cron + script el mismo día) no se vuelven a registrar.
  const alreadyLogged = await cardsLoggedForSnapshot(snapshot);

  for (const card of cards) {
    const productId = toProductId(card.tcgplayerProductId);
    const pricing = productId ? snapshot.prices.get(productId) : undefined;
    if (!pricing) {
      cardsWithoutPrice += 1;
      continue;
    }

    const incoming = toRoundedPrices(pricing);

    // Historial: un punto por snapshot (lo usan gráficas, stats y alertas).
    if (!alreadyLogged.has(card.id)) {
      for (const [priceType, price] of [
        ["MARKET", incoming.market],
        ["LOW", incoming.low],
        ["HIGH", incoming.high],
      ] as const) {
        if (price === null) continue;
        logs.push({
          cardId: card.id,
          priceType,
          price: new Prisma.Decimal(price.toFixed(2)),
          collectedAt: now,
          source: "TCGplayer",
        });
      }
    }

    if (pricesChanged(card, incoming, true)) {
      updates.push({ id: card.id, ...incoming });
    }
  }

  await bulkUpdateCards(updates, now);

  for (let i = 0; i < logs.length; i += LOG_CHUNK) {
    await prisma.cardPriceLog.createMany({ data: logs.slice(i, i + LOG_CHUNK) });
  }

  let alertsTriggered = 0;
  const alertCardIds = Array.from(new Set(logs.map((log) => log.cardId)));
  if (alertCardIds.length) {
    const alertResult = await evaluatePriceAlerts(alertCardIds);
    alertsTriggered = alertResult.alertsTriggered;
  }

  return {
    cardsProcessed: cards.length,
    cardsUpdated: updates.length,
    cardsWithoutPrice,
    logsCreated: logs.length,
    alertsTriggered,
  };
}

/**
 * Precios de los PRODUCTOS sellados (boosters, displays, decks, promo packs…)
 * linkeados a TCGplayer. Necesarios para cálculos de EV. Sin logs ni alertas.
 */
export async function syncProductPrices(
  options: Pick<SyncOptions, "snapshot"> = {}
) {
  const products = await prisma.product.findMany({
    where: { tcgplayerProductId: { not: null } },
    select: {
      id: true,
      tcgplayerProductId: true,
      marketPrice: true,
      lowPrice: true,
      highPrice: true,
    },
  });

  if (!products.length) {
    return { productsProcessed: 0, productsUpdated: 0, productsWithoutPrice: 0 };
  }

  const snapshot = options.snapshot ?? (await fetchOnePiecePrices());
  const now = new Date();
  const updates: PriceUpdate[] = [];
  let productsWithoutPrice = 0;

  for (const product of products) {
    const productId = toProductId(product.tcgplayerProductId);
    const pricing = productId ? snapshot.prices.get(productId) : undefined;
    if (!pricing) {
      productsWithoutPrice += 1;
      continue;
    }
    const incoming = toRoundedPrices(pricing);
    if (pricesChanged(product, incoming, false)) {
      updates.push({ id: product.id, ...incoming });
    }
  }

  await bulkUpdateProducts(updates, now);

  return {
    productsProcessed: products.length,
    productsUpdated: updates.length,
    productsWithoutPrice,
  };
}

/** Barrido completo: descarga tcgcsv una sola vez y actualiza cartas + sellados. */
export async function syncAllPrices(options: { onlyWatchlisted?: boolean } = {}) {
  const snapshot = await fetchOnePiecePrices();
  const cards = await syncTcgplayerPrices({ ...options, snapshot });
  const products = options.onlyWatchlisted
    ? { productsProcessed: 0, productsUpdated: 0, productsWithoutPrice: 0 }
    : await syncProductPrices({ snapshot });
  return { ...cards, ...products, ...snapshotSummary(snapshot) };
}
