import prisma from "@/lib/prisma";
import { salePrice, toListCurrency } from "@/lib/lists/pricing";
import { getUsdMxnRate } from "@/lib/fx/usdMxn";
import { mysteryTier } from "@/lib/live-overlay/mystery";
import { receivingMysteryPool } from "@/lib/live-stream/mystery";
import { isLiveOnline } from "@/lib/live-stream/types";
import { getTiendaRanking, type TiendaRanking } from "@/lib/tienda/ranking";

/**
 * /tienda — todo lo que la gente puede comprar o consultar, en un solo lugar
 * (dueño 2026-12-19: «que la gente no pregunte por todos los links»).
 * Se arma sola: carpetas públicas de un ADMIN con la venta prendida, el pool de
 * Mystery que está recibiendo compras y si el live está al aire. Nada privado:
 * ni compradores, ni pagos, ni contactos.
 */

export type TiendaCard = { name: string; code: string; src: string; price: number | null; currency: string };

export type TiendaFolder = {
  id: number;
  name: string;
  description: string | null;
  color: string | null;
  available: number;
  /** Precio más bajo de lo disponible, en la moneda de la carpeta. */
  from: number | null;
  currency: string;
  /** Las más caras de lo disponible (para la portada). */
  preview: TiendaCard[];
  /** Línea propia en vez de «N cartas disponibles» (carpetas Master Set). */
  meta?: string;
};

export type TiendaMystery = {
  name: string;
  priceMxn: number;
  selling: boolean;
  soldOut: boolean;
  remaining: number;
  total: number;
  hitsLeft: number;
  /** Los mejores premios que siguen en el pool. */
  preview: { name: string; code: string; src: string | null; valueMxn: number | null }[];
  /** Lo mejor que YA salió del pool (para cuando se agota: la portada no se queda vacía). */
  best: { name: string; code: string; src: string | null; valueMxn: number | null }[];
} | null;

export type TiendaData = {
  live: { online: boolean; lastAt: string | null };
  folders: TiendaFolder[];
  mystery: TiendaMystery;
  hasMysteryResults: boolean;
  /** Ranking de la semana (null si falló: la tienda sigue). */
  ranking: TiendaRanking | null;
};

const PREVIEW = 4;
/** Cartas de la portada de cada carpeta: una «página» de 3×2 (dueño 2026-12-20). */
const FOLDER_PREVIEW = 6;

async function loadFolders(): Promise<TiendaFolder[]> {
  const lists = await prisma.userList.findMany({
    where: { isPublic: true, claimsEnabled: true, user: { role: "ADMIN" } },
    orderBy: { updatedAt: "desc" },
    take: 24,
    select: {
      id: true,
      name: true,
      description: true,
      color: true,
      priceSource: true,
      minPrice: true,
      displayCurrency: true,
      exchangeRate: true,
      cards: {
        // Libre = sin vender, no falta y nadie la tiene (carrito pagándose, pagada o reserva del Mystery).
        where: { isSold: false, isMissing: false, claims: { none: { status: { in: ["ACTIVE", "PAID"] } } } },
        select: {
          quantity: true,
          customPrice: true,
          customCurrency: true,
          blendPrice: true,
          card: { select: { name: true, code: true, src: true, midPrice: true, marketPrice: true, priceCurrency: true } },
        },
      },
    },
  });

  return lists
    .map((list) => {
      const currency = (list.displayCurrency || "USD").toUpperCase();
      const priced = list.cards.map((row) => {
        const sale = salePrice(row, list);
        const shown = sale.price === null ? null : toListCurrency(sale.price, sale.currency, list);
        return { row, price: shown?.value ?? null, currency: shown?.currency ?? currency };
      });
      const prices = priced.map((p) => p.price).filter((p): p is number => p !== null && p > 0);
      const preview = priced
        .filter((p) => p.row.card.src)
        .sort((a, b) => (b.price ?? 0) - (a.price ?? 0))
        .slice(0, FOLDER_PREVIEW)
        .map((p) => ({ name: p.row.card.name, code: p.row.card.code, src: p.row.card.src, price: p.price, currency: p.currency }));
      return {
        id: list.id,
        name: list.name,
        description: list.description?.trim() || null,
        color: list.color,
        available: list.cards.reduce((sum, row) => sum + Math.max(1, row.quantity), 0),
        from: prices.length ? Math.min(...prices) : null,
        currency,
        preview,
      };
    })
    .filter((folder) => folder.available > 0);
}

async function loadMystery(): Promise<TiendaMystery> {
  const pool = await receivingMysteryPool();
  if (!pool) return null;
  const cards = await prisma.mysteryPoolCard.findMany({
    where: { poolId: pool.id, status: { in: ["AVAILABLE", "DRAWN"] } },
    select: { cardId: true, name: true, code: true, imageUrl: true, valueMxn: true, rarity: true, alternateArt: true, status: true },
  });
  const available = cards.filter((c) => c.status === "AVAILABLE");
  const ids = Array.from(new Set(cards.map((c) => c.cardId).filter((id): id is number => typeof id === "number")));
  const [rate, prices] = await Promise.all([
    getUsdMxnRate()
      .then((r) => r.rate)
      .catch(() => null),
    ids.length
      ? prisma.card.findMany({ where: { id: { in: ids } }, select: { id: true, marketPrice: true } })
      : Promise.resolve([]),
  ]);
  const usd = new Map(prices.filter((c) => c.marketPrice != null).map((c) => [c.id, Number(c.marketPrice)]));
  const valued = cards.map((c) => {
    const market = c.cardId ? usd.get(c.cardId) : undefined;
    const valueMxn = c.valueMxn ?? (market && rate ? Math.round(market * rate) : null);
    return { c, valueMxn, tier: mysteryTier({ valueMxn, priceMxn: pool.priceMxn, rarity: c.rarity, alternateArt: c.alternateArt }) };
  });
  // Una sola vez cada carta distinta en la portada.
  const topDistinct = (rows: typeof valued) => {
    const seen = new Set<string>();
    return rows
      .slice()
      .sort((a, b) => (b.valueMxn ?? 0) - (a.valueMxn ?? 0))
      .filter(({ c }) => {
        const key = `${c.cardId ?? ""}|${c.code}|${c.name}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, PREVIEW)
      .map(({ c, valueMxn }) => ({ name: c.name, code: c.code, src: c.imageUrl, valueMxn }));
  };
  const inside = valued.filter(({ c }) => c.status === "AVAILABLE");
  const preview = topDistinct(inside);
  const best = topDistinct(valued.filter(({ c }) => c.status === "DRAWN"));
  return {
    name: pool.name,
    priceMxn: pool.priceMxn,
    selling: pool.status === "ACTIVE",
    soldOut: available.length === 0,
    remaining: available.length,
    total: cards.length,
    hitsLeft: inside.filter((v) => v.tier === "hit").length,
    preview,
    best,
  };
}

async function loadLive() {
  const lives = await prisma.liveStreamLive.findMany({
    where: { platform: "palmstreet" },
    orderBy: { lastSeenAt: "desc" },
    take: 5,
    select: { lastSeenAt: true, endedAt: true },
  });
  const now = Date.now();
  return {
    online: lives.some((row) => isLiveOnline(row, now)),
    lastAt: lives[0] ? (lives[0].endedAt ?? lives[0].lastSeenAt).toISOString() : null,
  };
}

export async function getTiendaData(): Promise<TiendaData> {
  const [live, folders, mystery, results, ranking] = await Promise.all([
    loadLive().catch(() => ({ online: false, lastAt: null })),
    loadFolders(),
    loadMystery().catch(() => null),
    prisma.mysteryDraw.count({ where: { returnedAt: null, platform: "palmstreet" } }).catch(() => 0),
    getTiendaRanking().catch((error) => {
      console.error("[tienda] ranking:", error);
      return null;
    }),
  ]);
  return { live, folders, mystery, hasMysteryResults: results > 0, ranking };
}
