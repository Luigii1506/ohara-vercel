import prisma from "@/lib/prisma";
import { livesOf } from "@/lib/chests";
import { ChestError } from "@/lib/chests/errors";
import { goodFicha, isKept, issueFichas, voidCancelledPlays } from "@/lib/chests/fichas";
import { cardOf } from "@/lib/chests/prizes";
import { readPresence } from "@/lib/chests/room";
import { FICHA_SOURCES, fichaEnds, gameOf, type ChestSource, type GameKey, type PrizeCard } from "@/lib/chests/rules";
import { sacrificesOf } from "@/lib/chests/sacrifices";
import { whoIs } from "@/lib/chests/tables";
import { liveCustomerId } from "@/lib/customers";
import { getQueueRankMatcher, queueLevel } from "@/lib/live-stream/orderQueue";
import { isPlatformVoided } from "@/lib/live-stream/types";
import { getVipMatcher } from "@/lib/live-stream/vips";

/**
 * Studio → Juegos → Personas (dueño 2026-12-27: «poder ver sus fichas… cuáles ya gastó, en qué juego»): cuántas fichas tiene cada quien,
 * cuándo vencen y, al tocarlo, cada una con lo que pasó. Las fichas son las mismas para todos los juegos.
 */

export type GamePerson = {
  id: number;
  name: string;
  avatarUrl: string | null;
  /** 3 Rey · 2 Yonko · 1 VIP */
  level: number;
  hasAccount: boolean;
  /** Está adentro de la sala ahorita. */
  here: boolean;
  /** Fichas sin usar, y cuándo vence la primera. */
  fichas: number;
  expiresAt: string | null;
  played: number;
  /** Veces que quedó en 1.er lugar de su mesa. */
  won: number;
  berries: number;
  prizes: (PrizeCard & { id: number })[];
  lastAt: string;
};

type Play = { id: number; customerId: number; source: string; status: string; place: number | null; berries: number | null; createdAt: Date; endedAt: Date | null };
const PLAY = { id: true, customerId: true, source: true, status: true, place: true, berries: true, createdAt: true, endedAt: true } as const;
const isGood = (p: Play) => p.status === "READY" && FICHA_SOURCES.includes(p.source) && fichaEnds(p.createdAt) > new Date();

async function describe(ids: number[], plays: Play[]): Promise<GamePerson[]> {
  if (!ids.length) return [];
  const [customers, prizes, isVip, rankOf, presence] = await Promise.all([
    prisma.customer.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, avatarUrl: true, createdAt: true, identities: { select: { key: true, label: true } } } }),
    prisma.gamePrize.findMany({ where: { status: "WON", playId: { in: plays.map((p) => p.id) } }, orderBy: { id: "asc" } }),
    getVipMatcher(),
    getQueueRankMatcher(),
    readPresence(),
  ]);
  const playsOf = new Map<number, Play[]>();
  for (const play of plays) playsOf.set(play.customerId, [...(playsOf.get(play.customerId) ?? []), play]);
  return customers.map((c): GamePerson => {
    const mine = playsOf.get(c.id) ?? [];
    const accounts = c.identities.filter((i) => i.key.startsWith("ps:")).map((i) => ({ userId: i.key.startsWith("ps:name:") ? null : i.key.slice(3), username: i.label.replace(/^@+/, "") }));
    const ranks = accounts.map(rankOf);
    const fichas = mine.filter(isGood);
    const done = mine.filter((p) => p.status === "DONE");
    return {
      id: c.id,
      name: whoIs(c).name,
      avatarUrl: c.avatarUrl,
      level: queueLevel({ vip: accounts.some(isVip), rank: ranks.includes("king") ? "king" : ranks.includes("yonko") ? "yonko" : null }),
      hasAccount: c.identities.some((i) => i.key.startsWith("u:")),
      here: presence?.here.has(c.id) ?? false,
      fichas: fichas.length,
      expiresAt: fichas.length ? fichaEnds(new Date(Math.min(...fichas.map((p) => p.createdAt.getTime())))).toISOString() : null,
      played: done.length,
      won: done.filter((p) => p.place === 1).length,
      berries: done.reduce((sum, p) => sum + (p.berries ?? 0), 0),
      prizes: prizes.filter((p) => p.customerId === c.id).map((p) => ({ id: p.id, ...cardOf(p) })),
      lastAt: new Date(Math.max(c.createdAt.getTime(), ...mine.map((p) => (p.endedAt ?? p.createdAt).getTime()))).toISOString(),
    };
  });
}

/** Quien tiene fichas ahorita y quien jugó en ese live (o en todos). */
export async function peopleBoard(live: string | null) {
  await Promise.all([issueFichas(), voidCancelledPlays()]).catch((error) => console.error("[juegos] fichas", error));
  const all = live === "all";
  const { lives, liveId } = await livesOf(all ? null : live);
  const plays = await prisma.chestPlay.findMany({
    where: { voidedAt: null, source: { not: "link" }, OR: [goodFicha(), { status: { not: "READY" }, ...(all ? {} : { liveId }) }] },
    orderBy: { id: "desc" },
    take: 5000,
    select: PLAY,
  });
  return { lives, liveId: all ? "all" : liveId, people: await describe(Array.from(new Set(plays.map((p) => p.customerId))), plays) };
}
export type PeopleBoard = Awaited<ReturnType<typeof peopleBoard>>;

export type PersonFicha = {
  id: number;
  /** De dónde salió: lo que compró, el giveaway o que ganó y la conservó; null = se la dio el dueño. */
  product: string | null;
  source: ChestSource;
  /** Sin usar · en una mesa que espera · jugando · usada · vencida · la quitó el dueño (se puede regresar) · compra cancelada · con ella entró a un torneo */
  state: "free" | "table" | "playing" | "used" | "expired" | "removed" | "cancelled" | "torneo";
  game: GameKey | null;
  score: number;
  place: number | null;
  berries: number;
  prize: PrizeCard | null;
  at: string;
  /** Cuándo vence, si no se ha usado. */
  expiresAt: string | null;
};

/** Una persona: sus números de siempre y sus fichas una por una, también las que se quitaron. */
export async function personBoard(rawId: number) {
  const id = await liveCustomerId(rawId);
  if (!id) throw new ChestError("Esa persona ya no está en Clientes.");
  await issueFichas().catch((error) => console.error("[juegos] fichas", error));
  const all = await prisma.chestPlay.findMany({ where: { customerId: id }, orderBy: { id: "desc" }, take: 200, select: { ...PLAY, game: true, keys: true, tableId: true, orderId: true, voidedAt: true, sourceKey: true, setup: true } });
  const [orders, prizes, [person], sacrifices] = await Promise.all([
    prisma.liveStreamOrder.findMany({ where: { id: { in: all.flatMap((p) => p.orderId ?? []) } }, select: { id: true, productName: true, platformStatus: true, paymentStatus: true } }),
    prisma.gamePrize.findMany({ where: { status: "WON", playId: { in: all.map((p) => p.id) } } }),
    describe([id], all.filter((p) => !p.voidedAt)),
    sacrificesOf(id),
  ]);
  const orderOf = new Map(orders.map((o) => [o.id, o]));
  const prizeOf = new Map(prizes.map((p) => [p.playId, cardOf(p)]));
  return {
    person,
    sacrifices,
    fichas: all
      // Un juego regalado que no se jugó no dejó nada.
      .filter((p) => FICHA_SOURCES.includes(p.source) || !p.voidedAt)
      .map((p): PersonFicha => {
        const order = orderOf.get(p.orderId ?? 0);
        const unused = p.status === "READY";
        const state = p.voidedAt && (p.setup as { torneo?: number } | null)?.torneo ? "torneo" : p.voidedAt ? (unused && !(order && isPlatformVoided(order)) ? "removed" : "cancelled") : p.status === "DONE" ? "used" : p.status === "PLAYING" ? "playing" : p.tableId !== null ? "table" : isGood(p) ? "free" : "expired";
        return {
          id: p.id,
          product: isKept(p.sourceKey) ? "La conservó por ganar" : order?.productName ?? (p.sourceKey.startsWith("sorteo:") ? "La ganó en el giveaway" : null),
          source: p.source as ChestSource,
          state,
          game: unused && state !== "table" ? null : gameOf(p.game),
          score: p.keys,
          place: p.place,
          berries: p.berries ?? 0,
          prize: prizeOf.get(p.id) ?? null,
          at: (p.endedAt ?? p.createdAt).toISOString(),
          expiresAt: state === "free" ? fichaEnds(p.createdAt).toISOString() : null,
        };
      }),
  };
}
export type PersonBoard = Awaited<ReturnType<typeof personBoard>>;
