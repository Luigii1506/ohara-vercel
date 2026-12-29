/**
 * «Duelo de espadas»: ¿reaccionó una persona o un programa? Puro: lee lo que guardó la sala (`registro` de
 * public/juegos/espadas/espadas-reglas.js) y se calcula al verlo, no al jugar. NUNCA castiga solo: el dueño decide.
 *
 * Alguien rápido tarda 200–280 ms en ver rojo y tocar; menos de 150 de promedio no lo hace nadie, y nadie tarda siempre lo mismo.
 */
import type { TapVerdict } from "@/lib/chests/taps";
import { CASI, MINIMO } from "@/public/juegos/espadas/espadas-reglas.js";

/** Milisegundos que tardó en una ronda · −1 = se adelantó · null = no tocó. */
export type Reaction = number | null;
/** Una por ronda, también las que se repitieron. */
export type ReactionLog = { g: "espadas"; v: 1; level: number; t: Reaction[] };
export type ReactionReport = { verdict: TapVerdict; signals: string[]; times: number[]; average: number | null; early: number; level: number; log: Reaction[] };

export const REACTION_LIMIT = { machine: 150, fast: 175, spread: 8, /** Menos de esto ya cuenta como adelantarse. */ least: MINIMO as number, /** Para «Bajo N ms»: ya es de los más rápidos. */ quick: 200 };

export const isReactionLog = (value: unknown): value is ReactionLog => Boolean(value) && typeof value === "object" && (value as ReactionLog).g === "espadas" && Array.isArray((value as ReactionLog).t);

const timesOf = (log: Reaction[]) => log.filter((t): t is number => t !== null && t >= 0);
const mean = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / list.length;

export function readReactions(log: ReactionLog): ReactionReport {
  const times = timesOf(log.t);
  const average = times.length ? Math.round(mean(times)) : null;
  const fast = times.length >= 2 && average !== null && average < REACTION_LIMIT.fast;
  const same = times.length >= 3 && Math.max(...times) - Math.min(...times) <= REACTION_LIMIT.spread;
  const signals = [
    ...(fast ? [`Reacciona en ${average} ms en promedio. Alguien muy rápido tarda más de 200.`] : []),
    ...(same ? [`Sus ${times.length} toques tardaron casi exactamente lo mismo. Una persona varía.`] : []),
  ];
  return {
    verdict: fast && (same || average < REACTION_LIMIT.machine) ? "maquina" : signals.length ? "revisar" : times.length < 2 ? "poco" : "normal",
    signals,
    times,
    average,
    early: log.t.filter((t) => t === -1).length,
    level: log.level,
    log: log.t,
  };
}

/** `theirs` undefined = no se sabe qué hizo el otro · `result` null = lo decidió algo que no se guarda (los dos se adelantaron, la suerte). */
export type DuelRound = { round: number; mine: Reaction; theirs?: Reaction; result: "gano" | "perdio" | "repite" | null };

/** El duelo ronda por ronda: las mismas cuentas de `resuelve` en espadas-reglas.js. */
export function duelRounds(mine: Reaction[], theirs: Reaction[] | null): DuelRound[] {
  if (!theirs || theirs.length !== mine.length) return mine.map((t, i) => ({ round: i + 1, mine: t, result: null }));
  let round = 1;
  let clashes = 0;
  let still = 0;
  return mine.map((a, i) => {
    const b = theirs[i];
    const now = round;
    let result: DuelRound["result"];
    if (a === -1 || b === -1) result = a === b ? null : b === -1 ? "gano" : "perdio";
    else if (a === null || b === null) result = a !== b ? (b === null ? "gano" : "perdio") : ++still > 2 ? null : "repite";
    else if (Math.abs(a - b) <= CASI && clashes < 2) {
      clashes += 1;
      result = "repite";
    } else result = a === b ? null : a < b ? "gano" : "perdio";
    if (result !== "repite") {
      round += 1;
      clashes = still = 0;
    }
    return { round: now, mine: a, theirs: b, result };
  });
}

/** Todos los números de unas rondas: las de un duelo, o las de todos los duelos de alguien. */
export function reactionStats(rounds: DuelRound[]) {
  const times = timesOf(rounds.map((r) => r.mine));
  const average = times.length ? mean(times) : null;
  return {
    rounds: rounds.length,
    touches: times.length,
    average: average === null ? null : Math.round(average),
    best: times.length ? Math.min(...times) : null,
    worst: times.length ? Math.max(...times) : null,
    /** Qué tanto se aleja de su promedio (desviación estándar). */
    spread: average === null || times.length < 2 ? null : Math.round(Math.sqrt(mean(times.map((t) => (t - average) ** 2)))),
    quick: times.filter((t) => t < REACTION_LIMIT.quick).length,
    early: rounds.filter((r) => r.mine === -1).length,
    /** Si el otro se adelantó, ya no le tocaba: eso no es «no tocó». */
    idle: rounds.filter((r) => r.mine === null && r.theirs !== undefined && r.theirs !== -1).length,
  };
}
export type ReactionStats = ReturnType<typeof reactionStats>;
