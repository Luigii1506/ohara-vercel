/**
 * «La cuerda de Enies Lobby»: ¿jaló una persona o un programa? (dueño 2026-12-31: «aquí también tendremos la tabla de antitrampas»). Puro: lee lo que guardó la sala (`registro` de
 * public/juegos/jala/jala-reglas.js) y se calcula al verlo, no al jugar: ajustar un límite vale también para las partidas ya guardadas. NUNCA castiga solo: el dueño decide.
 *
 * Aquí hay que VER qué botón se prendió y mover el dedo: alguien muy bueno tarda 300–400 ms y nunca lo mismo. Un programa contesta al instante, siempre igual de rápido, en el mismo punto y sin equivocarse.
 * Una señal sola = «Revisar»; dos o más = «Casi seguro».
 */
import type { TapReport, TapVerdict } from "@/lib/chests/taps";

/** `ok`: 1 bien · 0 mal (resbalón) · 2 el primero de dos botones · 3 tocó estando resbalado · 4 se clavó al sonar el silbato. `took` = cuánto tardó desde que se prendió (o desde que sonó). */
type Touch = [q: number, round: number, at: number, button: number, ok: 0 | 1 | 2 | 3 | 4, took: number];
/** Cómo tocó: con qué (t dedo · m mouse · k teclado · x lo inventó un programa), dónde y cuánto apretó. */
type Press = [q: number, k: string, x: number, y: number, held: number];
export type PullLog = { g: "jala"; v: 1; level: number; e: 0 | 1; gano: boolean; doriki: number; n: number; w: number; a: number; r: Touch[]; h: Press[] };

export type PullStats = {
  /** Las veces que se pudo medir cuánto tardó en ver el botón y tocarlo. */
  times: number[];
  average: number | null;
  best: number | null;
  /** Qué tanto se aleja de su promedio (desviación estándar). */
  spread: number | null;
  hits: number;
  slips: number;
  /** Cuánto tarda en clavarse cuando suena el silbato, en promedio. */
  whistle: number | null;
};
export type PullReport = PullStats & Pick<TapReport, "samePoint" | "sameHold" | "hold" | "with" | "screen" | "dots"> & { verdict: TapVerdict; signals: string[]; taps: number; level: number; won: boolean; team: 0 | 1; /** % de sus toques que tardaron casi lo mismo. */ sameTime: number | null };

/** Con menos botones que estos no se puede decir nada. */
const LEAST = 15;
export const PULL_LIMIT = { machine: 220, fast: 280, same: 75, /** «Casi lo mismo»: a menos de esto de su mediana. */ room: 12, point: 60, hold: 85, shortHold: 18, flawless: 60, flawlessUnder: 310 };

export const isPullLog = (value: unknown): value is PullLog => Boolean(value) && typeof value === "object" && (value as PullLog).g === "jala" && Array.isArray((value as PullLog).r) && Array.isArray((value as PullLog).h);

const mean = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / list.length;
const median = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;
const alike = (list: number[], room: number) => {
  const mid = median(list);
  return Math.round((100 * list.filter((v) => Math.abs(v - mid) <= room).length) / list.length);
};

/**
 * Solo los botones que salieron de sorpresa: los que se prenden justo después de un acierto. El primero de la ronda, el de después de un resbalón y el de después del silbato ya se
 * sabían: tocarlos rápido no dice nada (por eso se revisa que se haya prendido justo con el acierto anterior). De dos botones a la vez cuenta el primero.
 */
const surprises = (log: Touch[]) => log.flatMap((t, i) => ((t[4] === 1 || t[4] === 2) && log[i - 1]?.[4] === 1 && log[i - 1][1] === t[1] && Math.abs(t[2] - t[5] - log[i - 1][2]) < 5 && t[5] < 2000 ? [t[5]] : []));

/** Los números de una partida, o de varias juntas. */
export function pullStats(reports: Pick<PullReport, "times" | "hits" | "slips" | "whistle">[]): PullStats {
  const times = reports.flatMap((r) => r.times);
  const average = times.length ? mean(times) : null;
  const whistles = reports.flatMap((r) => r.whistle ?? []);
  return {
    times,
    average: average === null ? null : Math.round(average),
    best: times.length ? Math.min(...times) : null,
    spread: average === null || times.length < 2 ? null : Math.round(Math.sqrt(mean(times.map((t) => (t - average) ** 2)))),
    hits: reports.reduce((sum, r) => sum + r.hits, 0),
    slips: reports.reduce((sum, r) => sum + r.slips, 0),
    whistle: whistles.length ? Math.round(mean(whistles)) : null,
  };
}

export function readPulls(log: PullLog): PullReport {
  const whistles = log.r.filter((t) => t[4] === 4).map((t) => t[5]);
  const stats = pullStats([{ times: surprises(log.r), hits: log.r.filter((t) => t[4] === 1).length, slips: log.r.filter((t) => t[4] === 0).length, whistle: whistles.length ? mean(whistles) : null }]);
  const fake = log.h.filter((p) => p[1] === "x").length;
  const kinds = (["t", "m", "k"] as const).map((k) => ({ k, list: log.h.filter((p) => p[1] === k) }));
  const main = kinds.reduce((a, b) => (b.list.length > a.list.length ? b : a));
  // En el silbato se deja apretado a propósito: eso no cuenta como un toque.
  const held = new Set(log.r.filter((t) => t[4] === 4).map((t) => t[0]));
  const presses = main.list.filter((p) => !held.has(p[0]));
  const holds = presses.map((p) => p[4]).filter((n) => n > 0);
  const points = new Map<string, number>();
  if (main.k === "t") for (const p of presses) points.set(`${p[2]},${p[3]}`, (points.get(`${p[2]},${p[3]}`) ?? 0) + 1);
  // Son cuatro botones: un programa cae siempre en los mismos cuatro puntos.
  const samePoint = main.k === "t" && presses.length >= LEAST * 2 ? Math.round((100 * Array.from(points.values()).sort((a, b) => b - a).slice(0, 4).reduce((sum, n) => sum + n, 0)) / presses.length) : null;
  const sameHold = holds.length >= LEAST ? alike(holds, 3) : null;
  const hold = holds.length >= LEAST ? median(holds) : null;
  const enough = stats.times.length >= LEAST;
  const sameTime = enough ? alike(stats.times, PULL_LIMIT.room) : null;
  const average = stats.average ?? 0;

  const signals: string[] = [];
  const say = (on: boolean, text: string) => on && signals.push(text);
  say(fake >= 5, `${fake} toques no los hizo un dedo ni un mouse: los inventó un programa dentro de la página.`);
  say(enough && average < PULL_LIMIT.fast, `Tarda ${average} ms en promedio en ver el botón y tocarlo. Alguien muy rápido tarda más de 300.`);
  say(sameTime !== null && sameTime >= PULL_LIMIT.same, `${sameTime}% de sus toques tardaron casi exactamente lo mismo. Una persona varía y se cansa.`);
  say(samePoint !== null && samePoint >= PULL_LIMIT.point, `${samePoint}% de sus toques cayeron en los mismos 4 puntos exactos. Un dedo se mueve un poco cada vez.`);
  if (hold !== null && hold <= PULL_LIMIT.shortHold) say(true, `Cada toque dura ${hold} milésimas de segundo: casi imposible con un dedo.`);
  else say(sameHold !== null && sameHold >= PULL_LIMIT.hold, `${sameHold}% de sus toques duran exactamente lo mismo.`);
  say(enough && !stats.slips && stats.hits >= PULL_LIMIT.flawless && average < PULL_LIMIT.flawlessUnder, `${stats.hits} aciertos a toda velocidad y ni un solo error.`);
  const hard = signals.length;
  // Puede ser su internet o una página vieja: pide revisar, pero no suma para «casi seguro».
  say(log.n >= LEAST * 2 && log.h.length < log.n * 0.5, "Su teléfono no mandó cómo tocó casi nada.");

  return {
    ...stats,
    verdict: fake >= 5 || hard >= 2 || (enough && average < PULL_LIMIT.machine) ? "maquina" : signals.length ? "revisar" : enough ? "normal" : "poco",
    signals,
    taps: log.n,
    level: log.level,
    won: log.gano,
    team: log.e,
    sameTime,
    samePoint,
    sameHold,
    hold,
    with: main.list.length ? ({ t: "dedo", m: "mouse", k: "teclado" } as const)[main.k] : null,
    screen: log.w && log.a ? [log.w, log.a] : null,
    dots: main.k === "k" ? [] : presses.slice(0, 400).map((p) => [Math.min(1, p[2] / Math.max(1, log.w)), Math.min(1, p[3] / Math.max(1, log.a))]),
  };
}
