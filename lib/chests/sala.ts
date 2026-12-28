import { createHash } from "crypto";
import type { GameTable, Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { ChestError } from "@/lib/chests/errors";
import { goodFicha, issueFichas, voidCancelledPlays } from "@/lib/chests/fichas";
import { showNotice, syncOffer } from "@/lib/chests/notice";
import { syncObs } from "@/lib/chests/obs";
import { liveNow } from "@/lib/chests/onair";
import { changeSala, fitLevel, fitSize, fixInMesa, outOfMesa, readSala, unfix, type PlanMesa } from "@/lib/chests/plan";
import { cardOf } from "@/lib/chests/prizes";
import { repartir } from "@/lib/chests/reparto";
import { pingLobby, readPresence, readRoom, roomToken, roomsReady, type Presence } from "@/lib/chests/room";
import { FICHA_SOURCES, GAMES, gameOf, isGameKey, isTableGame, playHref, readBerries, tableHref, type GameKey, type GameLevel, type PrizeCard } from "@/lib/chests/rules";
import { isReactionLog, readReactions } from "@/lib/chests/reactions";
import { isTapLog, readTaps } from "@/lib/chests/taps";
import { arm, cancelTable, dropFree, finishSolo, freePlay, json, newKey, readSeats, reseat, seatOf, tidy, waiting, whoIs, type Seat } from "@/lib/chests/tables";
import { liveCustomerId } from "@/lib/customers";
import { autoQueueKey, getQueueRankMatcher, queueLevel } from "@/lib/live-stream/orderQueue";
import { getVipMatcher } from "@/lib/live-stream/vips";

/**
 * La sala de juegos (dueño 2026-12-27): la gente entra UNA vez y se queda oyendo el live; las mesas se van llenando solas.
 *
 *   · Fila de juegos = quien tiene fichas, en el orden de la fila de compras (Rey → Yonko → VIP → quien compró primero, o como la acomodó el
 *     dueño), aunque su orden ya se haya despachado. Quien ya jugó en este live va detrás de los que no.
 *   · A las mesas solo entra quien ya está adentro. Quien no ha llegado no detiene a nadie y conserva su lugar en la fila: si llega antes de
 *     «Empezar» recupera su asiento y el último pasa a la mesa que sigue.
 *   · La mesa que se está llenando es una `GameTable` WAITING (sale de la lista del dueño, lib/chests/plan.ts); las que siguen solo se calculan.
 *   · Se juega UNA a la vez, para el stream. Juego rápido: una mesa fuera de la lista que entra antes que todas y no mueve a las demás.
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
  /** Compró en este live. */
  today: boolean;
};
export type Person = Pick<Turn, "customerId" | "name" | "avatarUrl">;

type Line = Turn & { at: number; free: number[]; /** Apartada en la mesa que se llena sola. */ seated: number | null; busy: number };

/** La fila de juegos. `current` = la mesa que se llena sola: lo apartado ahí cuenta como suyo. */
async function salaLine(liveId: string | null, current: GameTable | null, presence: Presence | null): Promise<Line[]> {
  const mine: Prisma.ChestPlayWhereInput = { ...goodFicha(), OR: [{ tableId: null }, ...(current ? [{ tableId: current.id }] : [])] };
  const plays = await prisma.chestPlay.findMany({ where: mine, orderBy: { id: "asc" }, select: { id: true, customerId: true, orderId: true, tableId: true, createdAt: true } });
  if (!plays.length) return [];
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
      const own = plays.filter((p) => p.customerId === c.id);
      const bought = own.flatMap((p) => orderOf.get(p.orderId ?? 0) ?? []);
      const buyers = bought.length ? bought : c.identities.filter((i) => i.key.startsWith("ps:")).map((i) => ({ userId: i.key.startsWith("ps:name:") ? null : i.key.slice(3), username: i.label }));
      const ranks = buyers.map(rankOf);
      const rank = { vip: buyers.some(isVip), rank: ranks.includes("king") ? ("king" as const) : ranks.includes("yonko") ? ("yonko" as const) : null };
      // Donde el dueño lo acomodó hoy en la fila de compras manda; si no, su primera compra.
      const manual = bought.flatMap((o) => (o.liveId === liveId && o.queueKey !== null ? [o.queueKey] : []));
      const at = manual.length ? Math.min(...manual) : Math.min(...own.map((p) => autoQueueKey({ ...rank, createdAt: orderOf.get(p.orderId ?? 0)?.createdAt ?? p.createdAt })));
      const spent = used.filter((p) => p.customerId === c.id);
      return {
        customerId: c.id,
        name: whoIs(c).name,
        avatarUrl: c.avatarUrl,
        fichas: own.length,
        level: queueLevel(rank),
        played: spent.filter((p) => p.status !== "READY").length,
        here: presence?.here.has(c.id) ? "here" : presence?.away.has(c.id) ? "away" : null,
        today: bought.some((o) => o.liveId === liveId) || own.some((p) => !p.orderId),
        at,
        free: own.filter((p) => p.tableId === null).map((p) => p.id),
        seated: own.find((p) => p.tableId !== null)?.id ?? null,
        busy: spent.length,
      };
    })
    .sort((a, b) => a.busy - b.busy || a.at - b.at || a.customerId - b.customerId);
}

const FILA = { status: "WAITING", test: false, mode: "fila" };

async function compute() {
  const [sala, liveId, open, presence] = await Promise.all([
    readSala(),
    liveNow(),
    prisma.gameTable.findMany({ where: { test: false, status: { in: ["WAITING", "PLAYING"] } }, orderBy: { id: "asc" } }),
    readPresence(),
  ]);
  const current = open.find((t) => t.status === "WAITING" && t.mode === "fila") ?? null;
  const [line, before] = await Promise.all([salaLine(liveId, current, presence), prisma.gameTable.count({ where: { liveId, test: false, status: { in: ["PLAYING", "DONE"] }, startedAt: { not: null } } })]);
  // Una vez por ficha: la segunda vuelta de alguien va detrás de la primera de todos.
  const turns = line
    .filter((t) => t.here)
    .flatMap((t) => Array.from({ length: t.fichas }, (_, n) => ({ id: t.customerId, round: t.busy + n, at: t.at })))
    .sort((a, b) => a.round - b.round || a.at - b.at || a.id - b.id)
    .map((t) => t.id);
  const seats = current ? readSeats(current.seats) : [];
  return { sala, liveId, open, current, seats, presence, line, turns, before };
}
type Now = Awaited<ReturnType<typeof compute>>;

const nowOf = (table: GameTable, seats: Seat[]) => Array.from({ length: table.size }, (_, color) => seats.find((s) => s.color === color)?.customerId ?? null);
/** Quién va en cada mesa: primero la que se está llenando y luego las de la lista. */
function places(now: Now, change: { fixed?: number[]; out?: number[] } = {}) {
  const { current, seats, sala, turns, line } = now;
  const fixed = change.fixed ?? seats.filter((s) => s.fixed).map((s) => s.customerId!);
  const away = seats.filter((s) => line.some((t) => t.customerId === s.customerId)).map((s) => s.customerId!);
  const all = repartir([...(current ? [{ size: current.size, now: nowOf(current, seats), fixed, out: change.out ?? current.skipped }] : []), ...sala.mesas.map((m) => ({ size: m.size, fixed: m.fixed, out: m.out }))], turns, away);
  return { current: current ? all[0] : [], next: current ? all.slice(1) : all };
}

/** Deja la mesa que se llena sola como toca. true = cambió. */
async function fill(now: Now, change: { fixed?: number[]; out?: number[] } = {}) {
  const { current, seats, line } = now;
  if (!current) return false;
  const fixed = change.fixed ?? seats.filter((s) => s.fixed).map((s) => s.customerId!);
  const want = places(now, change).current;
  const made: number[] = [];
  const next: Seat[] = [];
  try {
    for (const [color, id] of Array.from(want.entries())) {
      if (id === null) continue;
      const turn = line.find((t) => t.customerId === id);
      const old = seats.find((s) => s.customerId === id);
      // Conserva su asiento si su ficha sigue sirviendo (o si jugaba sin ficha).
      if (old && (turn?.seated === old.playId || (fixed.includes(id) && !turn))) {
        next.push({ ...old, color, fixed: fixed.includes(id) || undefined });
        continue;
      }
      const who = turn ?? (await personOf(id));
      let playId = turn?.free[0];
      if (!playId) made.push((playId = await freePlay(id, who.name, gameOf(current.game))));
      next.push(seatOf({ ...who, playId }, color, fixed.includes(id)));
    }
    const skipped = change.out ?? current.skipped;
    if (JSON.stringify(next) === JSON.stringify(seats) && skipped.join() === current.skipped.join()) return false;
    await reseat(current, next, skipped);
    return true;
  } catch (error) {
    await dropFree(made);
    throw error;
  }
}

async function personOf(rawId: unknown): Promise<Person> {
  const id = await liveCustomerId(Math.floor(Number(rawId)) || 0);
  const person = id ? await prisma.customer.findUnique({ where: { id }, select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true } } } }) : null;
  if (!person) throw new ChestError("Esa persona ya no está en Clientes.");
  return { customerId: person.id, name: whoIs(person).name, avatarUrl: person.avatarUrl };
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
    return { ...sala, mesas: [...rest, { ...mesa, fixed: [], out: [] }] };
  });
  if (taken.table) await arm(taken.table, []).catch((error) => console.error("[juegos] armar la sala", error)); // tidy insiste
  return taken.table ? taken.fixed : [];
}

async function createTable(tx: Prisma.TransactionClient, mesa: Pick<PlanMesa, "game" | "size" | "level"> & { mode: string; liveId: string | null; mesaId?: string; skipped?: number[]; free?: boolean }) {
  const settings = await tx.chestGameSettings.findUnique({ where: { id: 1 }, select: { berries: true } });
  const { game, size, level, mode, liveId, mesaId, skipped = [], free = false } = mesa;
  return tx.gameTable.create({ data: { key: newKey(), game, size, level, mode, liveId, mesaId, skipped, free, seats: [], berries: json(isTableGame(game) && !free ? readBerries(settings?.berries)[game] : []) } });
}

const ignore = (what: string) => (error: unknown) => {
  // Otra petición la acomodó en este mismo momento: ya quedó.
  if (!(error instanceof ChestError)) console.error(`[juegos] ${what}`, error);
  return false;
};

/** Pone la sala al día: la mesa que toca, su gente, los teléfonos y OBS. Nunca lanza: los juegos no pueden tumbar el live. */
export async function syncSala() {
  try {
    const fixed = await takeNext();
    await fill(await compute(), fixed.length ? { fixed } : {}).catch(ignore("acomodar"));
    await tell();
  } catch (error) {
    ignore("sala")(error);
  }
}
async function tell() {
  const now = await compute();
  shared = { at: Date.now(), value: Promise.resolve(now) };
  const all = places(now);
  const what = [now.sala.open, now.before, now.open.map((t) => [t.id, t.status, t.seats]), now.sala.mesas.map((m, i) => [m.game, all.next[i]]), now.line.map((t) => [t.customerId, t.fichas])];
  const offer = offerOf(now);
  await Promise.all([
    pingLobby(createHash("sha1").update(JSON.stringify(what)).digest("base64url")),
    syncObs().catch(ignore("OBS")),
    syncOffer(offer && { game: gameOf(offer.game), left: offer.size - readSeats(offer.seats).length, size: offer.size }).catch(ignore("aviso")),
  ]);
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

/** Se acabaron los juegos (o el live): se van las mesas que esperan y nadie pierde su ficha. La que se está jugando termina. */
export async function closeSala() {
  await changeSala((sala) => ({ ...sala, open: false }));
  for (const table of await prisma.gameTable.findMany({ where: { status: "WAITING", test: false } })) await dropWaiting(table);
  await syncSala();
}

/** Quita una mesa que espera; la de la lista regresa a su lugar, al principio. */
async function dropWaiting(table: GameTable) {
  const fixed = readSeats(table.seats).flatMap((s) => (s.fixed ? [s.customerId!] : []));
  await cancelTable(table.id);
  if (table.mode !== "fila" || !table.mesaId) return;
  await changeSala((sala) => {
    const mesa = sala.mesas.find((m) => m.id === table.mesaId);
    return mesa ? { ...sala, mesas: [{ ...mesa, fixed, out: table.skipped }, ...sala.mesas.filter((m) => m !== mesa)] } : sala;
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
  await cancelTable(id);
  await syncSala();
}

const tableRef = (ref: unknown) => (typeof ref === "string" && /^t\d+$/.test(ref) ? Number(ref.slice(1)) : null);

/** Pone a alguien, tenga ficha o no, en una mesa que espera (`t12`) o en una de las que siguen. */
export async function putIn(ref: unknown, rawId: unknown) {
  const { customerId: id } = await personOf(rawId);
  const tableId = tableRef(ref);
  if (tableId === null) {
    await fixInMesa(ref, id);
    const now = await compute();
    // Estaba en la que se llena: deja su lugar.
    if (now.seats.some((s) => s.customerId === id)) await fill(now, { fixed: now.seats.filter((s) => s.fixed && s.customerId !== id).map((s) => s.customerId!) });
    return syncSala();
  }
  const table = await waiting(tableId);
  if (table.mode !== "fila") {
    await joinQuick(table.id, id);
    return;
  }
  await unfix(id);
  const now = await compute();
  if (now.current?.id !== table.id) throw new ChestError("Esa mesa cambió justo ahora. Intenta otra vez.");
  const fixed = Array.from(new Set([...now.seats.filter((s) => s.fixed).map((s) => s.customerId!), id]));
  if (fixed.length > table.size) throw new ChestError("Esa mesa ya está llena de personas que pusiste tú.");
  await fill(now, { fixed, out: table.skipped.filter((x) => x !== id) });
  await syncSala();
}

/** Lo quita de ESA mesa: entra el que sigue y él pasa a la próxima. `back` = «Deshacer». */
export async function takeOut(ref: unknown, rawId: unknown, back = false) {
  const id = Math.floor(Number(rawId)) || 0;
  const tableId = tableRef(ref);
  if (tableId === null) await outOfMesa(ref, id, back);
  else {
    const table = await waiting(tableId);
    if (table.mode !== "fila") await reseat(table, readSeats(table.seats).filter((s) => s.customerId !== id));
    else {
      const now = await compute();
      if (now.current?.id !== table.id) throw new ChestError("Esa mesa cambió justo ahora. Intenta otra vez.");
      await fill(now, { fixed: now.seats.filter((s) => s.fixed && s.customerId !== id).map((s) => s.customerId!), out: back ? table.skipped.filter((x) => x !== id) : Array.from(new Set([...table.skipped, id])) });
    }
  }
  await syncSala();
}

// ─── Juego rápido ─────────────────────────────────────────────────────────

/** Una mesa fuera de la lista (dueño 2026-12-27). `people` = tú eliges; sin nadie = «¿Quién juega?», entran los más rápidos. */
export async function quickGame(input: { game?: unknown; size?: unknown; level?: unknown; free?: unknown; people?: unknown }) {
  if (!isGameKey(input.game)) throw new ChestError("Elige el juego.");
  if (!roomsReady()) throw new ChestError("Falta conectar las mesas (JUEGOS_URL).");
  const game: GameKey = input.game;
  const people = Array.from(new Set((Array.isArray(input.people) ? input.people : []).map((id) => Math.floor(Number(id)) || 0).filter(Boolean)));
  const size = fitSize(game, people.length > 1 ? people.length : (input.size ?? Math.max(people.length, GAMES[game].table?.min ?? 1)));
  if (people.length > size) throw new ChestError(`«${GAMES[game].name.es}» es para ${size === 1 ? "una persona" : `${size} personas`}.`);
  const table = await createTable(prisma, { game, size, level: fitLevel(game, input.level), mode: people.length ? "elige" : "rapidos", free: input.free === true, liveId: await liveNow() });
  await arm(table, []);
  try {
    for (const id of people) await joinQuick(table.id, (await personOf(id)).customerId, false);
  } catch (error) {
    await cancelTable(table.id).catch(() => null);
    await syncSala();
    throw error;
  }
  await syncSala();
}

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
export async function joinQuick(tableId: number, customerId: number, sync = true, source: "gift" | "tiebreak" = "gift") {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const table = await waiting(tableId);
    if (table.mode === "fila" || table.test) throw new ChestError("Esa mesa no es de juego rápido.");
    const seats = readSeats(table.seats);
    if (seats.some((s) => s.customerId === customerId)) return;
    const color = Array.from({ length: table.size }, (_, i) => i).find((c) => !seats.some((s) => s.color === c));
    if (color === undefined) throw new ChestError("Ya se llenó.");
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
    }
    if (!playId) throw new ChestError(`@${who.name} no tiene fichas. Apaga «Gasta ficha» para regalarle el juego.`);
    try {
      await reseat(table, [...seats, seatOf({ ...who, playId }, color, true)]);
      if (sync) await syncSala();
      return;
    } catch (error) {
      await dropFree([playId]);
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
  table: { id: number; game: GameKey; href: string; playing: boolean } | null;
  /** Juego de una persona: es suyo en cuanto Ohara lo empiece. */
  soon: GameKey | null;
  /** La mesa que le toca, si todavía no se está llenando. */
  next: { number: number; game: GameKey } | null;
  /** Cuántos van antes en la fila de juegos; null = no tiene fichas. */
  ahead: number | null;
  /** «¿Quién juega?»: un juego rápido con lugar. */
  quick: { id: number; game: GameKey; size: number; left: number; free: boolean } | null;
};

export async function mySala(customerId: number, own = false): Promise<MySala> {
  const now = await sharedNow();
  const mine = now.open
    .flatMap((t) => readSeats(t.seats).filter((s) => s.customerId === customerId).map((s) => ({ t, s })))
    .sort((a, b) => Number(b.t.status === "PLAYING") - Number(a.t.status === "PLAYING") || Number(a.t.mode === "fila") - Number(b.t.mode === "fila"))[0];
  const playing = mine?.t.status === "PLAYING";
  const solo = mine ? !isTableGame(gameOf(mine.t.game)) : false;
  const play = mine && solo && playing ? await prisma.chestPlay.findUnique({ where: { id: mine.s.playId! }, select: { code: true, status: true } }) : null;
  const all = places(now);
  const at = all.next.findIndex((ids) => ids.includes(customerId));
  const line = now.line.filter((t) => t.fichas);
  const ahead = line.findIndex((t) => t.customerId === customerId);
  const offer = offerOf(now);
  const waits = waitingOf(now).length;
  return {
    open: now.sala.open || now.open.length > 0,
    fichas: line[ahead]?.fichas ?? 0,
    table: mine && !solo ? { id: mine.t.id, game: gameOf(mine.t.game), href: tableHref(gameOf(mine.t.game), roomToken(mine.t.key, mine.s.k, { own })), playing } : play ? { id: mine!.t.id, game: gameOf(mine!.t.game), href: playHref({ game: gameOf(mine!.t.game), code: play.code }), playing: true } : null,
    soon: mine && solo && !playing ? gameOf(mine.t.game) : null,
    next: now.sala.open && at >= 0 ? { number: now.before + waits + at + 1, game: now.sala.mesas[at].game } : null,
    ahead: ahead < 0 ? null : ahead,
    quick: offer && !mine ? { id: offer.id, game: gameOf(offer.game), size: offer.size, left: offer.size - readSeats(offer.seats).length, free: offer.free } : null,
  };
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
  const stale = now.sala.open && (now.current ? places(now).current.join() !== nowOf(now.current, now.seats).join() : now.sala.mesas.length > 0);
  if (changed || stale) {
    await syncSala();
    now = await compute();
    rooms = new Map(await Promise.all(now.open.map(async (t) => [t.id, isTableGame(gameOf(t.game)) ? await readRoom(t.key) : null] as const)));
  }
  const since = new Date(Date.now() - TEST_MS);
  const [last, tests] = await Promise.all([
    prisma.gameTable.findFirst({ where: { test: false, status: "DONE", liveId: now.liveId, endedAt: { gte: since } }, orderBy: { endedAt: "desc" } }),
    prisma.gameTable.findMany({ where: { test: true, status: { in: ["WAITING", "PLAYING"] } }, orderBy: { id: "desc" }, take: 1 }),
  ]);
  const shown = [...now.open, ...(last ? [last] : []), ...tests];
  const plays = await prisma.chestPlay.findMany({ where: { tableId: { in: shown.map((t) => t.id) } }, select: { tableId: true, customerId: true, status: true, keys: true, berries: true } });
  const prizes = await prisma.gamePrize.findMany({ where: { tableId: { in: shown.map((t) => t.id) } }, orderBy: { id: "asc" } });
  const logs = last?.game === "domino" || last?.game === "espadas" ? await prisma.chestPlay.findMany({ where: { tableId: last.id }, select: { customerId: true, log: true } }) : [];
  /** La que acaba de terminar: a quién conviene revisarle cómo tocó. */
  const odd = new Map(logs.flatMap((p) => (isTapLog(p.log) ? [[p.customerId, readTaps(p.log).verdict] as const] : isReactionLog(p.log) ? [[p.customerId, readReactions(p.log).verdict] as const] : [])));
  const see = (table: GameTable, number: number) => {
    const room = rooms.get(table.id);
    const live = room && room !== "down" ? room : null;
    const game = gameOf(table.game);
    const berries = Array.isArray(table.berries) ? (table.berries as number[]) : [];
    return {
      id: table.id,
      ref: `t${table.id}`,
      number,
      game,
      size: table.size,
      level: table.level as GameLevel | null,
      mode: table.mode as "fila" | "elige" | "rapidos",
      free: table.free,
      test: table.test,
      status: table.status as "WAITING" | "PLAYING" | "DONE",
      endedAt: table.endedAt?.toISOString() ?? null,
      error: live?.error ?? (room === "down" ? "Las mesas no contestan." : null),
      watch: isTableGame(game) ? tableHref(game, roomToken(table.key)) : null,
      paused: Boolean(live?.pausedAt),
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
            fixed: s.fixed ?? false,
            /** Ya tiene el juego abierto y listo. */
            ready: isTableGame(game) ? (inRoom?.here ?? false) : s.customerId !== null && Boolean(now.presence?.here.has(s.customerId)),
            /** Se salió un momento: su lugar lo espera. */
            away: isTableGame(game) ? !inRoom?.here && Boolean(inRoom?.taken) : s.customerId !== null && Boolean(now.presence?.away.has(s.customerId)),
            place: s.place,
            taps: (table.id === last?.id && s.customerId !== null && odd.get(s.customerId)) || null,
            score: play?.status === "PLAYING" ? play.keys : s.score,
            berries: play?.berries ?? (s.place && !table.test && !table.free ? (berries[s.place - 1] ?? 0) : 0),
            // Solo en la de prueba: en las de verdad cada quien entra con su nombre.
            href: table.test ? tableHref(game, roomToken(table.key, s.k, { test: true })) : null,
          };
        })
        .sort((a, b) => (a.place ?? 9) - (b.place ?? 9) || a.color - b.color),
      prizes: prizes.filter((p) => p.tableId === table.id).map((p): PrizeCard & { id: number } => ({ id: p.id, ...cardOf(p) })),
    };
  };
  const all = places(now);
  const people = new Map(now.line.map((t) => [t.customerId, t]));
  // Puesto a mano sin tener fichas: no está en la fila.
  const loose = Array.from(new Set(all.next.flat().filter((id): id is number => id !== null && !people.has(id))));
  const strangers = new Map((await Promise.all(loose.map((id) => personOf(id).catch(() => null)))).flatMap((p) => (p ? [[p.customerId, p] as const] : [])));
  const waits = waitingOf(now);
  const playing = now.open.filter((t) => t.status === "PLAYING");
  return {
    ready: roomsReady(),
    /** false = no se sabe quién está adentro (la sala de Cloudflare no contestó). */
    presence: now.presence !== null,
    open: now.sala.open,
    live: now.liveId,
    playing: playing.map((t, i) => see(t, now.before - playing.length + i + 1)),
    waiting: waits.map((t, i) => see(t, now.before + i + 1)),
    next: now.sala.mesas.map((m, i) => ({
      ...m,
      number: now.before + waits.length + i + 1,
      people: all.next[i].flatMap((id): (Person & { fixed: boolean })[] => {
        const who = id === null ? null : (people.get(id) ?? strangers.get(id));
        return who ? [{ customerId: who.customerId, name: who.name, avatarUrl: who.avatarUrl, fixed: m.fixed.includes(id!) }] : [];
      }),
    })),
    last: last ? see(last, now.before) : null,
    test: tests[0] ? see(tests[0], 0) : null,
    line: now.line.map(({ at: _at, free: _free, seated: _seated, busy: _busy, ...turn }): Turn => turn),
    /** Cuántos teléfonos hay adentro, también los de quien no tiene fichas. */
    inside: now.presence ? now.presence.here.size + now.presence.away.size : 0,
    notice: await showNotice(),
  };
}
export type SalaBoard = Awaited<ReturnType<typeof salaBoard>>;
export type MesaView = SalaBoard["waiting"][number];
export type NextMesa = SalaBoard["next"][number];
