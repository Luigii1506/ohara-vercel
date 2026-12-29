import prisma from "@/lib/prisma";
import { award } from "@/lib/berries";
import { FICHA_SOURCES, GAMES, berriesFor, gameOf, isTableGame, placeText, readBerries } from "@/lib/chests/rules";

/**
 * Berries por jugar (dueño 2026-12-25). Llegan al saldo AL INSTANTE de terminar, sin reclamar, y una sola vez por partida; la
 * ficha regalada paga igual que la comprada (dueño 2026-12-26). Cuánto: `berriesFor`, siempre con tope. `ChestPlay.berries` guarda cuánto
 * dio (0 = nada que dar). Lo que no gastó ficha (juego regalado, desempate, link sin usuario) no paga (`givesBerries`).
 */
export async function payPlays(ids?: number[]) {
  const plays = await prisma.chestPlay.findMany({
    where: { ...(ids ? { id: { in: ids } } : { endedAt: { gte: new Date(Date.now() - 24 * 3600_000) } }), status: "DONE", berries: null, voidedAt: null, source: { in: FICHA_SOURCES } },
    select: { id: true, game: true, customerId: true, tableId: true, place: true, keys: true },
    take: 500,
  });
  if (!plays.length) return;
  const tableIds = Array.from(new Set(plays.map((p) => p.tableId).filter((id): id is number => id !== null)));
  const [settings, tables] = await Promise.all([
    prisma.chestGameSettings.findUnique({ where: { id: 1 }, select: { berries: true } }),
    tableIds.length ? prisma.gameTable.findMany({ where: { id: { in: tableIds } }, select: { id: true, berries: true } }) : [],
  ]);
  const prices = readBerries(settings?.berries);
  const tableOf = new Map(tables.map((t) => [t.id, Array.isArray(t.berries) ? (t.berries as number[]) : []]));
  for (const play of plays) {
    const game = gameOf(play.game);
    const own = tableOf.get(play.tableId ?? 0);
    const list = isTableGame(game) || own?.length ? own : prices[game];
    const amount = berriesFor(game, list ?? [], play);
    const name = GAMES[game].name.es;
    if (amount > 0) await award(play.customerId, { amount, kind: "game", sourceKey: `game:${play.id}`, label: play.place ? `«${name}»: ${placeText(game, play.place).es.toLowerCase()}` : `Jugaste «${name}»` });
    await prisma.chestPlay.updateMany({ where: { id: play.id, berries: null }, data: { berries: amount } });
  }
}

/** Lo que da un juego de una persona: lo de su mesa o lo de siempre. */
export async function soloBerries(play: { tableId: number | null }, game: "cofres" | "tren") {
  const [settings, table] = await Promise.all([
    prisma.chestGameSettings.findUnique({ where: { id: 1 }, select: { berries: true } }),
    play.tableId ? prisma.gameTable.findUnique({ where: { id: play.tableId }, select: { berries: true } }) : null,
  ]);
  const own = Array.isArray(table?.berries) ? (table!.berries as number[]) : [];
  return own.length ? own : readBerries(settings?.berries)[game];
}

/** Compra cancelada: se quitan las que dio su partida. */
export async function takeBackBerries(ids: number[]) {
  const plays = await prisma.chestPlay.findMany({ where: { id: { in: ids }, berries: { gt: 0 } }, select: { id: true, customerId: true, berries: true } });
  for (const play of plays) await award(play.customerId, { amount: -play.berries!, kind: "game", sourceKey: `void:game:${play.id}`, label: "Partida de una compra cancelada" });
}
