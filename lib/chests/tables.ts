import { randomBytes, randomInt, randomUUID } from "crypto";
import type { GameTable, Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { chargeBets, payBets, refundBets } from "@/lib/chests/apuestas";
import { newCode } from "@/lib/chests/codes";
import { ChestError } from "@/lib/chests/errors";
import { keepFichas } from "@/lib/chests/fichas";
import { memoramaDeck } from "@/lib/chests/memorama";
import { mantraDeck } from "@/lib/chests/mantra";
import { liveNow } from "@/lib/chests/onair";
import { payPlays } from "@/lib/chests/pay";
import { releasePrize } from "@/lib/chests/prizes";
import { closeRoom, freeRoomSeat, pauseRoom, readRoom, roomToken, setRoomRules, setupRoom, showStakes, startRoom, type RoomPlace, type RoomRules } from "@/lib/chests/room";
import { GAMES, GUEST_MODE, camerasOf, GUEST_MS, STREAM_TABLES, bossesIn, entradaOf, gameOf, isGameKey, levelOf, hasKamikaze, hasMaldad, isTableGame, ladoOf, isTeamGame, optionsOfMesa, playsAnytime, readOptions, readOwn, sinApuesta, tableHref, testName, type GameKey, type GameLevel, type GameOptions } from "@/lib/chests/rules";
import { isLapLog } from "@/lib/chests/laps";
import { isPullLog } from "@/lib/chests/pulls";
import { isReactionLog } from "@/lib/chests/reactions";
import { isTapLog } from "@/lib/chests/taps";
import { trajesOf } from "@/lib/chests/trajes";
import { liveCustomerId } from "@/lib/customers";
import { notifyTurn } from "@/lib/push/gameTurn";
import { seatBoss, seatLast } from "@/lib/chests/teams";

/**
 * Las mesas (`GameTable`): quién juega, con qué ficha y qué se gana (dueño 2026-12-25). La partida de los juegos de mesa corre en Cloudflare
 * (cloudflare-juegos/); la de los de una persona, en su propia página (lib/chests/index.ts y tren.ts). Quién se sienta y en qué orden salen lo
 * decide la sala (lib/chests/sala.ts).
 *
 *   WAITING → la llena la fila o el dueño. Las fichas quedan apartadas, sin gastarse.
 *   PLAYING → el dueño la empezó: ahí se gastan las fichas de los que entraron; quien no llegó conserva la suya.
 *   DONE    → la sala avisa los lugares (e insiste hasta que contestemos): Berries y premios.
 *
 * Cancelar una mesa, o terminarla a media partida, no le cuesta nada a nadie. Ya empezada nadie cambia de lugar.
 */

export type Seat = { k: string; playId: number | null; customerId: number | null; name: string; avatarUrl: string | null; color: number; place: number | null; score: number; /** Lo puso el dueño a mano: la fila no lo mueve. */ fixed?: boolean; /** Juega una computadora (solo en la sala privada): no tiene partida ni cliente. */ bot?: true; /** Es el dueño, que también juega: sin ficha, sin Berries y sin premio. */ host?: true; /** El dueño, en los de uno contra todos: juega contra el jefe (lib/chests/teams.ts). */ corre?: true; /** Entró con el link de la sala privada. */ link?: true; /** Póker: con cuántos Berries suyos aceptó entrar (lib/chests/apuestas.ts). */ bet?: number; /** Mesa de prueba: cómo tocó (en las de verdad va en su partida, `ChestPlay.log`). */ taps?: unknown };
export const readSeats = (value: Prisma.JsonValue) => (Array.isArray(value) ? (value as unknown as Seat[]) : []);
export const json = (value: unknown) => value as Prisma.InputJsonValue;
/** `host` viaja hasta los teléfonos: el podio no le pone Berries ni premio (public/juegos/motor/sala.js). */
async function roomSeats(seats: Seat[]) {
  const trajes = await trajesOf(seats.map((s) => s.customerId));
  return seats.map((s) => ({ k: s.k, name: s.name, avatar: s.avatarUrl, color: s.color, ...(s.bot ? { bot: true as const } : {}), ...(s.host ? { host: true as const } : {}), ...(s.customerId !== null && trajes.has(s.customerId) ? { traje: trajes.get(s.customerId) } : {}) }));
}
export const newKey = () => randomBytes(9).toString("base64url");
/** Una sala que se perdió (Cloudflare se quedó sin ella) no deja las fichas atoradas. */
const STUCK_MS = 10 * 60_000;
/** Recién creada, su sala todavía se está armando. */
const ARMING_MS = 60_000;

/** Cómo se le dice en los juegos: su @ de Palmstreet y, si no tiene, el nombre de su ficha de cliente. */
export function whoIs(c: { name: string; identities: { key: string; label: string }[] }) {
  const accounts = c.identities.filter((i) => i.key.startsWith("ps:")).map((i) => ({ userId: i.key.startsWith("ps:name:") ? null : i.key.slice(3), username: i.label.replace(/^@+/, "") }));
  const ps = accounts.find((a) => a.userId);
  return { name: ps?.username ?? accounts[0]?.username ?? c.name.replace(/^@+/, ""), palmstreet: ps ? { userId: ps.userId!, username: ps.username } : null };
}

async function stakesOf(table: Pick<GameTable, "id" | "berries"> & Ruled) {
  const prizes = await prisma.gamePrize.findMany({ where: { tableId: table.id }, orderBy: { id: "asc" }, select: { name: true, imageUrl: true } });
  const entrada = table.game === "poker" ? entradaOf("poker", withOwn(await optionsNow(), table)) : 0;
  // Con apuesta, lo que se gana lo ponen entre todos: Ohara no da por lugar.
  return { entrada, berries: !entrada && Array.isArray(table.berries) ? (table.berries as number[]) : [], prizes: prizes.map((p) => ({ name: p.name, image: p.imageUrl })) };
}

/** Lo que la sala le pasa al juego (create) y si empieza sola. */
const rulesOf = async (options: GameOptions, game: string): Promise<RoomRules> => {
  if (!isGameKey(game) || !isTableGame(game)) return { options: null, auto: false };
  const own = game === "dice" ? options.dice : { level: options.levels[game], ...(game === "coliseo" || game === "espadas" || game === "devuelvela" || game === "manotas" || game === "boxeo" || game === "patadas" || game === "sogeking" || game === "carta" || game === "mantra" || game === "bombas" || game === "puente" || game === "kaido" || game === "estampida" || game === "mueca" || game === "bandera" || game === "buggy" || game === "jaula" || game === "sumo" || game === "pica" || game === "bigmom" || game === "hielo" || game === "impel" || game === "nieve" || game === "katakuri" || game === "puertas" || game === "nervioso" || game === "dressrosa" || game === "kizaru" || game === "banaro" || game === "futbol" || game === "jala" || game === "wavers" || game === "poker" || game === "ocho" || game === "memorama" || game === "marineford" || game === "ruta" ? options[game] : {}) };
  // Sus cartas las arma Ohara, con llaves nuevas cada vez: la sala no las manda a los teléfonos.
  const lote = game === "mantra" ? { lote: await mantraDeck(options.levels.mantra, options.mantra.cartas) } : game === "memorama" ? { lote: await memoramaDeck().catch((error) => (console.error("[juegos] memorama: sin cartas", error), null)) } : null; // sin cartas también se juega: salen con su número
  return { options: { ...own, lado: ladoOf(game, options), ...(camerasOf(game, options) === 1 ? { camaras: 1 } : {}), ...lote, ...(hasKamikaze(game) ? { sac: options.kamikaze[game] } : {}), ...(hasMaldad(game) && options.maldad[game] ? { maldad: true } : {}) }, auto: options.dice.auto };
};
type Ruled = Pick<GameTable, "game" | "level" | "own"> & Partial<Pick<GameTable, "mode" | "test">>;
/** Las reglas de siempre (Juegos → Reglas). */
export const optionsNow = async () => readOptions((await prisma.chestGameSettings.findUnique({ where: { id: 1 }, select: { options: true } }))?.options);
const currentRules = async (table: Ruled) => rulesOf(withOwn(await optionsNow(), table), table.game);
/** Con lo que se le cambió solo a esta mesa. */
const withOwn = (options: GameOptions, table: Ruled | null): GameOptions => {
  const now = table && isGameKey(table.game) ? optionsOfMesa(table.game, options, table.level as GameLevel | null, readOwn(table.game, table.own)) : options;
  return table?.test || table?.mode === GUEST_MODE ? sinApuesta(now) : now;
};
/** Cuántas cámaras lleva esa mesa en el stream. */
export const camerasAt = async (table: Ruled) => camerasOf(gameOf(table.game), withOwn(await optionsNow(), table));
/** Cuántos Berries pone cada quien para entrar a esa mesa. */
export const entradaDe = (options: GameOptions, table: Ruled) => entradaOf(gameOf(table.game), withOwn(options, table));
/** Cuántos van contra los demás en esa mesa: uno o, si así se escogió, dos Kizarus. Mientras espera cuenta para cuántos es; ya jugada, cuántos fueron. */
export const chiefsIn = (options: GameOptions, table: Ruled & Pick<GameTable, "size" | "status" | "seats">) =>
  bossesIn(gameOf(table.game), withOwn(options, table), table.status === "WAITING" ? table.size : readSeats(table.seats).length);
/** Cómo se juega la partida de un juego de una persona: lo de siempre o lo de su mesa. */
export async function optionsOfPlay(play: { tableId: number | null }) {
  const [settings, table] = await Promise.all([
    prisma.chestGameSettings.findUnique({ where: { id: 1 }, select: { options: true } }),
    play.tableId ? prisma.gameTable.findUnique({ where: { id: play.tableId }, select: { game: true, level: true, own: true } }) : null,
  ]);
  return withOwn(readOptions(settings?.options), table);
}
/** ¿Ya puede tocar «Jugar»? Cuando el dueño empezó su mesa; un link sin usuario, a cualquier hora. */
export const canStart = async (play: { source: string; tableId: number | null }) =>
  play.tableId === null ? playsAnytime(play.source) : (await prisma.gameTable.count({ where: { id: play.tableId, status: "PLAYING" } })) > 0;

/** En qué live cuenta esta partida; en una sala privada, en ninguno. */
export const liveOfPlay = async (play: { tableId: number | null; liveId: string | null }) =>
  play.tableId && (await prisma.gameTable.count({ where: { id: play.tableId, mode: GUEST_MODE } })) ? null : ((await liveNow()) ?? play.liveId);

const isSolo = (table: Pick<GameTable, "game">) => !isTableGame(gameOf(table.game));
/** «Empieza sola»: un juego rápido (o una sala a la que están entrando con su link), hasta que se llena; las demás, desde el mínimo. Antes de eso la sala lo tomaría como un error (dueño 2026-12-29). */
const whenFull = (table: Pick<GameTable, "game" | "mode" | "size">, seats: Seat[], rules: RoomRules): RoomRules => ({
  ...rules,
  auto: rules.auto && seats.length >= (table.mode === "elige" || table.mode === "rapidos" || seats.some((s) => s.link) ? table.size : (GAMES[gameOf(table.game)].table?.min ?? 1)),
});
/** Le pasa los lugares a la sala. Si no contesta insiste: si se quedara con los de antes, alguien no podría entrar. Repetirlo no hace nada. */
export async function arm(table: GameTable, seats: Seat[]) {
  if (isSolo(table)) return;
  const [stakes, rules, lugares] = [table.test ? null : await stakesOf(table), whenFull(table, seats, await currentRules(table)), await roomSeats(seats)];
  for (let left = 2; ; left -= 1) {
    try {
      return await setupRoom(table, lugares, randomInt(2 ** 32), stakes, rules);
    } catch (error) {
      if (!left) throw error;
      await new Promise((done) => setTimeout(done, 400));
    }
  }
}

/** Cambiaron las reglas en Studio: valen para la mesa que está esperando (la que ya empezó sigue con las suyas), y ahí dice qué se gana. */
export async function applyOptions(options: GameOptions) {
  const open = await prisma.gameTable.findMany({ where: { status: "WAITING" }, select: { id: true, key: true, game: true, level: true, own: true, mode: true, size: true, seats: true, test: true, berries: true } });
  for (const table of open) {
    if (isSolo(table)) continue;
    await rulesOf(withOwn(options, table), table.game)
      .then((rules) => setRoomRules(table.key, whenFull(table, readSeats(table.seats), rules)))
      .catch((error) => console.error("[juegos] reglas", error)); // al empezar se vuelven a mandar
    if (!table.test) await showStakes(table.key, await stakesOf(table)).catch(() => null);
  }
}

/** Cambiaron las reglas de una mesa que espera: se le dicen a su sala. Al empezar se vuelven a mandar. */
export async function retell(table: GameTable) {
  if (isSolo(table)) return;
  await setRoomRules(table.key, whenFull(table, readSeats(table.seats), await currentRules(table))).catch((error) => console.error("[juegos] reglas", error));
  if (!table.test) await showStakes(table.key, await stakesOf(table)).catch(() => null);
}

// ─── Sentar gente ─────────────────────────────────────────────────────────

export const seatOf = (who: Pick<Seat, "playId" | "customerId" | "name" | "avatarUrl">, color: number, fixed = false): Seat => ({ k: newKey(), playId: who.playId, customerId: who.customerId, name: who.name, avatarUrl: who.avatarUrl, color, place: null, score: 0, ...(fixed ? { fixed } : {}) });

/** Juega sin gastar ficha (juego rápido regalado, o lo sentó el dueño sin tener): vive lo que dure en esa mesa (`release` lo quita si no jugó). */
const HAND = "seat:";
export async function freePlay(customerId: number, name: string, game: GameKey, source: "gift" | "tiebreak" = "gift", liveId?: string | null) {
  const play = await prisma.chestPlay.create({ data: { game, customerId, name, source, sourceKey: `${HAND}${randomUUID()}`, liveId: liveId === undefined ? await liveNow() : liveId, code: newCode() }, select: { id: true } });
  return play.id;
}
export const dropFree = (playIds: number[]) => prisma.chestPlay.updateMany({ where: { id: { in: playIds }, sourceKey: { startsWith: HAND }, tableId: null, status: "READY" }, data: { voidedAt: new Date() } });

/** Aparta sus fichas para esta mesa. false = alguna ya no estaba libre. */
export async function reserve(tx: Prisma.TransactionClient, table: { id: number; game: string }, seats: Seat[]) {
  const ids = seats.map((s) => s.playId!);
  const taken = await tx.chestPlay.updateMany({ where: { id: { in: ids }, status: "READY", tableId: null, voidedAt: null }, data: { tableId: table.id, game: table.game } });
  return taken.count === ids.length;
}

/** Estas fichas ya no son de una mesa: quedan libres. Las de quien jugaba sin gastar ficha se acaban. */
async function release(tx: Prisma.TransactionClient, where: Prisma.ChestPlayWhereInput) {
  const free = { status: "READY", tableId: null, startedAt: null, seenAt: null };
  await tx.chestPlay.updateMany({ where: { AND: [where, { sourceKey: { startsWith: HAND } }] }, data: { ...free, voidedAt: new Date() } });
  await tx.chestPlay.updateMany({ where: { AND: [where, { NOT: { sourceKey: { startsWith: HAND } } }] }, data: free });
}

/** Se quita la mesa y cada quien recupera su ficha, también a media partida. Una que ya terminó no se toca. */
async function drop(table: GameTable) {
  const mine = await prisma.gameTable.updateMany({ where: { id: table.id, status: { in: ["WAITING", "PLAYING"] } }, data: { status: "CANCELLED", endedAt: new Date() } });
  if (!mine.count) return;
  await prisma.$transaction(async (tx) => {
    await refundBets(tx, table.id);
    // Un juego de una persona ya empezado sí se jugó: se queda con lo que llevaba.
    if (isSolo(table)) {
      const running = await tx.chestPlay.findMany({ where: { tableId: table.id, status: "PLAYING" }, select: { id: true } });
      await tx.chestPlay.updateMany({ where: { id: { in: running.map((p) => p.id) } }, data: { status: "DONE", endedAt: new Date() } });
      await releasePrize(tx, running.map((p) => p.id));
    }
    await release(tx, { tableId: table.id, status: { in: ["READY", "PLAYING"] } });
    await tx.gamePrize.updateMany({ where: { tableId: table.id, status: "HELD" }, data: { status: "AVAILABLE", tableId: null } });
  });
}

/** Alguien más la movió en ese mismo momento. */
export const CHANGED = "La mesa cambió justo ahora. Intenta otra vez.";
export async function waiting(id: unknown) {
  const table = await prisma.gameTable.findUnique({ where: { id: Math.floor(Number(id)) || 0 } });
  if (!table) throw new ChestError("Esa mesa ya no existe.");
  if (table.status !== "WAITING") throw new ChestError("Esa mesa ya empezó.");
  return table;
}

/** Cambia los lugares de una mesa que espera: guarda aquí y en la sala. */
export async function reseat(table: GameTable, wanted: Seat[], skipped = table.skipped) {
  const seats = seatLast(seatBoss(gameOf(table.game), wanted), table.size);
  // Las computadoras no apartan ficha.
  const [before, people] = [readSeats(table.seats), seats].map((all) => all.filter((s) => !s.bot));
  const out = before.filter((s) => !people.some((x) => x.playId === s.playId));
  const added = people.filter((s) => !before.some((x) => x.playId === s.playId));
  const saved = await prisma.$transaction(async (tx) => {
    const mine = await tx.gameTable.updateMany({ where: { id: table.id, status: "WAITING", seats: { equals: table.seats as Prisma.InputJsonValue } }, data: { seats: json(seats), skipped } });
    if (!mine.count) throw new ChestError(CHANGED);
    if (out.length) await release(tx, { id: { in: out.map((s) => s.playId!) }, tableId: table.id, status: "READY" });
    if (added.length && !(await reserve(tx, table, added))) throw new ChestError("La fila cambió justo ahora. Intenta otra vez.");
    return tx.gameTable.findUniqueOrThrow({ where: { id: table.id } });
  });
  await arm(saved, seats);
  const called = added.filter((s) => !s.host);
  if (called.length) await notifyTurn(saved, called.map((s) => s.customerId!)).catch((error) => console.error("[juegos] notificación", error));
  return saved;
}

/** Su lugar cambia de llave: el teléfono que la tenía deja de servir (lib/chests/door.ts). */
export async function rekeySeat(customerId: number) {
  const open = await prisma.gameTable.findMany({ where: { status: "WAITING", test: false } });
  for (const table of open) {
    const seats = readSeats(table.seats);
    if (seats.some((s) => s.customerId === customerId)) await reseat(table, seats.map((s) => (s.customerId === customerId ? { ...s, k: newKey() } : s)));
  }
}

/** Guarda los lugares de una mesa de prueba que espera, si nadie más la cambió mientras. */
async function saveSeats(table: GameTable, seats: Seat[]) {
  const saved = await prisma.gameTable.updateMany({ where: { id: table.id, status: "WAITING", seats: { equals: table.seats as Prisma.InputJsonValue } }, data: { seats: json(seats) } });
  if (!saved.count) throw new ChestError("La mesa cambió justo ahora. Intenta otra vez.");
}

export async function startTable(id: unknown) {
  const table = await waiting(id);
  if (!table.test && table.mode !== GUEST_MODE && (await prisma.gameTable.count({ where: { ...STREAM_TABLES, status: "PLAYING" } }))) throw new ChestError("Ya hay un juego en curso. Se juega uno a la vez.");
  if (!isSolo(table)) return startRoom(table.key, await currentRules(table));
  const [seat] = readSeats(table.seats);
  if (!seat) throw new ChestError("Todavía no hay nadie en esa mesa.");
  await beginTable(table.id, [seat.k]);
}

/** Que otro teléfono pueda entrar a ese lugar (cambió de celular, o alguien más abrió su link). Sirve también a media partida. */
export async function freeSeat(id: unknown, place: unknown) {
  const table = await prisma.gameTable.findUnique({ where: { id: Math.floor(Number(id)) || 0 } });
  if (table?.status !== "WAITING" && table?.status !== "PLAYING") throw new ChestError("Esa mesa ya terminó.");
  const seat = readSeats(table.seats).find((s) => s.color === place);
  if (!seat) throw new ChestError("Ese lugar ya no existe.");
  await freeRoomSeat(table.key, seat.k);
}

/** Mesa de prueba: link nuevo para UN lugar. El de antes deja de servir y sale quien lo tenía; los demás ni se enteran. */
export async function newSeatLink(id: unknown, place: unknown) {
  const table = await waiting(id);
  if (!table.test) throw new ChestError("En una partida de verdad cada quien entra con su nombre.");
  const seats = readSeats(table.seats);
  const old = seats.find((s) => s.color === place);
  if (!old) throw new ChestError("Ese lugar ya no existe.");
  const k = newKey();
  const next = seats.map((s) => (s === old ? { ...s, k } : s));
  await saveSeats(table, next);
  await arm(table, next);
  await freeRoomSeat(table.key, old.k);
  return tableHref(gameOf(table.game), roomToken(table.key, k, { test: true }));
}

export async function pauseTable(id: unknown, stop: boolean) {
  const table = await prisma.gameTable.findUnique({ where: { id: Math.floor(Number(id)) || 0 } });
  if (table?.status !== "PLAYING") throw new ChestError("Esa partida no está en juego.");
  if (isSolo(table)) throw new ChestError("Los juegos de una persona no se pausan.");
  await pauseRoom(table.key, stop);
}

/** Cancelar la que espera o terminar la que se juega: en los dos casos nadie gana y cada quien conserva su ficha. */
export async function cancelTable(id: unknown) {
  const table = await prisma.gameTable.findUnique({ where: { id: Math.floor(Number(id)) || 0 } });
  if (table?.status !== "WAITING" && table?.status !== "PLAYING") throw new ChestError("Esa mesa ya terminó.");
  if (!isSolo(table))
    await closeRoom(table.key, table.status === "WAITING" ? "cancel" : "end").catch(async (error) => {
      // La sala ya no existe: igual se sueltan las fichas.
      if ((await readRoom(table.key)) !== null) throw error;
    });
  await drop(table);
}

/** Mesa de prueba: 4 links, sin fichas ni premios, también sin live. */
export async function testTable(rawGame: unknown) {
  const game = gameOf(rawGame);
  const seats: Seat[] = Array.from({ length: GAMES[game].table?.max ?? 0 }, (_, i) => i).map((color) => ({ k: newKey(), playId: null, customerId: null, name: testName(color), avatarUrl: null, color, place: null, score: 0 }));
  if (!seats.length) throw new ChestError("Ese juego no es de mesa.");
  // Una sola a la vez: la de antes se cierra.
  for (const old of await prisma.gameTable.findMany({ where: { test: true, status: { in: ["WAITING", "PLAYING"] } } })) await cancelTable(old.id).catch(() => null);
  const table = await prisma.gameTable.create({ data: { key: newKey(), game, test: true, seats: json(seats) } });
  try {
    await arm(table, seats);
  } catch (error) {
    await drop(table);
    throw error;
  }
}

/** Quién se ve en un lugar de la mesa de prueba: un cliente (su nombre y foto) o un nombre escrito. Sin nada = «Jugador N». */
export async function nameSeat(tableId: unknown, place: unknown, who: { customerId?: unknown; name?: unknown }) {
  const table = await waiting(tableId);
  if (!table.test) throw new ChestError("En una partida de verdad cada quien sale con su usuario.");
  const seats = readSeats(table.seats);
  const seat = seats.find((s) => s.color === place);
  if (!seat) throw new ChestError("Ese lugar ya no existe.");
  let name = typeof who.name === "string" ? who.name.replace(/^@+/, "").trim().slice(0, 24) : "";
  let avatarUrl: string | null = null;
  if (who.customerId) {
    const id = await liveCustomerId(Math.floor(Number(who.customerId)) || 0);
    const person = id ? await prisma.customer.findUnique({ where: { id }, select: { name: true, avatarUrl: true, identities: { where: { key: { startsWith: "ps:" } }, select: { label: true }, take: 1 } } }) : null;
    if (!person) throw new ChestError("Esa persona ya no está en Clientes.");
    name = (person.identities[0]?.label ?? person.name).replace(/^@+/, "");
    avatarUrl = person.avatarUrl;
  }
  const next = seats.map((s) => (s === seat ? { ...s, name: name || testName(s.color), avatarUrl } : s));
  await saveSeats(table, next);
  await arm(table, next);
}

// ─── Lo que avisa la sala ─────────────────────────────────────────────────

/** Va a empezar con estos lugares: se gastan sus fichas. Repetirlo no hace nada. */
export async function beginTable(id: number, present: string[]) {
  const live = await liveNow();
  await prisma.$transaction(async (tx) => {
    const table = await tx.gameTable.findUnique({ where: { id } });
    const liveId = table?.mode === GUEST_MODE ? null : live;
    if (table?.status === "PLAYING") return;
    if (table?.status !== "WAITING") throw new ChestError("Esa mesa se canceló.");
    const all = readSeats(table.seats);
    const seats = present.map((k) => all.find((s) => s.k === k)).filter((s): s is Seat => Boolean(s));
    const now = new Date();
    // Queda anotada la dificultad con la que se jugó: la de siempre puede cambiar mañana (historial y récords, lib/chests/ranking.ts).
    const options = withOwn(readOptions((await tx.chestGameSettings.findUnique({ where: { id: 1 }, select: { options: true } }))?.options), table);
    const mine = await tx.gameTable.updateMany({ where: { id, status: "WAITING" }, data: { status: "PLAYING", startedAt: now, seats: json(seats), level: levelOf(gameOf(table.game), options) } });
    if (!mine.count) throw new ChestError("Esa mesa cambió justo ahora.");
    if (table.test) return;
    // En un juego de una persona, su partida empieza cuando ella toca «Jugar» (startPlay / startTren).
    const solo = isSolo(table);
    for (const seat of seats) {
      if (seat.bot) continue;
      const used = await tx.chestPlay.updateMany({ where: { id: seat.playId!, tableId: id, status: "READY", voidedAt: null }, data: { liveId, ...(solo ? {} : { status: "PLAYING", startedAt: now, seenAt: now }) } });
      if (!used.count) throw new ChestError(`La compra de @${seat.name} se canceló. Quítalo de la mesa.`);
    }
    if (!solo) await release(tx, { tableId: id, status: "READY" });
    const entrada = entradaDe(options, table);
    if (entrada) await chargeBets(tx, id, seats.filter((s) => !s.bot), entrada);
  }, { timeout: 15_000 });
}

/** Terminó: lugares, Berries y premios. Repetirlo no paga dos veces. */
export async function finishTable(id: number, present: string[], places: RoomPlace[]) {
  const done = await prisma.$transaction(async (tx) => {
    const table = await tx.gameTable.findUnique({ where: { id } });
    if (!table || table.status === "CANCELLED") throw new ChestError("Esa mesa se canceló.");
    const now = new Date();
    if (table.status !== "DONE") {
      // Quien entró a la sala pero no estuvo en la partida no ocupa lugar y recupera su ficha.
      const played = places.filter((p) => !p.out);
      // De equipos: los que ganan son 1.º y los del otro equipo, 2.º.
      const above = (place: number) => (isTeamGame(gameOf(table.game)) ? new Set(played.flatMap((p) => (p.place < place ? [p.place] : []))).size : played.filter((p) => p.place < place).length);
      const seats = readSeats(table.seats).map((s) => {
        const mine = played.find((p) => present[p.seat] === s.k);
        return { ...s, place: mine ? 1 + above(mine.place) : null, score: mine?.score ?? 0 };
      });
      const absent = seats.flatMap((s) => (s.playId && places.some((p) => p.out && present[p.seat] === s.k) ? [s.playId] : []));
      const mine = await tx.gameTable.updateMany({ where: { id, status: "PLAYING" }, data: { status: "DONE", endedAt: now, seats: json(seats) } });
      if (!mine.count) throw new Error("La mesa todavía no empieza");
      // Lo que le quedó enfrente a cada quien, también a quien no estuvo.
      const bet = await payBets(tx, id, new Map(seats.flatMap((s) => (s.playId ? [[s.playId, places.find((p) => present[p.seat] === s.k)?.score ?? NaN] as const] : []))));
      if (absent.length) await release(tx, { id: { in: absent }, tableId: id });
      for (const seat of seats) if (seat.playId && !absent.includes(seat.playId)) await tx.chestPlay.updateMany({ where: { id: seat.playId, tableId: id }, data: { status: "DONE", endedAt: now, seenAt: now, place: seat.place, keys: seat.score, ...(bet ? { berries: 0 } : {}) } }); // con apuesta ya se pagó: Ohara no da por lugar
      // Quien gana conserva su ficha (en los de equipos, todos los que ganaron). Si jugó sin nadie enfrente no ganó a nadie.
      if (!table.test && played.length > 1) await keepFichas(tx, seats.flatMap((s) => (s.playId && s.place === 1 && !s.host ? [s.playId] : [])));
      await givePrizes(tx, id);
    }
    return tx.chestPlay.findMany({ where: { tableId: id, status: "DONE" }, select: { id: true } });
  });
  await payPlays(done.map((p) => p.id));
}

/** Cómo tocó cada quien, para revisar trampas (lib/chests/taps.ts, reactions.ts, pulls.ts). Repetirlo no hace nada. */
export async function saveTaps(id: number, present: string[], registro: unknown) {
  if (!Array.isArray(registro)) return;
  const table = await prisma.gameTable.findUnique({ where: { id }, select: { status: true, test: true, seats: true } });
  if (table?.status !== "DONE") return;
  const seats = readSeats(table.seats);
  const tapsOf = (seat: Seat) => {
    const log = registro[present.indexOf(seat.k)];
    return isTapLog(log) || isReactionLog(log) || isPullLog(log) || isLapLog(log) ? log : undefined;
  };
  if (table.test) return void (await prisma.gameTable.update({ where: { id }, data: { seats: json(seats.map((s) => ({ ...s, taps: tapsOf(s) }))) } }));
  for (const seat of seats) {
    const log = tapsOf(seat);
    if (seat.playId && log) await prisma.chestPlay.updateMany({ where: { id: seat.playId, tableId: id, status: "DONE" }, data: { log: json(log) } });
  }
}

/** Terminó un juego de una persona: su mesa también. Repetirlo no hace nada. */
export async function finishSolo(playId: number) {
  const play = await prisma.chestPlay.findUnique({ where: { id: playId }, select: { id: true, tableId: true, status: true, keys: true } });
  if (!play?.tableId || play.status !== "DONE") return false;
  const table = await prisma.gameTable.findUnique({ where: { id: play.tableId } });
  if (table?.status !== "PLAYING" || !isSolo(table)) return false;
  const done = await prisma.$transaction(async (tx) => {
    const mine = await tx.gameTable.updateMany({ where: { id: table.id, status: "PLAYING" }, data: { status: "DONE", endedAt: new Date(), seats: json(readSeats(table.seats).map((s) => ({ ...s, score: play.keys }))) } });
    if (mine.count) await givePrizes(tx, table.id);
    return mine.count > 0;
  });
  return done;
}

/**
 * Los premios de la mesa son del primer lugar; en un juego de una persona, de quien lo jugó. En los de parejas, uno para cada quien: el primero que se puso es del primero de los dos. Si ganó el
 * dueño, regresan a Premios (en parejas, se los queda su compañero).
 */
async function givePrizes(tx: Prisma.TransactionClient, tableId: number) {
  const table = await tx.gameTable.findUniqueOrThrow({ where: { id: tableId }, select: { game: true, seats: true } });
  const seats = readSeats(table.seats);
  const host = seats.find((s) => s.host)?.playId;
  const winners = (await tx.chestPlay.findMany({ where: { tableId, voidedAt: null, ...(isSolo(table) ? { status: "DONE" } : { place: 1 }) }, select: { id: true, customerId: true, game: true } })).filter((w) => w.id !== host);
  const [winner] = winners;
  if (winners.length > 1 && isTeamGame(gameOf(winner.game))) {
    const prizes = await tx.gamePrize.findMany({ where: { tableId, status: { in: ["HELD", "WON"] } }, orderBy: { id: "asc" }, select: { id: true, status: true, playId: true } });
    const has = seats.flatMap((s) => winners.filter((w) => w.id === s.playId)).map((play) => ({ play, prizes: prizes.filter((p) => p.playId === play.id).length }));
    for (const prize of prizes.filter((p) => p.status === "HELD")) {
      const next = has.reduce((a, b) => (b.prizes < a.prizes ? b : a));
      await tx.gamePrize.update({ where: { id: prize.id }, data: { status: "WON", playId: next.play.id, customerId: next.play.customerId, wonAt: new Date() } });
      next.prizes += 1;
    }
    return;
  }
  await tx.gamePrize.updateMany({
    where: { tableId, status: "HELD" },
    data: winner ? { status: "WON", playId: winner.id, customerId: winner.customerId, wonAt: new Date() } : { status: "AVAILABLE", tableId: null },
  });
}

/** Ponerle (o quitarle) un premio a una mesa; si ya terminó, se le da al ganador en ese momento. */
export async function tablePrize(tableId: unknown, prizeId: unknown, add: boolean) {
  const id = Math.floor(Number(tableId)) || 0;
  const prize = Math.floor(Number(prizeId)) || 0;
  const table = await prisma.$transaction(async (tx) => {
    const table = await tx.gameTable.findUnique({ where: { id } });
    if (!table || table.test || table.status === "CANCELLED") throw new ChestError("Esa mesa ya no existe.");
    if (!add && table.status === "DONE") throw new ChestError("Ya se lo ganó: se anula en Premios.");
    const moved = add
      ? await tx.gamePrize.updateMany({ where: { id: prize, status: "AVAILABLE" }, data: { status: "HELD", tableId: id } })
      : await tx.gamePrize.updateMany({ where: { id: prize, status: "HELD", tableId: id }, data: { status: "AVAILABLE", tableId: null } });
    if (!moved.count) throw new ChestError("Ese premio ya no está libre.");
    if (table.status === "DONE") await givePrizes(tx, id);
    return table;
  });
  await showStakes(table.key, await stakesOf(table)).catch(() => null); // solo es lo que se ve en el juego
}

// ─── Verlas ───────────────────────────────────────────────────────────────

/** Arregla las que se quedaron atoradas. true = cambió algo. */
export async function tidy(table: GameTable, room: Awaited<ReturnType<typeof readRoom>>) {
  if (isSolo(table)) {
    if (table.status !== "PLAYING") return false;
    const play = await prisma.chestPlay.findFirst({ where: { tableId: table.id }, select: { id: true, status: true, voidedAt: true } });
    if (play && !play.voidedAt) return play.status === "DONE" && finishSolo(play.id);
    await drop(table);
    return true;
  }
  if (room === "down") return false;
  if (table.status === "PLAYING") {
    if (room?.status === "done" && room.places) await finishTable(table.id, readSeats(table.seats).map((s) => s.k), room.places);
    // Terminada a medias, o la sala se perdió: cada quien recupera su ficha.
    else if (room ? room.status === "cancelled" : Date.now() - (table.startedAt ?? table.createdAt).getTime() > STUCK_MS) await drop(table);
    else return false;
    return true;
  }
  // A los invitados se les espera horas: si Cloudflare ya olvidó su sala, se vuelve a armar.
  if (!room && table.mode === GUEST_MODE && Date.now() - table.createdAt.getTime() < GUEST_MS) {
    await arm(table, readSeats(table.seats));
    return false;
  }
  if (room?.status === "cancelled" || (!room && Date.now() - table.createdAt.getTime() > ARMING_MS)) {
    await drop(table);
    return true;
  }
  // Un cambio de lugares no llegó a la sala: se le vuelve a mandar, o a alguien le diría que ese lugar no es suyo.
  if (room?.status !== "waiting" || !room.keys || sameSeats(table, room.keys)) return false;
  const [now, again] = [await prisma.gameTable.findUnique({ where: { id: table.id } }), await readRoom(table.key)];
  if (now?.status === "WAITING" && again && again !== "down" && again.status === "waiting" && again.keys && !sameSeats(now, again.keys)) await arm(now, readSeats(now.seats));
  return false;
}
const sameSeats = (table: GameTable, keys: string[]) => readSeats(table.seats).map((s) => s.k).sort().join() === [...keys].sort().join();
