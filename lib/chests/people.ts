import prisma from "@/lib/prisma";
import { enteredByChat } from "@/lib/chests/codes";
import { ChestError } from "@/lib/chests/errors";
import { issuePlaysForOrders, livesOf, voidCancelledPlays } from "@/lib/chests";
import { liveNow } from "@/lib/chests/onair";
import { cardOf } from "@/lib/chests/prizes";
import { gameOf, isTableGame, type ChestSource, type ChestStatus, type GameKey, type PrizeCard } from "@/lib/chests/rules";
import { turnQueue } from "@/lib/chests/tables";
import { liveCustomerId } from "@/lib/customers";
import { getQueueRankMatcher, queueLevel } from "@/lib/live-stream/orderQueue";
import { isPlatformVoided } from "@/lib/live-stream/types";
import { getVipMatcher } from "@/lib/live-stream/vips";
import { reachable } from "@/lib/push/gameTurn";

/**
 * Studio → Juegos → Personas (dueño 2026-12-25: «toda la información relevante, yo como dueño del lobby»): cada quien con sus turnos, lo
 * que jugó y ganó, y cómo está ahorita. En un live o en todos; los turnos que dio el dueño y siguen sin usar salen siempre.
 */

export type GamePerson = {
  id: number;
  name: string;
  avatarUrl: string | null;
  /** 3 Rey · 2 Yonko · 1 VIP */
  level: number;
  hasAccount: boolean;
  byChat: boolean;
  /** Le llega «¡Te toca!» a su teléfono. */
  notified: boolean;
  palmstreet: { userId: string; username: string } | null;
  /** Turnos sin usar, y cuántos de esos los dio el dueño. */
  free: number;
  gifted: number;
  played: number;
  /** Veces que quedó en 1.er lugar de su mesa. */
  won: number;
  best: number | null;
  berries: number;
  prizes: (PrizeCard & { id: number })[];
  /** Cómo está ahorita: jugando, en la tanda que espera, en la fila (y su lugar), o nada. */
  now: { kind: "playing" | "table" } | { kind: "queue"; at: number } | null;
  /** Con esto entra quien no tiene cuenta. */
  code: string | null;
  lastAt: string;
};

type Play = { id: number; code: string; customerId: number; source: string; status: string; keys: number; place: number | null; berries: number | null; tableId: number | null; liveId: string | null; createdAt: Date; endedAt: Date | null };
const PLAY = { id: true, code: true, customerId: true, source: true, status: true, keys: true, place: true, berries: true, tableId: true, liveId: true, createdAt: true, endedAt: true } as const;

async function describe(game: GameKey, plays: Play[]): Promise<GamePerson[]> {
  const ids = Array.from(new Set(plays.map((p) => p.customerId)));
  if (!ids.length) return [];
  const [customers, prizes, byChat, isVip, rankOf, queue, waiting, liveId] = await Promise.all([
    prisma.customer.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true } } } }),
    prisma.gamePrize.findMany({ where: { status: "WON", playId: { in: plays.map((p) => p.id) } }, orderBy: { id: "asc" } }),
    enteredByChat(ids),
    getVipMatcher(),
    getQueueRankMatcher(),
    isTableGame(game) ? turnQueue() : [],
    prisma.gameTable.findMany({ where: { status: "WAITING" }, select: { id: true } }),
    liveNow(),
  ]);
  const waits = new Set(waiting.map((t) => t.id));
  const placeOf = new Map(queue.map((t, i) => [t.customerId, i + 1]));
  const notified = await reachable(customers.map((c) => ({ id: c.id, userIds: c.identities.filter((i) => i.key.startsWith("u:")).map((i) => Number(i.key.slice(2))) })));
  const playsOf = new Map<number, Play[]>();
  for (const play of plays) playsOf.set(play.customerId, [...(playsOf.get(play.customerId) ?? []), play]);
  return customers.map((c): GamePerson => {
    const mine = playsOf.get(c.id)!;
    const accounts = c.identities.filter((i) => i.key.startsWith("ps:")).map((i) => ({ userId: i.key.startsWith("ps:name:") ? null : i.key.slice(3), username: i.label.replace(/^@+/, "") }));
    const ps = accounts.find((a) => a.userId);
    const ranks = accounts.map(rankOf);
    const free = mine.filter((p) => p.status === "READY" && p.tableId === null && (p.source !== "purchase" || p.liveId === liveId));
    const done = mine.filter((p) => p.status === "DONE");
    const scored = done.filter((p) => p.source !== "tiebreak");
    const at = placeOf.get(c.id);
    return {
      id: c.id,
      name: ps?.username ?? accounts[0]?.username ?? c.name.replace(/^@+/, ""),
      avatarUrl: c.avatarUrl,
      level: queueLevel({ vip: accounts.some(isVip), rank: ranks.includes("king") ? "king" : ranks.includes("yonko") ? "yonko" : null }),
      hasAccount: c.identities.some((i) => i.key.startsWith("u:")),
      byChat: byChat.has(c.id),
      notified: notified.has(c.id),
      palmstreet: ps ? { userId: ps.userId!, username: ps.username } : null,
      free: free.length,
      gifted: free.filter((p) => p.source !== "purchase").length,
      played: done.length,
      won: done.filter((p) => p.place === 1).length,
      best: scored.length ? Math.max(...scored.map((p) => p.keys)) : null,
      berries: done.reduce((sum, p) => sum + (p.berries ?? 0), 0),
      prizes: prizes.filter((p) => p.customerId === c.id).map((p) => ({ id: p.id, ...cardOf(p) })),
      now: mine.some((p) => p.status === "PLAYING") ? { kind: "playing" } : mine.some((p) => p.tableId !== null && waits.has(p.tableId) && p.status === "READY") ? { kind: "table" } : at ? { kind: "queue", at } : null,
      code: (mine.find((p) => p.status === "READY" && (free.includes(p) || p.tableId !== null)) ?? mine.find((p) => p.status === "PLAYING"))?.code ?? null,
      lastAt: new Date(Math.max(...mine.map((p) => (p.endedAt ?? p.createdAt).getTime()))).toISOString(),
    };
  });
}

export async function peopleBoard(live: string | null, requestedGame: string | null) {
  await issuePlaysForOrders().catch((error) => console.error("[juegos] compras", error));
  await voidCancelledPlays().catch((error) => console.error("[juegos] canceladas", error));
  const { game, lives, liveId, settings } = await livesOf(live === "all" ? null : live, requestedGame);
  const all = live === "all";
  const plays = await prisma.chestPlay.findMany({ where: { game, voidedAt: null, ...(all ? {} : { OR: [{ liveId }, { status: "READY", source: { not: "purchase" } }] }) }, orderBy: { id: "asc" }, take: 5000, select: PLAY });
  return { game, lives, liveId: all ? "all" : liveId, open: settings.game, people: await describe(game, plays) };
}
export type PeopleBoard = Awaited<ReturnType<typeof peopleBoard>>;

export type PersonPlay = {
  id: number;
  /** Qué compró; null = se lo dio el dueño. */
  product: string | null;
  source: ChestSource;
  status: ChestStatus | "OFF";
  /** Quitado por el dueño (se puede regresar), compra cancelada, o de otro live y no lo usó. */
  off: "removed" | "cancelled" | "expired" | null;
  score: number;
  place: number | null;
  berries: number;
  prize: PrizeCard | null;
  inTable: boolean;
  at: string;
};

/** Una persona en este juego: sus números de siempre y sus turnos uno por uno, también los que se quitaron. */
export async function personBoard(rawId: number, rawGame: string | null) {
  const id = await liveCustomerId(rawId);
  if (!id) throw new ChestError("Esa persona ya no está en Clientes.");
  const game = gameOf(rawGame);
  const all = await prisma.chestPlay.findMany({ where: { customerId: id, game }, orderBy: { id: "desc" }, take: 200, select: { ...PLAY, orderId: true, voidedAt: true } });
  const orderIds = all.map((p) => p.orderId).filter((o): o is number => o !== null);
  const [orders, prizes, [person], customer, liveId] = await Promise.all([
    prisma.liveStreamOrder.findMany({ where: { id: { in: orderIds } }, select: { id: true, productName: true, platformStatus: true, paymentStatus: true } }),
    prisma.gamePrize.findMany({ where: { status: "WON", playId: { in: all.map((p) => p.id) } } }),
    describe(game, all.filter((p) => !p.voidedAt)),
    prisma.customer.findUniqueOrThrow({ where: { id }, select: { name: true, avatarUrl: true } }),
    liveNow(),
  ]);
  const orderOf = new Map(orders.map((o) => [o.id, o]));
  const prizeOf = new Map(prizes.map((p) => [p.playId, cardOf(p)]));
  return {
    id,
    game,
    name: person?.name ?? customer.name.replace(/^@+/, ""),
    avatarUrl: person?.avatarUrl ?? customer.avatarUrl,
    /** null = nunca ha tenido turno de este juego. */
    person: person ?? null,
    plays: all.map((p): PersonPlay => {
      const order = orderOf.get(p.orderId ?? 0);
      return {
        id: p.id,
        product: order?.productName ?? null,
        source: p.source as ChestSource,
        status: p.voidedAt ? "OFF" : (p.status as ChestStatus),
        off: !p.voidedAt ? (p.status === "READY" && p.source === "purchase" && p.liveId !== liveId ? "expired" : null) : p.status !== "READY" || (order && isPlatformVoided(order)) ? "cancelled" : "removed",
        score: p.keys,
        place: p.place,
        berries: p.berries ?? 0,
        prize: prizeOf.get(p.id) ?? null,
        inTable: p.tableId !== null,
        at: (p.endedAt ?? p.createdAt).toISOString(),
      };
    }),
  };
}
export type PersonBoard = Awaited<ReturnType<typeof personBoard>>;
