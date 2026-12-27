import { randomInt, randomUUID } from "crypto";
import type { ChestPlay, Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { CLASICO, LIBRE, SALIDA, SALTO, replay } from "@/public/juegos/tren/tren-reglas.js";
import { ChestError } from "@/lib/chests/errors";
import { chestsStarted } from "@/lib/chests/obs";
import { gamesOnline, liveNow } from "@/lib/chests/onair";
import { payPlays } from "@/lib/chests/pay";
import { cardOf, holdPrize, releasePrize, winPrize } from "@/lib/chests/prizes";
import { givesBerries, isPlayingNow, levelOf, normalizeCode, playsAnytime, readBerries, readOptions, type PrizeCard } from "@/lib/chests/rules";

/**
 * «El expreso del tesoro» (dueño 2026-12-25): el tren por tres vías que junta berries, con una ruta difícil hacia una carta
 * FÍSICA. El teléfono solo manda QUÉ movió y CUÁNDO: aquí se repite la partida completa con las mismas reglas
 * (public/juegos/tren/tren-reglas.js) y eso dice cuántos berries lleva y si de verdad se ganó la carta.
 *
 *   start  → semilla al azar + aparta una carta (sin cartas = `level` 0: la vía dorada nunca sale)
 *   drive  → cada segundo, los movimientos nuevos. No se puede ir más rápido que el reloj (`seat`).
 *   resume → recargó o abrió en otro lado: sigue donde iba, pero pierde un farol (si no, salirse sería pausar la ruta)
 *   15 min sin volver → se cierra con lo que llevaba y la carta queda libre
 */

type Move = [tick: number, dir: number];
type Seat = { id: string; at: number; tick: number };
/** `v`: versión de las reglas (4 = Clásico, 5 = Libre; sin `v` = 1, las partidas de antes del 2026-12-26). */
/** `dif`: dificultad que eligió el dueño (v4 en adelante, 1–4). */
type Setup = { seed: number; level: number; chances: number; v?: number; dif?: number; prize: PrizeCard | null; seat: Seat };

const FPS = 60;
/** Tolerancia de reloj: lo que tarda en llegar la respuesta de «Jugar» más un tirón del teléfono. */
const SLACK = 4 * FPS;
const AWAY_MS = 15 * 60_000;
const MAX_MOVES = 20_000;

const readMoves = (value: unknown) => (Array.isArray(value) ? (value as Move[]) : []);
const readSetup = (value: unknown) => value as Setup;
const json = (value: unknown) => value as Prisma.InputJsonValue;

/** Al saldo en cuanto termina. Si falla, `payPlays` lo vuelve a intentar al abrir /juegos o Studio: la partida ya quedó guardada. */
const pay = (playId: number) => payPlays([playId]).catch((error) => console.error("[juegos] berries", error));

/** Quien se fue a media partida y no volvió: se queda con lo que juntó y suelta la carta. */
export async function closeAbandoned() {
  const gone = await prisma.chestPlay.findMany({
    where: { game: "tren", status: "PLAYING", seenAt: { lt: new Date(Date.now() - AWAY_MS) } },
    select: { id: true, seenAt: true },
  });
  for (const play of gone) {
    await prisma.$transaction(async (tx) => {
      const closed = await tx.chestPlay.updateMany({ where: { id: play.id, status: "PLAYING", seenAt: play.seenAt }, data: { status: "DONE", endedAt: play.seenAt } });
      if (closed.count) await releasePrize(tx, [play.id]);
    });
    await pay(play.id);
  }
}

async function byCode(rawCode: unknown) {
  const code = normalizeCode(rawCode);
  const play = code ? await prisma.chestPlay.findFirst({ where: { code, game: "tren", voidedAt: null } }) : null;
  if (!play) throw new ChestError("not_found");
  return play;
}

const wonBy = async (playId: number) => (await prisma.gamePrize.count({ where: { playId, status: "WON" } })) > 0;

async function view(play: ChestPlay, seat?: string) {
  const setup = play.setup ? readSetup(play.setup) : null;
  const saved = await prisma.chestGameSettings.findUnique({ where: { id: 1 }, select: { berries: true } });
  return {
    name: play.name,
    /** Berries que da esta partida como máximo, y los que ya dio (null = todavía no termina). */
    tope: givesBerries(play.source) ? readBerries(saved?.berries).tren[0] : 0,
    paid: play.berries,
    status: play.status,
    setup: setup && { seed: setup.seed, level: setup.level, chances: setup.chances, v: setup.v ?? 1, dif: setup.dif ?? 3 },
    prize: setup?.prize ?? null,
    log: readMoves(play.log),
    ticks: play.ticks,
    won: await wonBy(play.id),
    ...(seat ? { seat } : {}),
  };
}

export async function openTren(code: unknown) {
  await closeAbandoned();
  const play = await byCode(code);
  // Antes de empezar, la página enseña cómo se juega la forma que está puesta.
  const mode = play.setup ? null : readOptions((await prisma.chestGameSettings.findUnique({ where: { id: 1 }, select: { options: true } }))?.options).tren.mode;
  return { ...(await view(play)), mode };
}

export async function startTren(code: unknown) {
  await closeAbandoned();
  const play = await byCode(code);
  if (play.status !== "READY") throw new ChestError("started");
  // Los de compra solo en el live donde compró; lo que da el dueño y los links, a cualquier hora (dueño 2026-12-26).
  if (!playsAnytime(play.source) && (!(await gamesOnline()) || (await liveNow()) !== play.liveId)) throw new ChestError("offline");
  const liveId = (await liveNow()) ?? play.liveId;
  const settings = await prisma.chestGameSettings.findUnique({ where: { id: 1 } });
  const options = readOptions(settings?.options);
  const started = await prisma.$transaction(async (tx) => {
    const now = new Date();
    // Primero la partida: si dos pestañas tocan «Jugar», solo una aparta carta.
    const mine = await tx.chestPlay.updateMany({ where: { id: play.id, status: "READY", voidedAt: null }, data: { status: "PLAYING", startedAt: now, seenAt: now, liveId } });
    if (!mine.count) throw new ChestError("started");
    // Un link sin usuario nunca juega por una carta física: cualquiera puede tenerlo.
    const prize = play.source === "link" ? null : await holdPrize(tx, play.id);
    const setup: Setup = {
      seed: randomInt(2 ** 32),
      level: prize ? (settings?.prizeLevel ?? 2) : 0,
      chances: settings?.prizeChances ?? 1,
      v: options.tren.mode === "libre" ? LIBRE : CLASICO,
      dif: levelOf("tren", options),
      prize: prize && cardOf(prize),
      seat: { id: randomUUID(), at: now.getTime(), tick: 0 },
    };
    return tx.chestPlay.update({ where: { id: play.id }, data: { setup: json(setup) } });
  });
  await chestsStarted().catch((error) => console.error("[juegos] OBS", error));
  return view(started, readSetup(started.setup).seat.id);
}

/** Guarda lo nuevo y lo que resulta de repetir la partida. false = otra petición guardó antes. */
async function save(play: ChestPlay, log: Move[], ticks: number, setup: Setup) {
  const run = replay(setup, log, ticks);
  const over = run.over as boolean;
  // Sin vía dorada por delante ni ruta en curso ya no se la puede ganar.
  const lost = !run.won && (over || (run.gate === Infinity && !run.route));
  const kept = await prisma.$transaction(async (tx) => {
    const now = new Date();
    const saved = await tx.chestPlay.updateMany({
      where: { id: play.id, status: "PLAYING", picks: play.picks, ticks: play.ticks, voidedAt: null },
      data: {
        log: json(log),
        picks: log.length,
        ticks: over ? run.tick : ticks,
        keys: run.berries,
        setup: json(setup),
        seenAt: now,
        ...(over ? { status: "DONE", endedAt: now } : {}),
      },
    });
    if (!saved.count) return false;
    if (run.won) await winPrize(tx, play);
    else if (lost && setup.level) await releasePrize(tx, [play.id]);
    return true;
  });
  if (kept && over) await pay(play.id);
  return kept;
}

export async function resumeTren(code: unknown) {
  await closeAbandoned();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const play = await byCode(code);
    if (play.status !== "PLAYING" || !play.setup) throw new ChestError(play.status === "DONE" ? "closed" : "started");
    const setup = readSetup(play.setup);
    const seat: Seat = { id: randomUUID(), at: Date.now(), tick: play.ticks };
    if (await save(play, [...readMoves(play.log), [play.ticks, SALIDA]], play.ticks, { ...setup, seat })) return view(await byCode(code), seat.id);
  }
  throw new ChestError("started");
}

/** ±1 = cambiar de vía; saltar solo existe desde la versión 5 de las reglas. */
const isMove = (value: unknown, v: number): value is Move =>
  Array.isArray(value) && value.length === 2 && Number.isInteger(value[0]) && (value[1] === 1 || value[1] === -1 || (v >= 5 && value[1] === SALTO));

/** Lo que se movió desde el movimiento `from`, hasta el cuadro `ticks`. `have` = manda desde ese movimiento. */
export async function driveTren(input: { code?: unknown; seat?: unknown; from?: unknown; moves?: unknown; ticks?: unknown }): Promise<{ won: boolean } | { have: number }> {
  const play = await byCode(input.code);
  if (!play.setup) throw new ChestError("closed");
  const setup = readSetup(play.setup);
  if (setup.seat.id !== input.seat) throw new ChestError("moved");
  // La última se guardó y su respuesta se perdió, o ya se cerró por no volver.
  if (play.status !== "PLAYING") return { won: await wonBy(play.id) };

  const log = readMoves(play.log);
  const from = Number(input.from);
  const ticks = Number(input.ticks);
  const moves = Array.isArray(input.moves) ? input.moves : [];
  if (!Number.isInteger(from) || from < 0 || from > log.length || !Number.isInteger(ticks)) return { have: log.length };
  const fresh = moves.slice(log.length - from);
  let last = play.ticks;
  for (const move of fresh) {
    if (!isMove(move, setup.v ?? 1) || move[0] < last || move[0] > ticks) return { have: log.length };
    last = move[0];
  }
  const clock = setup.seat.tick + ((Date.now() - setup.seat.at) / 1000) * FPS + SLACK;
  if (ticks < play.ticks || ticks > clock || log.length + fresh.length > MAX_MOVES) return { have: log.length };
  if (!(await save(play, [...log, ...(fresh as Move[])], ticks, setup))) return { have: log.length };
  return { won: await wonBy(play.id) };
}

/** Para verla en Studio o en OBS, en vivo o repetida. */
export const watchTren = async (play: ChestPlay) => ({ ...(await view(play)), here: isPlayingNow(play) });
