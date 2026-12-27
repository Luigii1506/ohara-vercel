import { randomBytes, randomInt, randomUUID } from "crypto";
import type { GameTable, Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { enteredByChat, newCode } from "@/lib/chests/codes";
import { ChestError } from "@/lib/chests/errors";
import { syncNotice } from "@/lib/chests/notice";
import { chestsStarted } from "@/lib/chests/obs";
import { gamesOnline, liveNow } from "@/lib/chests/onair";
import { payPlays } from "@/lib/chests/pay";
import { cardOf } from "@/lib/chests/prizes";
import { closeRoom, freeRoomSeat, pauseRoom, pingLobby, readRoom, roomToken, roomsReady, setRoomRules, setupRoom, showStakes, startRoom, type RoomPlace, type RoomRules, type RoomState } from "@/lib/chests/room";
import { GAMES, gameOf, isGameKey, isTableGame, readBerries, readOptions, tableHref, testName, type GameKey, type GameOptions, type PrizeCard } from "@/lib/chests/rules";
import { fillTanda, type TandaPlace } from "@/lib/chests/tanda";
import { liveCustomerId } from "@/lib/customers";
import { loadOrderQueue, queueLevel } from "@/lib/live-stream/orderQueue";
import { notifyTurn } from "@/lib/push/gameTurn";

/**
 * Juegos de mesa: hasta 4 personas a la vez, cada quien en su teléfono (dueño 2026-12-25). La partida corre en Cloudflare
 * (cloudflare-juegos/); aquí vive quién juega, con qué turno y qué se gana.
 *
 *   La fila de compras llena la tanda SOLA (dueño 2026-12-27; `turnQueue` + lib/chests/tanda.ts): los 4 primeros.
 *   «Darles acceso» → WAITING: les sale «¡Te toca!» en /juegos. Mientras espera sigue a la fila (`syncTanda`): si despachas a alguien o
 *     cambia el orden, entra el que sigue. No se mueven solos: quien ya entró a la sala y a quien puso el dueño (`fixed`). Quien el dueño
 *     quitó (`skipped`) no vuelve hasta la siguiente.
 *   La empieza el dueño (o empieza sola, si así lo puso) → la sala avisa `begin`: se usan SUS turnos → PLAYING
 *   termina → la sala avisa `finish` (e insiste hasta que contestemos): lugares, Berries y premios → DONE
 *
 * Quien no llegó conserva su turno. Cancelar una mesa, o terminarla a media partida, no le cuesta nada a nadie. Ya empezada nadie cambia
 * de lugar: solo se pausa, sigue o se termina.
 */

type Seat = { k: string; playId: number | null; customerId: number | null; name: string; avatarUrl: string | null; color: number; place: number | null; score: number; /** Lo puso el dueño: la fila no lo mueve. */ fixed?: boolean };
const readSeats = (value: Prisma.JsonValue) => (Array.isArray(value) ? (value as unknown as Seat[]) : []);
const json = (value: unknown) => value as Prisma.InputJsonValue;
const roomSeats = (seats: Seat[]) => seats.map((s) => ({ k: s.k, name: s.name, avatar: s.avatarUrl, color: s.color }));
const newKey = () => randomBytes(9).toString("base64url");
const TEST_MS = 2 * 3600_000;
/** Una sala que se perdió (Cloudflare se quedó sin ella) no deja los turnos atorados. */
const STUCK_MS = 10 * 60_000;
/** Recién creada, su sala todavía se está armando. */
const ARMING_MS = 60_000;

// ─── La fila ──────────────────────────────────────────────────────────────

export type Turn = {
  customerId: number;
  name: string;
  avatarUrl: string | null;
  playId: number;
  /** El código de ese turno: para mandárselo a quien no tiene cuenta. */
  code: string;
  /** Cuántos turnos le quedan (uno por sobre). */
  fichas: number;
  level: number;
  /** Tandas que ya jugó en este live, de cualquier juego. */
  played: number;
  /** Está en otra tanda ahorita (y le quedan más turnos): se forma detrás, como si ya hubiera jugado. */
  seated: boolean;
  hasAccount: boolean;
  /** Entró escribiendo su número en el chat (lib/chests/door.ts). */
  byChat: boolean;
  palmstreet: { userId: string; username: string } | null;
};

/**
 * Quién sigue = LA fila de compras del live, en su orden (Rey → Yonko → VIP → el que compró primero, o como la acomodó el dueño), un lugar
 * por persona. Cada compra trae su turno (`issuePlaysForOrders`); al despacharla sale de la fila y de aquí. Quien ya jugó en este live va
 * detrás de los que no. Al final, a quien el dueño le dio un turno sin haber comprado.
 * `tableId` = contar también a los que están sentados en esa mesa (para acomodarla); sin él, esos ya no esperan.
 */
export async function turnQueue(tableId: number | null = null): Promise<Turn[]> {
  const { liveId, rows } = await loadOrderQueue();
  if (!liveId) return [];
  const plays = await prisma.chestPlay.findMany({
    where: {
      status: "READY",
      voidedAt: null,
      AND: [
        { OR: [{ tableId: null }, ...(tableId === null ? [] : [{ tableId }])] },
        { OR: [{ source: "purchase", orderId: { in: rows.map((r) => r.id) } }, { source: "extra", liveId }] },
      ],
    },
    orderBy: { id: "asc" },
    select: { id: true, code: true, customerId: true, orderId: true, tableId: true },
  });
  if (!plays.length) return [];
  const ids = Array.from(new Set(plays.map((p) => p.customerId)));
  const [customers, played, byChat] = await Promise.all([
    prisma.customer.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true } } } }),
    prisma.chestPlay.findMany({
      where: { customerId: { in: ids }, tableId: { not: null }, voidedAt: null, OR: [{ status: { in: ["READY", "PLAYING"] } }, { status: "DONE", liveId }] },
      select: { customerId: true, status: true, tableId: true },
    }),
    enteredByChat(ids),
  ]);
  const placeOf = new Map(rows.map((row, i) => [row.id, i]));
  return customers
    .map((c) => {
      const mine = plays.filter((p) => p.customerId === c.id);
      const at = Math.min(...mine.map((p) => placeOf.get(p.orderId ?? 0) ?? rows.length));
      const { name, palmstreet } = whoIs(c);
      const play = mine.find((p) => p.tableId !== null) ?? mine[0];
      return {
        customerId: c.id,
        name,
        avatarUrl: c.avatarUrl,
        playId: play.id,
        code: play.code,
        fichas: mine.length,
        level: rows[at] ? queueLevel(rows[at]) : 0,
        played: played.filter((p) => p.customerId === c.id && p.status === "DONE").length,
        seated: played.some((p) => p.customerId === c.id && p.status !== "DONE" && p.tableId !== tableId),
        hasAccount: c.identities.some((i) => i.key.startsWith("u:")),
        byChat: byChat.has(c.id),
        palmstreet,
        at,
      };
    })
    .sort((a, b) => a.played + Number(a.seated) - b.played - Number(b.seated) || a.at - b.at || a.playId - b.playId)
    .map(({ at: _at, ...turn }) => turn);
}

/** Cómo se le dice en los juegos: su @ de Palmstreet y, si no tiene, el nombre de su ficha de cliente. */
function whoIs(c: { name: string; identities: { key: string; label: string }[] }) {
  const accounts = c.identities.filter((i) => i.key.startsWith("ps:")).map((i) => ({ userId: i.key.startsWith("ps:name:") ? null : i.key.slice(3), username: i.label.replace(/^@+/, "") }));
  const ps = accounts.find((a) => a.userId);
  return { name: ps?.username ?? accounts[0]?.username ?? c.name.replace(/^@+/, ""), palmstreet: ps ? { userId: ps.userId!, username: ps.username } : null };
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

const seatOf = (turn: Pick<Turn, "playId" | "customerId" | "name" | "avatarUrl">, color: number, fixed = false): Seat => ({ k: newKey(), playId: turn.playId, customerId: turn.customerId, name: turn.name, avatarUrl: turn.avatarUrl, color, place: null, score: 0, ...(fixed ? { fixed } : {}) });

/** El dueño sienta a quien no está en la fila: su turno vive lo que dure en esa tanda (`release` lo quita si no jugó). */
const HAND = "seat:";
async function handTurn(rawId: number, game: GameKey) {
  const id = await liveCustomerId(rawId);
  const person = id ? await prisma.customer.findUnique({ where: { id }, select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true } } } }) : null;
  if (!person) throw new ChestError("Esa persona ya no está en Clientes.");
  const { name } = whoIs(person);
  const play = await prisma.chestPlay.create({ data: { game, customerId: person.id, name, source: "extra", sourceKey: `${HAND}${randomUUID()}`, liveId: await liveNow(), code: newCode() }, select: { id: true } });
  return { playId: play.id, customerId: person.id, name, avatarUrl: person.avatarUrl };
}
const dropHand = (playIds: number[]) => prisma.chestPlay.updateMany({ where: { id: { in: playIds }, sourceKey: { startsWith: HAND }, tableId: null, status: "READY" }, data: { voidedAt: new Date() } });

/** Aparta sus turnos para esta mesa. false = alguno ya no estaba libre. */
async function reserve(tx: Prisma.TransactionClient, table: { id: number; game: string }, seats: Seat[]) {
  const ids = seats.map((s) => s.playId!);
  const taken = await tx.chestPlay.updateMany({ where: { id: { in: ids }, status: "READY", tableId: null, voidedAt: null }, data: { tableId: table.id, game: table.game } });
  return taken.count === ids.length;
}

/** Estos turnos ya no son de una mesa: regresan a la fila, para el juego que esté abierto. Los de quien se sentó a mano se acaban. */
async function release(tx: Prisma.TransactionClient, where: Prisma.ChestPlayWhereInput) {
  const game = gameOf((await tx.chestGameSettings.findUnique({ where: { id: 1 }, select: { game: true } }))?.game);
  const free = { status: "READY", tableId: null, startedAt: null, seenAt: null };
  await tx.chestPlay.updateMany({ where: { AND: [where, { sourceKey: { startsWith: HAND } }] }, data: { ...free, voidedAt: new Date() } });
  await tx.chestPlay.updateMany({ where: { AND: [where, { NOT: { sourceKey: { startsWith: HAND } } }] }, data: { ...free, game } });
}

/** Se quita la mesa y cada quien recupera su turno, también a media partida. Una que ya terminó no se toca. */
async function drop(table: GameTable) {
  const mine = await prisma.gameTable.updateMany({ where: { id: table.id, status: { in: ["WAITING", "PLAYING"] } }, data: { status: "CANCELLED", endedAt: new Date() } });
  if (!mine.count) return;
  await prisma.$transaction(async (tx) => {
    await release(tx, { tableId: table.id, status: { in: ["READY", "PLAYING"] } });
    await tx.gamePrize.updateMany({ where: { tableId: table.id, status: "HELD" }, data: { status: "AVAILABLE", tableId: null } });
  });
  if (table.status === "WAITING" && !table.test) await noticeOver();
}

/** `places` = la tanda como la tiene el dueño, lugar por lugar (`keep` = lo puso él); `out` = a quién quitó. Sin nada = los primeros de la fila. */
export async function callTable(input: { places?: unknown; out?: unknown }) {
  if (!(await gamesOnline())) throw new ChestError("Las tandas se llaman durante el live. Para practicar, usa la mesa de prueba.");
  const [line, settings, liveId] = await Promise.all([turnQueue(), prisma.chestGameSettings.findUnique({ where: { id: 1 } }), liveNow()]);
  const game = gameOf(settings?.game);
  const rules = GAMES[game].table;
  if (!rules) throw new ChestError(`«${GAMES[game].name.es}» no es de mesa.`);
  const asked = (Array.isArray(input.places) ? input.places : []).map((p): TandaPlace => {
    const id = Math.floor(Number((p as TandaPlace)?.id)) || 0;
    return id ? { id, keep: (p as { keep?: unknown }).keep === true } : null;
  });
  const skipped = (Array.isArray(input.out) ? input.out : []).map((id) => Math.floor(Number(id)) || 0).filter(Boolean);
  // La fila pudo moverse mientras tanto: se acomoda otra vez con la de ahorita.
  const places = fillTanda({ places: asked, line: line.map((t) => t.customerId), out: skipped, size: rules.max });
  if (places.filter(Boolean).length < rules.min) throw new ChestError(`Hacen falta por lo menos ${rules.min} personas.`);
  const seats: Seat[] = [];
  let table: GameTable;
  try {
    for (const [color, place] of Array.from(places.entries())) {
      if (!place) continue;
      seats.push(seatOf(line.find((t) => t.customerId === place.id) ?? (await handTurn(place.id, game)), color, place.keep));
    }
    table = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('game-table'))`;
      if (await tx.gameTable.count({ where: { status: "WAITING", test: false } })) throw new ChestError("Ya hay una tanda esperando a que entren.");
      const row = await tx.gameTable.create({ data: { key: newKey(), game, liveId, seats: json(seats), skipped, berries: json(readBerries(settings?.berries)[game]) } });
      if (!(await reserve(tx, row, seats))) throw new ChestError("La fila cambió justo ahora. Intenta otra vez.");
      return row;
    });
  } catch (error) {
    await dropHand(seats.map((s) => s.playId!));
    throw error;
  }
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

/** El dueño cambia de juego con una tanda esperando: la misma gente pasa a una mesa del juego nuevo (sus teléfonos entran solos). */
export async function moveWaitingTable(game: GameKey, berries: number[]) {
  const table = await prisma.gameTable.findFirst({ where: { status: "WAITING", test: false }, orderBy: { id: "desc" } });
  if (!table || table.game === game) return;
  if (!isTableGame(game)) throw new ChestError("Hay una tanda esperando. Empiézala o cancélala antes de pasar a un juego de una persona.");
  const seats = readSeats(table.seats).map((s) => ({ ...s, k: newKey() }));
  // Primero se arma la sala nueva; si no se puede, la tanda se queda como estaba.
  const next = await prisma.gameTable.create({ data: { key: newKey(), game, liveId: table.liveId, seats: json(seats), skipped: table.skipped, berries: json(berries), status: "CANCELLED" } });
  await arm(next, seats);
  try {
    await prisma.$transaction(async (tx) => {
      const old = await tx.gameTable.updateMany({ where: { id: table.id, status: "WAITING", seats: { equals: table.seats as Prisma.InputJsonValue } }, data: { status: "CANCELLED", endedAt: new Date() } });
      if (!old.count) throw new ChestError("La tanda cambió justo ahora. Intenta otra vez.");
      await tx.gameTable.update({ where: { id: next.id }, data: { status: "WAITING" } });
      await tx.chestPlay.updateMany({ where: { tableId: table.id, status: "READY" }, data: { tableId: next.id, game } });
      await tx.gamePrize.updateMany({ where: { tableId: table.id, status: "HELD" }, data: { tableId: next.id } });
    });
  } catch (error) {
    await closeRoom(next.key, "cancel").catch(() => null);
    throw error;
  }
  await closeRoom(table.key, "cancel").catch((error) => console.error("[juegos] cerrar la sala de antes", error));
  await announce(next, seats, []);
}

async function waiting(id: unknown) {
  const table = await prisma.gameTable.findUnique({ where: { id: Math.floor(Number(id)) || 0 } });
  if (!table) throw new ChestError("Esa tanda ya no existe.");
  if (table.status !== "WAITING") throw new ChestError("Esa tanda ya empezó.");
  return table;
}

/** Cambia los lugares de una mesa que espera: guarda aquí y en la sala. */
async function reseat(table: GameTable, seats: Seat[], out: Seat[], added: Seat[], skipped = table.skipped) {
  await prisma.$transaction(async (tx) => {
    const saved = await tx.gameTable.updateMany({ where: { id: table.id, status: "WAITING", seats: { equals: table.seats as Prisma.InputJsonValue } }, data: { seats: json(seats), skipped } });
    if (!saved.count) throw new ChestError("La mesa cambió justo ahora. Intenta otra vez.");
    if (out.length) await release(tx, { id: { in: out.map((s) => s.playId!) }, tableId: table.id, status: "READY" });
    if (added.length && !(await reserve(tx, table, added))) throw new ChestError("La fila cambió justo ahora. Intenta otra vez.");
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

const SEATS = (game: GameKey) => Array.from({ length: GAMES[game].table?.max ?? 0 }, (_, i) => i);

/**
 * Pone al día la tanda que espera con la fila de ahorita (lib/chests/tanda.ts). `seat` = el dueño acaba de sentar a alguien ahí.
 * Regresa false si ya estaba bien. Lanza si se quedaría sin suficientes personas.
 */
async function refill(table: GameTable, room: RoomState | null, skipped = table.skipped, seat?: Seat) {
  const game = gameOf(table.game);
  const { max, min } = GAMES[game].table!;
  const seats = readSeats(table.seats);
  const [line, cancelled] = await Promise.all([turnQueue(table.id), prisma.chestPlay.findMany({ where: { id: { in: seats.map((s) => s.playId!) }, voidedAt: { not: null } }, select: { id: true } })]);
  // Entró a la sala (aunque se haya salido un momento): su lugar ya es suyo. Una compra cancelada sale siempre.
  const inside = (s: Seat) => {
    const at = room?.keys?.indexOf(s.k) ?? -1;
    return at >= 0 && Boolean(room!.seats[at]?.here || room!.seats[at]?.taken);
  };
  const stay = seats.filter((s) => !cancelled.some((p) => p.id === s.playId) && s.color !== seat?.color && s.customerId !== seat?.customerId);
  const all = seat ? [...stay, seat] : stay;
  const places = fillTanda({
    places: SEATS(game).map((color) => {
      const s = all.find((x) => x.color === color);
      return s ? { id: s.customerId!, keep: s.fixed || inside(s) } : null;
    }),
    line: line.map((t) => t.customerId),
    out: skipped,
    size: max,
    hold: true,
  });
  const next = places.flatMap((place, color) => {
    if (!place) return [];
    const same = all.find((s) => s.customerId === place.id);
    const turn = line.find((t) => t.customerId === place.id);
    return same ? [same] : turn ? [seatOf(turn, color)] : [];
  });
  if (next.length < min) throw new ChestError("No hay nadie más en la fila: pon a alguien en su lugar o cancela la tanda.");
  const out = seats.filter((s) => !next.includes(s));
  const added = next.filter((s) => !seats.includes(s));
  if (!out.length && !added.length && skipped === table.skipped) return false;
  await reseat(table, next, out, added, skipped);
  return true;
}
const roomNow = async (table: GameTable) => {
  const room = await readRoom(table.key);
  if (room === "down") throw new ChestError("Las mesas no contestan. Intenta otra vez.");
  return room;
};

/**
 * La fila de compras se movió (llegó una compra, despachaste, la acomodaste, un VIP…): la tanda que espera se pone al día y los teléfonos
 * preguntan otra vez su lugar. Nunca lanza: los juegos no pueden tumbar la fila.
 */
export async function syncTanda() {
  try {
    const table = await prisma.gameTable.findFirst({ where: { status: "WAITING", test: false }, orderBy: { id: "desc" } });
    const room = table ? await readRoom(table.key) : null;
    // Al cambiar la tanda ya se les avisa a todos.
    if (table && room && room !== "down" && room.status === "waiting" && (await refill(table, room))) return;
  } catch (error) {
    if (!(error instanceof ChestError)) console.error("[juegos] poner al día la tanda", error);
  }
  await pingLobby();
}

/** Una tanda de verdad que espera, con sus lugares: solo antes de empezar se mueven. */
async function editable(tableId: unknown) {
  const table = await waiting(tableId);
  if (table.test) throw new ChestError("Es una mesa de prueba.");
  return { table, seats: readSeats(table.seats), game: gameOf(table.game) };
}
const seatNumber = (game: GameKey, raw: unknown) => SEATS(game).find((color) => color === raw);

/** El dueño lo quita: entra solo el que sigue en la fila y esta persona no vuelve hasta la siguiente tanda. */
export async function skipPlayer(tableId: unknown, customerId: unknown) {
  const { table, seats } = await editable(tableId);
  const out = seats.find((s) => s.customerId === Number(customerId));
  if (!out) throw new ChestError("Esa persona ya no está en la tanda.");
  await refill(table, await roomNow(table), Array.from(new Set([...table.skipped, out.customerId!])));
}

/** «Deshacer»: vuelve a contar para esta tanda. Si le toca por la fila entra solo; si lo había puesto el dueño, regresa a su lugar. */
export async function unskipPlayer(tableId: unknown, customerId: unknown, place: unknown, fixed: boolean) {
  const { table } = await editable(tableId);
  const id = Number(customerId);
  if (fixed || !(await turnQueue(table.id)).some((t) => t.customerId === id)) return seatPlayer(tableId, id, place, true);
  await refill(table, await roomNow(table), table.skipped.filter((x) => x !== id));
}

/**
 * El dueño pone a quien quiera, esté o no en la fila. Quien tenía ese lugar sale de esta tanda (con `back`, solo
 * regresa a la fila). Sin lugar = el primero libre. */
export async function seatPlayer(tableId: unknown, inId: unknown, place: unknown, back = false) {
  const { table, seats, game } = await editable(tableId);
  const id = await liveCustomerId(Math.floor(Number(inId)) || 0);
  const color = place == null ? SEATS(game).find((c) => !seats.some((s) => s.color === c)) : seatNumber(game, place);
  if (color === undefined) throw new ChestError("La tanda ya está llena.");
  if (!id) throw new ChestError("Esa persona ya no está en Clientes.");
  const now = seats.find((s) => s.customerId === id);
  if (now) return moveSeat(tableId, now.color, color);
  const out = seats.find((s) => s.color === color);
  const room = await roomNow(table);
  const turn = (await turnQueue(table.id)).find((t) => t.customerId === id) ?? (await handTurn(id, game));
  const skipped = [...table.skipped.filter((x) => x !== id && x !== out?.customerId), ...(out && !back ? [out.customerId!] : [])];
  try {
    await refill(table, room, skipped, seatOf(turn, color, true));
  } catch (error) {
    await dropHand([turn.playId]);
    throw error;
  }
}

/** Cambiar de lugar (y de color): si el otro está ocupado, se intercambian. Nadie sale ni tiene que volver a entrar. */
export async function moveSeat(tableId: unknown, rawFrom: unknown, rawTo: unknown) {
  const { table, seats, game } = await editable(tableId);
  const from = seatNumber(game, rawFrom);
  const to = seatNumber(game, rawTo);
  if (from === undefined || to === undefined || !seats.some((s) => s.color === from)) throw new ChestError("Esa persona ya no está en la tanda.");
  if (from === to) return;
  await reseat(table, seats.map((s) => ({ ...s, color: s.color === from ? to : s.color === to ? from : s.color })).sort((a, b) => a.color - b.color), [], []);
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

/** Cancelar la que espera o terminar la que se juega: en los dos casos nadie gana y cada quien conserva su turno. */
export async function cancelTable(id: unknown) {
  const table = await prisma.gameTable.findUnique({ where: { id: Math.floor(Number(id)) || 0 } });
  if (table?.status !== "WAITING" && table?.status !== "PLAYING") throw new ChestError("Esa mesa ya terminó.");
  await closeRoom(table.key, table.status === "WAITING" ? "cancel" : "end").catch(async (error) => {
    // La sala ya no existe: igual se sueltan los turnos.
    if ((await readRoom(table.key)) !== null) throw error;
  });
  await drop(table);
  await pingLobby();
}

/** Mesa de prueba: 4 links, sin turnos ni premios, también sin live. */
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

/** Va a empezar con estos lugares: se usan sus turnos. Repetirlo no hace nada. */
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
      if (!used.count) throw new ChestError(`La compra de @${seat.name} se canceló. Quítalo de la tanda.`);
    }
    await release(tx, { tableId: id, status: "READY" });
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
      // Quien entró a la sala pero no estuvo en la partida no ocupa lugar y recupera su turno.
      const played = places.filter((p) => !p.out);
      const seats = readSeats(table.seats).map((s) => {
        const mine = played.find((p) => present[p.seat] === s.k);
        return { ...s, place: mine ? 1 + played.filter((p) => p.place < mine.place).length : null, score: mine?.score ?? 0 };
      });
      const absent = seats.flatMap((s) => (s.playId && places.some((p) => p.out && present[p.seat] === s.k) ? [s.playId] : []));
      const mine = await tx.gameTable.updateMany({ where: { id, status: "PLAYING" }, data: { status: "DONE", endedAt: now, seats: json(seats) } });
      if (!mine.count) throw new Error("La mesa todavía no empieza");
      if (absent.length) await release(tx, { id: { in: absent }, tableId: id });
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

/** Arregla las que se quedaron atoradas. */
async function tidy(table: GameTable, room: Awaited<ReturnType<typeof readRoom>>) {
  if (room === "down") return;
  if (table.status === "PLAYING") {
    if (room?.status === "done" && room.places) await finishTable(table.id, readSeats(table.seats).map((s) => s.k), room.places);
    // Terminada a medias, o la sala se perdió: cada quien recupera su turno.
    else if (room ? room.status === "cancelled" : Date.now() - (table.startedAt ?? table.createdAt).getTime() > STUCK_MS) await drop(table);
    return;
  }
  if (room?.status === "cancelled" || (!room && Date.now() - table.createdAt.getTime() > ARMING_MS)) return drop(table);
  // La fila avisa cada cambio (`syncTanda`); esto alcanza lo que se haya perdido.
  if (!table.test && room?.status === "waiting") {
    const moved = await refill(table, room).catch((error) => {
      if (error instanceof ChestError) return false;
      throw error;
    });
    if (moved) return;
  }
  // Un cambio de lugares no llegó a la sala: se le vuelve a mandar, o a alguien le diría que ese lugar no es suyo.
  if (room?.status !== "waiting" || !room.keys || sameSeats(table, room.keys)) return;
  const [now, again] = [await prisma.gameTable.findUnique({ where: { id: table.id } }), await readRoom(table.key)];
  if (now?.status === "WAITING" && again && again !== "down" && again.status === "waiting" && again.keys && !sameSeats(now, again.keys)) await arm(now, readSeats(now.seats));
}
const sameSeats = (table: GameTable, keys: string[]) => readSeats(table.seats).map((s) => s.k).sort().join() === [...keys].sort().join();

/** Studio: la fila y las tandas de este live, de todos los juegos. */
export async function tablesBoard(game: GameKey, liveId: string | null) {
  if (!isTableGame(game)) return null;
  const where: Prisma.GameTableWhereInput = {
    status: { not: "CANCELLED" },
    OR: [{ test: false, liveId }, { test: false, status: { in: ["WAITING", "PLAYING"] } }, { test: true, createdAt: { gte: new Date(Date.now() - TEST_MS) } }],
  };
  const open = await prisma.gameTable.findMany({ where: { ...where, status: { in: ["WAITING", "PLAYING"] } } });
  const rooms = new Map(await Promise.all(open.map(async (t) => [t.id, await readRoom(t.key)] as const)));
  for (const table of open) await tidy(table, rooms.get(table.id)!).catch((error) => console.error("[juegos] mesa", table.id, error));
  const [tables, online, current] = await Promise.all([prisma.gameTable.findMany({ where, orderBy: { id: "desc" }, take: 60 }), gamesOnline(), liveNow()]);
  const lobby = tables.find((t) => t.status === "WAITING" && !t.test);
  // Con los de la tanda que espera en su lugar de la fila.
  const queue = await turnQueue(lobby?.id ?? null);
  const prizes = await prisma.gamePrize.findMany({ where: { tableId: { in: tables.map((t) => t.id) } }, orderBy: { id: "asc" } });
  return {
    ready: roomsReady(),
    online,
    /** De qué live es la fila. */
    live: current,
    queue,
    tables: tables.map((table) => {
      const room = rooms.get(table.id);
      const live = room && room !== "down" ? room : null;
      const berries = Array.isArray(table.berries) ? (table.berries as number[]) : [];
      return {
        id: table.id,
        game: gameOf(table.game),
        status: table.status as "WAITING" | "PLAYING" | "DONE",
        test: table.test,
        at: (table.startedAt ?? table.createdAt).toISOString(),
        error: live?.error ?? (room === "down" ? "Las mesas no contestan." : null),
        watch: tableHref(gameOf(table.game), roomToken(table.key)),
        /** A quién quitó el dueño de esta tanda. */
        out: table.skipped,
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
            fixed: s.fixed ?? false,
            here: live?.seats[i]?.here ?? false,
            taken: live?.seats[i]?.taken ?? false,
            lives: live?.view?.players?.[i]?.lives ?? null,
            place: s.place,
            score: s.score,
            berries: s.place && !table.test ? (berries[s.place - 1] ?? 0) : 0,
            // Solo en la de prueba: en las de verdad cada quien entra por su cuenta o su código.
            href: table.test ? tableHref(gameOf(table.game), roomToken(table.key, s.k, { test: true })) : null,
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

let queueCache: { at: number; rows: Promise<Turn[]> } | null = null;
/** La misma fila para todos los que preguntan a la vez (al moverse, preguntan todos juntos). */
function sharedQueue() {
  if (!queueCache || Date.now() - queueCache.at > 700) queueCache = { at: Date.now(), rows: turnQueue() };
  return queueCache.rows;
}

/** Lo que ve cada quien en /juegos. `own` = entró con su cuenta (no con un código): puede pasarse de un teléfono a otro. */
export async function turnOf(customerId: number, game: GameKey, own = false): Promise<MyTurn> {
  // Su lugar no depende de qué juego está abierto ni de si se perdió la señal del live: si ya lo llamaron, entra.
  const plays = await prisma.chestPlay.findMany({ where: { customerId, tableId: { not: null }, status: { in: ["READY", "PLAYING"] }, voidedAt: null }, select: { id: true, tableId: true } });
  const tables = plays.length ? await prisma.gameTable.findMany({ where: { id: { in: plays.map((p) => p.tableId!) }, status: { in: ["WAITING", "PLAYING"] } }, orderBy: { id: "desc" } }) : [];
  const [table, seat] = tables.flatMap((t) => readSeats(t.seats).filter((s) => plays.some((p) => p.id === s.playId)).map((s) => [t, s] as const))[0] ?? [];
  const queue = isTableGame(game) ? await sharedQueue() : [];
  const at = queue.findIndex((t) => t.customerId === customerId);
  return {
    table: table && seat ? { href: tableHref(gameOf(table.game), roomToken(table.key, seat.k, { own })), playing: table.status === "PLAYING" } : null,
    ahead: at < 0 ? null : at,
    fichas: at < 0 ? 0 : queue[at].fichas,
  };
}
