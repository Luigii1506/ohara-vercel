import prisma from "@/lib/prisma";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";

/**
 * Resultados PÚBLICOS de los mystery packs (/mystery): qué le tocó a cada
 * quien, su valor y cuánto se llevó en total. Solo datos que ya salieron en el
 * stream (usuario, avatar, carta, valor): nada de órdenes, pagos ni contacto.
 *
 * - Un sobre aparece cuando su carta YA salió en el overlay (revealAt + cardMs):
 *   la página nunca adelanta un revelado.
 * - Fuera: devueltos/cancelados, "sin carta" y el sandbox local.
 * - Por defecto el último pool que se activó; los anteriores se quedan
 *   registrados y se pueden elegir.
 */

export type MysteryResultCard = {
  id: number;
  name: string;
  code: string;
  imageUrl: string | null;
  rarity: string | null;
  alternateArt: string | null;
  valueMxn: number | null;
  tier: "hit" | "good" | "normal";
  revealedAt: string;
};

export type MysteryResultBuyer = {
  key: string;
  username: string;
  avatarUrl: string | null;
  packs: number;
  totalMxn: number;
  paidMxn: number;
  hits: number;
  cards: MysteryResultCard[];
};

export type MysteryResultPool = {
  id: number;
  name: string;
  priceMxn: number;
  status: string;
  startedAt: string;
  lastRevealAt: string | null;
  packs: number;
};

export type MysteryResults = {
  pool: MysteryResultPool | null;
  pools: MysteryResultPool[];
  buyers: MysteryResultBuyer[];
  totals: { packs: number; buyers: number; valueMxn: number; hits: number; left: number | null; upcoming: number };
  generatedAt: string;
};

const notSandbox = { OR: [{ liveId: null }, { liveId: { not: LIVE_SANDBOX_LIVE_ID } }] };
const tierOf = (t: string): MysteryResultCard["tier"] => (t === "hit" || t === "good" ? t : "normal");

export async function getMysteryResults(poolId?: number | null): Promise<MysteryResults> {
  const now = Date.now();
  const poolRows = await prisma.mysteryPool.findMany({
    where: { activatedAt: { not: null } },
    orderBy: [{ activatedAt: "desc" }, { id: "desc" }],
    select: { id: true, name: true, priceMxn: true, status: true, activatedAt: true, createdAt: true },
    take: 60,
  });
  // Sobres ya revelados por pool (para el selector).
  const draws = poolRows.length
    ? await prisma.mysteryDraw.findMany({
        where: {
          poolId: { in: poolRows.map((p) => p.id) },
          returnedAt: null,
          poolCardId: { not: null },
          revealAt: { lte: new Date(now) },
          ...notSandbox,
        },
        select: {
          id: true,
          poolId: true,
          cardName: true,
          cardCode: true,
          imageUrl: true,
          rarity: true,
          alternateArt: true,
          username: true,
          userId: true,
          platform: true,
          avatarUrl: true,
          valueMxn: true,
          tier: true,
          revealAt: true,
          cardMs: true,
        },
        orderBy: [{ revealAt: "asc" }, { id: "asc" }],
      })
    : [];
  const revealed = draws.filter((d) => d.revealAt.getTime() + d.cardMs <= now);
  const byPool = new Map<number, typeof revealed>();
  for (const d of revealed) byPool.set(d.poolId, [...(byPool.get(d.poolId) ?? []), d]);

  const pools: MysteryResultPool[] = poolRows.map((p) => {
    const list = byPool.get(p.id) ?? [];
    return {
      id: p.id,
      name: p.name,
      priceMxn: p.priceMxn,
      status: p.status,
      startedAt: (p.activatedAt ?? p.createdAt).toISOString(),
      lastRevealAt: list.length ? list[list.length - 1].revealAt.toISOString() : null,
      packs: list.length,
    };
  });
  const pool = (poolId ? pools.find((p) => p.id === poolId) : null) ?? pools[0] ?? null;
  const empty = { packs: 0, buyers: 0, valueMxn: 0, hits: 0, left: null, upcoming: 0 };
  if (!pool) return { pool: null, pools, buyers: [], totals: empty, generatedAt: new Date(now).toISOString() };

  const mine = byPool.get(pool.id) ?? [];
  const buyersMap = new Map<string, MysteryResultBuyer>();
  for (const d of mine) {
    const key = `${d.platform}:${d.userId ?? d.username.toLowerCase()}`;
    let buyer = buyersMap.get(key);
    if (!buyer) {
      buyer = { key, username: d.username, avatarUrl: d.avatarUrl, packs: 0, totalMxn: 0, paidMxn: 0, hits: 0, cards: [] };
      buyersMap.set(key, buyer);
    }
    // Lo más reciente manda (cambió de nombre o de foto).
    buyer.username = d.username;
    buyer.avatarUrl = d.avatarUrl ?? buyer.avatarUrl;
    buyer.packs += 1;
    buyer.paidMxn += pool.priceMxn;
    buyer.totalMxn += d.valueMxn ?? 0;
    if (d.tier === "hit") buyer.hits += 1;
    buyer.cards.push({
      id: d.id,
      name: d.cardName ?? "Carta",
      code: d.cardCode ?? "",
      imageUrl: d.imageUrl,
      rarity: d.rarity,
      alternateArt: d.alternateArt,
      valueMxn: d.valueMxn,
      tier: tierOf(d.tier),
      revealedAt: new Date(d.revealAt.getTime() + d.cardMs).toISOString(),
    });
  }
  const buyers = Array.from(buyersMap.values())
    .map((b) => ({ ...b, cards: [...b.cards].sort((a, c) => (c.valueMxn ?? 0) - (a.valueMxn ?? 0)) }))
    .sort((a, b) => b.totalMxn - a.totalMxn || b.packs - a.packs || a.username.localeCompare(b.username));

  // Lo que queda (solo si sigue vendiendo) y lo que está por salir en el stream (sin decir qué es).
  const live = pool.status === "ACTIVE";
  const [left, later] = await Promise.all([
    live ? prisma.mysteryPoolCard.count({ where: { poolId: pool.id, status: "AVAILABLE" } }) : Promise.resolve(null),
    prisma.mysteryDraw.count({
      where: { poolId: pool.id, returnedAt: null, poolCardId: { not: null }, revealAt: { gt: new Date(now) }, ...notSandbox },
    }),
  ]);
  const upcoming = later + draws.filter((d) => d.poolId === pool.id).length - mine.length;

  return {
    pool,
    pools,
    buyers,
    totals: {
      packs: mine.length,
      buyers: buyers.length,
      valueMxn: buyers.reduce((s, b) => s + b.totalMxn, 0),
      hits: buyers.reduce((s, b) => s + b.hits, 0),
      left,
      upcoming,
    },
    generatedAt: new Date(now).toISOString(),
  };
}
