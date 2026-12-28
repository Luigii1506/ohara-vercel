/**
 * «Duelo de espadas»: ¿reaccionó una persona o un programa? Puro: lee lo que guardó la sala (`registro` de
 * public/juegos/espadas/espadas-reglas.js) y se calcula al verlo, no al jugar. NUNCA castiga solo: el dueño decide.
 *
 * Alguien rápido tarda 200–280 ms en ver rojo y tocar; menos de 150 de promedio no lo hace nadie, y nadie tarda siempre lo mismo.
 */
import type { TapVerdict } from "@/lib/chests/taps";

/** `t` = milisegundos de cada ronda (también las que se repitieron) · −1 = se adelantó · null = no tocó. */
export type ReactionLog = { g: "espadas"; v: 1; level: number; t: (number | null)[] };
export type ReactionReport = { verdict: TapVerdict; signals: string[]; times: number[]; average: number | null; best: number | null; early: number; level: number };

const LIMIT = { machine: 150, fast: 175, spread: 8 };

export const isReactionLog = (value: unknown): value is ReactionLog => Boolean(value) && typeof value === "object" && (value as ReactionLog).g === "espadas" && Array.isArray((value as ReactionLog).t);

export function readReactions(log: ReactionLog): ReactionReport {
  const times = log.t.filter((t): t is number => typeof t === "number" && t >= 0);
  const average = times.length ? Math.round(times.reduce((sum, t) => sum + t, 0) / times.length) : null;
  const fast = times.length >= 2 && average !== null && average < LIMIT.fast;
  const same = times.length >= 3 && Math.max(...times) - Math.min(...times) <= LIMIT.spread;
  const signals = [
    ...(fast ? [`Reacciona en ${average} ms en promedio. Alguien muy rápido tarda más de 200.`] : []),
    ...(same ? [`Sus ${times.length} toques tardaron casi exactamente lo mismo. Una persona varía.`] : []),
  ];
  return {
    verdict: fast && (same || average < LIMIT.machine) ? "maquina" : signals.length ? "revisar" : times.length < 2 ? "poco" : "normal",
    signals,
    times,
    average,
    best: times.length ? Math.min(...times) : null,
    early: log.t.filter((t) => t === -1).length,
    level: log.level,
  };
}
