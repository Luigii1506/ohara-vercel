import { randomBytes, randomInt } from "crypto";
import type { GameTable, Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { enteredByChat } from "@/lib/chests/codes";
import { ChestError } from "@/lib/chests/errors";
import { syncNotice } from "@/lib/chests/notice";
import { chestsStarted } from "@/lib/chests/obs";
import { gamesOnline, liveNow } from "@/lib/chests/onair";
import { payPlays } from "@/lib/chests/pay";
import { cardOf } from "@/lib/chests/prizes";
import { closeRoom, freeRoomSeat, pauseRoom, pingLobby, readRoom, roomToken, roomsReady, setRoomRules, setupRoom, showStakes, startRoom, type RoomPlace, type RoomRules } from "@/lib/chests/room";
import { GAMES, gameOf, isGameKey, isTableGame, readBerries, readOptions, tableHref, testName, type GameKey, type GameOptions, type PrizeCard } from "@/lib/chests/rules";
import { liveCustomerId } from "@/lib/customers";
import { autoQueueKey, getQueueRankMatcher, queueLevel } from "@/lib/live-stream/orderQueue";
import { getVipMatcher } from "@/lib/live-stream/vips";
import { notifyTurn } from "@/lib/push/gameTurn";

/**
 * Juegos de mesa: hasta 4 personas a la vez, cada quien en su teléfono (dueño 2026-12-25). La partida corre en Cloudflare
 * (cloudflare-juegos/); aquí vive quién juega, con qué ficha y qué se gana.
 *
 *   «Darles acceso» → los que siguen en la fila (`turnQueue`) o a quien elija el dueño → WAITING: les sale «¡Te toca!» en /juegos
 *   el dueño cambia lugares si quiere y la empieza (o empieza sola, si así lo puso) → la sala avisa `begin`: se usan SUS fichas → PLAYING
 *   termina → la sala avisa `finish` (e insiste hasta que contestemos): lugares, Berries y premios → DONE
 *
 * Quien no llegó conserva su ficha. Cancelar una mesa, o terminarla a media partida, no le cuesta nada a nadie. Ya empezada nadie cambia
 * de lugar: solo se pausa, sigue o se termina.
 */

type Seat = { k: string; playId: number | null; customerId: number | null; name: string; avatarUrl: string | null; color: number; place: number | null; score: number };
const readSeats = (value: Prisma.JsonValue) => (Array.isArray(value) ? (value as unknown as Seat[]) : []);
const json = (value: unknown) => value as Prisma.InputJsonValue;
const roomSeats = (seats: Seat[]) => seats.map((s) => ({ k: s.k, name: s.name, avatar: s.avatarUrl, color: s.color }));
const newKey = () => randomBytes(9).toString("base64url");
const TEST_MS = 2 * 3600_000;
/** Una sala que se perdió (Cloudflare se quedó sin ella) no deja las fichas atoradas. */
const STUCK_MS = 10 * 60_000;
/** Recién creada, su sala todavía se está armando. */
const ARMING_MS = 60_000;

// ─── La fila ──────────────────────────────────────────────────────────────

export type Turn = {
  customerId: number;
  name: string;
  avatarUrl: string | null;
  playId: number;
  /** El código de esa ficha: para mandárselo a quien no tiene cuenta. */
  code: string;
  fichas: number;
  level: number;
  /** Mesas que ya jugó en este live. */
  played: number;
  /** Está en una mesa ahorita (y le quedan más fichas): se forma detrás, como si ya hubiera jugado. */
  seated: boolean;
  hasAccount: boolean;
  /** Entró escribiendo su número en el chat (lib/chests/door.ts). */
  byChat: boolean;
  palmstreet: { userId: string; username: string } | null;
};

/**
 * Quién sigue: la misma regla de la fila de compras (Rey → Yonko → VIP → el que compró primero, o donde lo acomodaste a
 * mano), un lugar por persona. Quien ya jugó una mesa en este live se forma detrás de los que no, para que todos jueguen.
 */
export async function turnQueue(game: GameKey): Promise<Turn[]> {
  const liveId = await liveNow();
  const plays = await prisma.chestPlay.findMany({
    where: { game, status: "READY", voidedAt: null, tableId: null, source: { not: "tiebreak" } },
    orderBy: { id: "asc" },
    select: { id: true, code: true, customerId: true, name: true, orderId: true, createdAt: true },
    take: 2000,
  });
  if (!plays.length) return [];
  const ids = Array.from(new Set(plays.map((p) => p.customerId)));
  const orderIds = plays.map((p) => p.orderId).filter((id): id is number => id !== null);
  const [customers, orders, played, isVip, rankOf, byChat] = await Promise.all([
    prisma.customer.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true } } } }),
    prisma.liveStreamOrder.findMany({ where: { id: { in: orderIds } }, select: { id: true, createdAt: true, queueKey: true } }),
    prisma.chestPlay.findMany({
      where: { customerId: { in: ids }, game, tableId: { not: null }, voidedAt: null, OR: [{ status: { in: ["READY", "PLAYING"] } }, { status: "DONE", liveId }] },
      select: { customerId: true, status: true },
    }),
    getVipMatcher(),
    getQueueRankMatcher(),
    enteredByChat(ids),
  ]);
  const orderOf = new Map(orders.map((o) => [o.id, o]));
  return customers
    .map((c) => {
      const mine = plays.filter((p) => p.customerId === c.id);
      const accounts = c.identities
        .filter((i) => i.key.startsWith("ps:"))
        .map((i) => ({ userId: i.key.startsWith("ps:name:") ? null : i.key.slice(3), username: i.label.replace(/^@+/, "") }));
      const vip = accounts.some(isVip);
      const ranks = accounts.map(rankOf);
      const rank = ranks.includes("king") ? ("king" as const) : ranks.includes("yonko") ? ("yonko" as const) : null;
      const manual = mine.map((p) => orderOf.get(p.orderId ?? 0)?.queueKey).filter((key): key is number => key != null);
      const auto = mine.map((p) => autoQueueKey({ createdAt: orderOf.get(p.orderId ?? 0)?.createdAt ?? p.createdAt, vip, rank }));
      const ps = accounts.find((a) => a.userId);
      return {
        customerId: c.id,
        name: ps?.username ?? accounts[0]?.username ?? c.name.replace(/^@+/, ""),
        avatarUrl: c.avatarUrl,
        playId: mine[0].id,
        code: mine[0].code,
        fichas: mine.length,
        level: queueLevel({ vip, rank }),
        played: played.filter((p) => p.customerId === c.id && p.status === "DONE").length,
        seated: played.some((p) => p.customerId === c.id && p.status !== "DONE"),
        hasAccount: c.identities.some((i) => i.key.startsWith("u:")),
        byChat: byChat.has(c.id),
        palmstreet: ps ? { userId: ps.userId!, username: ps.username } : null,
        key: manual.length ? Math.min(...manual) : Math.min(...auto),
      };
    })
    .sort((a, b) => a.played + Number(a.seated) - b.played - Number(b.seated) || a.key - b.key || a.playId - b.playId)
    .map(({ key: _key, ...turn }) => turn);
}

async function stakesOf(table: Pick<GameTable, "id" | "berries">) {
  const prizes = await prisma.gamePrize.findMany({ where: { tableId: table.id }, orderBy: { id: "asc" }, select: { name: true, imageUrl: true } });
  return { berries: Array.isArray(table.berries) ? (table.berries as number[]) : [], prizes: prizes.map((p) => ({ name: p.name, image: p.imageUrl })) };
}

/** Lo que la sala le pasa al juego (create) y si empieza sola. «Empezar sola» es uno para todas las mesas. */
const rulesOf = (options: GameOptions, game: string): RoomRules => {
  if (!isGameKey(game) || !isTableGame(game)) return { options: null, auto: false };
  const own = game === "dice" ? options.dice : { level: options.levels[game] };
  return { options: { ...own, sac: options.kamikaze[game] }, auto: options.dice.auto };
};
const currentRules = async (game: string) => rulesOf(readOptions((await prisma.chestGameSettings.findUnique({ where: { id: 1 }, select: { options: true } }))?.options), game);
/** Le pasa los lugares a la sala. Si no contesta insiste: si se quedara con los de antes, alguien no podría entrar. Repetirlo no hace nada. */
async function arm(table: GameTable, seats: Seat[]) {
  const [stakes, rules] = [table.test ? null : await stakesOf(table), await currentRules(table.game)];
  for (let left = 2; ; left -= 1) {
    try {
      return await setupRoom(table, roomSeats(seats), randomInt(2 ** 32), stakes, rules);
    } catch (error) {
      if (!left) throw error;
      await new Promise((done) => setTimeout(done, 400));
    }
  }
}

/** Cambiaron las reglas en Studio: valen para la mesa que está esperando (la que ya empezó sigue con las suyas). */
export async function applyOptions(options: GameOptions) {
  const open = await prisma.gameTable.findMany({ where: { status: "WAITING" }, select: { key: true, game: true } });
  for (const table of open) await setRoomRules(table.key, rulesOf(options, table.game)).catch((error) => console.error("[juegos] reglas", error)); // al empezar se vuelven a mandar
}

// ─── Armar la mesa (el dueño) ─────────────────────────────────────────────

const seatOf = (turn: Turn, color: number): Seat => ({ k: newKey(), playId: turn.playId, customerId: turn.customerId, name: turn.name, avatarUrl: turn.avatarUrl, color, place: null, score: 0 });

/** Aparta sus fichas para esta mesa. false = alguna ya no estaba libre. */
async function reserve(tx: Prisma.TransactionClient, tableId: number, seats: Seat[]) {
  const ids = seats.map((s) => s.playId!);
  const taken = await tx.chestPlay.updateMany({ where: { id: { in: ids }, status: "READY", tableId: null, voidedAt: null }, data: { tableId } });
  return taken.count === ids.length;
}

/** Se quita la mesa y cada quien recupera su ficha, también a media partida. Una que ya terminó no se toca. */
async function drop(table: GameTable) {
  const mine = await prisma.gameTable.updateMany({ where: { id: table.id, status: { in: ["WAITING", "PLAYING"] } }, data: { status: "CANCELLED", endedAt: new Date() } });
  if (!mine.count) return;
  await prisma.$transaction([
    prisma.chestPlay.updateMany({ where: { tableId: table.id, status: { in: ["READY", "PLAYING"] } }, data: { status: "READY", tableId: null, startedAt: null, seenAt: null } }),
    prisma.gamePrize.updateMany({ where: { tableId: table.id, status: "HELD" }, data: { status: "AVAILABLE", tableId: null } }),
  ]);
  if (table.status === "WAITING" && !table.test) await noticeOver();
}

/** `chosen` = a quién eligió el dueño, lugar por lugar (null = ese queda libre); vacío = los primeros de la fila. */
export async function callTable(rawGame: unknown, chosen: unknown) {
  const game = gameOf(rawGame);
  const rules = GAMES[game].table;
  if (!rules) throw new ChestError("Ese juego no es de mesa.");
  if (!(await gamesOnline())) throw new ChestError("Las mesas se llaman durante el live. Para probar, usa «Mesa de prueba».");
  const [queue, settings, liveId] = await Promise.all([turnQueue(game), prisma.chestGameSettings.findUnique({ where: { id: 1 } }), liveNow()]);
  if (gameOf(settings?.game) !== game) throw new ChestError(`Primero abre «${GAMES[game].name.es}».`);
  if (queue.length < rules.min) throw new ChestError(queue.length ? "Solo hay una persona con ficha: hace falta otra." : "Nadie tiene ficha todavía.");
  const ids = Array.isArray(chosen) ? chosen.slice(0, rules.max).map((id) => Number(id) || null) : queue.slice(0, rules.max).map((t) => t.customerId);
  const seats = ids.flatMap((id, color) => {
    if (!id) return [];
    const turn = queue.find((t) => t.customerId === id);
    if (!turn || ids.indexOf(id) !== color) throw new ChestError("Alguien ya no está en la fila. Revisa los lugares.");
    return [seatOf(turn, color)];
  });
  if (seats.length < rules.min) throw new ChestError(`Elige por lo menos a ${rules.min} personas.`);
  const table = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('game-table'))`;
    if (await tx.gameTable.count({ where: { status: "WAITING", test: false } })) throw new ChestError("Ya hay una mesa esperando a sus jugadores.");
    const row = await tx.gameTable.create({ data: { key: newKey(), game, liveId, seats: json(seats), berries: json(readBerries(settings?.berries)[game]) } });
    if (!(await reserve(tx, row.id, seats))) throw new ChestError("La fila cambió justo ahora. Intenta otra vez.");
    return row;
  });
  try {
    await arm(table, seats);
  } catch (error) {
    await drop(table);
    throw error;
  }
  await chestsStarted().catch((error) => console.error("[juegos] OBS", error));
  await announce(table, seats, seats, true);
}

/** Que se enteren: sus teléfonos, la notificación de los que entran y el aviso del stream. Si algo falla, la tanda sigue. */
async function announce(table: GameTable, seats: Seat[], added: Seat[], called = false) {
  await Promise.all([
    pingLobby(),
    added.length ? notifyTurn(table, added.map((s) => s.customerId!)).catch((error) => console.error("[juegos] notificación", error)) : null,
    syncNotice({ game: gameOf(table.game), people: seats.map((s) => ({ name: s.name, avatar: s.avatarUrl })) }, called).catch((error) => console.error("[juegos] aviso", error)),
  ]);
}
const noticeOver = () => syncNotice(null).catch((error) => console.error("[juegos] aviso", error));

async function waiting(id: unknown) {
  const table = await prisma.gameTable.findUnique({ where: { id: Math.floor(Number(id)) || 0 } });
  if (!table) throw new ChestError("Esa mesa ya no existe.");
  if (table.status !== "WAITING") throw new ChestError("Esa mesa ya empezó.");
  return table;
}

/** Cambia los lugares de una mesa que espera: guarda aquí y en la sala. */
async function reseat(table: GameTable, seats: Seat[], out: Seat[], added: Seat[], skipped = table.skipped) {
  await prisma.$transaction(async (tx) => {
    const saved = await tx.gameTable.updateMany({ where: { id: table.id, status: "WAITING", seats: { equals: table.seats as Prisma.InputJsonValue } }, data: { seats: json(seats), skipped } });
    if (!saved.count) throw new ChestError("La mesa cambió justo ahora. Intenta otra vez.");
    await tx.chestPlay.updateMany({ where: { id: { in: out.map((s) => s.playId!) }, status: "READY" }, data: { tableId: null } });
    if (added.length && !(await reserve(tx, table.id, added))) throw new ChestError("La fila cambió justo ahora. Intenta otra vez.");
  });
  await arm({ ...table, seats: json(seats) as Prisma.JsonValue }, seats);
  await announce(table, seats, added);
}

/** Su lugar cambia de llave: el teléfono que la tenía deja de servir (lib/chests/door.ts). */
export async function rekeySeat(customerId: number) {
  const open = await prisma.gameTable.findMany({ where: { status: "WAITING", test: false } });
  for (const table of open) {
    const seats = readSeats(table.seats);
    if (seats.some((s) => s.customerId === customerId)) await reseat(table, seats.map((s) => (s.customerId === customerId ? { ...s, k: newKey() } : s)), [], []);
  }
}

/** Guarda los lugares de una mesa de prueba que espera, si nadie más la cambió mientras. */
async function saveSeats(table: GameTable, seats: Seat[]) {
  const saved = await prisma.gameTable.updateMany({ where: { id: table.id, status: "WAITING", seats: { equals: table.seats as Prisma.InputJsonValue } }, data: { seats: json(seats) } });
  if (!saved.count) throw new ChestError("La mesa cambió justo ahora. Intenta otra vez.");
}

/** Los que siguen para los lugares vacíos. */
async function nextFor(table: GameTable, seats: Seat[], skipped: number[]) {
  const game = gameOf(table.game);
  const free = SEATS(game).filter((color) => !seats.some((s) => s.color === color));
  const queue = (await turnQueue(game)).filter((t) => !skipped.includes(t.customerId) && !seats.some((s) => s.customerId === t.customerId));
  return queue.slice(0, free.length).map((turn, i) => seatOf(turn, free[i]));
}
const SEATS = (game: GameKey) => Array.from({ length: GAMES[game].table?.max ?? 0 }, (_, i) => i);
const byColor = (a: Seat, b: Seat) => a.color - b.color;

/** No llegó: sale de esta mesa con su ficha y entra el que sigue. */
export async function skipPlayer(tableId: unknown, customerId: unknown) {
  const table = await waiting(tableId);
  const seats = readSeats(table.seats);
  const out = seats.find((s) => s.customerId === Number(customerId));
  if (!out) throw new ChestError("Esa persona ya no está en la mesa.");
  const stay = seats.filter((s) => s !== out);
  const skipped = [...table.skipped, out.customerId!];
  const added = await nextFor(table, stay, skipped);
  if (stay.length + added.length < (GAMES[gameOf(table.game)].table?.min ?? 2)) throw new ChestError("No hay nadie más con ficha: mejor cancela la mesa.");
  await reseat(table, [...stay, ...added].sort(byColor), [out], added, skipped);
}

/** Una mesa de verdad que espera, con sus lugares: solo antes de empezar se mueven. */
async function editable(tableId: unknown) {
  const table = await waiting(tableId);
  if (table.test) throw new ChestError("Es una mesa de prueba.");
  return { table, seats: readSeats(table.seats), game: gameOf(table.game) };
}
const seatNumber = (game: GameKey, raw: unknown) => SEATS(game).find((color) => color === raw);

/** El dueño elige quién entra y dónde: si ese lugar tiene a alguien, sale con su ficha. Sin lugar = el primero libre. */
export async function seatPlayer(tableId: unknown, inId: unknown, place: unknown) {
  const { table, seats, game } = await editable(tableId);
  const color = place == null ? SEATS(game).find((c) => !seats.some((s) => s.color === c)) : seatNumber(game, place);
  if (color === undefined) throw new ChestError("La mesa ya está llena.");
  const turn = (await turnQueue(game)).find((t) => t.customerId === Number(inId));
  if (!turn || seats.some((s) => s.customerId === turn.customerId)) throw new ChestError("Esa persona ya no está en la fila.");
  const out = seats.filter((s) => s.color === color);
  const added = seatOf(turn, color);
  await reseat(table, [...seats.filter((s) => s.color !== color), added].sort(byColor), out, [added]);
}

/** Cambiar de lugar (y de color): si el otro está ocupado, se intercambian. Nadie sale ni tiene que volver a entrar. */
export async function moveSeat(tableId: unknown, rawFrom: unknown, rawTo: unknown) {
  const { table, seats, game } = await editable(tableId);
  const from = seatNumber(game, rawFrom);
  const to = seatNumber(game, rawTo);
  if (from === undefined || to === undefined || !seats.some((s) => s.color === from)) throw new ChestError("Esa persona ya no está en la mesa.");
  if (from === to) return;
  await reseat(table, seats.map((s) => ({ ...s, color: s.color === from ? to : s.color === to ? from : s.color })).sort(byColor), [], []);
}

/** Sale de la tanda con su ficha y el lugar queda libre. */
export async function unseatPlayer(tableId: unknown, customerId: unknown) {
  const { table, seats, game } = await editable(tableId);
  const out = seats.find((s) => s.customerId === Number(customerId));
  if (!out) throw new ChestError("Esa persona ya no está en la mesa.");
  const min = GAMES[game].table?.min ?? 2;
  if (seats.length <= min) throw new ChestError(`La tanda necesita por lo menos ${min}: cámbiala por otra persona o cancela la tanda.`);
  await reseat(table, seats.filter((s) => s !== out), [out], []);
}

export async function startTable(id: unknown) {
  const table = await waiting(id);
  await startRoom(table.key, await currentRules(table.game));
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
  if (!table.test) throw new ChestError("En una partida de verdad cada quien entra con su cuenta, el chat o su código.");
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
  await pauseRoom(table.key, stop);
}

/** Cancelar la que espera o terminar la que se juega: en los dos casos nadie gana y cada quien conserva su ficha. */
export async function cancelTable(id: unknown) {
  const table = await prisma.gameTable.findUnique({ where: { id: Math.floor(Number(id)) || 0 } });
  if (table?.status !== "WAITING" && table?.status !== "PLAYING") throw new ChestError("Esa mesa ya terminó.");
  await closeRoom(table.key, table.status === "WAITING" ? "cancel" : "end").catch(async (error) => {
    // La sala ya no existe: igual se sueltan las fichas.
    if ((await readRoom(table.key)) !== null) throw error;
  });
  await drop(table);
  await pingLobby();
}

/** Mesa de prueba: 4 links, sin fichas ni premios, también sin live. */
export async function testTable(rawGame: unknown) {
  const game = gameOf(rawGame);
  const seats: Seat[] = SEATS(game).map((color) => ({ k: newKey(), playId: null, customerId: null, name: testName(color), avatarUrl: null, color, place: null, score: 0 }));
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

/** Quién se ve en un lugar de la mesa de prueba: un cliente (su nombre y foto) o un nombre escrito. Sin nada = «Jugador N». Sin fichas. */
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

/** Va a empezar con estos lugares: se usan sus fichas. Repetirlo no hace nada. */
export async function beginTable(id: number, present: string[]) {
  const liveId = await liveNow();
  const test = await prisma.$transaction(async (tx) => {
    const table = await tx.gameTable.findUnique({ where: { id } });
    if (table?.status === "PLAYING") return true;
    if (table?.status !== "WAITING") throw new ChestError("Esa mesa se canceló.");
    const all = readSeats(table.seats);
    const seats = present.map((k) => all.find((s) => s.k === k)).filter((s): s is Seat => Boolean(s));
    const now = new Date();
    const mine = await tx.gameTable.updateMany({ where: { id, status: "WAITING" }, data: { status: "PLAYING", startedAt: now, seats: json(seats) } });
    if (!mine.count) throw new ChestError("Esa mesa cambió justo ahora.");
    if (table.test) return true;
    for (const seat of seats) {
      const used = await tx.chestPlay.updateMany({ where: { id: seat.playId!, tableId: id, status: "READY", voidedAt: null }, data: { status: "PLAYING", startedAt: now, seenAt: now, liveId } });
      if (!used.count) throw new ChestError(`La ficha de @${seat.name} ya no sirve (compra cancelada). Cámbialo por el que sigue.`);
    }
    await tx.chestPlay.updateMany({ where: { tableId: id, status: "READY" }, data: { tableId: null } });
    return false;
  });
  await Promise.all([pingLobby(), test ? null : noticeOver()]);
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
      const seats = readSeats(table.seats).map((s) => {
        const mine = played.find((p) => present[p.seat] === s.k);
        return { ...s, place: mine ? 1 + played.filter((p) => p.place < mine.place).length : null, score: mine?.score ?? 0 };
      });
      const absent = seats.flatMap((s) => (s.playId && places.some((p) => p.out && present[p.seat] === s.k) ? [s.playId] : []));
      const mine = await tx.gameTable.updateMany({ where: { id, status: "PLAYING" }, data: { status: "DONE", endedAt: now, seats: json(seats) } });
      if (!mine.count) throw new Error("La mesa todavía no empieza");
      await tx.chestPlay.updateMany({ where: { id: { in: absent }, tableId: id }, data: { status: "READY", tableId: null, startedAt: null, seenAt: null } });
      for (const seat of seats) if (seat.playId && !absent.includes(seat.playId)) await tx.chestPlay.updateMany({ where: { id: seat.playId, tableId: id }, data: { status: "DONE", endedAt: now, seenAt: now, place: seat.place, keys: seat.score } });
      await givePrizes(tx, id);
    }
    return tx.chestPlay.findMany({ where: { tableId: id, status: "DONE" }, select: { id: true } });
  });
  await payPlays(done.map((p) => p.id));
  await pingLobby();
}

/** Los premios de la mesa son del primer lugar. */
async function givePrizes(tx: Prisma.TransactionClient, tableId: number) {
  const winner = await tx.chestPlay.findFirst({ where: { tableId, place: 1, voidedAt: null }, select: { id: true, customerId: true } });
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

/** Arregla las que se quedaron atoradas. Los lugares vacíos los llena el dueño. */
async function tidy(table: GameTable, room: Awaited<ReturnType<typeof readRoom>>) {
  if (room === "down") return;
  if (table.status === "PLAYING") {
    if (room?.status === "done" && room.places) await finishTable(table.id, readSeats(table.seats).map((s) => s.k), room.places);
    // Terminada a medias, o la sala se perdió: cada quien recupera su ficha.
    else if (room ? room.status === "cancelled" : Date.now() - (table.startedAt ?? table.createdAt).getTime() > STUCK_MS) await drop(table);
    return;
  }
  if (room?.status === "cancelled" || (!room && Date.now() - table.createdAt.getTime() > ARMING_MS)) return drop(table);
  // Un cambio de lugares no llegó a la sala: se le vuelve a mandar, o a alguien le diría que ese lugar no es suyo.
  if (room?.status !== "waiting" || !room.keys || sameSeats(table, room.keys)) return;
  const [now, again] = [await prisma.gameTable.findUnique({ where: { id: table.id } }), await readRoom(table.key)];
  if (now?.status === "WAITING" && again && again !== "down" && again.status === "waiting" && again.keys && !sameSeats(now, again.keys)) await arm(now, readSeats(now.seats));
}
const sameSeats = (table: GameTable, keys: string[]) => readSeats(table.seats).map((s) => s.k).sort().join() === [...keys].sort().join();

/** Studio: la fila y las mesas de este juego en este live. */
export async function tablesBoard(game: GameKey, liveId: string | null) {
  if (!isTableGame(game)) return null;
  const where: Prisma.GameTableWhereInput = {
    game,
    status: { not: "CANCELLED" },
    OR: [{ test: false, liveId }, { test: false, status: { in: ["WAITING", "PLAYING"] } }, { test: true, createdAt: { gte: new Date(Date.now() - TEST_MS) } }],
  };
  const open = await prisma.gameTable.findMany({ where: { ...where, status: { in: ["WAITING", "PLAYING"] } } });
  const rooms = new Map(await Promise.all(open.map(async (t) => [t.id, await readRoom(t.key)] as const)));
  for (const table of open) await tidy(table, rooms.get(table.id)!).catch((error) => console.error("[juegos] mesa", table.id, error));
  const [tables, queue, online] = await Promise.all([prisma.gameTable.findMany({ where, orderBy: { id: "desc" }, take: 60 }), turnQueue(game), gamesOnline()]);
  const prizes = await prisma.gamePrize.findMany({ where: { tableId: { in: tables.map((t) => t.id) } }, orderBy: { id: "asc" } });
  return {
    ready: roomsReady(),
    online,
    queue,
    tables: tables.map((table) => {
      const room = rooms.get(table.id);
      const live = room && room !== "down" ? room : null;
      const berries = Array.isArray(table.berries) ? (table.berries as number[]) : [];
      return {
        id: table.id,
        status: table.status as "WAITING" | "PLAYING" | "DONE",
        test: table.test,
        at: (table.startedAt ?? table.createdAt).toISOString(),
        error: live?.error ?? (room === "down" ? "Las mesas no contestan." : null),
        watch: tableHref(game, roomToken(table.key)),
        paused: Boolean(live?.pausedAt),
        /** En qué ronda van (y si es desempate). */
        round: live?.view?.level ?? 0,
        tiebreak: live?.view?.heat ?? 0,
        lives: live?.view?.vidas ?? 0,
        seats: readSeats(table.seats)
          .map((s, i) => ({
            customerId: s.customerId,
            name: s.name,
            avatarUrl: s.avatarUrl,
            color: s.color,
            here: live?.seats[i]?.here ?? false,
            taken: live?.seats[i]?.taken ?? false,
            lives: live?.view?.players?.[i]?.lives ?? null,
            place: s.place,
            score: s.score,
            berries: s.place && !table.test ? (berries[s.place - 1] ?? 0) : 0,
            // Solo en la de prueba: en las de verdad cada quien entra por su cuenta o su código.
            href: table.test ? tableHref(game, roomToken(table.key, s.k, { test: true })) : null,
          }))
          .sort((a, b) => (a.place ?? 9) - (b.place ?? 9) || a.color - b.color),
        prizes: prizes.filter((p) => p.tableId === table.id).map((p): PrizeCard & { id: number } => ({ id: p.id, ...cardOf(p) })),
      };
    }),
  };
}
export type TablesBoard = NonNullable<Awaited<ReturnType<typeof tablesBoard>>>;

export type MyTurn = {
  /** Ya lo llamaron: entra aquí. */
  table: { href: string; playing: boolean } | null;
  /** Cuántas personas van antes (0 = es el siguiente); null = no está en la fila. */
  ahead: number | null;
  fichas: number;
};

let queueCache: { game: GameKey; at: number; rows: Promise<Turn[]> } | null = null;
/** La misma fila para todos los que preguntan a la vez. */
function sharedQueue(game: GameKey) {
  if (!queueCache || queueCache.game !== game || Date.now() - queueCache.at > 2000) queueCache = { game, at: Date.now(), rows: turnQueue(game) };
  return queueCache.rows;
}

/** La fila compartida, salvo que a esta persona le acaben de dar o quitar fichas: entonces se lee otra vez para no enseñarle la de antes. */
async function queueFor(customerId: number, game: GameKey) {
  const [rows, fichas] = await Promise.all([
    sharedQueue(game),
    prisma.chestPlay.count({ where: { customerId, game, status: "READY", voidedAt: null, tableId: null, source: { not: "tiebreak" } } }),
  ]);
  if ((rows.find((t) => t.customerId === customerId)?.fichas ?? 0) === fichas) return rows;
  queueCache = null;
  return sharedQueue(game);
}

/** Lo que ve cada quien en /juegos. `own` = entró con su cuenta (no con un código): puede pasarse de un teléfono a otro. */
export async function turnOf(customerId: number, game: GameKey, own = false): Promise<MyTurn> {
  // Su lugar no depende de qué juego está abierto ni de si se perdió la señal del live: si ya lo llamaron, entra.
  const plays = await prisma.chestPlay.findMany({ where: { customerId, tableId: { not: null }, status: { in: ["READY", "PLAYING"] }, voidedAt: null }, select: { id: true, tableId: true } });
  const tables = plays.length ? await prisma.gameTable.findMany({ where: { id: { in: plays.map((p) => p.tableId!) }, status: { in: ["WAITING", "PLAYING"] } }, orderBy: { id: "desc" } }) : [];
  const [table, seat] = tables.flatMap((t) => readSeats(t.seats).filter((s) => plays.some((p) => p.id === s.playId)).map((s) => [t, s] as const))[0] ?? [];
  const queue = isTableGame(game) ? await queueFor(customerId, game) : [];
  const at = queue.findIndex((t) => t.customerId === customerId);
  return {
    table: table && seat ? { href: tableHref(gameOf(table.game), roomToken(table.key, seat.k, { own })), playing: table.status === "PLAYING" } : null,
    ahead: at < 0 ? null : at,
    fichas: at < 0 ? 0 : queue[at].fichas,
  };
}
