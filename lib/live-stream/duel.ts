import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import {
  DUEL_POINTS_MAX,
  DUEL_TARGET_MAX,
  DUEL_TARGET_MIN,
  createEmptyDuel,
  decideDuel,
  duelStatus,
  fighterOf,
  isDuelSide,
  normalizeDuelSnapshot,
  otherSide,
  parseDuelTarget,
  type DuelFighter,
  type DuelSide,
  type LiveOverlayDuel,
} from "@/lib/live-overlay/duel";
import { syncTanda } from "@/lib/chests/tables";
import { dispatchOrderById, loadOrderQueue } from "./orderQueue";
import { recordGameResult } from "./gameLog";
import { packsOf } from "./types";

/**
 * Duelo 1vs1 (servidor). Vive en LiveOverlayState.duel (JSON). Reglas y
 * cálculos en lib/live-overlay/duel.ts.
 *
 *   idle   → nada en juego
 *   lobby  → peleadores sentados (fijos), esperando su número del chat
 *   fight  → abriendo sobres alternados, sumando poder (en miles)
 *   result → ganador anunciado; sus órdenes ya se despacharon
 *
 * Los peleadores salen de la fila de compras (loadOrderQueue): el primero y el
 * siguiente de OTRO comprador. Un lugar vacío en el lobby se llena solo cuando
 * llega una compra (fillDuelSeats, desde la ingesta).
 */

export class DuelError extends Error {
  constructor(
    message: string,
    readonly status = 400
  ) {
    super(message);
    this.name = "DuelError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

const newId = () => randomUUID().slice(0, 12);
const now = () => new Date().toISOString();

const readDuel = (raw: unknown): LiveOverlayDuel => normalizeDuelSnapshot(raw) ?? createEmptyDuel();

/**
 * Lee → cambia → guarda sin pisar otra escritura (mismo esquema que la fila y
 * el break): el UPDATE solo aplica si la fila no cambió desde la lectura.
 * `mutate` puede correr más de una vez: que solo toque `duel`.
 */
async function updateDuel(token: string, mutate: (duel: LiveOverlayDuel) => void | Promise<void>): Promise<LiveOverlayDuel> {
  for (let attempt = 0; ; attempt += 1) {
    const row = await prisma.liveOverlayState.findUnique({ where: { token }, select: { duel: true, updatedAt: true } });
    const duel = readDuel(row?.duel);
    await mutate(duel);
    const json = duel as unknown as Prisma.InputJsonValue;
    if (!row || attempt >= 6) {
      await prisma.liveOverlayState.upsert({
        where: { token },
        create: { token, counters: [] as unknown as Prisma.InputJsonValue, duel: json },
        update: { duel: json },
      });
      return duel;
    }
    const written = await prisma.liveOverlayState.updateMany({
      where: { token, updatedAt: row.updatedAt },
      data: { duel: json },
    });
    if (written.count > 0) return duel;
    await new Promise((resolve) => setTimeout(resolve, 10 + Math.random() * 40));
  }
}

/** El duelo tal como lo pinta el overlay (+ firma para el polling), o null si nunca se usó. */
export async function getOverlayDuel(
  token: string,
  preloadedRaw?: unknown
): Promise<{ duel: LiveOverlayDuel; signature: string } | null> {
  const raw =
    preloadedRaw !== undefined
      ? preloadedRaw
      : (await prisma.liveOverlayState.findUnique({ where: { token }, select: { duel: true } }))?.duel;
  if (!raw) return null;
  const duel = readDuel(raw);
  const signature = createHash("sha1").update(JSON.stringify(duel)).digest("hex").slice(0, 10);
  return { duel, signature };
}

// ─── Peleadores desde la fila ─────────────────────────────────────────────

type QueueRow = Awaited<ReturnType<typeof loadOrderQueue>>["rows"][number];

const buyerKey = (row: { userId: string | null; username: string }) =>
  row.userId ? `u:${row.userId}` : `n:${row.username.replace(/^@+/, "").toLowerCase()}`;

const fighterFrom = (row: QueueRow): DuelFighter => ({
  orderId: row.id,
  username: row.username.replace(/^@+/, ""),
  userId: row.userId,
  avatarUrl: row.avatarUrl,
  vip: row.vip,
  packs: packsOf(row),
  detail: `${row.quantity > 1 ? `${row.quantity}× ` : ""}${row.productName}`,
  target: null,
  targetFrom: null,
  targetAt: null,
});

/**
 * Llena los lugares vacíos con la fila: el primero que no esté ya sentado y,
 * para el otro lado, el siguiente de OTRO comprador (nadie pelea contra sí mismo).
 */
function seatFromQueue(duel: LiveOverlayDuel, rows: QueueRow[]) {
  const seatedOrders = new Set([duel.a?.orderId, duel.b?.orderId].filter((id): id is number => typeof id === "number"));
  for (const side of ["a", "b"] as const) {
    if (fighterOf(duel, side)) continue;
    const rival = fighterOf(duel, otherSide(side));
    const rivalKey = rival ? buyerKey(rival) : null;
    const row = rows.find((r) => !seatedOrders.has(r.id) && buyerKey(r) !== rivalKey);
    if (!row) continue;
    duel[side] = fighterFrom(row);
    seatedOrders.add(row.id);
  }
}

/** Duelo nuevo en el lobby con los dos primeros de la fila. */
/** Sin movimiento del duelo en este tiempo = live nuevo: la cuenta vuelve a "Duelo #1". */
const NEW_LIVE_GAP_MS = 6 * 60 * 60 * 1000;

function freshLobby(duel: LiveOverlayDuel, rows: QueueRow[]) {
  const last = duel.event?.at ?? duel.finishedAt ?? duel.startedAt;
  if (!last || Date.now() - Date.parse(last) > NEW_LIVE_GAP_MS) duel.number = 0;
  duel.phase = "lobby";
  duel.round = newId();
  duel.number += 1;
  duel.a = null;
  duel.b = null;
  duel.log = [];
  duel.startedAt = null;
  duel.finishedAt = null;
  duel.result = null;
  seatFromQueue(duel, rows);
  duel.event = { id: newId(), kind: "load", side: null, at: now() };
}

// ─── Acciones (Live Desk / teclado) ───────────────────────────────────────

/** En pantalla on/off. Al prender sin duelo, sienta a los dos primeros de la fila. */
export async function setDuelActive(token: string, active: boolean | "toggle") {
  const rows = active === false ? [] : (await loadOrderQueue()).rows;
  return updateDuel(token, (duel) => {
    duel.active = active === "toggle" ? !duel.active : active;
    if (duel.active && duel.phase === "idle") freshLobby(duel, rows);
  });
}

/**
 * Siguiente duelo: los dos siguientes de la fila. Desde una batalla sin
 * terminar solo con `force` (el panel lo confirma): no despacha a nadie.
 */
export async function nextDuel(token: string, force = false) {
  const { rows } = await loadOrderQueue();
  return updateDuel(token, (duel) => {
    if (duel.phase === "fight" && !force) {
      throw new DuelError("Hay una batalla en curso: termínala primero (o cancélala)", 409);
    }
    duel.active = true;
    freshLobby(duel, rows);
  });
}

/** Vuelve a sentar (lobby) con la fila de ahora; borra los números. */
export async function reloadDuelSeats(token: string) {
  const { rows } = await loadOrderQueue();
  return updateDuel(token, (duel) => {
    if (duel.phase === "fight") throw new DuelError("La batalla ya empezó: los peleadores están fijos", 409);
    duel.a = null;
    duel.b = null;
    duel.phase = "lobby";
    seatFromQueue(duel, rows);
    duel.event = { id: newId(), kind: "load", side: null, at: now() };
  });
}

/** Pone una orden de la fila en un lado (o lo vacía con orderId null). Solo en el lobby. */
export async function setDuelSeat(token: string, side: DuelSide, orderId: number | null) {
  const { rows } = await loadOrderQueue();
  return updateDuel(token, (duel) => {
    if (duel.phase !== "lobby") throw new DuelError("Solo se cambian peleadores antes de iniciar", 409);
    if (orderId === null) {
      duel[side] = null;
      return;
    }
    const row = rows.find((r) => r.id === orderId);
    if (!row) throw new DuelError("Esa orden ya no está en la fila", 404);
    const rival = fighterOf(duel, otherSide(side));
    if (rival && buyerKey(rival) === buyerKey(row)) {
      throw new DuelError("No puede pelear contra sí mismo: elige otro comprador", 409);
    }
    duel[side] = fighterFrom(row);
  });
}

/** Voltea los lados (quién es Rojo y quién Azul). Solo en el lobby. */
export async function swapDuelSides(token: string) {
  return updateDuel(token, (duel) => {
    if (duel.phase !== "lobby") throw new DuelError("Solo se voltean antes de iniciar", 409);
    [duel.a, duel.b] = [duel.b, duel.a];
  });
}

/** Número de un peleador puesto a mano (null = borrarlo). */
export async function setDuelTarget(token: string, side: DuelSide, target: number | null) {
  if (target !== null && (!Number.isInteger(target) || target < DUEL_TARGET_MIN || target > DUEL_TARGET_MAX)) {
    throw new DuelError(`El número va de ${DUEL_TARGET_MIN} a ${DUEL_TARGET_MAX}`);
  }
  return updateDuel(token, (duel) => {
    const fighter = fighterOf(duel, side);
    if (!fighter) throw new DuelError("Ese lado no tiene peleador", 409);
    if (duel.phase !== "lobby") throw new DuelError("El número ya no se puede cambiar: la batalla empezó", 409);
    fighter.target = target;
    fighter.targetFrom = target === null ? null : "manual";
    fighter.targetAt = target === null ? null : now();
    if (target !== null) duel.event = { id: newId(), kind: "target", side, at: now() };
  });
}

/** ¡A pelear! Solo con los dos peleadores y sus números. */
export async function startDuel(token: string) {
  return updateDuel(token, (duel) => {
    if (duel.phase !== "lobby") throw new DuelError(duel.phase === "fight" ? "La batalla ya empezó" : "Primero carga un duelo", 409);
    if (!duel.a || !duel.b) throw new DuelError("Faltan peleadores en la fila", 409);
    const missing = [duel.a, duel.b].filter((f) => f.target === null).map((f) => `@${f.username}`);
    if (missing.length) throw new DuelError(`Falta el número de ${missing.join(" y ")}`, 409);
    duel.phase = "fight";
    duel.active = true;
    duel.log = [];
    duel.startedAt = now();
    duel.event = { id: newId(), kind: "start", side: null, at: now() };
  });
}

/** Suma el poder (en miles) de una carta a quien tiene el turno (o al lado indicado). */
export async function addDuelPoints(token: string, points: number, sideRef?: DuelSide | null) {
  if (!Number.isInteger(points) || points < 1 || points > DUEL_POINTS_MAX) {
    throw new DuelError(`Los puntos van de 1 a ${DUEL_POINTS_MAX} (poder en miles, una carta o la suma del sobre)`);
  }
  return updateDuel(token, (duel) => {
    if (duel.phase !== "fight") throw new DuelError("No hay batalla en curso", 409);
    const before = duelStatus(duel);
    const side = sideRef ?? before.turn;
    if (!side) throw new DuelError("Ya se abrieron todos los sobres: finaliza la batalla", 409);
    duel.log = [...duel.log, { id: newId(), kind: "hit", side, points, at: now() }];
    const after = duelStatus(duel);
    duel.event = {
      id: newId(),
      kind: "hit",
      side,
      points,
      at: now(),
      exact: after.dist[side] === 0,
      tookLead: after.leader === side && before.leader !== side,
    };
  });
}

/** Terminó el sobre del que tiene el turno: pasa al otro (alternado). */
export async function nextDuelPack(token: string) {
  return updateDuel(token, (duel) => {
    if (duel.phase !== "fight") throw new DuelError("No hay batalla en curso", 409);
    const { turn } = duelStatus(duel);
    if (!turn) throw new DuelError("Ya se abrieron todos los sobres: finaliza la batalla", 409);
    duel.log = [...duel.log, { id: newId(), kind: "pack", side: turn, at: now() }];
    duel.event = { id: newId(), kind: "pack", side: turn, at: now() };
  });
}

/** Deshace lo último (puntos o "siguiente sobre"). */
export async function undoDuel(token: string) {
  return updateDuel(token, (duel) => {
    if (duel.phase !== "fight") throw new DuelError("No hay batalla en curso", 409);
    const last = duel.log[duel.log.length - 1];
    if (!last) throw new DuelError("No hay nada que deshacer", 409);
    duel.log = duel.log.slice(0, -1);
    duel.event = { id: newId(), kind: "undo", side: last.side, at: now() };
  });
}

/**
 * Fin de la batalla: anuncia al ganador (o empate) y despacha las órdenes de
 * los dos (salen de la fila). Después, "Siguiente duelo" carga a los siguientes.
 */
export async function finishDuel(token: string) {
  const duel = await updateDuel(token, (d) => {
    if (d.phase !== "fight") throw new DuelError("No hay batalla en curso", 409);
    d.phase = "result";
    d.finishedAt = now();
    d.result = decideDuel(d);
    d.event = { id: newId(), kind: "finish", side: d.result.winner, at: now() };
  });
  for (const fighter of [duel.a, duel.b]) {
    if (fighter?.orderId) {
      await dispatchOrderById(token, fighter.orderId, `Duelo #${duel.number}`).catch((error) => {
        console.error("[duel] dispatch failed:", error);
      });
    }
  }
  await syncTanda();
  const result = duel.result;
  if (result) {
    const players = (["a", "b"] as const)
      .map((side) => {
        const f = duel[side];
        return f ? { side, username: f.username, userId: f.userId, target: f.target, score: result.score[side] } : null;
      })
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
    const winner = result.winner ? duel[result.winner] : null;
    await recordGameResult(token, `${duel.round}:${duel.finishedAt}`, {
      game: "duel",
      number: duel.number,
      winner: winner ? { username: winner.username, userId: winner.userId } : null,
      players,
    });
  }
  return duel;
}

/** Cancela la batalla sin despachar: vuelve al lobby con los mismos peleadores y números. */
export async function cancelDuel(token: string) {
  return updateDuel(token, (duel) => {
    if (duel.phase !== "fight") throw new DuelError("No hay batalla en curso", 409);
    duel.phase = "lobby";
    duel.log = [];
    duel.startedAt = null;
    duel.event = { id: newId(), kind: "cancel", side: null, at: now() };
  });
}

/**
 * Revancha: otra batalla con los MISMOS dos peleadores (desde el resultado o a
 * mitad de una batalla). Vuelve al lobby con sus números (se pueden cambiar por
 * chat o a mano) y los puntos en cero. No toca la fila: sus órdenes ya se
 * despacharon al finalizar (o se despachan al finalizar esta).
 */
export async function rematchDuel(token: string) {
  return updateDuel(token, (duel) => {
    if (duel.phase !== "result" && duel.phase !== "fight") {
      throw new DuelError("La revancha es después de una batalla", 409);
    }
    if (!duel.a || !duel.b) throw new DuelError("Faltan peleadores para la revancha", 409);
    if (duel.phase === "result") {
      duel.number += 1;
      duel.round = newId();
    }
    duel.phase = "lobby";
    duel.active = true;
    duel.log = [];
    duel.startedAt = null;
    duel.finishedAt = null;
    duel.result = null;
    duel.event = { id: newId(), kind: "load", side: null, at: now() };
  });
}

/** Apaga y limpia todo (no toca la fila). */
export async function resetDuel(token: string) {
  return updateDuel(token, (duel) => {
    Object.assign(duel, createEmptyDuel(), { number: duel.number });
  });
}

// ─── Desde la ingesta (chat / compras) ────────────────────────────────────

export type DuelChatMessage = { userId: string | null; username: string; text: string };

const sameBuyer = (fighter: DuelFighter, msg: DuelChatMessage) =>
  fighter.userId && msg.userId
    ? fighter.userId === msg.userId
    : fighter.username.toLowerCase() === msg.username.replace(/^@+/, "").toLowerCase();

/**
 * Mensajes del chat del lote: si uno de los dos peleadores del lobby escribió
 * solo un número, queda como su número (el último gana). Devuelve si cambió algo.
 */
export async function applyDuelChatTargets(token: string, messages: DuelChatMessage[]): Promise<boolean> {
  const numbers = messages
    .map((msg) => ({ msg, target: parseDuelTarget(msg.text) }))
    .filter((x): x is { msg: DuelChatMessage; target: number } => x.target !== null);
  if (!numbers.length) return false;
  const row = await prisma.liveOverlayState.findUnique({ where: { token }, select: { duel: true } });
  const current = readDuel(row?.duel);
  if (current.phase !== "lobby" || (!current.a && !current.b)) return false;

  let changed = false;
  await updateDuel(token, (duel) => {
    changed = false;
    if (duel.phase !== "lobby") return;
    for (const { msg, target } of numbers) {
      for (const side of ["a", "b"] as const) {
        const fighter = fighterOf(duel, side);
        if (!fighter || !sameBuyer(fighter, msg) || fighter.target === target) continue;
        fighter.target = target;
        fighter.targetFrom = "chat";
        fighter.targetAt = now();
        duel.event = { id: newId(), kind: "target", side, at: now() };
        changed = true;
      }
    }
  });
  return changed;
}

/** Compras nuevas: llenan los lugares vacíos del lobby. Devuelve si sentó a alguien. */
export async function fillDuelSeats(token: string): Promise<boolean> {
  const row = await prisma.liveOverlayState.findUnique({ where: { token }, select: { duel: true } });
  const current = readDuel(row?.duel);
  if (current.phase !== "lobby" || (current.a && current.b)) return false;
  const { rows } = await loadOrderQueue();
  let seated = false;
  await updateDuel(token, (duel) => {
    if (duel.phase !== "lobby") return;
    const before = Number(Boolean(duel.a)) + Number(Boolean(duel.b));
    seatFromQueue(duel, rows);
    seated = Number(Boolean(duel.a)) + Number(Boolean(duel.b)) > before;
    if (seated) duel.event = { id: newId(), kind: "load", side: null, at: now() };
  });
  return seated;
}

export const resolveDuelSide = (value: unknown): DuelSide | null => {
  if (isDuelSide(value)) return value;
  const v = String(value ?? "").trim().toLowerCase();
  if (v === "1" || v === "rojo" || v === "red" || v === "left" || v === "izquierda") return "a";
  if (v === "2" || v === "azul" || v === "blue" || v === "right" || v === "derecha") return "b";
  return null;
};
