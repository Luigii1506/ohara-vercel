import { createHash } from "crypto";
import { isDeepStrictEqual } from "util";
import type { GameTable, Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { berriesToBet } from "@/lib/chests/apuestas";
import { ChestError } from "@/lib/chests/errors";
import { dropGiven, giveByHand, goodFicha, issueFichas, takeByHand, voidCancelledPlays } from "@/lib/chests/fichas";
import { hostKey, openGuests } from "@/lib/chests/guests";
import { putSala, salaOnAir, showNotice, syncOffer } from "@/lib/chests/notice";
import { camOf, chestsOnAir, syncObs } from "@/lib/chests/obs";
import { liveNow, nightNow } from "@/lib/chests/onair";
import { eyesOf, isFresh, readyOf, touchEye, type Night } from "@/lib/chests/night";
import { changeSala, changed, dropMesa, fitLevel, fitSize, holdPrizes, kick, mesaPrize, nextLap, pin, readSala, setMesa, unpin, withMe, withoutMe, type Hand, type MesaChange, type PlanMesa, type Sala } from "@/lib/chests/plan";
import { cardOf } from "@/lib/chests/prizes";
import { repartir } from "@/lib/chests/reparto";
import { resultsOnAir, syncResults } from "@/lib/chests/results";
import { pingLobby, readPresence, readRoom, roomToken, roomsReady, type Presence } from "@/lib/chests/room";
import { FICHA_SOURCES, GAMES, GUEST_MODE, STREAM_TABLES, bossesIn, gameOf, isBossGame, isGameKey, isTableGame, optionsOfMesa, playHref, readBerries, readOwn, sizesOf, tableHref, type GameKey, type GameLevel, type MesaOwn, type PrizeCard, type RoomOnStream, type RoomPerson } from "@/lib/chests/rules";
import { isPullLog, readPulls } from "@/lib/chests/pulls";
import { isReactionLog, readReactions } from "@/lib/chests/reactions";
import { isTapLog, readTaps } from "@/lib/chests/taps";
import { bossesOf, seatBoss, sideOf, teamsOf, turnTeams } from "@/lib/chests/teams";
import { CHANGED, arm, cancelTable, chiefsIn, dropFree, entradaDe, finishSolo, freePlay, json, newKey, optionsNow, readSeats, reseat, retell, seatOf, tablePrize, tidy, waiting, whoIs, type Seat } from "@/lib/chests/tables";
import { liveCustomerId } from "@/lib/customers";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import { shortLabelName } from "@/lib/live-stream/orderLabel";
import { autoQueueKey, getQueueLayout, getQueueRankMatcher, queueLevel } from "@/lib/live-stream/orderQueue";
import { pushOverlayState } from "@/lib/live-stream/overlayPush";
import { getVipMatcher } from "@/lib/live-stream/vips";

/**
 * La sala de juegos (dueño 2026-12-27): la gente entra UNA vez y se queda oyendo el live; las mesas se van llenando solas.
 *
 *   · El dueño manda (2026-12-27): `pin` lo pone y ahí se queda, `kick` lo quita de ESA mesa, `rest` deja sus fichas en espera, y cada mesa puede tener
 *     sus propias reglas (`own`) o llenarse solo a mano (`own.manual`).
 *   · Fila de juegos = quien tiene fichas, en el orden de la fila de compras (Rey → Yonko → VIP → quien compró primero, o como la acomodó el
 *     dueño), aunque su orden ya se haya despachado. Quien ya jugó en este live va detrás de los que no.
 *   · A las mesas solo entra quien ya está adentro. Quien no ha llegado no detiene a nadie y conserva su lugar en la fila: si llega antes de
 *     «Empezar» recupera su asiento y el último pasa a la mesa que sigue.
 *   · Una ficha = una partida (dueño 2026-12-28): a quien pone a mano sin fichas se le da una; al gastarla sale de las mesas, y si le queda otra
 *     vuelve en su orden.
 *   · La mesa que se está llenando es una `GameTable` WAITING (sale de la lista del dueño, lib/chests/plan.ts); las que siguen solo se calculan.
 *   · La sala privada de un admin (lib/chests/invita.ts) no pasa por aquí: solo se cuela en `mySala`, para que el invitado entre.
 *   · Las fichas de otros lives están en espera solas (dueño 2027-01-01, lib/chests/night.ts): la fila es de quien compró en este, y cada renglón cuenta solo esas. El
 *     dueño abre el ojo si quiere usarlas.
 *   · Se juega UNA a la vez, para el stream. Juego rápido: una mesa fuera de la lista que entra antes que todas y no mueve a las demás. El dueño también
 *     puede jugar (dueño 2026-12-29): su lugar lleva `host`, no gasta ficha, no da Berries ni se lleva premio, y entra al tocar «Empezar» en Studio.
 *
 * `syncSala` pone todo al día. Lo llaman la fila de compras, el worker (alguien entró o se fue), cada cosa que hace el dueño y su pantalla.
 */

export type Turn = {
  customerId: number;
  name: string;
  avatarUrl: string | null;
  /** Sin gastar (también la que tiene apartada en una mesa que espera). */
  fichas: number;
  /** 3 Rey · 2 Yonko · 1 VIP */
  level: number;
  /** Veces que ya jugó en este live. */
  played: number;
  /** Está adentro de la sala. "away" = se salió hace un momento. */
  here: "here" | "away" | null;
  /** Tiene fichas de este live (compradas, o que le diste). */
  today: boolean;
  /** Cuántas de sus fichas están en espera: las de otros lives, o todas si el dueño cerró su ojo. Las conserva. */
  held: number;
  /** Todas están en espera: no sale en el stream y solo juega si el dueño lo pone. */
  rest: boolean;
  /** El ojo lo cerró el dueño. */
  shut: boolean;
};
export type Person = Pick<Turn, "customerId" | "name" | "avatarUrl">;

type Line = Turn & { at: number; free: number[]; /** Apartada en la mesa que se llena sola. */ seated: number | null; busy: number };

/** La fila de juegos. `current` = la mesa que se llena sola: lo apartado ahí cuenta como suyo. */
async function salaLine({ liveId, night, sala, current, presence }: { liveId: string | null; night: Night; sala: Sala; current: GameTable | null; presence: Presence | null }): Promise<Line[]> {
  const mine: Prisma.ChestPlayWhereInput = { ...goodFicha(), OR: [{ tableId: null }, ...(current ? [{ tableId: current.id }] : [])] };
  const plays = await prisma.chestPlay.findMany({ where: mine, orderBy: { id: "asc" }, select: { id: true, customerId: true, orderId: true, liveId: true, tableId: true, createdAt: true } });
  if (!plays.length) return [];
  const eyes = eyesOf(sala, night);
  const ids = Array.from(new Set(plays.map((p) => p.customerId)));
  const [customers, orders, used, isVip, rankOf] = await Promise.all([
    prisma.customer.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true } } } }),
    prisma.liveStreamOrder.findMany({ where: { id: { in: plays.flatMap((p) => p.orderId ?? []) } }, select: { id: true, liveId: true, userId: true, username: true, createdAt: true, queueKey: true } }),
    // Lo que ya gastó hoy, y lo que tiene apartado en un juego rápido o jugándose.
    prisma.chestPlay.findMany({
      where: { customerId: { in: ids }, source: { in: FICHA_SOURCES }, voidedAt: null, OR: [{ liveId, status: { in: ["PLAYING", "DONE"] }, startedAt: { not: null } }, { status: "READY", tableId: { not: null, ...(current ? { notIn: [current.id] } : {}) } }] },
      select: { customerId: true, status: true },
    }),
    getVipMatcher(),
    getQueueRankMatcher(),
  ]);
  const orderOf = new Map(orders.map((o) => [o.id, o]));
  return customers
    .map((c): Line => {
      // De qué live es lo dice su compra: al empezar una partida la ficha toma el live en que se juega.
      const own = plays.filter((p) => p.customerId === c.id).map((p) => ({ ...p, liveId: orderOf.get(p.orderId ?? 0)?.liveId ?? p.liveId }));
      // Las que puede usar la fila van primero: al jugar se gastan antes que las que están en espera.
      const ready = readyOf(own, c.id, eyes, night);
      const inOrder = [...ready, ...own.filter((p) => !ready.includes(p))];
      const bought = own.flatMap((p) => orderOf.get(p.orderId ?? 0) ?? []);
      const buyers = bought.length ? bought : c.identities.filter((i) => i.key.startsWith("ps:")).map((i) => ({ userId: i.key.startsWith("ps:name:") ? null : i.key.slice(3), username: i.label }));
      const ranks = buyers.map(rankOf);
      const rank = { vip: buyers.some(isVip), rank: ranks.includes("king") ? ("king" as const) : ranks.includes("yonko") ? ("yonko" as const) : null };
      // Donde el dueño lo acomodó hoy en la fila de compras manda; si no, su primera compra.
      const manual = bought.flatMap((o) => (o.liveId === liveId && o.queueKey !== null ? [o.queueKey] : []));
      const at = manual.length ? Math.min(...manual) : Math.min(...(ready.length ? ready : own).map((p) => autoQueueKey({ ...rank, createdAt: orderOf.get(p.orderId ?? 0)?.createdAt ?? p.createdAt })));
      const spent = used.filter((p) => p.customerId === c.id);
      return {
        customerId: c.id,
        name: whoIs(c).name,
        avatarUrl: c.avatarUrl,
        fichas: own.length,
        level: queueLevel(rank),
        played: spent.filter((p) => p.status !== "READY").length,
        here: presence?.here.has(c.id) ? "here" : presence?.away.has(c.id) ? "away" : null,
        today: own.some((p) => isFresh(p, night)),
        held: own.length - ready.length,
        rest: !ready.length,
        shut: eyes.rest.includes(c.id),
        at,
        free: inOrder.filter((p) => p.tableId === null).map((p) => p.id),
        seated: own.find((p) => p.tableId !== null)?.id ?? null,
        busy: spent.length,
      };
    })
    .sort((a, b) => a.busy - b.busy || a.at - b.at || a.customerId - b.customerId);
}

/** Cuántas de sus fichas están en la fila. */
const inLine = (t: Pick<Turn, "fichas" | "held">) => t.fichas - t.held;

const FILA = { status: "WAITING", test: false, mode: "fila" };

/** La fila de juegos como se ve en el stream: la misma y en el mismo orden que en Studio, sin quien está en espera. */
export async function fichaLine(): Promise<Turn[]> {
  const [sala, liveId, current] = await Promise.all([readSala(), liveNow(), prisma.gameTable.findFirst({ where: FILA, orderBy: { id: "asc" } })]);
  return (await salaLine({ sala, liveId, night: await nightNow(liveId), current, presence: null })).filter((t) => !t.rest).map((t) => ({ ...t, fichas: inLine(t) }));
}

async function compute() {
  const [sala, liveId, open, guests, presence, options] = await Promise.all([
    readSala(),
    liveNow(),
    prisma.gameTable.findMany({ where: { ...STREAM_TABLES, status: { in: ["WAITING", "PLAYING"] } }, orderBy: { id: "asc" } }),
    // Las salas privadas van aparte: no son del live ni mueven la fila.
    openGuests(),
    readPresence(),
    optionsNow(),
  ]);
  const current = open.find((t) => t.status === "WAITING" && t.mode === "fila") ?? null;
  const night = await nightNow(liveId);
  const [line, before] = await Promise.all([salaLine({ sala, liveId, night, current, presence }), prisma.gameTable.count({ where: { ...STREAM_TABLES, liveId, status: { in: ["PLAYING", "DONE"] }, startedAt: { not: null } } })]);
  // Una vez por ficha: la segunda vuelta de alguien va detrás de la primera de todos.
  const turns = line
    .filter((t) => t.here)
    .flatMap((t) => Array.from({ length: inLine(t) }, (_, n) => ({ id: t.customerId, round: t.busy + n, at: t.at })))
    .sort((a, b) => a.round - b.round || a.at - b.at || a.id - b.id)
    .map((t) => t.id);
  const seats = current ? readSeats(current.seats) : [];
  return { sala, liveId, night, open, guests, current, seats, presence, line, turns, before, options };
}
type Now = Awaited<ReturnType<typeof compute>>;

const ownOf = (table: Pick<GameTable, "game" | "own">) => readOwn(gameOf(table.game), table.own);
const chiefsNow = async (table: GameTable) => chiefsIn(await optionsNow(), table);
const nowOf = (table: GameTable, seats: Seat[]) => Array.from({ length: table.size }, (_, color) => seats.find((s) => s.color === color)?.customerId ?? null);
/** Dónde se sienta el dueño: en el lugar 1 (el del jefe); contra el jefe, en el último. */
const homeOf = (table: GameTable, host?: Seat) => ((host ? host.corre : ownOf(table).corro) ? table.size - 1 : 0);
/** Los lugares que llena la fila: todos, menos el del dueño. */
const spotsLeft = (table: GameTable, seats: Seat[]) => {
  const mine = ownOf(table).yo ? (seats.find((s) => s.host)?.color ?? homeOf(table)) : null;
  return Array.from({ length: table.size }, (_, color) => color).filter((color) => color !== mine);
};
/** Quién está ahorita en los lugares que llena la fila. */
const lineNow = (table: GameTable, seats: Seat[]) => spotsLeft(table, seats).map((color) => seats.find((s) => s.color === color && !s.host)?.customerId ?? null);
/** Donde juega el dueño (`own.yo`) la fila llena un lugar menos y a él nunca lo sienta dos veces. */
const lineSize = (m: { size: number; own: MesaOwn }) => m.size - (m.own.yo ? 1 : 0);
const notMe = (m: { own: MesaOwn }, ids: number[]) => (m.own.yo ? ids.filter((id) => id !== m.own.yo) : ids);
const alsoMe = (m: { own: MesaOwn }, ids: number[]) => (m.own.yo ? [...ids, m.own.yo] : ids);
/** Quién va en cada mesa, sin contar al dueño: primero la que se está llenando y luego las de la lista. */
function places(now: Now, change: { fixed?: number[]; out?: number[] } = {}) {
  const { current, sala, turns, line } = now;
  const own = current ? ownOf(current) : {};
  const seats = now.seats.filter((s) => !s.host);
  const fixed = notMe({ own }, change.fixed ?? seats.filter((s) => s.fixed).map((s) => s.customerId!));
  // Las que están en espera solo cuentan donde él lo puso a mano.
  const placed = [fixed, ...sala.mesas.map((m) => m.fixed)];
  const owned = line.flatMap((t) => Array.from({ length: Math.min(t.fichas, Math.max(inLine(t), placed.filter((ids) => ids.includes(t.customerId)).length)) }, () => t.customerId));
  // A quien ya llamaron a su partida del torneo, la fila no lo sienta también aquí: pasa a la que sigue.
  const called = now.open.filter((t) => t.id !== current?.id && ownOf(t).torneo).flatMap((t) => readSeats(t.seats).flatMap((s) => s.customerId ?? []));
  const first = current ? [{ size: lineSize({ size: current.size, own }), now: lineNow(current, now.seats), fixed, out: alsoMe({ own }, [...(change.out ?? current.skipped), ...called]), solo: own.manual }] : [];
  const all = repartir([...first, ...sala.mesas.map((m) => ({ size: lineSize(m), fixed: notMe(m, m.fixed), out: alsoMe(m, m.out), solo: m.own.manual }))], turns, owned);
  return { current: current ? all[0] : [], next: current ? all.slice(1) : all };
}

/** Deja la mesa que se llena sola como toca. true = cambió. */
async function fill(now: Now, change: { fixed?: number[]; out?: number[] } = {}) {
  const { current, line } = now;
  if (!current) return false;
  const { yo, corro } = ownOf(current);
  let { seats } = now;
  let host = yo ? seats.find((s) => s.host) : undefined;
  const home = homeOf(current, host);
  if (yo && (!host || host.color >= current.size || (host.corre && host.color !== home))) {
    // El dueño se sienta; quien estaba en su lugar pasa al primero libre, si cabe.
    const there = seats.find((s) => s.color === home && !s.host);
    const empty = Array.from({ length: current.size }, (_, color) => color).find((color) => !seats.some((s) => s.color === color && !s.host));
    if (there && empty !== undefined) seats = seats.map((s) => (s === there ? { ...s, color: empty } : s));
    if (!host) {
      const me = await guestOf(yo);
      host = sideOf({ ...seatOf({ ...me, playId: await freePlay(me.customerId, me.name, gameOf(current.game)) }, home, true), host: true as const }, Boolean(corro));
    }
    host = { ...host, color: home };
  }
  const fixed = change.fixed ?? seats.filter((s) => s.fixed && !s.host).map((s) => s.customerId!);
  const others = places({ ...now, seats: host ? [...seats.filter((s) => !s.host && s.color !== host!.color), host] : seats }, change).current;
  const want: (number | null)[] = Array.from({ length: current.size }, () => null);
  spotsLeft(current, host ? [host] : []).forEach((color, i) => (want[color] = others[i] ?? null));
  if (host) want[host.color] = host.customerId;
  // En los de uno contra todos, si el jefe se va lo releva quien ya estaba, nunca quien apenas llega ni el dueño.
  const before = nowOf(current, now.seats);
  for (let chief = 0; chief < chiefsIn(now.options, current); chief += 1) {
    const heir = want[chief] === before[chief] ? -1 : want.findIndex((id, i) => i > chief && id !== null && id === before[i] && id !== host?.customerId);
    if (heir > 0 && !(host && want[chief] === host.customerId)) [want[chief], want[heir]] = [want[heir], want[chief]];
  }
  const next = want.flatMap((id, color): Seat[] => {
    if (host && id === host.customerId) return [{ ...host, color }];
    const turn = line.find((t) => t.customerId === id);
    if (!turn) return [];
    const old = seats.find((s) => s.customerId === id && !s.host);
    // Conserva su asiento si su ficha sigue sirviendo.
    if (old && turn.seated === old.playId) return [{ ...old, color, fixed: fixed.includes(turn.customerId) || undefined }];
    return turn.free.length ? [seatOf({ ...turn, playId: turn.free[0] }, color, fixed.includes(turn.customerId))] : [];
  });
  const skipped = change.out ?? current.skipped;
  if (JSON.stringify(next) === JSON.stringify(now.seats) && skipped.join() === current.skipped.join()) return false;
  try {
    await reseat(current, next, skipped);
  } catch (error) {
    // Otra petición la acomodó primero: la partida que se le hizo al dueño no se usa.
    if (host && !now.seats.some((s) => s.playId === host!.playId)) await dropFree([host.playId!]);
    throw error;
  }
  return true;
}

export async function personOf(rawId: unknown): Promise<Person> {
  const id = await liveCustomerId(Math.floor(Number(rawId)) || 0);
  const person = id ? await prisma.customer.findUnique({ where: { id }, select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true } } } }) : null;
  if (!person) throw new ChestError("Esa persona ya no está en Clientes.");
  return { customerId: person.id, name: whoIs(person).name, avatarUrl: person.avatarUrl };
}

/** Quien no tiene usuario del live se ve con su nombre corto: los demás no deben leer su nombre completo. */
export async function guestOf(rawId: unknown) {
  const person = await personOf(rawId);
  const keys = (await prisma.customerIdentity.findMany({ where: { customerId: person.customerId }, select: { key: true } })).map((i) => i.key);
  // Sin ninguna cuenta = entró con el link y ese nombre lo escogió: se queda tal cual.
  return !keys.length || keys.some((key) => key.startsWith("ps:") || key.startsWith("tt:")) ? person : { ...person, name: shortLabelName(person.name) ?? person.name };
}

/** La primera mesa de la lista empieza a llenarse, y se forma al final: la lista se repite. */
async function takeNext() {
  const taken: { table?: GameTable; fixed: number[] } = { fixed: [] };
  const liveId = await liveNow();
  await changeSala(async (sala, tx) => {
    const [mesa, ...rest] = sala.mesas;
    if (!sala.open || !mesa || (await tx.gameTable.count({ where: FILA }))) return sala;
    taken.table = await createTable(tx, { ...mesa, mode: "fila", mesaId: mesa.id, skipped: mesa.out, liveId });
    taken.fixed = mesa.fixed;
    await tx.gamePrize.updateMany({ where: { id: { in: mesa.prizes }, status: "HELD", tableId: null, playId: null }, data: { tableId: taken.table.id } });
    return { ...sala, mesas: [...rest, withMe({ ...mesa, own: nextLap(mesa.game, mesa.own), fixed: [], out: [], prizes: [] }, sala.yo)] };
  });
  if (taken.table) await arm(taken.table, []).catch((error) => console.error("[juegos] armar la sala", error)); // tidy insiste
  return taken.table ? taken.fixed : [];
}

export async function createTable(tx: Prisma.TransactionClient, mesa: Pick<PlanMesa, "game" | "size" | "level"> & { own?: MesaOwn; mode: string; liveId: string | null; mesaId?: string; skipped?: number[]; free?: boolean }) {
  const { game, size, level, own = {}, mode, liveId, mesaId, skipped = [], free = false } = mesa;
  return tx.gameTable.create({ data: { key: newKey(), game, size, level, own: json(own), mode, liveId, mesaId, skipped, free, seats: [], berries: json(await berriesOf(tx, { game, own, free })) } });
}
/** Lo que da la mesa por lugar. En un juego de una persona, solo si tiene lo suyo (si no, lo de siempre: `soloBerries`). */
async function berriesOf(tx: Prisma.TransactionClient, { game, own, free }: { game: GameKey; own: MesaOwn; free: boolean }) {
  if (free) return [];
  if (own.berries) return own.berries;
  return isTableGame(game) ? readBerries((await tx.chestGameSettings.findUnique({ where: { id: 1 }, select: { berries: true } }))?.berries)[game] : [];
}

const ignore = (what: string) => (error: unknown) => {
  // Otra petición la acomodó en este mismo momento: ya quedó.
  if (!(error instanceof ChestError)) console.error(`[juegos] ${what}`, error);
  return false;
};

/** Pone la sala al día: la mesa que toca, su gente, los teléfonos y OBS. Nunca lanza: los juegos no pueden tumbar el live. */
export async function syncSala() {
  try {
    await newNight();
    const fixed = await takeNext();
    await fill(await compute(), fixed.length ? { fixed } : {}).catch(ignore("acomodar"));
    await forgetSpent().catch(ignore("fichas gastadas"));
    await tell();
  } catch (error) {
    ignore("sala")(error);
  }
}
/** Empezó otro live: los ojos que tocó en el anterior ya no cuentan (lo de otros lives está en espera solo). */
async function newNight() {
  const [sala, night] = [await readSala(), await nightNow(await liveNow())];
  if (sala.night !== night.key) await changeSala((s) => ({ ...s, ...eyesOf(s, night) }));
}
/** Quien ya no tiene fichas se olvida, puesto a mano en una de las que siguen o en espera: si consigue otra, vuelve en su orden. */
async function forgetSpent() {
  const { sala, line } = await compute();
  const spent = new Set([...sala.mesas.flatMap((m) => m.fixed), ...sala.rest].filter((id) => !line.some((t) => t.customerId === id)));
  if (!spent.size) return;
  // La que está en un juego rápido o jugándose no sale en la fila y puede regresar: su espera se queda.
  const using = (await prisma.chestPlay.findMany({ where: { customerId: { in: sala.rest.filter((id) => spent.has(id)) }, OR: [goodFicha(), { status: "PLAYING", voidedAt: null }] }, select: { customerId: true } })).map((p) => p.customerId);
  const clean = (s: Sala): Sala => ({ ...s, rest: s.rest.filter((id) => !spent.has(id) || using.includes(id)), mesas: s.mesas.map((m) => ({ ...m, fixed: m.fixed.filter((id) => !spent.has(id)) })) });
  if (!isDeepStrictEqual(clean(sala), sala)) await changeSala(clean);
}
async function tell() {
  const now = await compute();
  shared = { at: Date.now(), value: Promise.resolve(now) };
  const all = places(now);
  const what = [now.sala.open, now.before, [...now.open, ...now.guests].map((t) => [t.id, t.status, t.seats]), now.sala.mesas.map((m, i) => [m.game, all.next[i]]), now.line.map((t) => [t.customerId, t.fichas, t.held])];
  await Promise.all([
    pingLobby(createHash("sha1").update(JSON.stringify(what)).digest("base64url")),
    onStream(now),
  ]);
}
/** Lo del overlay, uno por uno: cada cambio reescribe todas sus escenas y dos a la vez se borrarían. */
async function onStream(now: Now) {
  const offer = offerOf(now);
  await syncObs().catch(ignore("OBS"));
  await syncOffer(offer && { game: gameOf(offer.game), left: offer.size - readSeats(offer.seats).length, size: offer.size }).catch(ignore("aviso"));
  await syncRoom(now).catch(ignore("sala en el stream"));
  await syncResults(now.open).catch(ignore("resultados en el stream"));
  await tellLine(now).catch(ignore("fila de fichas"));
}
let told = "";
/** Si la fila de fichas está en el stream y cambió, que se vea luego luego (sin esto, hasta 15 s después). */
async function tellLine({ line }: Now) {
  const next = JSON.stringify(line.filter((t) => !t.rest).map((t) => [t.customerId, t.name, inLine(t)]));
  if (next === told) return;
  told = next;
  const overlay = getLiveOverlayToken();
  if (overlay && (await getQueueLayout(overlay)).fichas.view !== "off") await pushOverlayState(overlay);
}

/** Lo más que se manda de cada lista: en la pantalla van pasando de a pocos. */
const ROOM_NAMES = 24;
/** Lo que se ve de la sala en el stream; null = ahorita no hay mesa que enseñar. */
function roomOf(now: Now): RoomOnStream | null {
  const [table] = waitingOf(now);
  if (!table) return null;
  const { line, presence } = now;
  const seats = readSeats(table.seats);
  const here = (id: number | null) => (id !== null && presence?.here.has(id) ? ("here" as const) : id !== null && presence?.away.has(id) ? ("away" as const) : null);
  const busy = new Set([...seats, ...now.open.filter((t) => t.status === "PLAYING").flatMap((t) => readSeats(t.seats))].map((s) => s.customerId));
  const others = line.filter((t) => !busy.has(t.customerId) && !t.rest);
  const waiting = others.filter((t) => t.here === "here");
  const missing = others.filter((t) => t.here !== "here").sort((a, b) => Number(b.today) - Number(a.today));
  const [teams, bosses] = [teamsOf(gameOf(table.game), seats), bossesOf(gameOf(table.game), seats, chiefsIn(now.options, table))];
  const people = (list: Line[]): RoomPerson[] => list.slice(0, ROOM_NAMES).map((t) => ({ id: t.customerId, name: t.name, avatarUrl: t.avatarUrl }));
  return {
    number: now.before + 1,
    game: gameOf(table.game),
    size: table.size,
    quick: table.mode === "rapidos",
    open: table.mode === "rapidos" || (table.mode === "fila" && !ownOf(table).manual),
    seats: seats.map((s, i) => ({ id: s.customerId ?? 0, name: s.name, avatarUrl: s.avatarUrl, color: s.color, ...(teams[i] === null ? {} : { team: teams[i] }), ...(bosses[i] === null ? {} : { boss: bosses[i]! }), here: s.host ? "here" : here(s.customerId) })),
    waiting: people(waiting),
    missing: people(missing),
    waitingCount: waiting.length,
    missingCount: missing.length,
  };
}
/** La sala en el stream al día; regresa si está puesta (null = falta configurar el overlay). Entre mesa y mesa se esconde; al cerrar la sala se quita. */
async function syncRoom(now: Now) {
  const shown = await salaOnAir();
  // Si no se sabe quién está adentro, se queda como estaba: no se acusa a nadie de faltar.
  if (!shown?.pinned || !now.presence) return shown?.pinned ?? null;
  const next = { pinned: now.sala.open || now.open.length > 0, room: roomOf(now) };
  if (!isDeepStrictEqual(next, shown)) await putSala((current) => (current.pinned ? next : null));
  return next.pinned;
}
/** El dueño la pone o la quita. */
export async function showSala(on: boolean) {
  if (!on) return putSala(() => ({ pinned: false, room: null }));
  const now = await compute();
  if (!now.sala.open && !now.open.length) throw new ChestError("Primero abre la sala.");
  if (!now.presence) throw new ChestError("La sala no contesta: ahorita no se sabe quién está adentro.");
  await putSala(() => ({ pinned: true, room: roomOf(now) }));
}
/** El juego rápido «¿Quién juega?» que todavía tiene lugar. */
const offerOf = (now: Now) => now.open.find((t) => t.status === "WAITING" && t.mode === "rapidos" && readSeats(t.seats).length < t.size) ?? null;

/** Terminó la partida de un juego de una persona: su mesa también, y sigue la próxima. */
export async function soloDone(playId: number) {
  if (await finishSolo(playId).catch(ignore("terminar"))) await syncSala();
}

/** Llegó, se canceló o se movió una compra: sus fichas y la sala. Nunca lanza. */
export async function queueChanged() {
  await issueFichas().catch(ignore("fichas"));
  await syncSala();
}

// ─── Lo que hace el dueño ─────────────────────────────────────────────────

export async function openSala() {
  if (!roomsReady()) throw new ChestError("Falta conectar las mesas (JUEGOS_URL).");
  await changeSala((sala) => {
    if (!sala.mesas.length) throw new ChestError("Agrega primero una mesa.");
    return { ...sala, open: true };
  });
  await queueChanged();
}

/** Se acabaron los juegos (o el live): se van las mesas que esperan y nadie pierde su ficha; quien está en espera sigue en espera. La que se está jugando termina. */
export async function closeSala() {
  await changeSala((sala) => ({ ...sala, open: false }));
  for (const table of await prisma.gameTable.findMany({ where: { ...STREAM_TABLES, status: "WAITING" } })) await dropWaiting(table);
  await syncSala();
}

/** A quién puso el dueño a mano en una que espera. */
const pinned = (table: Pick<GameTable, "seats">) => readSeats(table.seats).flatMap((s) => (s.fixed && !s.host ? [s.customerId!] : []));

/** Quita una mesa que espera; la de la lista regresa a su lugar, al principio. `later` = se queda hasta atrás y su gente pasa a la que sigue. */
async function dropWaiting(table: GameTable, later = false) {
  const fixed = pinned(table);
  const prizes = (await prisma.gamePrize.findMany({ where: { tableId: table.id, status: "HELD" }, select: { id: true } })).map((p) => p.id);
  await cancelTable(table.id);
  if (table.mode !== "fila" || !table.mesaId) return;
  await changeSala(async (sala, tx) => {
    const mesa = sala.mesas.find((m) => m.id === table.mesaId);
    if (!mesa) return sala;
    const held = [...mesa.prizes, ...(await holdPrizes(tx, prizes))];
    if (later) return { ...sala, mesas: sala.mesas.map((m) => (m === mesa ? { ...m, prizes: held } : m)) };
    return { ...sala, mesas: [{ ...mesa, own: readOwn(mesa.game, { ...mesa.own, yo: ownOf(table).yo }), fixed, out: table.skipped, prizes: held }, ...sala.mesas.filter((m) => m !== mesa)] };
  });
}

/** «↑»: esta mesa de la lista es la que sigue. La que se estaba llenando queda justo detrás. */
export async function mesaFirst(id: unknown) {
  const current = await prisma.gameTable.findFirst({ where: FILA });
  if (current && current.mesaId !== id) await dropWaiting(current);
  await changeSala((sala) => {
    const mesa = sala.mesas.find((m) => m.id === id);
    if (!mesa) throw new ChestError("Esa mesa ya no está en la lista.");
    return { ...sala, mesas: [mesa, ...sala.mesas.filter((m) => m !== mesa)] };
  });
  await syncSala();
}

/** Terminar la que se juega o quitar la que espera (sin regresarla al principio: pasa a la que sigue). */
export async function endMesa(id: unknown) {
  const table = await prisma.gameTable.findUnique({ where: { id: Math.floor(Number(id)) || 0 } });
  if (table?.status === "WAITING" && table.mode !== "fila") await cancelQuick(table);
  else if (table?.status === "WAITING") await dropWaiting(table, true);
  else await cancelTable(id);
  await syncSala();
}

/** `t12` = una mesa que espera; lo demás es el id de una de la lista. */
const tableRef = (ref: unknown) => (typeof ref === "string" && /^t\d+$/.test(ref) ? Number(ref.slice(1)) : null);

/** Cambiar lo que sea de una mesa (`t12` = una que espera; si no, el id de la lista). Lo de la que se llena vale también para cuando se repita. */
export async function changeMesa(ref: unknown, raw: MesaChange) {
  const tableId = tableRef(ref);
  if (tableId === null) {
    await setMesa(ref, raw);
    return syncSala();
  }
  const table = await waiting(tableId);
  const game = gameOf(table.game);
  const now = { id: table.mesaId ?? "", game, size: table.size, level: table.level as GameLevel | null, own: ownOf(table) };
  const next = changed(now, raw);
  if (table.mode !== "fila") {
    if (next.game !== game) throw new ChestError("En un juego rápido no se cambia el juego: cancélalo y prepara otro.");
    if (next.size < readSeats(table.seats).length) throw new ChestError("Quita primero a alguien: ya hay más personas sentadas.");
  } else {
    // Si la había quitado de la lista, regresa: con otro juego la mesa se arma de nuevo desde ahí.
    await changeSala((sala) => ({ ...sala, mesas: sala.mesas.some((m) => m.id === now.id) ? sala.mesas.map((m) => (m.id === now.id ? changed(m, { ...next, own: nextLap(next.game, next.own, m.own, sala.yo !== null) }) : m)) : next.game === game ? sala.mesas : [...sala.mesas, { ...next, prizes: [], fixed: [], out: [] }] }));
    if (next.game !== game) {
      await dropWaiting(table);
      return syncSala();
    }
  }
  await prisma.gameTable.updateMany({ where: { id: table.id, status: "WAITING" }, data: { size: next.size, level: next.level, own: json(next.own), berries: json(await berriesOf(prisma, { game, own: next.own, free: table.free })) } });
  const saved = await waiting(table.id);
  await retell(saved);
  // Al dejar de llenarse sola, quien ya estaba se queda.
  if (table.mode === "fila" && next.own.manual && !now.own.manual) await fill(await compute(), { fixed: readSeats(saved.seats).flatMap((s) => (s.host ? [] : [s.customerId!])) });
  await syncSala();
}

/** «Cambiar parejas» en una que espera (`t12`): enseña otra forma de armarlas. Cada quien se queda con su ficha y su teléfono. `back` = «Deshacer». */
export async function swapTeams(ref: unknown, back = false) {
  const table = await waiting(tableRef(ref));
  await reseat(table, turnTeams(readSeats(table.seats), table.size, back));
  await syncSala();
}

/**
 * «Que sea Imu» (o Kizaru): quién va contra todos los demás. En la que espera cambia de lugar con el que lo era; en una de las que siguen, va primero. Con dos
 * Kizarus se va el segundo, y si uno es el dueño, el otro. `instead` = en lugar de quién (al deshacer) y `fixed` = a quiénes tenía puestos en esa mesa.
 */
export async function makeBoss(ref: unknown, rawId: unknown, { instead, fixed }: { instead?: unknown; fixed?: unknown } = {}) {
  const id = Math.floor(Number(rawId)) || 0;
  const tableId = tableRef(ref);
  const out = Math.floor(Number(instead)) || 0;
  if (tableId === null) {
    const options = await optionsNow();
    await changeSala((sala) => ({
      ...sala,
      mesas: sala.mesas.map((m) => {
        if (m.id !== ref || !isBossGame(m.game)) return m;
        const { corro: _corro, ...own } = m.own;
        if (own.yo === id) return { ...m, own };
        const two = bossesIn(m.game, optionsOfMesa(m.game, options, m.level, m.own), m.size) > 1;
        // Con dos, el dueño que es Kizaru se queda y se cambia al otro.
        const runs = own.yo && (!two || m.own.corro || out === own.yo);
        const before = Array.isArray(fixed) ? m.fixed.filter((x) => fixed.includes(x)) : m.fixed;
        return { ...m, own: runs ? { ...own, corro: true as const } : own, fixed: [id, ...before.filter((x) => x !== id && x !== out), ...before.filter((x) => x === out)] };
      }),
    }));
  } else {
    const table = await waiting(tableId);
    const seats = readSeats(table.seats);
    const seat = seats.find((s) => s.customerId === id);
    if (!seat || !isBossGame(gameOf(table.game))) throw new ChestError("Esa persona ya no está en la mesa.");
    await reseat(table, seatBoss(gameOf(table.game), seats, seat.color, { count: await chiefsNow(table), instead: seats.find((s) => s.customerId === out)?.color }));
  }
  await syncSala();
}

/** Quitarla de verdad: también de la lista, así ya no se repite. Nadie pierde su ficha. */
export async function removeMesa(ref: unknown) {
  const tableId = tableRef(ref);
  if (tableId === null) await dropMesa(ref);
  else {
    const table = await waiting(tableId);
    if (table.mode === "fila") await cancelTable(table.id);
    else await cancelQuick(table);
    if (table.mode === "fila" && table.mesaId) await dropMesa(table.mesaId);
  }
  await syncSala();
}

/** El premio del primer lugar de cualquier mesa. */
export const prizeFor = (ref: unknown, prizeId: unknown, add: boolean) => (tableRef(ref) === null ? mesaPrize(ref, prizeId, add).then(() => undefined) : tablePrize(tableRef(ref), prizeId, add));

/** Un juego rápido que espera, si esa es la mesa. */
async function quickOf(ref: unknown) {
  const id = tableRef(ref);
  const table = id === null ? null : await waiting(id);
  return table && table.mode !== "fila" ? table : null;
}
const leaveQuick = async (id: number, customerId: number) => {
  const table = await waiting(id);
  await reseat(table, readSeats(table.seats).filter((s) => s.customerId !== customerId));
};

/** Cambia a mano la gente de TODAS las mesas a la vez: la que se llena y las que siguen. */
async function rearrange(edit: <T extends Hand>(ref: string, hand: T, size: number) => T, eyes: (sala: Sala) => Sala = (sala) => sala) {
  const mine = (now: Now) => now.current && edit(`t${now.current.id}`, { fixed: now.seats.flatMap((s) => (s.fixed && !s.host ? [s.customerId!] : [])), out: now.current.skipped }, lineSize({ size: now.current.size, own: ownOf(now.current) }));
  mine(await compute()); // si no se puede, que truene antes de mover nada
  await changeSala((sala) => ({ ...eyes(sala), mesas: sala.mesas.map((m) => edit(m.id, m, lineSize(m))) }));
  const now = await compute();
  const hand = mine(now);
  if (hand) await fill(now, hand);
}

/**
 * Pone a alguien en cualquier mesa que espera (`t12`) o que sigue; si no tiene fichas, se le da una. `from` = de dónde viene: deja ese lugar. `instead` = en
 * lugar de quién: si venía de otra mesa, esa persona se va para allá (cambian de lugar); si no, pasa a la que sigue. `loose` («Deshacer») =
 * quiénes regresan sin quedar fijos: los vuelve a acomodar la fila.
 */
export async function putIn(ref: unknown, rawId: unknown, { from, instead: rawInstead, loose }: { from?: unknown; instead?: unknown; loose?: unknown } = {}) {
  const person = await personOf(rawId);
  const id = person.customerId;
  const instead = Math.floor(Number(rawInstead)) || null;
  if (from === ref || instead === id) return;
  const sit = <T extends Hand>(hand: T, who: number): T => (Array.isArray(loose) && loose.includes(who) ? { ...unpin(hand, who), out: hand.out.filter((x) => x !== who) } : pin(hand, who));
  // Con una sola ficha basta soltarlo: ya no puede volver a caer ahí. Con más, su otra ficha lo regresaría.
  const before = await compute();
  const { line } = before;
  if (tableRef(ref) === null && !before.sala.mesas.some((m) => m.id === ref)) throw new ChestError("Esa mesa ya no está en la lista.");
  const pinnedThere = instead !== null && !from && fixedAt(before, ref).includes(instead);
  const leave = <T extends Hand>(hand: T, who: number): T => ((line.find((t) => t.customerId === who)?.fichas ?? 0) > 1 ? kick(hand, who) : unpin(hand, who));
  const [target, origin] = [await quickOf(ref), from ? await quickOf(from) : null];
  if (target && instead) await leaveQuick(target.id, instead);
  if (origin) await leaveQuick(origin.id, id);
  const given = !target && !(await compute()).line.some((t) => t.customerId === id) && Boolean(await giveByHand(person));
  try {
    await rearrange(
      (at, hand, size) => {
        if (at === ref) {
          const next = sit(instead ? (from ? leave(hand, instead) : kick(hand, instead)) : hand, id);
          if (next.fixed.length > size) throw new ChestError("Esa mesa está llena de personas que pusiste tú. Elige en lugar de quién.");
          return next;
        }
        const left = at === from ? leave(hand, id) : unpin(hand, id);
        return at === from && instead ? sit(left, instead) : left;
      },
    );
  } catch (error) {
    if (given) await takeByHand(id);
    throw error;
  }
  if (instead && (pinnedThere || (target && !from))) await takeByHand(instead);
  if (target) await joinQuick(target.id, id, false, "gift", true);
  if (origin && instead) await joinQuick(origin.id, instead, false, "gift", true);
  await syncSala();
}

/** A quién puso el dueño en esa mesa. */
const fixedAt = (now: Now, ref: unknown) => (now.current && ref === `t${now.current.id}` ? pinned(now.current) : (now.sala.mesas.find((m) => m.id === ref)?.fixed ?? []));

/** Lo quita de ESA mesa: pasa a la próxima, si tiene ficha; la que se le dio al ponerlo se va con él. `back` = «Deshacer». */
export async function takeOut(ref: unknown, rawId: unknown, back = false) {
  const id = Math.floor(Number(rawId)) || 0;
  const quick = await quickOf(ref);
  const mine = quick !== null || fixedAt(await compute(), ref).includes(id);
  if (quick) await leaveQuick(quick.id, id);
  else await rearrange((at, hand) => (at !== ref ? hand : back ? { ...unpin(hand, id), out: hand.out.filter((x) => x !== id) } : kick(hand, id)));
  if (mine) await takeByHand(id);
  await syncSala();
}

/** El ojo: deja sus fichas en espera (sale de todas las mesas que esperan y del stream), o lo regresa a la fila. `old` = solo las de otros lives. */
export async function restPerson(rawId: unknown, on: boolean, old = false) {
  const id = Math.floor(Number(rawId)) || 0;
  const { night, line } = await compute();
  const fresh = Boolean(line.find((t) => t.customerId === id)?.today);
  if (on && !old)
    for (const table of await prisma.gameTable.findMany({ where: { status: "WAITING", test: false, mode: { notIn: ["fila", GUEST_MODE] } } }))
      if (readSeats(table.seats).some((s) => s.customerId === id)) await leaveQuick(table.id, id);
  await rearrange((_at, hand) => (on && !old ? unpin(hand, id) : hand), (sala) => ({ ...sala, ...touchEye(eyesOf(sala, night), id, on, { old, fresh }) }));
  await syncSala();
}

// ─── Juego rápido ─────────────────────────────────────────────────────────

/**
 * Una mesa fuera de la lista (dueño 2026-12-27). `people` = tú eliges (a quien no tenga fichas se le da una); sin nadie = «¿Quién juega?», entran los
 * primeros que toquen. `me` = el dueño también juega. Se juega con las reglas de ese juego (`rules_set` las cambia para siempre).
 */
export async function quickGame(input: { game?: unknown; size?: unknown; level?: unknown; own?: unknown; free?: unknown; people?: unknown; prizes?: unknown; /** Uno contra todos: quién es el jefe (o quiénes, con dos Kizarus). Sin eso, el dueño si juega o el primero. */ boss?: unknown; /** El dueño juega contra el jefe. */ corro?: unknown }, me: Person | null = null) {
  if (!isGameKey(input.game)) throw new ChestError("Elige el juego.");
  if (!roomsReady()) throw new ChestError("Falta conectar las mesas (JUEGOS_URL).");
  const game: GameKey = input.game;
  const list = (value: unknown) => Array.from(new Set((Array.isArray(value) ? value : []).map((id) => Math.floor(Number(id)) || 0).filter(Boolean)));
  const people = list(input.people).filter((id) => id !== me?.customerId);
  const picks = people.length > 0;
  const seated = people.length + (me ? 1 : 0);
  const size = fitSize(game, picks && seated > 1 ? seated : (input.size ?? Math.max(seated, GAMES[game].table?.min ?? 1)));
  if (seated > size) throw new ChestError(`«${GAMES[game].name.es}» es para ${size === 1 ? "una persona" : `${size} personas`}.`);
  const { manual: _manual, obs: _obs, yo: _yo, corro: _corro, ...own } = readOwn(game, input.own);
  // Se ofrece hasta que el dueño ya tiene su lugar: si no, alguien podría ganárselo.
  const table = await createTable(prisma, { game, size, level: fitLevel(game, input.level), own, mode: "elige", free: input.free === true, liveId: await liveNow() });
  try {
    await arm(table, []);
    for (const id of list(input.prizes).slice(0, 10)) await tablePrize(table.id, id, true);
    if (me) await sitHost(table.id, me, input.corro === true);
    for (const id of people) await joinQuick(table.id, (await personOf(id)).customerId, false, "gift", true);
    if (input.boss && isBossGame(game)) {
      const full = await waiting(table.id);
      const count = await chiefsNow(full);
      // El último en entrar queda primero.
      const seats = list([input.boss].flat()).reverse().reduce((all, id) => seatBoss(game, all, all.find((s) => s.customerId === id)?.color, { count }), readSeats(full.seats));
      await reseat(full, seats);
    }
    if (seated < size && !picks) await prisma.gameTable.update({ where: { id: table.id }, data: { mode: "rapidos" } });
  } catch (error) {
    await cancelQuick(await prisma.gameTable.findUniqueOrThrow({ where: { id: table.id } })).catch(() => null);
    await syncSala();
    throw error;
  }
  await syncSala();
}

/** Se cancela sin jugarse: cada quien recupera su ficha, y las que se dieron al armarlo se van. */
async function cancelQuick(table: GameTable) {
  await cancelTable(table.id);
  await dropGiven(readSeats(table.seats).flatMap((s) => s.playId ?? []));
}

/** El dueño toma un lugar del juego rápido: no gasta ficha ni da Berries, aunque los demás sí. `corre` = contra el jefe, en los de uno contra todos. */
async function sitHost(tableId: number, me: Person, corre = false) {
  const table = await waiting(tableId);
  const game = gameOf(table.game);
  const seats = readSeats(table.seats);
  if (seats.some((s) => s.customerId === me.customerId)) throw new ChestError("Ya estás en esa mesa.");
  const color = freeColor(table, seats);
  const playId = await freePlay(me.customerId, me.name, game);
  try {
    await reseat(table, takeSide(game, [...seats, { ...seatOf({ ...me, playId }, color, true), host: true }], corre, await chiefsNow(table)));
  } catch (error) {
    await dropFree([playId]);
    throw error;
  }
}
/** De qué lado juega el dueño en los de uno contra todos: es el jefe, o va contra él y el jefe es `boss` (sin eso, el primero de los demás). */
function takeSide(game: GameKey, seats: Seat[], corre: boolean, count: number, boss?: number) {
  const who = seats.find((s) => (corre ? !s.host && s.customerId !== null && s.customerId === boss : s.host));
  // Al deshacer con dos, el de antes regresa a donde está el dueño y el otro se queda.
  return corre && !who && isBossGame(game) ? seats.map((s) => (s.host ? sideOf(s, true) : s)) : seatBoss(game, seats, who?.color, { count, instead: corre ? seats.find((s) => s.host)?.color : undefined });
}
const hasMe = (seats: Seat[], me: Person) => seats.some((s) => s.host && s.customerId === me.customerId);
/**
 * El dueño se mete a cualquier mesa que espera o que sigue, se cambia de lado (`corre`, en los de uno contra todos; `boss` = el jefe de antes, al deshacer)
 * o se sale (`me` null). No gasta ficha ni gana Berries, pero su partida cuenta en el ranking como la de cualquiera (dueño 2026-12-30). `size` = para cuántos
 * era antes, al deshacer.
 */
export async function hostIn(ref: unknown, me: Person | null, { corre = false, boss, size }: { corre?: boolean; boss?: number; size?: number } = {}) {
  const table = await quickOf(ref);
  if (!table) return inList(ref, me, corre, boss, size);
  const game = gameOf(table.game);
  if (me && isBossGame(game) && hasMe(readSeats(table.seats), me)) await reseat(table, takeSide(game, readSeats(table.seats), corre, await chiefsNow(table), boss));
  else if (me) {
    // Si está lleno y el juego acepta a más, se le hace lugar.
    if (readSeats(table.seats).length >= table.size) await prisma.gameTable.updateMany({ where: { id: table.id, status: "WAITING", size: table.size }, data: { size: fitSize(game, table.size + 1) } });
    await sitHost(table.id, me, corre);
  } else await reseat(table, readSeats(table.seats).filter((s) => !s.host));
  await syncSala();
}
/**
 * En una mesa de la lista la fila llena los demás lugares; si ya estaba llena, el último pasa a la que sigue. A quien el dueño puso a mano no lo mueve: se
 * hace un lugar más, si el juego lo acepta. En los de uno contra todos se queda para cuando se repita («Yo soy Kizaru», 2026-12-29); en los demás vale para esa vuelta.
 */
async function inList(ref: unknown, me: Person | null, corre: boolean, boss?: number, before?: number) {
  const id = tableRef(ref);
  const table = id === null ? null : await waiting(id);
  const next = table ? null : (await readSala()).mesas.find((m) => m.id === ref);
  const mesa = table ?? next;
  if (!mesa) throw new ChestError("Esa mesa ya no está en la lista.");
  const game = gameOf(mesa.game);
  const { yo, corro: _corro, ...own } = readOwn(game, mesa.own);
  if (me && table && isBossGame(game) && hasMe(readSeats(table.seats), me)) await reseat(table, takeSide(game, readSeats(table.seats), corre, await chiefsNow(table), boss));
  const byHand = table ? pinned(table).length : next!.fixed.length;
  const size = !me ? before : yo || byHand < mesa.size ? undefined : mesa.size + 1;
  if (me && size && !sizesOf(game).includes(size)) throw new ChestError("Esa mesa ya está llena con quien pusiste tú. Quita primero a alguien.");
  await changeMesa(ref, { size, own: me ? { ...own, yo: me.customerId, corro: corre } : own });
}
/** «Yo juego en todas las mesas» (dueño 2026-12-31): se sienta en la que se llena y en las que siguen, y se queda en las que vengan. Apagarlo lo saca de todas. */
export async function hostAlways(me: Person | null) {
  await changeSala((sala) => ({ ...sala, yo: me?.customerId ?? null, mesas: sala.mesas.map((m) => (me ? withMe(m, me.customerId) : withoutMe(m))) }));
  const table = await prisma.gameTable.findFirst({ where: FILA, orderBy: { id: "asc" } });
  if (table) {
    const now = { game: gameOf(table.game), size: table.size, own: ownOf(table), fixed: pinned(table) };
    const next = me ? withMe(now, me.customerId) : withoutMe(now);
    if (next !== now) await changeMesa(`t${table.id}`, { size: next.size, own: next.own });
  }
  await syncSala();
}
const freeColor = (table: GameTable, seats: Seat[]) => {
  const color = Array.from({ length: table.size }, (_, i) => i).find((c) => !seats.some((s) => s.color === c));
  if (color === undefined) throw new ChestError("Ya se llenó.");
  return color;
};

/** Empate en un juego de una persona: una mesa para cada quien, una tras otra. No gasta ficha y solo se comparan entre ellos (`rankPlays`). */
export async function tiebreak(rawGame: unknown, people: unknown) {
  if (!isGameKey(rawGame) || isTableGame(rawGame)) throw new ChestError("El desempate es de los juegos de una persona.");
  for (const id of (Array.isArray(people) ? people : []).slice(0, 10)) {
    const { customerId } = await personOf(id);
    const table = await createTable(prisma, { game: rawGame, size: 1, level: null, mode: "elige", free: true, liveId: await liveNow() });
    await joinQuick(table.id, customerId, false, "tiebreak");
  }
  await syncSala();
}

/** Entra a un juego rápido: gasta su ficha (si no es regalado), también la que tenía apartada en la mesa que se está llenando. */
export async function joinQuick(tableId: number, customerId: number, sync = true, source: "gift" | "tiebreak" = "gift", /** Lo pone el dueño: sin fichas, se le da una. */ byHand = false) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const table = await waiting(tableId);
    if (table.mode === "fila" || table.mode === GUEST_MODE || table.test) throw new ChestError("Esa mesa no es de juego rápido.");
    const seats = readSeats(table.seats);
    if (seats.some((s) => s.customerId === customerId)) return;
    const color = freeColor(table, seats);
    const who = await personOf(customerId);
    let playId: number | undefined;
    if (table.free) playId = await freePlay(customerId, who.name, gameOf(table.game), source);
    else {
      const now = await compute();
      const turn = now.line.find((t) => t.customerId === customerId);
      playId = turn?.free[0];
      if (!playId && turn?.seated && now.current) {
        // Su única ficha está apartada en la mesa que se llena: la suelta, y ahí todos se recorren.
        await reseat(now.current, now.seats.filter((s) => s.customerId !== customerId)).catch(ignore("soltar"));
        playId = turn.seated;
      }
      if (!playId && byHand) playId = (await giveByHand(who))?.id;
    }
    if (!playId) throw new ChestError(`@${who.name} no tiene fichas. Apaga «Gasta ficha» para regalarle el juego.`);
    try {
      await reseat(table, [...seats, seatOf({ ...who, playId }, color, true)]);
      if (sync) await syncSala();
      return;
    } catch (error) {
      await dropFree([playId]);
      if (byHand && !table.free) await takeByHand(customerId);
      if (!(error instanceof ChestError) || attempt === 5) throw error; // varios tocaron a la vez: otra vuelta
    }
  }
}

// ─── Verla ────────────────────────────────────────────────────────────────

let shared: { at: number; value: Promise<Now> } | null = null;
/** La misma para todos los que preguntan a la vez (al cambiar algo, preguntan todos juntos). */
function sharedNow() {
  if (!shared || Date.now() - shared.at > 700) shared = { at: Date.now(), value: compute() };
  return shared.value;
}

/** Las mesas que esperan, en el orden en que salen: los juegos rápidos y luego la de la lista. */
const waitingOf = (now: Now) => now.open.filter((t) => t.status === "WAITING").sort((a, b) => Number(a.mode === "fila") - Number(b.mode === "fila") || a.id - b.id);

export type MySala = {
  open: boolean;
  fichas: number;
  /** Entra aquí ya. `playing` = ya empezó. */
  table: { id: number; game: GameKey; href: string; playing: boolean; /** Es una sala privada: lo invitaron (`guest`) o es la suya (`host`). */ invited: "guest" | "host" | null } | null;
  /** Su mesa pide entrar con Berries y todavía no lo acepta: mientras, no entra (`table` va en null). `why` = por qué no puede. */
  bet: { id: number; game: GameKey; amount: number; balance: number; why: "cuenta" | "saldo" | null } | null;
  /** Juego de una persona: es suyo en cuanto Ohara lo empiece. */
  soon: GameKey | null;
  /** `soon` es una invitación a la sala privada: gratis y sin live. */
  soonInvited: boolean;
  /** La mesa que le toca, si todavía no se está llenando. */
  next: { number: number; game: GameKey } | null;
  /** Cuántos van antes en la fila de juegos; null = no tiene fichas, o están en espera (`rest`). */
  ahead: number | null;
  rest: boolean;
  /** «¿Quién juega?»: un juego rápido con lugar. */
  quick: { id: number; game: GameKey; size: number; left: number; free: boolean } | null;
};

/** `userId` = su cuenta de Ohara: así se sabe si la sala privada es la suya. */
export async function mySala(customerId: number, own = false, userId: number | null = null): Promise<MySala> {
  const now = await sharedNow();
  // Entre lo que espera, primero lo del live: la invitación no se va.
  const mine = [...now.open, ...now.guests]
    .flatMap((t) => readSeats(t.seats).filter((s) => s.customerId === customerId).map((s) => ({ t, s })))
    .sort((a, b) => Number(b.t.status === "PLAYING") - Number(a.t.status === "PLAYING") || Number(a.t.mode === GUEST_MODE) - Number(b.t.mode === GUEST_MODE) || Number(a.t.mode === "fila") - Number(b.t.mode === "fila"))[0];
  const invited = mine?.t.mode !== GUEST_MODE ? null : userId !== null && mine.t.mesaId === hostKey(userId) ? "host" : "guest";
  if (mine && invited) await keepRoom(mine.t);
  const playing = mine?.t.status === "PLAYING";
  const solo = mine ? !isTableGame(gameOf(mine.t.game)) : false;
  const play = mine && solo && playing ? await prisma.chestPlay.findUnique({ where: { id: mine.s.playId! }, select: { code: true, status: true } }) : null;
  const all = places(now);
  const at = all.next.findIndex((ids) => ids.includes(customerId));
  const rest = Boolean(now.line.find((t) => t.customerId === customerId)?.rest);
  const line = now.line.filter((t) => !t.rest);
  const ahead = line.findIndex((t) => t.customerId === customerId);
  const offer = offerOf(now);
  const waits = waitingOf(now).length;
  const entrada = mine && !playing && !mine.s.host ? entradaDe(now.options, mine.t) : 0;
  const asks = mine && entrada && mine.s.bet !== entrada ? { id: mine.t.id, game: gameOf(mine.t.game), amount: entrada, balance: own ? await berriesToBet(customerId) : 0 } : null;
  return {
    open: now.sala.open || now.open.length > 0,
    bet: asks && { ...asks, why: !own ? "cuenta" : asks.balance < asks.amount ? "saldo" : null },
    fichas: now.line.find((t) => t.customerId === customerId)?.fichas ?? 0,
    table: asks ? null : mine && !solo ? { id: mine.t.id, game: gameOf(mine.t.game), href: tableHref(gameOf(mine.t.game), roomToken(mine.t.key, mine.s.k, { own })), playing, invited } : play ? { id: mine!.t.id, game: gameOf(mine!.t.game), href: playHref({ game: gameOf(mine!.t.game), code: play.code }), playing: true, invited } : null,
    soon: mine && solo && !playing ? gameOf(mine.t.game) : null,
    soonInvited: Boolean(solo && !playing && invited),
    next: now.sala.open && at >= 0 ? { number: now.before + waits + at + 1, game: now.sala.mesas[at].game } : null,
    ahead: ahead < 0 ? null : ahead,
    rest,
    quick: offer && !mine ? { id: offer.id, game: gameOf(offer.game), size: offer.size, left: offer.size - readSeats(offer.seats).length, free: offer.free } : null,
  };
}

/** Acepta entrar con sus Berries: solo con su cuenta y por la cantidad que vio. Se cobran hasta que la partida empieza (`beginTable`). */
export async function acceptBet(tableId: unknown, customerId: number, amount: unknown) {
  for (let left = 6; ; left -= 1) {
    const table = await waiting(tableId);
    const seats = readSeats(table.seats);
    const entrada = entradaDe(await optionsNow(), table);
    if (!entrada || entrada !== amount || !seats.some((s) => s.customerId === customerId)) throw new ChestError(CHANGED);
    if ((await berriesToBet(customerId)) < entrada) throw new ChestError("No te alcanzan los Berries.");
    const saved = await prisma.gameTable.updateMany({
      where: { id: table.id, status: "WAITING", seats: { equals: table.seats as Prisma.InputJsonValue } },
      data: { seats: json(seats.map((s) => (s.customerId === customerId ? { ...s, bet: entrada } : s))) },
    });
    if (saved.count) break;
    if (!left) throw new ChestError(CHANGED); // varios aceptan en el mismo momento
    await new Promise((done) => setTimeout(done, 40 + Math.random() * 160));
  }
  await syncSala();
}

const KEEP_MS = 3600_000;
const kept = new Map<number, number>();
/** Un invitado puede llegar horas después, y Cloudflare olvida una sala sin nadie a las 2: antes de mandarlo se vuelve a armar. */
async function keepRoom(table: GameTable) {
  if (table.status !== "WAITING" || Date.now() - table.createdAt.getTime() < KEEP_MS || Date.now() - (kept.get(table.id) ?? 0) < 60_000) return;
  kept.set(table.id, Date.now());
  await tidy(table, await readRoom(table.key)).catch(ignore("sala privada"));
}

const TEST_MS = 2 * 3600_000;
let choresAt = 0;

/** Studio: todo lo de la sala. De paso arregla lo que se haya quedado a medias. */
export async function salaBoard() {
  // La fila avisa cada compra; esto alcanza lo que se haya perdido.
  if (Date.now() - choresAt > 15_000) {
    choresAt = Date.now();
    await Promise.all([issueFichas(), voidCancelledPlays()]).catch(ignore("fichas"));
  }
  const open = await prisma.gameTable.findMany({ where: { status: { in: ["WAITING", "PLAYING"] } } });
  let rooms = new Map(await Promise.all(open.map(async (t) => [t.id, isTableGame(gameOf(t.game)) ? await readRoom(t.key) : null] as const)));
  let changed = false;
  for (const table of open) changed = (await tidy(table, rooms.get(table.id)!).catch(ignore("mesa"))) || changed;
  let now = await compute();
  const stale = now.sala.open && (now.current ? Boolean(ownOf(now.current).yo) !== now.seats.some((s) => s.host) || places(now).current.join() !== lineNow(now.current, now.seats).join() : now.sala.mesas.length > 0);
  if (changed || stale) {
    await syncSala();
    now = await compute();
    rooms = new Map(await Promise.all(now.open.map(async (t) => [t.id, isTableGame(gameOf(t.game)) ? await readRoom(t.key) : null] as const)));
  }
  const since = new Date(Date.now() - TEST_MS);
  const [last, tests] = await Promise.all([
    prisma.gameTable.findFirst({ where: { ...STREAM_TABLES, status: "DONE", liveId: now.liveId, endedAt: { gte: since } }, orderBy: { endedAt: "desc" } }),
    prisma.gameTable.findMany({ where: { test: true, status: { in: ["WAITING", "PLAYING"] } }, orderBy: { id: "desc" }, take: 1 }),
  ]);
  const shown = [...now.open, ...(last ? [last] : []), ...tests];
  const plays = await prisma.chestPlay.findMany({ where: { tableId: { in: shown.map((t) => t.id) } }, select: { tableId: true, customerId: true, status: true, source: true, keys: true, berries: true, code: true } });
  const [prizes, settings] = await Promise.all([
    prisma.gamePrize.findMany({ where: { OR: [{ tableId: { in: shown.map((t) => t.id) } }, { id: { in: now.sala.mesas.flatMap((m) => m.prizes) } }] }, orderBy: { id: "asc" } }),
    prisma.chestGameSettings.findUnique({ where: { id: 1 }, select: { berries: true } }),
  ]);
  const prizeOf = (p: (typeof prizes)[number]): PrizeCard & { id: number } => ({ id: p.id, ...cardOf(p) });
  const logs = last?.game === "domino" || last?.game === "espadas" || last?.game === "jala" ? await prisma.chestPlay.findMany({ where: { tableId: last.id }, select: { customerId: true, log: true } }) : [];
  /** La que acaba de terminar: a quién conviene revisarle cómo tocó. */
  const odd = new Map(logs.flatMap((p) => (isTapLog(p.log) ? [[p.customerId, readTaps(p.log).verdict] as const] : isReactionLog(p.log) ? [[p.customerId, readReactions(p.log).verdict] as const] : isPullLog(p.log) ? [[p.customerId, readPulls(p.log).verdict] as const] : [])));
  const air = open.some((t) => t.status === "PLAYING" && GAMES[gameOf(t.game)].table?.camera) ? await chestsOnAir() : null;
  const see = (table: GameTable, number: number) => {
    const room = rooms.get(table.id);
    const live = room && room !== "down" ? room : null;
    const game = gameOf(table.game);
    const entrada = entradaDe(now.options, table);
    const berries = !entrada && Array.isArray(table.berries) ? (table.berries as number[]) : [];
    const [teams, bosses] = [teamsOf(game, readSeats(table.seats)), bossesOf(game, readSeats(table.seats), chiefsIn(now.options, table))];
    return {
      id: table.id,
      ref: `t${table.id}`,
      /** La mesa de la lista de la que salió. */
      mesaId: table.mesaId,
      number,
      game,
      size: table.size,
      level: table.level as GameLevel | null,
      own: readOwn(game, table.own),
      mode: table.mode as "fila" | "elige" | "rapidos",
      free: table.free,
      test: table.test,
      status: table.status as "WAITING" | "PLAYING" | "DONE",
      endedAt: table.endedAt?.toISOString() ?? null,
      error: live?.error ?? (room === "down" ? "Las mesas no contestan." : null),
      watch: isTableGame(game) ? tableHref(game, roomToken(table.key)) : null,
      paused: Boolean(live?.pausedAt),
      /** A quién sigue la cámara en OBS (juegos en 3D, mientras se ve en el stream). */
      cam: camOf(table, air),
      round: live?.view?.level ?? 0,
      tiebreak: live?.view?.heat ?? 0,
      seats: readSeats(table.seats)
        .map((s, i) => {
          const play = plays.find((p) => p.tableId === table.id && p.customerId === s.customerId);
          const inRoom = live?.seats[i];
          return {
            customerId: s.customerId,
            name: s.name,
            avatarUrl: s.avatarUrl,
            color: s.color,
            /** De qué equipo es, en los de parejas. */
            team: teams[i],
            /** Es el jefe, en los de uno contra todos (null = no es de esos). */
            boss: bosses[i],
            fixed: s.fixed ?? false,
            /** Es el dueño: entra al tocar «Empezar». */
            host: s.host ?? false,
            /** Está adentro de la sala. */
            inside: s.customerId !== null && Boolean(now.presence?.here.has(s.customerId)),
            /** Ya tiene el juego abierto y listo. */
            ready: isTableGame(game) ? (inRoom?.here ?? false) : s.customerId !== null && Boolean(now.presence?.here.has(s.customerId)),
            /** Póker con apuesta: ya aceptó entrar con sus Berries (null = no hay que aceptar nada). */
            bet: table.status !== "WAITING" || !entrada || s.host ? null : s.bet === entrada,
            /** Se salió un momento: su lugar lo espera. */
            away: isTableGame(game) ? !inRoom?.here && Boolean(inRoom?.taken) : s.customerId !== null && Boolean(now.presence?.away.has(s.customerId)),
            place: s.place,
            /** Ganó y conserva su ficha (lib/chests/fichas.ts). */
            kept: table.status === "DONE" && !table.test && !s.host && s.place === 1 && isTableGame(game) && Boolean(play && FICHA_SOURCES.includes(play.source)) && readSeats(table.seats).filter((x) => x.place).length > 1,
            taps: (table.id === last?.id && s.customerId !== null && odd.get(s.customerId)) || null,
            score: play?.status === "PLAYING" ? play.keys : s.score,
            berries: play?.berries ?? (s.place && !table.test && !table.free && !s.host ? (berries[s.place - 1] ?? 0) : 0),
            // En la de prueba y el lugar del dueño: en las de verdad cada quien entra con su nombre.
            href: table.test ? tableHref(game, roomToken(table.key, s.k, { test: true })) : !s.host ? null : isTableGame(game) ? tableHref(game, roomToken(table.key, s.k, { own: true })) : play ? playHref({ game, code: play.code }) : null,
          };
        })
        .sort((a, b) => (a.place ?? 9) - (b.place ?? 9) || (a.team ?? 0) - (b.team ?? 0) || a.color - b.color),
      prizes: prizes.filter((p) => p.tableId === table.id).map(prizeOf),
    };
  };
  const all = places(now);
  const people = new Map(now.line.map((t) => [t.customerId, t]));
  /** El dueño, en las mesas donde él va a jugar. */
  const hosts = new Map(await Promise.all(Array.from(new Set(now.sala.mesas.flatMap((m) => m.own.yo ?? []))).map(async (id) => [id, await guestOf(id).catch(() => null)] as const)));
  const waits = waitingOf(now);
  const playing = now.open.filter((t) => t.status === "PLAYING");
  return {
    ready: roomsReady(),
    /** false = no se sabe quién está adentro (la sala de Cloudflare no contestó). */
    presence: now.presence !== null,
    open: now.sala.open,
    /** El dueño juega en todas las mesas. */
    me: now.sala.yo !== null,
    live: now.liveId,
    playing: playing.map((t, i) => see(t, now.before - playing.length + i + 1)),
    waiting: waits.map((t, i) => see(t, now.before + i + 1)),
    next: now.sala.mesas.map(({ id: mesaId, game, size, level, own, prizes: held, fixed }, i) => ({
      ref: mesaId,
      mesaId,
      number: now.before + waits.length + i + 1,
      game,
      size,
      level,
      own,
      prizes: prizes.filter((p) => held.includes(p.id)).map(prizeOf),
      /** Es la que se está llenando ahorita, otra vuelta. */
      repeat: mesaId === now.current?.mesaId || playing.some((t) => t.mesaId === mesaId),
      // El jefe va primero: el dueño si él lo es, o el primero de la fila.
      people: [
        ...all.next[i].flatMap((id): Omit<NextPerson, "boss">[] => {
          const who = id === null ? null : people.get(id);
          return who ? [{ customerId: who.customerId, name: who.name, avatarUrl: who.avatarUrl, fixed: fixed.includes(id!), inside: Boolean(now.presence?.here.has(id!)), host: false }] : [];
        }),
        ...[own.yo ? hosts.get(own.yo) : null].flatMap((me): Omit<NextPerson, "boss">[] => (me ? [{ ...me, fixed: false, inside: true, host: true }] : [])),
      ]
        .sort((a, b) => (own.corro ? 0 : Number(b.host) - Number(a.host)))
        .map((p, n): NextPerson => ({ ...p, boss: isBossGame(game) ? n < bossesIn(game, optionsOfMesa(game, now.options, level, own), size) && !(own.corro && p.host) : null })),
    })),
    /** Las reglas de siempre (Juegos → Reglas): lo que cada mesa usa si no tiene lo suyo. */
    rules: { options: now.options, berries: readBerries(settings?.berries) },
    last: last ? see(last, now.before - playing.length) : null,
    test: tests[0] ? see(tests[0], 0) : null,
    line: now.line.map(({ at: _at, free: _free, seated: _seated, busy: _busy, ...turn }): Turn => turn),
    /** Cuántos teléfonos hay adentro, también los de quien no tiene fichas. */
    inside: now.presence ? now.presence.here.size + now.presence.away.size : 0,
    notice: await showNotice(),
    /** La sala (quién está y quién falta) puesta en el stream. */
    shown: await syncRoom(now),
    /** Cuántas mesas de este live ya terminaron, y cuál está puesta en el stream. */
    results: { count: now.before - playing.length, show: (await resultsOnAir())?.show ?? null },
  };
}
/** Alguien en una mesa de las que siguen. `host` = es el dueño. */
type NextPerson = Person & { fixed: boolean; inside: boolean; host: boolean; boss: boolean | null };
export type SalaBoard = Awaited<ReturnType<typeof salaBoard>>;
export type MesaView = SalaBoard["waiting"][number];
export type NextMesa = SalaBoard["next"][number];
