import { randomInt } from "crypto";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { award } from "@/lib/berries";
import { ChestError } from "@/lib/chests/errors";
import { goodFicha, issueFichas, voidCancelledPlays } from "@/lib/chests/fichas";
import { nightOf } from "@/lib/chests/night";
import { liveNow } from "@/lib/chests/onair";
import { freePrizes, holdPrizes } from "@/lib/chests/plan";
import { cardOf } from "@/lib/chests/prizes";
import { readPresence, roomsReady } from "@/lib/chests/room";
import { GAMES, gameOf, isBossGame, isGameKey, readOwn, type GameKey, type PrizeCard } from "@/lib/chests/rules";
import { createTable, personOf, syncSala, type Person } from "@/lib/chests/sala";
import { cancelTable, dropFree, freePlay, json, readSeats, reseat, seatOf, whoIs } from "@/lib/chests/tables";
import { MAX_PLAYERS, MIN_PLAYERS, canRedo, everyoneOf, finalOf, fits, gameNow, hasPlayed, isOver, isReady, markOf, membersOf, nextMatch, nextOf, playedEver, readConfig, realMatches, remake, reshaped, roundName, roundNow, roundsFor, settle, standings, rollOf, swapPerson, tally, teamPlaces, teamSeat, turnsOf, unitOf, withoutPeople, type RollPerson, type TorneoConfig, type TorneoMatch, type TorneoPlayer } from "@/lib/chests/torneo/bracket";
import { locked, readTorneo, save, type Torneo } from "@/lib/chests/torneo/data";
import { tellStream } from "@/lib/chests/torneo/envivo";
import { ensureCustomers } from "@/lib/customers";
import { levelsFor, START, type OldMatch } from "@/lib/chests/torneo/nivel";
import { publicTorneo } from "@/lib/chests/torneo/publico";
import { bracketShown, putBracket } from "@/lib/chests/torneo/stream";
import { isLiveOnline, isPlatformVoided } from "@/lib/live-stream/types";
import { shortLabelName } from "@/lib/live-stream/orderLabel";
import { SHOP_TZ } from "@/lib/time/shopZone";

/**
 * Torneos de los juegos (dueño 2027-01-01: «crear torneos de N jugadores… que sea súper customizable… justo y competitivo»). Studio → Juegos → Torneos lo arma y lo lleva;
 * la gente lo ve en /juegos → Bracket.
 *
 *   DRAFT  → se arma: la gente sale de quien compró fichas en un live (más quien ponga el dueño). Cada cambio se guarda y la llave se vuelve a armar.
 *   ACTIVE → cada partida es una mesa normal de la Sala (`GameTable` con mesaId "torneo:<id>:<partida>", sin gastar ficha): se empieza, se pausa y sale en OBS como cualquiera.
 *            Al terminar, `tickTorneos` apunta cómo quedó, pasa a quien ganó y llama a la que sigue.
 *   DONE   → lugares, Berries y premios, una sola vez.
 *
 * Entrar al torneo cuesta UNA ficha para todo el torneo (a quien tenga): queda usada con `setup.torneo`. Si se cancela, regresa.
 */

type Tx = Prisma.TransactionClient;
const list = <T>(value: unknown) => (Array.isArray(value) ? (value as T[]) : []);

const int = (value: unknown) => Math.floor(Number(value)) || 0;
/** Si en este tiempo no quedó lista su mesa, se puede volver a llamar. */
const CALLING_MS = 30_000;
const shuffle = <T>(items: T[]) => {
  const all = [...items];
  for (let i = all.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all;
};

async function change(id: unknown, status: "DRAFT" | "ACTIVE" | "any", edit: (t: Torneo, tx: Tx) => Torneo | Promise<Torneo>): Promise<Torneo> {
  return locked(async (tx) => {
    const row = await tx.gameTournament.findUnique({ where: { id: int(id) } });
    if (!row) throw new ChestError("Ese torneo ya no existe.");
    if (status === "any" ? row.status !== "DRAFT" && row.status !== "ACTIVE" : row.status !== status) throw new ChestError(row.status === "DRAFT" ? "Ese torneo todavía no empieza." : row.status === "ACTIVE" ? "Ese torneo ya empezó." : "Ese torneo ya terminó.");
    const next = await edit(readTorneo(row), tx);
    await save(tx, next);
    return next;
  });
}

// ─── La gente ─────────────────────────────────────────────────────────────

/** Nombre y foto; quien no tiene usuario del live sale con nombre corto (se ve en público). */
async function facesOf(ids: number[]) {
  const rows = await prisma.customer.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true } } } });
  return new Map(
    rows.map((c) => {
      const keys = c.identities.map((i) => i.key);
      const known = !keys.length || keys.some((key) => key.startsWith("ps:") || key.startsWith("tt:"));
      const name = whoIs(c).name;
      return [c.id, { id: c.id, name: known ? name : (shortLabelName(name) ?? name), avatarUrl: c.avatarUrl }];
    }),
  );
}

type Bought = { liveId: string; customerId: number; fichas: number };
/** Cuántas fichas compró cada quien en cada live. La que se gastó en un torneo también cuenta; las de compras canceladas, no. */
const boughtFichas = () => prisma.$queryRaw<Bought[]>`
  SELECT o."liveId" AS "liveId", p."customerId" AS "customerId", count(*)::int AS fichas
  FROM "ChestPlay" p JOIN "LiveStreamOrder" o ON o.id = p."orderId"
  WHERE p.source = 'purchase' AND p."sourceKey" LIKE 'order:%' AND o."liveId" IS NOT NULL AND (p."voidedAt" IS NULL OR p.setup->>'torneo' IS NOT NULL)
  GROUP BY 1, 2`;

/** Por si alguien compró (o canceló) hace un segundo. */
const freshFichas = async () => {
  await Promise.all([issueFichas(), voidCancelledPlays()]).catch((error) => console.error("[torneos] fichas", error));
  return boughtFichas();
};

export type TorneoLive = { ids: string[]; at: string; online: boolean; people: number; fichas: number };
/** Los lives donde alguien compró fichas, el más nuevo primero. Si uno se cayó y volvió antes de una hora, es el mismo (lib/chests/night.ts). */
async function torneoLives(bought: Bought[]): Promise<TorneoLive[]> {
  const rows = await prisma.liveStreamLive.findMany({ where: { platform: "palmstreet" }, orderBy: { firstSeenAt: "desc" }, take: 120, select: { liveId: true, firstSeenAt: true, lastSeenAt: true, lastFrameAt: true, endedAt: true } });
  const seen = new Set<string>();
  const lives = rows.flatMap((row): TorneoLive[] => {
    if (seen.has(row.liveId)) return [];
    const { ids } = nightOf(rows, row.liveId);
    ids.forEach((id) => seen.add(id));
    const mine = bought.filter((b) => ids.includes(b.liveId));
    const first = rows.filter((r) => ids.includes(r.liveId)).at(-1)!;
    return mine.length ? [{ ids, at: first.firstSeenAt.toISOString(), online: isLiveOnline(row), people: new Set(mine.map((b) => b.customerId)).size, fichas: mine.reduce((sum, b) => sum + b.fichas, 0) }] : [];
  });
  return lives.slice(0, 40);
}

/** Lo jugado de verdad, del más viejo al más nuevo, para saber quién es bueno. En los de uno contra todos no se compara a nadie. */
let old: { at: number; value: Promise<OldMatch[]> } | null = null;
/** Se guarda un momento: pasando lista entran varios seguidos. */
function oldMatches(): Promise<OldMatch[]> {
  if (!old || Date.now() - old.at > 30_000) old = { at: Date.now(), value: readOldMatches() };
  old.value.catch(() => (old = null));
  return old.value;
}
async function readOldMatches(): Promise<OldMatch[]> {
  const rows = await prisma.gameTable.findMany({ where: { status: "DONE", test: false }, orderBy: { id: "desc" }, take: 3000, select: { game: true, seats: true } });
  return rows.reverse().flatMap(({ game, seats }): OldMatch[] => {
    if (!isGameKey(game) || isBossGame(game)) return [];
    return [{ game, places: readSeats(seats).flatMap((s) => (s.customerId && s.place && !s.bot ? [{ id: s.customerId, place: s.place }] : [])) }];
  });
}
const gamesOfLevel = (c: TorneoConfig): GameKey[] => (c.pick === "uno" ? (c.game ? [c.game] : []) : c.pick === "azar" ? c.pool : []);
async function withLevels(players: TorneoPlayer[], config: TorneoConfig) {
  const levels = levelsFor(players.map((p) => p.id), await oldMatches(), gamesOfLevel(config));
  return players.map((p) => ({ ...p, ...(levels.get(p.id) ?? { level: START, games: 0 }) }));
}

async function playersOfLive(liveIds: string[]): Promise<TorneoPlayer[]> {
  if (!liveIds.length) return [];
  const count = new Map<number, number>();
  for (const b of await boughtFichas()) if (liveIds.includes(b.liveId)) count.set(b.customerId, (count.get(b.customerId) ?? 0) + b.fichas);
  const faces = await facesOf(Array.from(count.keys()));
  return Array.from(count).flatMap(([id, fichas]) => (faces.has(id) ? [{ ...faces.get(id)!, fichas, level: START, games: 0 }] : []));
}

// ─── Armar ────────────────────────────────────────────────────────────────

const rebuild = (t: Torneo, fresh = false): Torneo => remake(t, (n) => randomInt(n), fresh);
/** Quien llega nuevo cae en cualquier lugar, no siempre al final. */
const mixIn = (players: TorneoPlayer[], added: TorneoPlayer[], config: TorneoConfig) =>
  added.reduce((all, p) => {
    const at = config.seeding === "mano" ? all.length : randomInt(all.length + 1);
    return [...all.slice(0, at), p, ...all.slice(at)];
  }, players);

const nameFor = (at: string | null) => `Torneo del ${new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", timeZone: SHOP_TZ }).format(at ? new Date(at) : new Date())}`;

/** Un torneo nuevo con la gente del live de ahorita (o del último con fichas). `empty` = abierto: sin nadie, entra quien escriba «!torneo» y tenga ficha. Empieza con los ajustes del anterior. */
export async function newTorneo(empty = false): Promise<number> {
  const [lives, last] = await Promise.all([freshFichas().then(torneoLives), prisma.gameTournament.findFirst({ orderBy: { id: "desc" }, select: { config: true } })]);
  const live = empty ? null : (lives[0] ?? null);
  const config = { ...readConfig(last?.config), liveIds: live?.ids ?? [], liveAt: live?.at ?? null, prizes: [], out: [], roll: null, before: [], walkIn: empty, seeding: readConfig(last?.config).seeding === "azar" ? ("azar" as const) : ("nivel" as const) };
  const players = (await withLevels(shuffle(await playersOfLive(config.liveIds)), config)).slice(0, MAX_PLAYERS);
  const row = await prisma.gameTournament.create({ data: { name: nameFor(config.liveAt), config: json(config), players: json(players) } });
  await change(row.id, "DRAFT", (t) => rebuild(t));
  return row.id;
}

export async function setTorneo(id: unknown, raw: { name?: unknown; config?: unknown }) {
  const asked = (raw.config && typeof raw.config === "object" ? raw.config : {}) as Record<string, unknown>;
  await change(id, "any", async (t) => {
    const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 60) : t.name;
    // Ya empezado, lo que arma la llave no se mueve.
    const { prizes: _prizes, liveIds: _ids, liveAt: _at, out: _out, roll: _roll, before: _before, ...free } = asked;
    if (t.status === "ACTIVE") return { ...t, name, config: readConfig({ auto: free.auto, berries: free.berries, stream: free.stream }, t.config) };
    let config = readConfig(free, t.config);
    // 1 contra 1 a 3 no es lo mismo que en grupo: al cambiar empieza con lo normal.
    if (!config.fair && config.size !== t.config.size) config = readConfig(free, { ...config, pass: null, ...((config.size === 2) !== (t.config.size === 2) ? { series: 1, finalSeries: config.size === 2 ? 3 : 1 } : {}) });
    const other = JSON.stringify(gamesOfLevel(config)) !== JSON.stringify(gamesOfLevel(t.config));
    let players = other ? await withLevels(t.players, config) : t.players;
    if (config.seeding !== t.config.seeding && config.seeding !== "mano") players = shuffle(players);
    return rebuild({ ...t, name, config, players });
  });
}

/** La gente de otro live. Quien puso el dueño a mano se queda. */
export async function setLive(id: unknown, rawIds: unknown, walkIn?: boolean) {
  const ids = list<unknown>(rawIds).map(String);
  const live = (await torneoLives(await freshFichas())).find((l) => l.ids.some((x) => ids.includes(x))) ?? null;
  const people = await playersOfLive(live?.ids ?? []);
  await change(id, "DRAFT", async (t, tx) => {
    const mine = t.players.filter((p) => p.extra || p.walk || p.host).map((p) => ({ ...p, fichas: people.find((x) => x.id === p.id)?.fichas ?? 0 }));
    const config = { ...t.config, liveIds: live?.ids ?? [], liveAt: live?.at ?? null, out: [], ...(walkIn === undefined ? {} : { walkIn }) };
    const players = [...mine, ...shuffle(people.filter((p) => !mine.some((x) => x.id === p.id)))].slice(0, MAX_PLAYERS);
    await freeGone(tx, t, players);
    // El nombre que puso el dueño no se toca.
    return rebuild({ ...t, name: t.name === nameFor(t.config.liveAt) ? nameFor(config.liveAt) : t.name, config, players: await withLevels(config.seeding === "mano" ? players : shuffle(players), config) });
  });
}

/** Agrega a quien sea, haya comprado o no. `host` = es el dueño. */
export async function addPeople(id: unknown, rawIds: unknown, host?: Person) {
  const people = host ? [host] : await Promise.all(list<unknown>(rawIds).slice(0, MAX_PLAYERS).map((x) => personOf(x)));
  const faces = await facesOf(people.map((p) => p.customerId));
  await change(id, "DRAFT", async (t) => {
    const bought = new Map((await playersOfLive(t.config.liveIds)).map((p) => [p.id, p.fichas]));
    const added = people.filter((p, i) => people.findIndex((x) => x.customerId === p.customerId) === i && !t.players.some((x) => x.id === p.customerId));
    if (!added.length) {
      if (host) return rebuild({ ...t, players: t.players.map((p) => (p.id === host.customerId ? { ...p, host: true as const } : p)) });
      throw new ChestError("Ya está en el torneo.");
    }
    if (t.players.length + added.length > MAX_PLAYERS) throw new ChestError(`Máximo ${MAX_PLAYERS} personas por torneo.`);
    const fresh = added.map((p): TorneoPlayer => ({ id: p.customerId, name: faces.get(p.customerId)?.name ?? p.name, avatarUrl: p.avatarUrl, fichas: bought.get(p.customerId) ?? 0, level: START, games: 0, ...(bought.has(p.customerId) ? {} : { extra: true as const }), ...(host ? { host: true as const } : {}) }));
    return rebuild({ ...t, config: { ...t.config, out: t.config.out.filter((p) => !fresh.some((x) => x.id === p.id)) }, players: mixIn(t.players, await withLevels(fresh, t.config), t.config) });
  });
}
/** Saca a una o a varias (las que no llegaron) y la llave se vuelve a armar con quienes quedan. Se guarda quiénes eran, por si regresan. */
export const dropPeople = (id: unknown, rawIds: unknown) =>
  change(id, "DRAFT", async (t, tx) => {
    const next = withoutPeople(t, list<unknown>(rawIds).map(int));
    await freeGone(tx, t, next.players);
    return rebuild(next);
  });

// ─── Pasar lista («!torneo») ──────────────────────────────────────────────

/** El reloj de quien manda el chat puede ir un poco distinto. */
const CLOCK_SLACK_MS = 3_000;
const rolling = async () => (await prisma.gameTournament.findMany({ where: { status: "DRAFT" }, orderBy: { id: "desc" }, take: 20 })).map(readTorneo).find((t) => t.config.roll) ?? null;

/** Alguien escribió «!torneo» (Palmstreet o TikTok). Cuenta mientras el torneo no empiece, aunque ya no se vea en el stream. Regresa true si es nuevo. */
export async function checkIn(author: { identityKey: string; username: string; avatarUrl: string | null }, at: Date): Promise<boolean> {
  const t = await rolling();
  if (!t || at.getTime() < Date.parse(t.config.roll!.at) - CLOCK_SLACK_MS) return false;
  const id = (await ensureCustomers([{ key: author.identityKey, label: author.username, avatarUrl: author.avatarUrl }])).get(author.identityKey);
  if (!id || (t.config.roll!.people.some((p) => p.id === id) && !canWalk(t, id))) return false;
  const face = (await facesOf([id])).get(id);
  return markHere(t, [{ id, name: face?.name ?? author.username, avatarUrl: face?.avatarUrl ?? author.avatarUrl, ...(author.identityKey.startsWith("tt:") ? { tt: true as const } : {}) }]);
}
/** ¿Entraría solo si tiene ficha? No si el dueño lo sacó después de confirmar. */
const canWalk = (t: Torneo, id: number) =>
  Boolean(t.config.walkIn && t.config.roll?.open) && t.players.length < MAX_PLAYERS && !t.players.some((p) => p.id === id) && !(t.config.out.some((p) => p.id === id) && t.config.roll!.people.some((p) => p.id === id));
/** De estas personas, quiénes tienen una ficha libre (la de la mesa que se está llenando también sirve: así se gasta al empezar). */
async function withFicha(ids: number[]): Promise<Set<number>> {
  if (!ids.length) return new Set();
  const rows = await prisma.chestPlay.findMany({ where: { ...goodFicha(), customerId: { in: ids }, OR: [{ tableId: null }, { tableId: { in: await filaTables(prisma) } }] }, select: { customerId: true } });
  return new Set(rows.map((r) => r.customerId));
}
const filaTables = async (tx: Tx) => (await tx.gameTable.findMany({ where: { status: "WAITING", mode: "fila", test: false }, select: { id: true } })).map((f) => f.id);

/** Los pone en verde y, si es abierto y tienen ficha, los mete al torneo. Regresa si cambió algo; si el torneo empezó justo en ese momento, no. */
async function markHere(seen: Torneo, people: RollPerson[]): Promise<boolean> {
  const { id } = seen;
  const could = people.filter((p) => canWalk(seen, p.id));
  const ready = await withFicha(could.map((p) => p.id));
  const walkers = await withLevels(could.filter((p) => ready.has(p.id)).map((p): TorneoPlayer => ({ id: p.id, name: p.name, avatarUrl: p.avatarUrl, fichas: 0, walk: true, level: START, games: 0 })), seen.config);
  return locked(async (tx) => {
    const row = await tx.gameTournament.findUnique({ where: { id } });
    const t = row?.status === "DRAFT" ? readTorneo(row) : null;
    const roll = t?.config.roll;
    const fresh = roll ? people.filter((p) => !roll.people.some((x) => x.id === p.id)) : [];
    const added = t ? walkers.filter((p) => canWalk(t, p.id)).slice(0, MAX_PLAYERS - t.players.length) : [];
    if (!t || !roll || (!fresh.length && !added.length)) return false;
    const next: Torneo = { ...t, config: { ...t.config, roll: { ...roll, people: [...roll.people, ...fresh] } } };
    await save(tx, added.length ? rebuild({ ...next, config: { ...next.config, out: next.config.out.filter((p) => !added.some((x) => x.id === p.id)) }, players: mixIn(t.players, added, t.config) }) : next);
    return true;
  });
}

/** «Pasar lista»: sale en el stream. `again` = borrar quién había confirmado y empezar de cero. */
export async function callRoll(id: unknown, on: boolean, again = false) {
  await change(id, "DRAFT", async (t, tx) => {
    // Una a la vez: un «!torneo» es de un solo torneo.
    if (on)
      for (const other of (await tx.gameTournament.findMany({ where: { status: "DRAFT", id: { not: t.id } } })).map(readTorneo))
        if (other.config.roll) await save(tx, { ...other, config: { ...other.config, roll: null } });
    const roll = t.config.roll && !again ? { ...t.config.roll, open: on } : on ? { open: true, at: new Date().toISOString(), people: [] } : null;
    return { ...t, config: { ...t.config, roll } };
  });
}
/** «Armar con los que están»: salen quienes no confirmaron y la llave se rehace. La lista se quita del stream. */
export const keepHere = (id: unknown) =>
  change(id, "DRAFT", async (t, tx) => {
    if (!t.config.roll) throw new ChestError("Primero pasa lista.");
    const { here, missing } = rollOf(t);
    if (here.length < MIN_PLAYERS) throw new ChestError(here.length ? "Solo ha confirmado una persona: se necesitan al menos 2." : "Todavía no confirma nadie.");
    const next = withoutPeople({ ...t, config: { ...t.config, roll: { ...t.config.roll, open: false } } }, missing.map((p) => p.id));
    await freeGone(tx, t, next.players);
    return rebuild(next);
  });

/** «Sortear otra vez»: a la gente (quien tiene el mismo nivel cambia de lugar) o los juegos. */
export const drawAgain = (id: unknown, what: unknown) => change(id, "DRAFT", (t) => (what === "juegos" ? rebuild(t, true) : rebuild({ ...t, config: t.config.seeding === "mano" ? { ...t.config, seeding: "azar" } : t.config, players: shuffle(t.players) })));
/** Dos personas cambian de lugar en la llave: desde ahí manda el dueño. */
export const swapPlayers = (id: unknown, rawA: unknown, rawB: unknown) =>
  change(id, "DRAFT", (t) => {
    const [a, b] = [rawA, rawB].map((x) => t.players.findIndex((p) => p.id === int(x)));
    if (a < 0 || b < 0) throw new ChestError("Esa persona ya no está en el torneo.");
    const players = [...t.players];
    [players[a], players[b]] = [players[b], players[a]];
    return rebuild({ ...t, config: { ...t.config, seeding: "mano" }, players });
  });

/** El juego de una partida (`match`) o de toda una ronda (`round`). `index` = cuál de la serie; sin eso, todas las que falten. */
export async function setGame(id: unknown, { match, round, index, game }: { match?: unknown; round?: unknown; index?: unknown; game?: unknown }) {
  if (!isGameKey(game)) throw new ChestError("Elige el juego.");
  const t = await change(id, "any", (t) => {
    const mine = t.matches.filter((m) => m.slots.length > 1 && m.rank === null && (match === undefined ? m.round === int(round) : m.id === match));
    if (!mine.length) throw new ChestError("Esa partida ya se jugó.");
    if (mine.some((m) => !fits(game, m.slots.length, t.config.team))) throw new ChestError(`«${GAMES[game].name.es}» no se puede jugar ${t.config.team ? `${t.config.team} contra ${t.config.team}` : "con las personas de esa partida"}.`);
    const matches = t.matches.map((m) => (mine.includes(m) ? { ...m, games: m.games.map((g, i) => (i >= m.plays.length && (index === undefined || index === null || i === int(index)) ? game : g)) } : m));
    return { ...t, config: { ...t.config, pick: "elige" as const }, matches };
  });
  // Si su mesa ya estaba esperando con el otro juego, se arma otra.
  const waiting = t.matches.find((m) => m.table !== null && (match === undefined ? m.round === int(round) : m.id === match));
  const table = waiting && (await prisma.gameTable.findUnique({ where: { id: waiting.table! }, select: { status: true, game: true } }));
  if (waiting && table?.status === "WAITING" && table.game !== gameNow(waiting)) await callMatch(id, waiting.id);
}

export async function setPrize(id: unknown, rawPrize: unknown, rawPlace: unknown, add: boolean) {
  const [prize, place] = [int(rawPrize), Math.min(4, Math.max(1, int(rawPlace) || 1))];
  await change(id, "any", async (t, tx) => {
    if (add && !(await holdPrizes(tx, [prize])).length) throw new ChestError("Ese premio ya no está libre.");
    if (!add) await freePrizes(tx, t.config.prizes.filter((p) => p.id === prize).map((p) => p.id));
    return { ...t, config: { ...t.config, prizes: add ? [...t.config.prizes, { id: prize, place }] : t.config.prizes.filter((p) => p.id !== prize) } };
  });
}

/** Lo que falta para poder empezar. */
export function problemsOf(t: Pick<Torneo, "players" | "config" | "matches">): string[] {
  if (t.players.length < MIN_PLAYERS) return ["Faltan personas: se necesitan al menos 2."];
  // Con ese juego no hay manera: es para más gente, o solo de uno.
  const only = t.config.pick === "uno" && t.config.game ? GAMES[t.config.game] : null;
  if (!roundsFor(t.players.length, t.config)) return [only?.table ? `«${only.name.es}» es de ${only.table.min} a ${only.table.max} personas: con ${t.players.length} no se puede. Elige otro juego.` : "Ninguno de los juegos que marcaste sirve con esta gente."];
  const empty = realMatches(t.matches).filter((m) => m.games.some((g) => g === null));
  if (!empty.length || t.config.pick === "elige") return [];
  return [t.config.pick === "uno" ? "Elige un juego que sirva para todas las partidas." : "Ninguno de los juegos que marcaste sirve para estas partidas."];
}

// ─── Empezar, cancelar ────────────────────────────────────────────────────

export async function startTorneo(id: unknown) {
  if (!roomsReady()) throw new ChestError("Falta conectar las mesas (JUEGOS_URL).");
  await change(id, "DRAFT", async (t, tx) => {
    const [problem] = problemsOf(t);
    if (problem) throw new ChestError(problem);
    return { ...t, status: "ACTIVE", startedAt: new Date(), players: t.config.spend ? await spendFichas(tx, t) : t.players };
  });
  await syncSala(); // quien tenía su ficha apartada en la mesa de la fila sale de ahí
}

/** Una ficha por persona, para todo el torneo: primero de las de ese live. Quien ya no tiene entra igual (lo puso el dueño, o ya la jugó). */
async function spendFichas(tx: Tx, t: Torneo): Promise<TorneoPlayer[]> {
  const fila = await filaTables(tx);
  const free = await tx.chestPlay.findMany({ where: { ...goodFicha(), customerId: { in: t.players.filter((p) => !p.host).map((p) => p.id) }, OR: [{ tableId: null }, { tableId: { in: fila } }] }, orderBy: { createdAt: "asc" }, select: { id: true, customerId: true, orderId: true, tableId: true } });
  const orders = new Map((await tx.liveStreamOrder.findMany({ where: { id: { in: free.flatMap((f) => f.orderId ?? []) } }, select: { id: true, liveId: true } })).map((o) => [o.id, o.liveId]));
  const ours = (f: (typeof free)[number]) => Number(t.config.liveIds.includes(orders.get(f.orderId ?? 0) ?? ""));
  const players: TorneoPlayer[] = [];
  for (const p of t.players) {
    // Ya la había gastado: la llave se rehízo a medio torneo.
    if (p.ficha) {
      players.push(p);
      continue;
    }
    const mine = free.filter((f) => f.customerId === p.id).sort((a, b) => ours(b) - ours(a) || Number(a.tableId !== null) - Number(b.tableId !== null))[0];
    const used = mine ? await tx.chestPlay.updateMany({ where: { id: mine.id, status: "READY", voidedAt: null }, data: { voidedAt: new Date(), setup: { torneo: t.id } } }) : null;
    players.push(used?.count ? { ...p, ficha: mine!.id } : p);
  }
  return players;
}
/** Se canceló: cada quien recupera la suya, menos la de una compra que también se canceló. */
async function returnFichas(tx: Tx, players: TorneoPlayer[]) {
  const plays = await tx.chestPlay.findMany({ where: { id: { in: players.flatMap((p) => p.ficha ?? []) }, status: "READY", voidedAt: { not: null } }, select: { id: true, orderId: true } });
  const orders = await tx.liveStreamOrder.findMany({ where: { id: { in: plays.flatMap((p) => p.orderId ?? []) } }, select: { id: true, platformStatus: true, paymentStatus: true } });
  const gone = new Set(orders.filter((o) => isPlatformVoided(o)).map((o) => o.id));
  const back = plays.filter((p) => !p.orderId || (!gone.has(p.orderId) && orders.some((o) => o.id === p.orderId)));
  await tx.chestPlay.updateMany({ where: { id: { in: back.map((p) => p.id) } }, data: { voidedAt: null, tableId: null, setup: {} } });
}

/** Salieron de un borrador que ya había cobrado la entrada (se rehízo a medio torneo antes del 2 ene 2027): recuperan su ficha. */
const freeGone = (tx: Tx, t: Torneo, left: TorneoPlayer[]) => returnFichas(tx, t.players.filter((p) => p.ficha && !left.some((x) => x.id === p.id)));

/**
 * Cambiar la llave a medio torneo (dueño 2027-01-02: «agregar más jugadores para rehacer el bracket… cambiar si lo quiero de 1vs1, 2vs2, 4vs4 en todo momento»): más gente,
 * equipos, otro juego. Sigue jugándose, así que en /juegos y en el stream se ve la nueva al momento; lo ya jugado se guarda en `before`. `mark` = la llave que se estaba viendo:
 * si mientras tanto acabó una partida, primero hay que volver a verla. Nadie paga dos veces su entrada, y quien sale sin haber jugado recupera su ficha.
 */
export async function reshape(id: unknown, raw: { config?: unknown; order?: unknown; games?: unknown; mark?: unknown }) {
  const order = Array.from(new Set(list<unknown>(raw.order).map(int))).slice(0, MAX_PLAYERS);
  const object = <T,>(value: unknown) => (value && typeof value === "object" ? value : {}) as T;
  const seen = await prisma.gameTournament.findUnique({ where: { id: int(id) } });
  const were = new Set(seen ? everyoneOf(readTorneo(seen)).map((p) => p.id) : []);
  const people = await Promise.all(order.filter((x) => !were.has(x)).map((x) => personOf(x)));
  const faces = await facesOf(people.map((p) => p.customerId));
  const fresh = people.map((p): TorneoPlayer => ({ id: p.customerId, name: faces.get(p.customerId)?.name ?? p.name, avatarUrl: p.avatarUrl, fichas: 0, extra: true, level: START, games: 0 }));
  const ready = seen ? await withLevels(fresh, readConfig(seen.config)) : fresh;
  let tables: number[] = [];
  await change(id, "ACTIVE", async (t, tx) => {
    tables = t.matches.flatMap((m) => m.table ?? []);
    if (tables.length && (await tx.gameTable.count({ where: { id: { in: tables }, status: { in: ["PLAYING", "DONE"] } } }))) throw new ChestError("Espera a que termine la partida que se está jugando.");
    if (t.matches.some((m) => m.calling && Date.now() - m.calling < CALLING_MS)) throw new ChestError("Se está preparando una mesa. Intenta otra vez en unos segundos.");
    if (raw.mark !== markOf(t.matches)) throw new ChestError("La llave acaba de cambiar. Revísala y vuelve a intentar.");
    const known = new Map([...everyoneOf(t), ...ready].map((p) => [p.id, p]));
    const next = reshaped(t, { config: object(raw.config), order, games: object(raw.games) }, known);
    if (!next) throw new ChestError("Faltan personas: se necesitan al menos 2.");
    const [problem] = problemsOf(next);
    if (problem) throw new ChestError(problem);
    // Sale sin haber jugado: recupera su ficha, y deja de tenerla también en lo que se guarda.
    const gone = t.players.filter((p) => p.ficha && !order.includes(p.id) && !playedEver(t, p.id));
    await returnFichas(tx, gone);
    const before = next.config.before.map((s) => ({ ...s, players: s.players.map((p) => (gone.some((x) => x.id === p.id) ? withoutFicha(p) : p)) }));
    const made: Torneo = { ...t, ...next, config: { ...next.config, before } };
    return { ...made, players: made.config.spend ? await spendFichas(tx, made) : made.players };
  });
  for (const table of tables) await cancelTable(table).catch(() => null);
  await syncSala();
}
const withoutFicha = ({ ficha: _ficha, ...p }: TorneoPlayer): TorneoPlayer => p;

/** Un borrador se borra; uno empezado se cancela: nadie gana y cada quien recupera su ficha. */
export async function cancelTorneo(id: unknown) {
  const t = await locked(async (tx) => {
    const row = await tx.gameTournament.findUnique({ where: { id: int(id) } });
    if (!row || (row.status !== "DRAFT" && row.status !== "ACTIVE")) throw new ChestError("Ese torneo ya terminó.");
    const t = readTorneo(row);
    await freePrizes(tx, t.config.prizes.map((p) => p.id));
    await returnFichas(tx, everyoneOf(t));
    if (t.status === "DRAFT") await tx.gameTournament.delete({ where: { id: t.id } });
    else {
      const before = t.config.before.map((s) => ({ ...s, players: s.players.map(withoutFicha) }));
      await save(tx, { ...t, status: "CANCELLED", endedAt: new Date(), config: { ...t.config, before }, players: t.players.map(withoutFicha), matches: t.matches.map((m) => ({ ...m, table: null, calling: undefined })) });
    }
    return t;
  });
  for (const m of t.matches) if (m.table !== null) await cancelTable(m.table).catch(() => null);
  await hideIf(t.id);
  await syncSala();
}

// ─── Jugarlo ──────────────────────────────────────────────────────────────

/** Cambia una sola partida; lo que queda en `undefined` se quita. */
const patch = (matches: TorneoMatch[], id: string, next: Partial<TorneoMatch>) => matches.map((m) => (m.id === id ? (JSON.parse(JSON.stringify({ ...m, ...next })) as TorneoMatch) : m));

/** Llama a una partida: arma su mesa con su gente ya sentada. Les sale «¡Te toca!» y aparece primero en la Sala. Siempre la empieza el dueño, aunque ese juego tenga «Empieza sola». */
export async function callMatch(id: unknown, matchId: unknown) {
  /** Otra del mismo torneo que estaba esperando: se quita, a menos que ya se juegue. */
  let other: number[] = [];
  const t = await change(id, "ACTIVE", async (t, tx) => {
    const m = t.matches.find((x) => x.id === matchId);
    if (!m || !isReady(m)) throw new ChestError("Esa partida todavía no tiene a su gente, o ya se decidió.");
    if (!gameNow(m)) throw new ChestError("Elige primero el juego de esa partida.");
    if (m.round !== roundNow(t.matches)) throw new ChestError(`Primero termina ${roundName(t.matches, roundNow(t.matches)).es}: todavía le faltan partidas.`);
    if (m.calling && Date.now() - m.calling < CALLING_MS) throw new ChestError("Ya se está preparando esa mesa.");
    other = t.matches.flatMap((x) => x.table ?? []);
    if (other.length && (await tx.gameTable.count({ where: { id: { in: other }, status: "PLAYING" } }))) throw new ChestError("Espera a que termine la partida que se está jugando.");
    return { ...t, matches: patch(t.matches.map((x) => ({ ...x, table: null })), m.id, { held: undefined, calling: Date.now() }) };
  });
  for (const table of other) await cancelTable(table).catch(() => null);
  const m = t.matches.find((x) => x.id === matchId)!;
  const game = gameNow(m)!;
  const { team } = t.config;
  // Cada partida de la serie cambian de lugar (o de lado, en equipos): nadie juega siempre del mismo.
  const count = m.slots.length;
  const people = m.slots.flatMap((s, i) => {
    const side = (i + m.plays.length) % count;
    return membersOf(t.players, s.id).map((p, k) => ({ p, color: team ? teamSeat(game, side, k) : side }));
  });
  const plays: number[] = [];
  let tableId: number | null = null;
  try {
    const liveId = await liveNow();
    const faces = await facesOf(people.map(({ p }) => p.id));
    const seats = [];
    for (const { p, color } of people) {
      const face = faces.get(p.id) ?? p;
      const playId = await freePlay(p.id, face.name, game, "gift", liveId);
      plays.push(playId);
      seats.push({ ...seatOf({ playId, customerId: p.id, name: face.name, avatarUrl: face.avatarUrl }, color, true), ...(p.host ? { host: true as const } : {}) });
    }
    const table = await createTable(prisma, { game, size: people.length, level: null, own: readOwn(game, { torneo: t.config.clean ? "limpio" : "normal", auto: false }), mode: "elige", free: true, liveId, mesaId: `torneo:${t.id}:${m.id}` });
    tableId = table.id;
    await reseat(table, seats.sort((a, b) => a.color - b.color));
    await change(t.id, "ACTIVE", (now) => ({ ...now, matches: patch(now.matches, m.id, { table: tableId, calling: undefined, since: Date.now() }) }));
  } catch (error) {
    if (tableId !== null) await cancelTable(tableId).catch(() => null);
    await dropFree(plays);
    await change(t.id, "ACTIVE", (now) => ({ ...now, matches: patch(now.matches, m.id, { calling: undefined, held: true }) })).catch(() => null);
    throw error;
  }
  await syncSala();
}

/**
 * Falta alguien: su partida se salta y le toca a la que sigue de la MISMA ronda. Al acabar las demás se regresa a ella, las vueltas que hagan falta: la otra ronda no empieza
 * hasta que se juegue (`turnsOf`).
 */
export async function skipMatch(id: unknown, matchId: unknown) {
  let table: number | null = null;
  await change(id, "ACTIVE", async (t, tx) => {
    const m = t.matches.find((x) => x.id === matchId);
    if (!m || !isReady(m)) throw new ChestError("Esa partida ya se decidió, o le falta gente.");
    if (m.calling && Date.now() - m.calling < CALLING_MS) throw new ChestError("Se está preparando su mesa. Intenta otra vez en unos segundos.");
    const next = turnsOf(t.matches).find((x) => x.id !== m.id);
    if (m.round !== roundNow(t.matches) || !next) throw new ChestError("Es la única que falta de esta ronda: espérala o decide quién pasa.");
    table = m.table;
    if (table !== null && (await tx.gameTable.count({ where: { id: table, status: { not: "WAITING" } } }))) throw new ChestError("Esa partida ya se está jugando.");
    return { ...t, matches: patch(patch(t.matches, m.id, { table: null, calling: undefined, since: undefined, held: undefined, skipped: Date.now() }), next.id, { held: undefined }) };
  });
  if (table !== null) await cancelTable(table).catch(() => null);
  await syncSala();
}

/** El dueño dice quién pasa (no llegó el otro, se cayó su internet…). `ids` = los que pasan, el mejor primero. */
export async function decideMatch(id: unknown, matchId: unknown, rawIds: unknown) {
  const ids = list<unknown>(rawIds).map(int);
  let table: number | null = null;
  await change(id, "ACTIVE", async (t, tx) => {
    const m = t.matches.find((x) => x.id === matchId);
    if (!m || !isReady(m)) throw new ChestError("Esa partida ya se decidió, o le falta gente.");
    if (ids.length !== m.pass || new Set(ids).size !== ids.length || !ids.every((x) => m.slots.some((s) => s.id === x))) throw new ChestError(m.pass === 1 ? (t.config.team ? "Elige qué equipo pasa." : "Elige a quién pasa.") : `Elige a ${m.pass} personas.`);
    table = m.table;
    if (table !== null && (await tx.gameTable.count({ where: { id: table, status: "PLAYING" } }))) throw new ChestError("Esa partida se está jugando. Termínala primero.");
    const sum = tally(m);
    const rest = m.slots.map((s) => s.id!).filter((x) => !ids.includes(x)).sort((a, b) => sum.get(b)!.points - sum.get(a)!.points);
    return { ...t, matches: settle(patch(t.matches, m.id, { table: null, calling: undefined, held: undefined, skipped: undefined, by: "mano", rank: [...ids, ...rest] })) };
  });
  if (table !== null) await cancelTable(table).catch(() => null);
  await syncSala();
}

/** «Repetir»: quita la decisión del dueño o, si no la hubo, la última partida. Solo mientras nadie haya jugado la que sigue. */
export async function redoMatch(id: unknown, matchId: unknown) {
  let tables: number[] = [];
  await change(id, "ACTIVE", async (t, tx) => {
    const m = t.matches.find((x) => x.id === matchId);
    if (!m || (!m.plays.length && m.by !== "mano")) throw new ChestError("Esa partida todavía no se juega.");
    // La que sigue pudo llamarse sola: si todavía espera, se quita.
    const after = nextOf(t.matches, m.id);
    tables = after.flatMap((x) => x.table ?? []);
    if (await tx.gameTable.count({ where: { id: { in: [...tables, ...(m.table ? [m.table] : [])] }, status: "PLAYING" } })) throw new ChestError("Ya se está jugando: espera a que termine.");
    const matches = t.matches.map((x) => (after.includes(x) ? { ...x, table: null } : x));
    if (!canRedo(matches, m.id)) throw new ChestError("Quien ganó ya jugó la que sigue: ya no se puede repetir.");
    return { ...t, matches: settle(patch(matches, m.id, { rank: null, by: undefined, plays: m.by === "mano" ? m.plays : m.plays.slice(0, -1) })) };
  });
  for (const table of tables) await cancelTable(table).catch(() => null);
  await syncSala();
}

/** Alguien ya no puede: entra otra persona en su lugar, si no ha jugado, y la ficha de quien sale regresa. En equipos también se puede ya empezado: su equipo no se queda con uno menos. */
export async function replacePerson(id: unknown, rawOut: unknown, rawInto: unknown) {
  const into = await personOf(rawInto);
  const face = (await facesOf([into.customerId])).get(into.customerId);
  /** Su mesa ya estaba puesta: se quita y se vuelve a armar con la persona nueva. */
  let again: { match: string; table: number } | null = null;
  await change(id, "ACTIVE", async (t, tx) => {
    const out = t.players.find((p) => p.id === int(rawOut));
    if (!out) throw new ChestError("Esa persona ya no está en el torneo.");
    if (t.players.some((p) => p.id === into.customerId)) throw new ChestError(`@${into.name} ya está en el torneo.`);
    const played = hasPlayed(t.matches, unitOf(out));
    if (played && !out.team) throw new ChestError(`@${out.name} ya jugó: di quién pasa en esa partida.`);
    const called = t.matches.find((m) => m.table !== null && m.slots.some((s) => s.id === unitOf(out)));
    if (called && (await tx.gameTable.count({ where: { id: called.table!, status: "PLAYING" } }))) throw new ChestError("Esa partida ya se está jugando.");
    again = called ? { match: called.id, table: called.table! } : null;
    if (out.ficha && !playedEver(t, out.id)) await returnFichas(tx, [out]);
    const fresh: TorneoPlayer = { id: into.customerId, name: face?.name ?? into.name, avatarUrl: into.avatarUrl, fichas: 0, extra: true, level: START, games: 0, ...(out.team ? { team: out.team } : {}) };
    const [ready] = t.config.spend ? await spendFichas(tx, { ...t, players: [fresh] }) : [fresh];
    return { ...t, players: t.players.map((p) => (p === out ? ready : p)), matches: swapPerson(t.matches.map((m) => (m === called ? { ...m, table: null } : m)), out.id, into.customerId) };
  });
  if (again) {
    const { match, table } = again as { match: string; table: number };
    await cancelTable(table).catch(() => null);
    await callMatch(id, match);
  } else await syncSala();
}

// ─── Lo que pasa solo ─────────────────────────────────────────────────────

/** Apunta las partidas que ya acabaron, cierra los torneos terminados, llama a la que sigue y pone al día el stream. Se puede repetir. Nunca lanza. */
export async function tickTorneos() {
  try {
    if (!(await prisma.gameTournament.count({ where: { OR: [{ status: "ACTIVE" }, { status: "DONE", paidAt: null }] } }))) return;
    const active = await locked(readResults);
    for (const row of await prisma.gameTournament.findMany({ where: { status: "DONE", paidAt: null } })) await pay(readTorneo(row));
    for (const t of active) {
      const busy = t.matches.some((m) => m.table !== null || (m.calling && Date.now() - m.calling < CALLING_MS));
      const next = t.config.auto && !busy ? nextMatch(t.matches) : null;
      if (next) await callMatch(t.id, next.id).catch((error) => error instanceof ChestError || console.error("[torneos] llamar", error));
    }
    await syncBracket();
    await tellStream();
  } catch (error) {
    console.error("[torneos]", error);
  }
}

async function readResults(tx: Tx): Promise<Torneo[]> {
  const active = (await tx.gameTournament.findMany({ where: { status: "ACTIVE" }, orderBy: { id: "asc" } })).map(readTorneo);
  const tables = new Map((await tx.gameTable.findMany({ where: { id: { in: active.flatMap((t) => t.matches.flatMap((m) => m.table ?? [])) } } })).map((r) => [r.id, r]));
  const left: Torneo[] = [];
  for (const t of active) {
    let changed = false;
    const matches = t.matches.map((m): TorneoMatch => {
      const table = m.table === null ? null : tables.get(m.table);
      if (m.table === null || table?.status === "WAITING" || table?.status === "PLAYING") return m;
      changed = true;
      // El dueño la quitó, o se perdió: que no se llame sola otra vez.
      if (table?.status !== "DONE") return { ...m, table: null, held: true };
      const seats = readSeats(table.seats);
      const places = t.config.team
        ? teamPlaces(m.slots.map((s) => s.id!), t.players, seats.map((s) => ({ customerId: s.customerId ?? null, place: s.place ?? null, score: s.score ?? 0 })))
        : m.slots.map((s) => {
            const seat = seats.find((x) => x.customerId === s.id);
            return { id: s.id!, place: seat?.place ?? null, score: seat?.score ?? 0 };
          });
      return { ...m, table: null, skipped: undefined, plays: [...m.plays, { game: gameOf(table.game), table: table.id, places }] };
    });
    let next: Torneo = changed ? { ...t, matches: settle(matches) } : t;
    if (isOver(next.matches)) {
      const places = standings(next.matches);
      next = { ...next, status: "DONE", endedAt: new Date(), players: next.players.map((p) => ({ ...p, place: places.get(unitOf(p)) })) };
      changed = true;
    } else left.push(next);
    if (changed) await save(tx, next);
  }
  return left;
}

/** Berries y premios por lugar. Cada cosa tiene su llave: repetirlo no paga dos veces. El dueño no gana nada. */
async function pay(t: Torneo) {
  for (const p of t.players) {
    const amount = p.host || !p.place ? 0 : (t.config.berries[p.place - 1] ?? 0);
    if (amount) await award(p.id, { amount, kind: "game", sourceKey: `torneo:${t.id}:${p.id}`, label: `${t.name}: ${p.place}.º lugar` });
  }
  await locked(async (tx) => {
    const table = finalOf(t.matches)?.plays.at(-1)?.table ?? null;
    const given = new Set<number>();
    for (const prize of t.config.prizes) {
      // Si dos quedaron en el mismo lugar (no hubo partida por el tercero), es de quien iba mejor sembrado.
      // En equipos cada premio es de una persona: el segundo de ese lugar le toca a otra del mismo equipo.
      const there = t.players.filter((p) => p.place === prize.place && !p.host);
      const winner = (t.config.team ? there.find((p) => !given.has(p.id)) : undefined) ?? there[0];
      if (winner) given.add(winner.id);
      const play = winner && (await tx.chestPlay.findFirst({ where: { customerId: winner.id, tableId: { in: t.matches.flatMap((m) => m.plays.flatMap((x) => x.table ?? [])) } }, orderBy: { id: "desc" }, select: { id: true, tableId: true } }));
      if (winner) await tx.gamePrize.updateMany({ where: { id: prize.id, status: "HELD", playId: null }, data: { status: "WON", customerId: winner.id, wonAt: new Date(), playId: play?.id ?? null, tableId: play?.tableId ?? table } });
      else await freePrizes(tx, [prize.id]);
    }
    await tx.gameTournament.update({ where: { id: t.id }, data: { paidAt: new Date() } });
  });
}

// ─── El stream ────────────────────────────────────────────────────────────

async function syncBracket() {
  const shown = await bracketShown();
  if (shown) await putBracket(await publicTorneo(shown));
}
const hideIf = async (id: number) => ((await bracketShown().catch(() => null)) === id ? putBracket(null).catch(() => null) : null);
/** Pone la llave en el stream, o la quita. Mientras se ve una partida se esconde sola y regresa. */
/** Sin `id` (menú «En OBS»): el que se está jugando o, si no hay, el último que terminó. */
export async function showBracket(id: unknown, on: boolean) {
  if (!on) return putBracket(null, true);
  const last = async (status: string) => (await prisma.gameTournament.findFirst({ where: { status }, orderBy: { id: "desc" }, select: { id: true } }))?.id;
  const view = await publicTorneo(id === null ? ((await last("ACTIVE")) ?? (await last("DONE")) ?? 0) : int(id));
  if (!view) throw new ChestError("Empieza el torneo para ponerlo en el stream.");
  await putBracket(view, true);
}

// ─── Studio ───────────────────────────────────────────────────────────────

const PAST = 40;
/** Quién va en cada partida: para saber si la llave guardada es la que tocaría. */
const shapeOf = (matches: TorneoMatch[]) => JSON.stringify(matches.map((m) => [m.id, m.pass, m.slots.map((s) => s.id ?? [s.from?.match, s.from?.place])]));
/** Studio → Juegos → Torneos. `open` = el que se está viendo; sin eso, el que se juega o el borrador más nuevo. */
export async function torneoBoard(rawOpen: unknown, changed = false) {
  await tickTorneos();
  const rows = await prisma.gameTournament.findMany({ where: { status: { not: "CANCELLED" } }, orderBy: { id: "desc" }, take: PAST });
  const wanted = int(rawOpen);
  const open = (wanted ? (rows.find((r) => r.id === wanted) ?? (await prisma.gameTournament.findUnique({ where: { id: wanted } }))) : null) ?? rows.find((r) => r.status === "ACTIVE") ?? rows.find((r) => r.status === "DRAFT") ?? null;
  let torneo = open && open.status !== "CANCELLED" ? readTorneo(open) : null;
  // Un borrador de antes de «Más justa»: se arma con las reglas de ahora.
  if (torneo?.status === "DRAFT" && shapeOf(rebuild(torneo).matches) !== shapeOf(torneo.matches)) torneo = await change(torneo.id, "DRAFT", (t) => rebuild(t)).catch(() => torneo);
  // Quien ya tiene abierto /juegos está: también en verde, sin escribir nada.
  if (torneo?.status === "DRAFT" && torneo.config.roll) {
    const inside = await readPresence();
    const t = torneo;
    const now = rollOf(t);
    const came = now.missing.filter((p) => inside?.here.has(p.id));
    // Escribió sin ficha y ya la compró: entra sin volver a escribir.
    const bought = await withFicha(now.asking.filter((p) => canWalk(t, p.id)).map((p) => p.id));
    const all: RollPerson[] = [...came.map(({ id, name, avatarUrl }) => ({ id, name, avatarUrl })), ...now.asking.filter((p) => bought.has(p.id))];
    if (all.length && (await markHere(t, all)))
      torneo = readTorneo((await prisma.gameTournament.findUnique({ where: { id: torneo.id } }))!);
  }
  if (changed || torneo?.status === "DRAFT") await tellStream(changed);
  const tables = torneo?.matches.flatMap((m) => m.table ?? []) ?? [];
  const [presence, prizes, lives, shown, playing] = await Promise.all([
    torneo && torneo.status !== "DONE" ? readPresence() : null,
    torneo?.config.prizes.length ? prisma.gamePrize.findMany({ where: { id: { in: torneo.config.prizes.map((p) => p.id) } } }) : [],
    torneo?.status === "DRAFT" || !torneo ? boughtFichas().then(torneoLives) : [],
    bracketShown().catch(() => null),
    tables.length ? prisma.gameTable.findMany({ where: { id: { in: tables }, status: "PLAYING" }, select: { id: true } }) : [],
  ]);
  return {
    ready: roomsReady(),
    lives,
    /** Cuál está puesto en el stream. */
    shown,
    list: rows.map((row) => {
      const t = readTorneo(row);
      return { id: t.id, name: t.name, status: t.status as "DRAFT" | "ACTIVE" | "DONE", at: (t.endedAt ?? t.startedAt ?? t.createdAt).toISOString(), people: everyoneOf(t).length, size: t.config.size, team: t.config.team, champions: t.players.filter((p) => p.place === 1).map((p) => p.name) };
    }),
    open: torneo && {
      id: torneo.id,
      name: torneo.name,
      status: torneo.status as "DRAFT" | "ACTIVE" | "DONE",
      config: torneo.config,
      players: torneo.players,
      matches: torneo.matches,
      at: (torneo.endedAt ?? torneo.startedAt ?? torneo.createdAt).toISOString(),
      problems: problemsOf(torneo),
      /** Las mesas que ya empezaron. */
      playing: playing.map((x) => x.id),
      /** Quién está adentro de la sala ahorita. */
      presence: presence !== null,
      inside: presence ? torneo.players.flatMap((p) => (presence.here.has(p.id) ? [p.id] : [])) : [],
      /** De quienes quieren entrar sin estar en la lista, quién sí tiene ficha. */
      withFicha: torneo.status === "DRAFT" ? Array.from(await withFicha(rollOf(torneo).asking.map((p) => p.id))) : [],
      prizes: torneo.config.prizes.flatMap((p): (PrizeCard & { id: number; place: number })[] => {
        const row = prizes.find((x) => x.id === p.id);
        return row ? [{ ...cardOf(row), id: p.id, place: p.place }] : [];
      }),
    },
  };
}
export type TorneoBoard = Awaited<ReturnType<typeof torneoBoard>>;
export type TorneoOpen = NonNullable<TorneoBoard["open"]>;
