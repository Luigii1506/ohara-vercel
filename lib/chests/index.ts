import { randomInt, randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { enteredByChat, newCode } from "@/lib/chests/codes";
import { ChestError } from "@/lib/chests/errors";
import { noticeOnAir } from "@/lib/chests/notice";
import { chestsOnAir, chestsStarted } from "@/lib/chests/obs";
import { gamesOnline, liveNow } from "@/lib/chests/onair";
import { payPlays, takeBackBerries } from "@/lib/chests/pay";
import { cardOf, prizeStock, takeBackPrizes } from "@/lib/chests/prizes";
import { pingLobby } from "@/lib/chests/room";
import { applyOptions, moveWaitingTable, skipPlayer, syncTanda, tablesBoard, turnOf } from "@/lib/chests/tables";
import { openPlays } from "@/lib/chests/turns";
import { closeAbandoned, watchTren } from "@/lib/chests/tren";
import { ensureCustomers, liveCustomerId } from "@/lib/customers";
import { viewerKeyOf } from "@/lib/live-assistant/chat";
import { getCurrentLiveId, loadOrderQueue } from "@/lib/live-stream/orderQueue";
import { isLiveOnline, isPlatformVoided } from "@/lib/live-stream/types";
import {
  MAX_CHANCES,
  chestCount,
  CHEST_VERSION,
  chestKeyAt,
  chestShuffle,
  gameOf,
  isChestModel,
  isGameKey,
  isGiftSource,
  isPlayingNow,
  isPrizeLevel,
  normalizeCode,
  playHref,
  playsAnytime,
  playsPerUnit,
  isTableGame,
  rankPlays,
  BERRIES_V,
  berriesFor,
  givesBerries,
  readBerries,
  readLog,
  type ChestModel,
  type ChestPick,
  type ChestSource,
  type ChestStatus,
  type GameKey,
  type GameLevel,
  type PrizeCard,
  type PrizeLevel,
  readOptions,
} from "@/lib/chests/rules";

/**
 * Juegos de Ohara chan en la web (dueño 2026-12-25): las partidas y sus códigos, para los dos juegos, y «Los dos cofres».
 * «El expreso del tesoro» se juega en lib/chests/tren.ts y sus cartas de premio están en lib/chests/prizes.ts.
 *
 *   1. No hay fichas (dueño 2026-12-27: «la ficha está implícita en la fila de compra»): cada compra que está en la fila del live trae
 *      su turno, sea del producto que sea, y sirve para el juego que esté abierto. `issuePlaysForOrders` lo crea por dentro (uno por
 *      sobre, con un código de un solo uso) a nombre de su cliente. Sale en /perfil y /juegos si vinculó su Palmstreet; si no, el dueño
 *      le manda su código desde Studio → Juegos. Vale en ese live (lib/chests/turns.ts).
 *   2. Juega en public/juegos/cofres. El teléfono NUNCA sabe dónde está la llave: `pickChest` lo sortea DESPUÉS de elegir y
 *      lo guarda. Si se le va el internet, vuelve a entrar y sigue en la misma ronda.
 *   3. Studio ve la partida en vivo o repetida: es el mismo juego leyendo `ChestPlay.log`.
 */

const PALMSTREET = "palmstreet";
const MAX_PER_ORDER = 60;
const MAX_WAIT_S = 999;

export { ChestError };

export const getChestSettings = async () => {
  const row = await prisma.chestGameSettings.findUnique({ where: { id: 1 } });
  return {
    model: (isChestModel(row?.model) ? row!.model : "nueva") as ChestModel,
    /** El juego abierto: el que se juega en el live. */
    game: gameOf(row?.game),
    prizeLevel: (isPrizeLevel(row?.prizeLevel) ? row!.prizeLevel : 2) as PrizeLevel,
    prizeChances: row?.prizeChances ?? 1,
    berries: readBerries(row?.berries),
    options: readOptions(row?.options),
  };
};
export type ChestSettings = Awaited<ReturnType<typeof getChestSettings>>;

export async function saveChestSettings(input: Record<string, unknown>) {
  const current = await getChestSettings();
  const game = isGameKey(input.game) ? input.game : current.game;
  const data = {
    model: isChestModel(input.model) ? input.model : current.model,
    game,
    prizeLevel: isPrizeLevel(input.prizeLevel) ? input.prizeLevel : current.prizeLevel,
    prizeChances: Number.isInteger(input.prizeChances) ? Math.min(MAX_CHANCES, Math.max(1, input.prizeChances as number)) : current.prizeChances,
    berries: { v: BERRIES_V, ...readBerries({ ...current.berries, ...(input.berries && typeof input.berries === "object" ? input.berries : {}), v: BERRIES_V }) },
    options: readOptions({
      dice: { ...current.options.dice, ...((input.options as { dice?: object } | undefined)?.dice ?? {}) },
      tren: { ...current.options.tren, ...((input.options as { tren?: object } | undefined)?.tren ?? {}) },
      levels: { ...current.options.levels, ...((input.options as { levels?: object } | undefined)?.levels ?? {}) },
      kamikaze: { ...current.options.kamikaze, ...((input.options as { kamikaze?: object } | undefined)?.kamikaze ?? {}) },
    }),
  };
  if (game !== current.game) await moveWaitingTable(game, data.berries[game]);
  await prisma.chestGameSettings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
  // Un turno sirve para cualquier juego (dueño 2026-12-27): al cambiarlo, todos los que faltan pasan al nuevo. Links y desempates no.
  if (game !== current.game) {
    await prisma.chestPlay.updateMany({ where: { status: "READY", source: { in: ["purchase", "extra"] }, voidedAt: null, tableId: null }, data: { game } });
    await pingLobby();
  }
  if (input.options) await applyOptions(data.options);
  return getChestSettings();
}

type NewPlay = { game: GameKey; customerId: number; name: string; source: ChestSource; sourceKey: string; orderId?: number; liveId: string | null };

/** Crea la partida; null = esa compra ya tenía la suya (dos lotes a la vez). */
async function createPlay(input: NewPlay) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await prisma.chestPlay.create({ data: { ...input, code: newCode() } });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
      if (await prisma.chestPlay.findUnique({ where: { sourceKey: input.sourceKey }, select: { id: true } })) return null;
      // Chocó el código (rarísimo): otro.
    }
  }
  throw new ChestError("No se pudo crear el código. Intenta otra vez.");
}

/** Cada compra de la fila del live trae su turno, uno por sobre (`playsPerUnit`). Se puede repetir: nunca crea dos por lo mismo. */
export async function issuePlaysForOrders() {
  const [{ game }, { liveId, rows }] = await Promise.all([getChestSettings(), loadOrderQueue()]);
  const units = rows.flatMap((order) => Array.from({ length: Math.min(MAX_PER_ORDER, Math.max(1, order.quantity) * playsPerUnit(order.productName)) }, (_, n) => ({ order, sourceKey: `order:${order.id}:${n}` })));
  if (!units.length) return 0;
  const done = new Set(
    (await prisma.chestPlay.findMany({ where: { orderId: { in: Array.from(new Set(units.map((u) => u.order.id))) } }, select: { sourceKey: true } })).map((p) => p.sourceKey),
  );
  const todo = units.filter((u) => !done.has(u.sourceKey));
  if (!todo.length) return 0;

  const customers = await ensureCustomers(todo.map(({ order }) => ({ key: `ps:${viewerKeyOf(order)}`, label: order.username, avatarUrl: order.avatarUrl })));
  let made = 0;
  for (const { order, sourceKey } of todo) {
    const customerId = customers.get(`ps:${viewerKeyOf(order)}`);
    if (!customerId) continue;
    const name = order.username.replace(/^@+/, "");
    if (await createPlay({ game, customerId, name, source: "purchase", sourceKey, orderId: order.id, liveId })) made += 1;
  }
  return made;
}

/** Llegó o cambió una compra: su turno y la tanda que espera. Nunca lanza. */
export async function queueChanged() {
  await issuePlaysForOrders().catch((error) => console.error("[juegos] compras", error));
  await syncTanda();
}

/** Compra cancelada o reembolsada en Palmstreet: su partida ya no se juega ni cuenta. */
export async function voidCancelledPlays() {
  const plays = await prisma.chestPlay.findMany({
    where: { orderId: { not: null }, voidedAt: null, createdAt: { gte: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000) } },
    select: { id: true, orderId: true },
  });
  if (!plays.length) return 0;
  const orders = await prisma.liveStreamOrder.findMany({
    where: { id: { in: Array.from(new Set(plays.map((p) => p.orderId!))) } },
    select: { id: true, platformStatus: true, paymentStatus: true },
  });
  const voided = new Set(orders.filter(isPlatformVoided).map((o) => o.id));
  const ids = plays.filter((p) => voided.has(p.orderId!)).map((p) => p.id);
  if (!ids.length) return 0;
  const { count } = await prisma.chestPlay.updateMany({ where: { id: { in: ids } }, data: { voidedAt: new Date() } });
  await takeBackPrizes(ids);
  await takeBackBerries(ids);
  return count;
}

// ─── La persona ───────────────────────────────────────────────────────────

/** La carta que se ganó cada partida. */
async function prizesOf(playIds: number[]) {
  const rows = playIds.length ? await prisma.gamePrize.findMany({ where: { playId: { in: playIds }, status: "WON" } }) : [];
  return new Map<number, PrizeCard>(rows.map((row) => [row.playId!, cardOf(row)]));
}

export type MyChestPlay = { game: GameKey; prize: PrizeCard | null; code: string; source: ChestSource; status: ChestStatus; keys: number; place: number | null; berries: number; createdAt: string };

/** Mis partidas: las que faltan primero y luego las más nuevas. */
export async function playsOfCustomer(customerId: number): Promise<MyChestPlay[]> {
  await closeAbandoned();
  await payPlays().catch((error) => console.error("[juegos] berries", error));
  const [done, open] = await Promise.all([prisma.chestPlay.findMany({ where: { customerId, voidedAt: null, status: "DONE" }, orderBy: { id: "desc" }, take: 60, omit: { log: true, setup: true } }), openPlays(customerId)]);
  const plays = [...open.reverse(), ...done];
  const prizes = await prizesOf(plays.map((p) => p.id));
  return plays
    .map((p) => ({ game: gameOf(p.game), prize: prizes.get(p.id) ?? null, code: p.code, source: p.source as ChestSource, status: p.status as ChestStatus, keys: p.keys, place: p.place, berries: p.berries ?? 0, createdAt: p.createdAt.toISOString() }))
    .sort((a, b) => Number(a.status === "DONE") - Number(b.status === "DONE"));
}

/** Cuántas le faltan (sin jugar o a medias): el aviso del menú. */
export const pendingPlaysOf = async (customerId: number) => (await openPlays(customerId)).length;

/** Lo que ve quien entra con su código (sin cuenta); null = no existe o ya no sirve. */
export async function playOfCode(raw: unknown) {
  const code = normalizeCode(raw);
  const play = code ? await prisma.chestPlay.findFirst({ where: { code, voidedAt: null }, select: { game: true, status: true, name: true, customerId: true, endedAt: true, source: true, liveId: true } }) : null;
  if (!play || (await isOldTurn(play))) return null;
  const game = gameOf(play.game);
  const mine = codeIsAlive(play);
  return { game, name: play.name, status: play.status as ChestStatus, anytime: playsAnytime(play.source), customerId: mine ? play.customerId : null, turn: mine && isTableGame(game) ? await turnOf(play.customerId, game) : null };
}
/** Una compra de otro live que nunca se jugó: ya no sirve. */
const isOldTurn = async (play: { status: string; source: string; liveId: string | null }) => play.status === "READY" && play.source === "purchase" && play.liveId !== (await liveNow());
/** Con un solo código sigue todo el live: si compró más sobres, el mismo le enseña su siguiente turno. */
const CODE_ALIVE_MS = 24 * 3600_000;
const codeIsAlive = (play: { status: string; endedAt: Date | null }) => play.status !== "DONE" || Date.now() - (play.endedAt?.getTime() ?? 0) < CODE_ALIVE_MS;

/** Qué juego está abierto y si se puede jugar ahorita (público). */
export async function openGame() {
  const [settings, online] = await Promise.all([getChestSettings(), gamesOnline()]);
  return { game: settings.game, online };
}
export type OpenGame = Awaited<ReturnType<typeof openGame>>;

/** El ícono de juego de la barra de arriba: a dónde lleva a esta persona. null = no tiene nada por jugar ahorita. */
export type GameNotice = { kind: "table"; href: string; playing: boolean } | { kind: "queue"; ahead: number } | { kind: "play"; href: string };

/** Lo mismo para todos (se guarda en el CDN): ¿hay live?, ¿se enseña el ícono a quien no sabemos quién es? */
export async function gameSign() {
  const open = await openGame();
  // Con una tanda en curso no se esconde aunque se pierda un momento la señal del live.
  const called = (await prisma.gameTable.count({ where: { status: { in: ["WAITING", "PLAYING"] }, test: false } })) > 0;
  return { online: open.online || called, on: called || open.online, game: open.game };
}
export type GameSign = Awaited<ReturnType<typeof gameSign>>;

export async function gameNoticeOf(customerId: number, own = false): Promise<GameNotice | null> {
  const open = await openGame();
  const turn = await turnOf(customerId, open.game, own);
  if (turn.table) return { kind: "table", ...turn.table };
  if (!open.online) return null;
  if (isTableGame(open.game)) return turn.ahead === null ? null : { kind: "queue", ahead: turn.ahead };
  const mine = (await openPlays(customerId)).filter((p) => p.game === open.game);
  const play = mine.find((p) => p.status === "PLAYING") ?? mine[0];
  return play ? { kind: "play", href: playHref({ game: open.game, code: play.code }) } : null;
}

// ─── Los dos cofres ───────────────────────────────────────────────────────

async function playByCode(raw: unknown) {
  const code = normalizeCode(raw);
  return code ? prisma.chestPlay.findFirst({ where: { code, game: "cofres", voidedAt: null } }) : null;
}

/**
 * Dificultad de los cofres (dueño 2026-12-26): nivel 0 = el clásico 50/50 (la llave se sortea DESPUÉS de elegir); 1–4 = 3 o 4 cofres que
 * se revuelven y hay que seguir la llave. Cada partida guarda su nivel y una semilla secreta al empezar.
 */
type ChestSetup = { level: GameLevel; seed: number; v?: number };
const chestSetupOf = (play: { setup: unknown }): ChestSetup => {
  const s = (play.setup ?? {}) as Partial<ChestSetup>;
  const level = [0, 1, 2, 3, 4].includes(s.level as number) ? (s.level as GameLevel) : 0;
  return { level, seed: Number(s.seed) || 0, v: Number(s.v) || 1 };
};
/** Mismo número de la misma semilla y ronda: la ronda que se pide dos veces sale igual. */
function seeded(seed: number, round: number) {
  let a = (seed ^ Math.imul(round, 0x9e3779b1)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const dealOf = (setup: ChestSetup, round: number) => chestShuffle(setup.level, round, seeded(setup.seed, round), setup.v);

/**
 * El registro para verlo (overlay, Studio, repetición), con los cambios de cada ronda sacados otra vez de la semilla: hasta el 2026-12-27 los
 * movimientos dobles se borraban al guardar la ronda siguiente. Solo si cuadra con dónde estuvo la llave.
 */
function fullLog(play: { log: unknown; setup: unknown }): ChestPick[] {
  const setup = chestSetupOf(play);
  return readLog(play.log).map((pick, n) => {
    const deal = dealOf(setup, n + 1);
    return deal && chestKeyAt(deal) === pick.side ? { ...pick, ...deal } : pick;
  });
}

/** Lo que el juego necesita para arrancar, seguir o repetir. Solo lee. */
export async function openPlay(rawCode: unknown) {
  const [play, settings] = await Promise.all([playByCode(rawCode), getChestSettings()]);
  if (!play) return null;
  // Antes de empezar se enseña la dificultad que tendrá; ya empezada, la suya.
  const level = play.status === "READY" ? settings.options.levels.cofres : chestSetupOf(play).level;
  // Para decirle al final cuántos Berries le dio: [por cofre, máximo]; null = esta partida no da.
  const berries = givesBerries(play.source) && berriesFor("cofres", settings.berries.cofres, { place: null, keys: 1 }) ? settings.berries.cofres : null;
  return { name: play.name, status: play.status, log: fullLog(play), model: settings.model, level, count: chestCount(level), berries, paid: play.berries };
}

/** «Jugar»: desde aquí el código está usado (se puede seguir la partida, no empezar otra). */
export async function startPlay(rawCode: unknown): Promise<{ level: GameLevel } | null> {
  const play = await playByCode(rawCode);
  if (!play) return null;
  if (play.status !== "READY") return { level: chestSetupOf(play).level };
  // Las de compra solo en el live; regaladas y links, a cualquier hora (dueño 2026-12-26).
  if (!playsAnytime(play.source) && (!(await gamesOnline()) || (await isOldTurn(play)))) throw new ChestError("offline");
  const now = new Date();
  const setup: ChestSetup = { level: (await getChestSettings()).options.levels.cofres, seed: randomInt(2 ** 32), v: CHEST_VERSION };
  const started = await prisma.chestPlay.updateMany({
    where: { id: play.id, status: "READY" },
    data: { status: "PLAYING", startedAt: now, seenAt: now, liveId: (await getCurrentLiveId()) ?? play.liveId, setup },
  });
  if (started.count) await chestsStarted().catch((error) => console.error("[juegos] OBS", error));
  return { level: started.count ? setup.level : chestSetupOf((await playByCode(rawCode)) ?? play).level };
}

/** Sigue con el juego abierto («Jugando ahora» en Studio). */
export async function touchPlay(rawCode: unknown) {
  const code = normalizeCode(rawCode);
  if (code) await prisma.chestPlay.updateMany({ where: { code, game: "cofres", status: "PLAYING", voidedAt: null }, data: { seenAt: new Date() } });
}

/** Cofres que se revuelven: dónde empieza la llave y los cambios de la ronda `round` (la siguiente por jugar). null = clásico. */
export async function dealChests(rawCode: unknown, round: number) {
  const play = await playByCode(rawCode);
  if (!play) throw new ChestError("not_found");
  const log = readLog(play.log);
  if (play.status !== "PLAYING" || round !== log.length + 1) throw new ChestError("out_of_step");
  return dealOf(chestSetupOf(play), round);
}

/**
 * Elegir un cofre. Clásico: la llave se sortea AQUÍ, después de elegir. Revueltos: la llave está donde la dejaron los cambios de
 * `dealChests` (misma semilla). Repetir la misma ronda (se cortó el internet, dos pestañas) devuelve lo que ya salió.
 */
export async function pickChest(rawCode: unknown, round: number, chest: number, wait: number): Promise<ChestPick> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const play = await playByCode(rawCode);
    if (!play) throw new ChestError("not_found");
    const log = readLog(play.log);
    if (round >= 1 && round <= log.length) return log[round - 1];
    if (play.status !== "PLAYING" || round !== log.length + 1) throw new ChestError("out_of_step");
    const setup = chestSetupOf(play);
    if (!Number.isInteger(chest) || chest < 0 || chest >= chestCount(setup.level)) throw new ChestError("out_of_step");
    const deal = dealOf(setup, round);
    const side = deal ? chestKeyAt(deal) : randomInt(2);
    const pick: ChestPick = { i: chest, side, wait: Math.round(Math.min(MAX_WAIT_S, Math.max(0, wait || 0)) * 10) / 10, ...(deal ?? {}) };
    const now = new Date();
    const saved = await prisma.chestPlay.updateMany({
      // `picks` es el candado: si otra petición jugó esta ronda antes, aquí no se guarda nada y se lee la suya.
      where: { id: play.id, picks: log.length, status: { not: "DONE" }, voidedAt: null },
      data: {
        log: [...log, pick],
        picks: log.length + 1,
        seenAt: now,
        startedAt: play.startedAt ?? now,
        ...(side === chest ? { keys: play.keys + 1, status: "PLAYING" } : { status: "DONE", endedAt: now }),
      },
    });
    if (saved.count) {
      if (side !== chest) await payPlays([play.id]).catch((error) => console.error("[juegos] berries", error));
      return pick;
    }
  }
  throw new ChestError("out_of_step");
}

// ─── Studio ───────────────────────────────────────────────────────────────

/** Una partida para verla (en vivo o repetida). */
export async function watchPlay(id: number) {
  const [play, settings] = await Promise.all([prisma.chestPlay.findUnique({ where: { id } }), getChestSettings()]);
  if (play?.game === "tren") return watchTren(play);
  if (!play) return null;
  const { level } = chestSetupOf(play);
  return { name: play.name, status: play.status, log: fullLog(play), model: settings.model, level, count: chestCount(level), here: isPlayingNow(play) };
}

export type OwnerChestPlay = {
  id: number;
  game: GameKey;
  /** La carta que se ganó. */
  prize: PrizeCard | null;
  code: string;
  customerId: number;
  name: string;
  source: ChestSource;
  status: ChestStatus;
  keys: number;
  createdAt: string;
  startedAt: string | null;
  seenAt: string | null;
  endedAt: string | null;
};
export type ChestPerson = {
  id: number;
  name: string;
  avatarUrl: string | null;
  /** Tiene cuenta de Ohara unida: la partida ya le sale en su perfil. */
  hasAccount: boolean;
  /** Entró escribiendo su número en el chat: ya tiene su lugar en el teléfono. */
  byChat: boolean;
  /** Para abrir su chat de Palmstreet con la extensión. */
  palmstreet: { userId: string; username: string } | null;
};

/** Los lives con partidas de un juego, y cuál se ve: el elegido o, sin elegir, el que está al aire o el último. */
export async function livesOf(requested: string | null, requestedGame: string | null) {
  const settings = await getChestSettings();
  const game = isGameKey(requestedGame) ? requestedGame : settings.game;
  const [currentLiveId, grouped] = await Promise.all([
    getCurrentLiveId(),
    prisma.chestPlay.groupBy({ by: ["liveId"], where: { game, voidedAt: null }, _count: { _all: true }, _max: { createdAt: true } }),
  ]);
  const ids = Array.from(new Set([currentLiveId, ...grouped.map((g) => g.liveId)].filter((id): id is string => Boolean(id))));
  const liveRows = await prisma.liveStreamLive.findMany({
    where: { platform: PALMSTREET, liveId: { in: ids } },
    select: { liveId: true, firstSeenAt: true, lastSeenAt: true, lastFrameAt: true, endedAt: true },
  });
  const rowOf = new Map(liveRows.map((row) => [row.liveId, row]));
  const countOf = new Map(grouped.map((g) => [g.liveId, g._count._all]));
  const lives = ids
    .map((id) => {
      const row = rowOf.get(id);
      const last = grouped.find((g) => g.liveId === id)?._max.createdAt;
      return {
        id,
        at: (row?.firstSeenAt ?? last ?? new Date()).toISOString(),
        online: row ? isLiveOnline(row) : false,
        plays: countOf.get(id) ?? 0,
      };
    })
    .sort((a, b) => b.at.localeCompare(a.at));

  // El live elegido; si no, el que está al aire o el último con partidas.
  const liveId = lives.find((l) => l.id === requested)?.id ?? lives.find((l) => l.online)?.id ?? lives.find((l) => l.plays)?.id ?? lives[0]?.id ?? null;
  return { settings, game, currentLiveId, lives, liveId };
}

/** La tabla de un juego en un live. Sin elegir: el juego abierto. En el live actual salen también los que dio el dueño y siguen sin jugar. */
export async function chestBoard(requested: string | null, requestedGame: string | null = null) {
  await closeAbandoned().catch((error) => console.error("[juegos] abandonadas", error));
  await issuePlaysForOrders().catch((error) => console.error("[juegos] compras", error));
  await voidCancelledPlays().catch((error) => console.error("[juegos] canceladas", error));
  const { settings, game, currentLiveId, lives, liveId } = await livesOf(requested, requestedGame);
  // Sin `log` ni `setup`: son largos y aquí no se usan.
  const saved = await prisma.chestPlay.findMany({ where: { game, voidedAt: null, OR: [{ liveId }, ...(liveId && liveId === currentLiveId ? [{ status: "READY", source: { not: "purchase" } }] : [])] }, orderBy: { id: "asc" }, take: 2000, omit: { log: true, setup: true } });
  const prizes = await prizesOf(saved.map((p) => p.id));
  const plays = saved.map(
    (p): OwnerChestPlay => ({
      id: p.id,
      game,
      prize: prizes.get(p.id) ?? null,
      code: p.code,
      customerId: p.customerId,
      name: p.name,
      source: p.source as ChestSource,
      status: p.status as ChestStatus,
      keys: p.keys,
      createdAt: p.createdAt.toISOString(),
      startedAt: p.startedAt?.toISOString() ?? null,
      seenAt: p.seenAt?.toISOString() ?? null,
      endedAt: p.endedAt?.toISOString() ?? null,
    }),
  );
  const customers = await prisma.customer.findMany({
    where: { id: { in: Array.from(new Set(plays.map((p) => p.customerId))) } },
    select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true } } },
  });
  const byChat = await enteredByChat(customers.map((c) => c.id));
  const people = customers.map((c): ChestPerson => {
    const ps = c.identities.find((i) => i.key.startsWith("ps:") && !i.key.startsWith("ps:name:"));
    return {
      id: c.id,
      name: c.name,
      avatarUrl: c.avatarUrl,
      hasAccount: c.identities.some((i) => i.key.startsWith("u:")),
      byChat: byChat.has(c.id),
      palmstreet: ps ? { userId: ps.key.slice(3), username: ps.label.replace(/^@+/, "") } : null,
    };
  });
  return { settings, game, stock: await prizeStock(), tables: await tablesBoard(game, liveId), lives, liveId, /** El de ahorita: en otro solo se ve lo que pasó. */ currentLiveId, people, onAir: await chestsOnAir(), notice: await noticeOnAir(), ...rankPlays(plays), serverNow: Date.now() };
}
export type ChestBoard = Awaited<ReturnType<typeof chestBoard>>;

/** Turnos para quien el dueño elija: extra (cuenta como cualquiera, para el juego abierto) o desempate. */
export async function giftPlays(input: { game: unknown; customerIds: unknown; source: unknown; liveId: unknown }) {
  if (!isGameKey(input.game)) throw new ChestError("Elige el juego.");
  if (!isGiftSource(input.source)) throw new ChestError("Elige si es partida extra o desempate.");
  const asked = Array.isArray(input.customerIds) ? input.customerIds.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
  const ids = Array.from(new Set((await Promise.all(asked.slice(0, 50).map((id) => liveCustomerId(id)))).filter((id): id is number => Boolean(id))));
  if (!ids.length) throw new ChestError("Elige a quién se la das.");
  const liveId = typeof input.liveId === "string" && input.liveId ? input.liveId : await getCurrentLiveId();
  const customers = await prisma.customer.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, identities: { where: { key: { startsWith: "ps:" } }, select: { label: true }, take: 1 } },
  });
  const { game: open } = await getChestSettings();
  const made: { customerId: number; name: string; code: string }[] = [];
  for (const c of customers) {
    const name = (c.identities[0]?.label ?? c.name).replace(/^@+/, "");
    const play = await createPlay({ game: input.source === "extra" ? open : input.game, customerId: c.id, name, source: input.source, sourceKey: `gift:${randomUUID()}`, liveId });
    if (play) made.push({ customerId: c.id, name, code: play.code });
  }
  await syncTanda();
  return made;
}

// ─── Links sin usuario (dueño 2026-12-26) ──────────────────────────────────

/**
 * «Generar links»: cada link es un turno de un juego de una persona, a nombre de un cliente SIN cuentas (no sale en Clientes) para que
 * cada quien cuente aparte en la tabla del live. Quien tenga el link juega, a cualquier hora. No dan Berries ni
 * cartas físicas (cualquiera podría tener el link): solo se juega y cuenta en la tabla.
 */
export async function createGameLinks(input: { game: unknown; count: unknown; name: unknown }) {
  if (!isGameKey(input.game) || isTableGame(input.game)) throw new ChestError("Los links son para los juegos de una persona. Para las mesas usa la mesa de prueba.");
  const count = Math.min(20, Math.max(1, Math.floor(Number(input.count)) || 1));
  const base = typeof input.name === "string" ? input.name.trim().replace(/^@+/, "").slice(0, 40) : "";
  const liveId = await getCurrentLiveId();
  const made: GameLink[] = [];
  for (let n = 0; n < count; n += 1) {
    const name = base ? (count > 1 ? `${base} ${n + 1}` : base) : "Invitado";
    const customer = await prisma.customer.create({ data: { name }, select: { id: true } });
    const play = await createPlay({ game: input.game, customerId: customer.id, name, source: "link", sourceKey: `link:${randomUUID()}`, liveId });
    if (play) made.push(linkOf(play));
  }
  return made;
}

export type GameLink = { id: number; game: GameKey; code: string; name: string; status: ChestStatus; keys: number; createdAt: string; voided: boolean };
const linkOf = (p: { id: number; game: string; code: string; name: string; status: string; keys: number; createdAt: Date; voidedAt: Date | null }): GameLink => ({
  id: p.id,
  game: gameOf(p.game),
  code: p.code,
  name: p.name,
  status: p.status as ChestStatus,
  keys: p.keys,
  createdAt: p.createdAt.toISOString(),
  voided: Boolean(p.voidedAt),
});

/** Los últimos links que se generaron, con cómo van. */
export async function gameLinks() {
  const rows = await prisma.chestPlay.findMany({
    where: { source: "link" },
    orderBy: { id: "desc" },
    take: 200,
    select: { id: true, game: true, code: true, name: true, status: true, keys: true, createdAt: true, voidedAt: true },
  });
  return rows.map(linkOf);
}

/** Quitar un turno que nadie ha usado, de compra o que dio el dueño. Se puede deshacer (`restorePlay`). */
export async function removePlay(id: number) {
  const removed = await prisma.chestPlay.updateMany({ where: { id, status: "READY", tableId: null, voidedAt: null }, data: { voidedAt: new Date() } });
  if (!removed.count) throw new ChestError("Ese turno ya se usó o está en una tanda: no se puede quitar.");
  await syncTanda();
}

/** Quitarle UN turno a alguien: primero los que dio el dueño y luego el de su compra más nueva. */
export async function takePlay(rawId: unknown, game: unknown) {
  const free = (await openPlays(Math.floor(Number(rawId)) || 0)).filter((p) => p.game === gameOf(game) && p.status === "READY" && p.tableId === null && p.source !== "tiebreak").reverse();
  const play = free.find((p) => p.source === "extra") ?? free[0];
  if (!play) throw new ChestError("No tiene turnos libres. Si está en una tanda, primero sácalo de ella.");
  await removePlay(play.id);
  return play.id;
}

/**
 * Que no juegue con lo que ya compró: se le quitan TODOS sus turnos y, si estaba en la tanda que espera, también sale de ella. Su compra sigue en
 * la fila de compras y lo que ya está jugando no se toca. Regresa qué turnos eran, para «Deshacer».
 */
export async function expelPerson(rawId: unknown) {
  const customerId = Math.floor(Number(rawId)) || 0;
  const seat = await prisma.chestPlay.findFirst({ where: { customerId, status: "READY", voidedAt: null, tableId: { not: null } }, select: { tableId: true } });
  if (seat) await skipPlayer(seat.tableId, customerId);
  const ids = (await openPlays(customerId)).filter((p) => p.status === "READY" && p.tableId === null && (p.source === "purchase" || p.source === "extra")).map((p) => p.id);
  const taken = await prisma.chestPlay.updateMany({ where: { id: { in: ids }, status: "READY", voidedAt: null, tableId: null }, data: { voidedAt: new Date() } });
  if (!taken.count && !seat) throw new ChestError("Esa persona ya no está en la fila.");
  await syncTanda();
  return ids;
}

/** Regresar un turno que se quitó; el de una compra cancelada no vuelve. */
export async function restorePlay(id: number) {
  const play = await prisma.chestPlay.findFirst({ where: { id, status: "READY", voidedAt: { not: null } } });
  if (!play) throw new ChestError("Ese turno ya no se puede regresar.");
  const order = play.orderId ? await prisma.liveStreamOrder.findUnique({ where: { id: play.orderId }, select: { platformStatus: true, paymentStatus: true } }) : null;
  if (order && isPlatformVoided(order)) throw new ChestError("Esa compra se canceló en Palmstreet: su turno no puede regresar.");
  const { game } = await getChestSettings();
  await prisma.chestPlay.update({ where: { id }, data: { voidedAt: null, ...(play.source === "purchase" || play.source === "extra" ? { game } : {}) } });
  await syncTanda();
}
