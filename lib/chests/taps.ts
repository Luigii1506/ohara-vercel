/**
 * ¿Tocó una persona o un programa? (dueño 2026-12-27, «Dominó de recompensas»). Puro: lee lo que guardó la sala (`registro` de
 * public/juegos/domino/domino-reglas.js) y dice qué se ve raro. Se calcula al verlo, no al jugar: ajustar un límite vale también para
 * las partidas ya guardadas. NUNCA castiga solo: el dueño decide.
 *
 * Un dedo nunca cae dos veces en el mismo punto exacto, ni a la misma distancia de tiempo, ni aprieta siempre lo mismo. Un autoclicker, sí.
 * Una señal sola = «Revisar»; dos o más = «Casi seguro». Una página web no puede ver qué programas tiene el teléfono: quien use uno que
 * imita a una persona (lugar, ritmo y duración al azar) puede pasar.
 */

type Batch = { i: number; k: string; w: number; a: number; d: number[] };
type Round = { n: number; heat: number; altos: [number, number][]; t: number[]; tarde: number; lag: number; h: Batch[] };
/** Lo que manda la sala por persona. */
export type TapLog = { v: 1; level: number; n: number; r: Round[] };

export type TapSignal = "programa" | "punto" | "ritmo" | "duracion" | "velocidad" | "altos" | "juntos" | "sindatos";
export type TapVerdict = "maquina" | "revisar" | "normal" | "poco";
export type TapReport = {
  verdict: TapVerdict;
  signals: { key: TapSignal; text: string }[];
  /** Todos los toques, también los que pasaron del tope. */
  taps: number;
  /** Toques por segundo, sin contar los «¡ALTO!». */
  speed: number;
  /** % de toques en los 3 puntos más repetidos (solo con el dedo) · con el mismo ritmo · que duraron lo mismo. null = no se puede saber. */
  samePoint: number | null;
  sameRhythm: number | null;
  sameHold: number | null;
  /** Lo que duró apretado, en ms. */
  hold: number | null;
  with: "dedo" | "mouse" | "teclado" | null;
  level: number;
  /** Dónde tocó, de 0 a 1 (para dibujarlo), y a qué segundo. */
  dots: [number, number][];
  times: number[];
  altos: [number, number][];
  screen: [number, number] | null;
};

/** Con menos toques que estos no se puede decir nada. */
const MIN_TAPS = 25;
/** Lo que tarda cualquiera en soltar al ver «¡ALTO!»; de ahí en adelante, seguir tocando ya es raro. */
const LET_GO_MS = 700;
const LIMIT = { point: 45, rhythm: 82, hold: 85, shortHold: 18, speed: 19 };

export const isTapLog = (value: unknown): value is TapLog => Boolean(value) && typeof value === "object" && (value as TapLog).v === 1 && Array.isArray((value as TapLog).r);

const median = (list: number[]) => (list.length ? [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] : 0);
const pct = (part: number, all: number) => Math.round((100 * part) / Math.max(1, all));
/** % de `list` a menos de `room(mediana)` de la mediana. */
const alike = (list: number[], room: (mid: number) => number) => {
  const mid = median(list);
  return pct(list.filter((v) => Math.abs(v - mid) <= room(mid)).length, list.length);
};
const topShare = (keys: string[], top: number) => {
  const count = new Map<string, number>();
  for (const key of keys) count.set(key, (count.get(key) ?? 0) + 1);
  return pct(Array.from(count.values()).sort((a, b) => b - a).slice(0, top).reduce((sum, n) => sum + n, 0), keys.length);
};

export function readTaps(log: TapLog): TapReport {
  const taps = log.r.flatMap((r) =>
    r.h.flatMap((b) => Array.from({ length: Math.floor(b.d.length / 5) }, (_, j) => ({ round: r.n, i: b.i + j, k: b.k, w: b.w, a: b.a, gap: b.d[j * 5], x: b.d[j * 5 + 1], y: b.d[j * 5 + 2], hold: b.d[j * 5 + 3] }))),
  );
  const total = log.n;
  const playMs = log.r.reduce((sum, r) => sum + Math.max(0, (r.t.at(-1) ?? 0) - (r.t[0] ?? 0) - r.altos.reduce((s, [a, b]) => s + b - a, 0)), 0);
  const playing = log.r.reduce((sum, r) => sum + r.t.filter((t) => !r.altos.some(([a, b]) => t >= a && t < b)).length, 0);
  const speed = playMs > 1000 ? Math.round((playing / playMs) * 10_000) / 10 : 0;

  const kinds = ["t", "m", "k"].map((k) => taps.filter((t) => t.k === k).length);
  const main = ["t", "m", "k"][kinds.indexOf(Math.max(...kinds))];
  const fake = taps.filter((t) => t.k === "x").length;
  const mine = taps.filter((t) => t.k === main);
  // Una pausa larga (el «¡ALTO!», un descanso) no es ritmo.
  const beat = median(mine.filter((t) => t.gap > 0).map((t) => t.gap));
  const gaps = mine.filter((t) => t.gap > 0 && t.gap < Math.max(400, beat * 3)).map((t) => t.gap);
  const holds = mine.filter((t) => t.hold > 0).map((t) => t.hold);
  const enough = mine.length >= MIN_TAPS;
  const samePoint = enough && main === "t" ? topShare(mine.map((t) => `${t.x},${t.y}`), 3) : null;
  const sameRhythm = gaps.length >= MIN_TAPS ? alike(gaps, (mid) => Math.max(3, mid * 0.06)) : null;
  const sameHold = holds.length >= MIN_TAPS ? alike(holds, () => 3) : null;
  const hold = holds.length >= MIN_TAPS ? median(holds) : null;
  // Los altos de más de `LET_GO_MS` en los que siguió tocando como si nada.
  const stops = log.r.flatMap((r) => r.altos.map(([a, b]) => ({ long: b - a > LET_GO_MS + 250, late: r.t.filter((t) => t >= a + LET_GO_MS && t < b).length }))).filter((s) => s.long);
  const ignored = stops.filter((s) => s.late >= 2).length;
  const late = log.r.reduce((sum, r) => sum + r.tarde, 0);

  const signals: TapReport["signals"] = [];
  const say = (key: TapSignal, on: boolean, text: string) => on && signals.push({ key, text });
  say("programa", fake >= 5, `${fake} toques no los hizo un dedo ni un mouse: los inventó un programa dentro de la página.`);
  say("punto", samePoint !== null && samePoint >= LIMIT.point, `${samePoint}% de sus toques cayeron en los mismos 3 puntos exactos. Un dedo se mueve un poco cada vez.`);
  say("ritmo", sameRhythm !== null && sameRhythm >= LIMIT.rhythm, `${sameRhythm}% de sus toques van al mismo ritmo exacto. Una persona varía y se cansa.`);
  if (hold !== null && hold <= LIMIT.shortHold) say("duracion", true, `Cada toque dura ${hold} milésimas de segundo: casi imposible con un dedo.`);
  else say("duracion", sameHold !== null && sameHold >= LIMIT.hold, `${sameHold}% de sus toques duran exactamente lo mismo.`);
  say("velocidad", speed >= LIMIT.speed, `${speed} toques por segundo: más de lo que alcanzan dos pulgares.`);
  say("altos", stops.length >= 2 && ignored === stops.length, "No soltó en ningún «¡ALTO!».");
  const hard = signals.length;
  // Estas dos pueden ser su internet o una página vieja: piden revisar, pero no suman para «casi seguro».
  say("juntos", late >= 20, `${late} toques llegaron más de 3 segundos tarde. Puede ser su internet, o que los mandó juntos.`);
  say("sindatos", total >= MIN_TAPS && taps.length < Math.min(total, 700) * 0.5, "Su teléfono no mandó cómo tocó casi nada.");

  const first = log.r[0];
  return {
    verdict: fake >= 5 || hard >= 2 ? "maquina" : signals.length ? "revisar" : total < MIN_TAPS ? "poco" : "normal",
    signals,
    taps: total,
    speed,
    samePoint,
    sameRhythm,
    sameHold,
    hold,
    with: mine.length ? ({ t: "dedo", m: "mouse", k: "teclado" } as const)[main as "t" | "m" | "k"] : null,
    level: log.level,
    dots: main === "k" ? [] : mine.slice(0, 400).map((t) => [Math.min(1, t.x / Math.max(1, t.w)), Math.min(1, t.y / Math.max(1, t.a))]),
    times: first?.t.slice(0, 400) ?? [],
    altos: first?.altos ?? [],
    screen: mine[0] ? [mine[0].w, mine[0].a] : null,
  };
}
