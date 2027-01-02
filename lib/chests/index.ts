import { randomInt, randomUUID } from "crypto";
import type { ChestGameSettings } from "@prisma/client";
import prisma from "@/lib/prisma";
import { ChestError } from "@/lib/chests/errors";
import { createPlay, goodFicha } from "@/lib/chests/fichas";
import { chestsOnAir } from "@/lib/chests/obs";
import { gamesOnline } from "@/lib/chests/onair";
import { payPlays, soloBerries } from "@/lib/chests/pay";
import { changeSala, fitLevel, readSala } from "@/lib/chests/plan";
import { cardOf } from "@/lib/chests/prizes";
import { soloDone } from "@/lib/chests/sala";
import { applyOptions, canStart, liveOfPlay, optionsOfPlay } from "@/lib/chests/tables";
import { closeAbandoned, watchTren } from "@/lib/chests/tren";
import { openGuests } from "@/lib/chests/guests";
import { getCurrentLiveId } from "@/lib/live-stream/orderQueue";
import { isLiveOnline } from "@/lib/live-stream/types";
import {
  GAME_KEYS,
  MAX_CHANCES,
  STREAM_TABLES,
  chestCount,
  CHEST_VERSION,
  chestKeyAt,
  chestShuffle,
  fichaEnds,
  gameOf,
  isChestModel,
  ladoOf,
  isGameKey,
  isPlayingNow,
  isPrizeLevel,
  normalizeCode,
  notRules,
  optionsToSave,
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
  readOwn,
} from "@/lib/chests/rules";

/**
 * Juegos de Ohara chan en la web (dueño 2026-12-25): lo de cada partida, los links sin usuario y «Los dos cofres». El tren está en
 * lib/chests/tren.ts, las fichas en fichas.ts y quién juega y cuándo en la sala (sala.ts).
 *
 *   1. Cada partida es un `ChestPlay` con un código que solo sabe su teléfono (va en el link que le da la sala).
 *   2. Juega en public/juegos/cofres. El teléfono NUNCA sabe dónde está la llave: `pickChest` lo sortea DESPUÉS de elegir y
 *      lo guarda. Si se le va el internet, vuelve a entrar y sigue en la misma ronda.
 *   3. Studio ve la partida en vivo o repetida: es el mismo juego leyendo `ChestPlay.log`.
 */

const PALMSTREET = "palmstreet";
const MAX_WAIT_S = 999;

export { ChestError };

const settingsFrom = (row: ChestGameSettings | null) => ({
  model: (isChestModel(row?.model) ? row!.model : "nueva") as ChestModel,
  prizeLevel: (isPrizeLevel(row?.prizeLevel) ? row!.prizeLevel : 2) as PrizeLevel,
  prizeChances: row?.prizeChances ?? 1,
  berries: readBerries(row?.berries),
  options: readOptions(row?.options),
});
export type ChestSettings = ReturnType<typeof settingsFrom>;
export const getChestSettings = async () => settingsFrom(await prisma.chestGameSettings.findUnique({ where: { id: 1 } }));

/** Todo lo de un juego en las reglas: sirve para saber a cuáles se les movió algo. */
const ofGame = ({ berries, options: o }: ChestSettings, game: GameKey) =>
  JSON.stringify([o.levels[game], o[game as "dice"], o.kamikaze[game as "dice"], o.maldad[game as "kaido"], o.autos[game], o.lados[game], o.unaCamara[game], berries[game]]);

/**
 * Guarda las reglas de siempre, un cambio a la vez: dos admins al mismo tiempo no se borran lo suyo. Las mesas del live de ese juego se quedan sin reglas propias, también
 * la que se está llenando: así lo que se ve es lo guardado. Las salas privadas no se tocan. `game` = aunque nada haya cambiado.
 */
async function changeSettings(change: (now: ChestSettings) => ChestSettings, game?: GameKey) {
  let saved!: ChestSettings;
  await changeSala(async (sala, tx) => {
    const now = settingsFrom(await tx.chestGameSettings.findUnique({ where: { id: 1 } }));
    const next = (saved = change(now));
    await tx.chestGameSettings.update({ where: { id: 1 }, data: { ...next, berries: { v: BERRIES_V, ...next.berries } } });
    const moved = GAME_KEYS.filter((key) => key === game || ofGame(now, key) !== ofGame(next, key));
    const waiting = await tx.gameTable.findMany({ where: { ...STREAM_TABLES, status: "WAITING", game: { in: moved } } });
    for (const table of waiting) {
      const key = gameOf(table.game);
      // En un juego de una persona, [] = lo de siempre (`soloBerries`).
      await tx.gameTable.update({ where: { id: table.id }, data: { level: null, own: notRules(key, readOwn(key, table.own)), berries: table.free || !isTableGame(key) ? [] : next.berries[key] } });
    }
    return { ...sala, mesas: sala.mesas.map((m) => (moved.includes(m.game) ? { ...m, level: null, own: notRules(m.game, m.own) } : m)) };
  });
  await applyOptions(saved.options);
  return saved;
}

/** Studio → Juegos → Reglas. Solo cambia lo que trae `input`. */
export const saveChestSettings = (input: Record<string, unknown>) =>
  changeSettings((now) => {
    const put = (input.options && typeof input.options === "object" ? input.options : {}) as Record<string, object | undefined>;
    return {
      model: isChestModel(input.model) ? input.model : now.model,
      prizeLevel: isPrizeLevel(input.prizeLevel) ? input.prizeLevel : now.prizeLevel,
      prizeChances: Number.isInteger(input.prizeChances) ? Math.min(MAX_CHANCES, Math.max(1, input.prizeChances as number)) : now.prizeChances,
      berries: readBerries({ ...now.berries, ...(input.berries && typeof input.berries === "object" ? input.berries : {}), v: BERRIES_V }),
      options: readOptions(Object.fromEntries(Object.entries(now.options).map(([key, value]) => [key, { ...value, ...put[key] }]))),
    };
  });

/** Lo que se cambió desde una mesa o un juego rápido: queda para siempre y para todos los admins (dueño 2026-12-31). `own` = solo lo que se movió. */
export async function saveRules(rawGame: unknown, rawLevel: unknown, rawOwn: unknown) {
  if (!isGameKey(rawGame)) throw new ChestError("Elige el juego.");
  const game = rawGame;
  const own = readOwn(game, rawOwn);
  await changeSettings((now) => ({ ...now, berries: own.berries ? { ...now.berries, [game]: own.berries } : now.berries, options: optionsToSave(game, now.options, fitLevel(game, rawLevel), own) }), game);
}

// ─── La persona ───────────────────────────────────────────────────────────

/** La carta que se ganó cada partida. */
async function prizesOf(playIds: number[]) {
  const rows = playIds.length ? await prisma.gamePrize.findMany({ where: { playId: { in: playIds }, status: "WON" } }) : [];
  return new Map<number, PrizeCard>(rows.map((row) => [row.playId!, cardOf(row)]));
}

export type MyChestPlay = { game: GameKey; prize: PrizeCard | null; code: string; source: ChestSource; status: ChestStatus; keys: number; place: number | null; berries: number; createdAt: string };
export type MyGames = {
  /** Fichas sin usar y cuándo vence la primera. */
  fichas: number;
  expiresAt: string | null;
  /** Lo que ya jugó, lo más nuevo primero. */
  plays: MyChestPlay[];
};

export async function gamesOfCustomer(customerId: number): Promise<MyGames> {
  await closeAbandoned();
  await payPlays().catch((error) => console.error("[juegos] berries", error));
  const [done, fichas] = await Promise.all([
    prisma.chestPlay.findMany({ where: { customerId, voidedAt: null, status: "DONE" }, orderBy: { id: "desc" }, take: 60, omit: { log: true, setup: true } }),
    prisma.chestPlay.findMany({ where: { customerId, ...goodFicha() }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
  ]);
  const prizes = await prizesOf(done.map((p) => p.id));
  return {
    fichas: fichas.length,
    expiresAt: fichas.length ? fichaEnds(fichas[0].createdAt).toISOString() : null,
    plays: done.map((p) => ({ game: gameOf(p.game), prize: prizes.get(p.id) ?? null, code: p.code, source: p.source as ChestSource, status: p.status as ChestStatus, keys: p.keys, place: p.place, berries: p.berries ?? 0, createdAt: p.createdAt.toISOString() })),
  };
}

/** Cuántas fichas tiene, para la barra de arriba (siempre, con la sala abierta o cerrada). */
export const fichasOf = (customerId: number) => prisma.chestPlay.count({ where: { customerId, ...goodFicha() } });

/** Lo mismo para todos (se guarda en el CDN): ¿la sala está abierta?, ¿hay live?, ¿qué se juega ahorita?, ¿hay alguien invitado a una sala privada? */
export async function gameSign() {
  const [{ open }, tables, online, guests] = await Promise.all([readSala(), prisma.gameTable.findMany({ where: { ...STREAM_TABLES, status: { in: ["WAITING", "PLAYING"] } }, orderBy: { id: "asc" }, select: { game: true, status: true } }), gamesOnline(), openGuests()]);
  const now = tables.find((t) => t.status === "PLAYING") ?? tables[0];
  return { on: open || tables.length > 0, online, game: now ? gameOf(now.game) : null, guests: guests.length > 0 };
}
export type GameSign = Awaited<ReturnType<typeof gameSign>>;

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
  const options = await optionsOfPlay(play);
  const level = play.status === "READY" ? options.levels.cofres : chestSetupOf(play).level;
  // Para decirle al final cuántos Berries le dio: [por cofre, máximo]; null = esta partida no da.
  const list = givesBerries(play.source) ? await soloBerries(play, "cofres") : [];
  const berries = berriesFor("cofres", list, { place: null, keys: 1 }) ? list : null;
  return { name: play.name, status: play.status, log: fullLog(play), model: settings.model, level, count: chestCount(level), berries, paid: play.berries, lado: ladoOf("cofres", options) };
}

/** «Jugar»: desde aquí el código está usado (se puede seguir la partida, no empezar otra). */
export async function startPlay(rawCode: unknown): Promise<{ level: GameLevel } | null> {
  const play = await playByCode(rawCode);
  if (!play) return null;
  if (play.status !== "READY") return { level: chestSetupOf(play).level };
  if (!(await canStart(play))) throw new ChestError("offline");
  const now = new Date();
  const setup: ChestSetup = { level: (await optionsOfPlay(play)).levels.cofres, seed: randomInt(2 ** 32), v: CHEST_VERSION };
  const started = await prisma.chestPlay.updateMany({
    where: { id: play.id, status: "READY" },
    data: { status: "PLAYING", startedAt: now, seenAt: now, liveId: await liveOfPlay(play), setup },
  });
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
      if (side !== chest) {
        await payPlays([play.id]).catch((error) => console.error("[juegos] berries", error));
        await soloDone(play.id);
      }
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
  /** En su mesa. */
  place: number | null;
  berries: number;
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
  /** Para abrir su chat de Palmstreet con la extensión. */
  palmstreet: { userId: string; username: string } | null;
};

/** Los lives con partidas (de un juego o de todos), y cuál se ve: el elegido o, sin elegir, el que está al aire o el último. */
export async function livesOf(requested: string | null, game: GameKey | null = null) {
  const [currentLiveId, grouped] = await Promise.all([
    getCurrentLiveId(),
    prisma.chestPlay.groupBy({ by: ["liveId"], where: { ...(game ? { game } : {}), voidedAt: null, status: { not: "READY" } }, _count: { _all: true }, _max: { createdAt: true } }),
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
  return { currentLiveId, lives, liveId };
}

/** La tabla de un juego en un live: lo que se jugó y lo que se está jugando. */
export async function chestBoard(requested: string | null, requestedGame: string | null) {
  const game = gameOf(requestedGame);
  await closeAbandoned().catch((error) => console.error("[juegos] abandonadas", error));
  const { currentLiveId, lives, liveId } = await livesOf(requested, game);
  // Sin `log` ni `setup`: son largos y aquí no se usan.
  const saved = await prisma.chestPlay.findMany({ where: { game, voidedAt: null, liveId, status: { not: "READY" } }, orderBy: { id: "asc" }, take: 2000, omit: { log: true, setup: true } });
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
      place: p.place,
      berries: p.berries ?? 0,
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
  const people = customers.map((c): ChestPerson => {
    const ps = c.identities.find((i) => i.key.startsWith("ps:") && !i.key.startsWith("ps:name:"));
    return {
      id: c.id,
      name: c.name,
      avatarUrl: c.avatarUrl,
      hasAccount: c.identities.some((i) => i.key.startsWith("u:")),
      palmstreet: ps ? { userId: ps.key.slice(3), username: ps.label.replace(/^@+/, "") } : null,
    };
  });
  return { game, lives, liveId, /** El de ahorita: en otro solo se ve lo que pasó. */ currentLiveId, people, onAir: await chestsOnAir(), ...rankPlays(plays), serverNow: Date.now() };
}
export type ChestBoard = Awaited<ReturnType<typeof chestBoard>>;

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

/** Un link que ya no se quiere: deja de servir si nadie lo ha usado. */
export async function cancelLink(id: number) {
  const removed = await prisma.chestPlay.updateMany({ where: { id, source: "link", status: "READY", voidedAt: null }, data: { voidedAt: new Date() } });
  if (!removed.count) throw new ChestError("Ese link ya se usó.");
}
