/**
 * Ruleta (Live Desk → Juegos → Ruleta; dueño 2026-12-22): el dueño escribe hasta ROULETTE_MAX opciones, la gira y el
 * overlay la anima con la misma hora del servidor (recargar OBS a la mitad retoma en el mismo punto).
 *
 * Vive como una escena más del overlay (`scenes`, id "roulette"): `visible` = la ruleta en pantalla y `props` = este
 * estado. Sin columna nueva. El ganador lo decide el SERVIDOR al girar (`crypto.randomInt`): el overlay solo dibuja a
 * dónde va a caer (`spin.toDeg`), así todas las pantallas ven lo mismo.
 *
 * Puro: lo usan el servidor (rouletteServer.ts), el panel y el overlay.
 */

export const ROULETTE_SCENE_ID = "roulette";
export const ROULETTE_MAX = 30;
export const ROULETTE_MIN_TO_SPIN = 2;
export const ROULETTE_LABEL_MAX = 40;
export const ROULETTE_HISTORY_MAX = 12;
/** Después de caer: cuánto dura el festejo (cartel del ganador + confeti). */
export const ROULETTE_CELEBRATE_MS = 7_000;
/** «Ocultar sola»: la ruleta se va esto después de caer. */
export const ROULETTE_AUTO_HIDE_MS = 9_000;

export const ROULETTE_SPEEDS = {
  fast: { label: "Rápida", ms: 5_000, turns: 5 },
  normal: { label: "Normal", ms: 8_000, turns: 7 },
  slow: { label: "Larga", ms: 12_000, turns: 10 },
} as const;
export type RouletteSpeed = keyof typeof ROULETTE_SPEEDS;

/**
 * Colores de las rebanadas. Fondo chroma magenta: NADA de verdes/teales (el key se los come) ni magenta.
 * `ink` = color del texto encima.
 */
export const ROULETTE_COLORS = [
  { id: "red", fill: "#FF3B3B", ink: "#FFFFFF" },
  { id: "gold", fill: "#FFC21A", ink: "#0E0E0E" },
  { id: "blue", fill: "#2F7BFF", ink: "#FFFFFF" },
  { id: "white", fill: "#FFFFFF", ink: "#0E0E0E" },
  { id: "purple", fill: "#7C4DFF", ink: "#FFFFFF" },
  { id: "orange", fill: "#FF7A1A", ink: "#0E0E0E" },
  { id: "navy", fill: "#102642", ink: "#FFFFFF" },
  { id: "lime", fill: "#E0FF1A", ink: "#0E0E0E" },
  { id: "sky", fill: "#5EC8FF", ink: "#0E0E0E" },
  { id: "ink", fill: "#1C1C22", ink: "#FFE600" },
] as const;
export type RouletteColorId = (typeof ROULETTE_COLORS)[number]["id"];

export const rouletteColor = (id: string | null | undefined) => ROULETTE_COLORS.find((c) => c.id === id) ?? ROULETTE_COLORS[0];

export type RouletteOption = { id: string; label: string; color: RouletteColorId };

export type RouletteSpin = {
  id: string;
  /** Hora del servidor en que empezó a girar. */
  startedAt: string;
  durationMs: number;
  /** Giro absoluto (grados, a favor del reloj) al empezar y al terminar. */
  fromDeg: number;
  toDeg: number;
  winnerId: string;
  winnerLabel: string;
  winnerColor: RouletteColorId;
  /** Las opciones TAL CUAL estaban al girar (si después se quita la ganadora, la animación no cambia). */
  options: RouletteOption[];
};

export type RouletteResult = { id: string; label: string; color: RouletteColorId; at: string };

export type RouletteState = {
  title: string;
  options: RouletteOption[];
  speed: RouletteSpeed;
  /** Quitar la opción que salga (para sortear sin repetir). Se quita al terminar de girar. */
  removeWinner: boolean;
  /** La ruleta se oculta sola unos segundos después de caer. */
  autoHide: boolean;
  /** Giro absoluto en reposo (donde se quedó la última vez). */
  restDeg: number;
  spin: RouletteSpin | null;
  /** Las que salieron y se quitaron (para «Regresar todas»). */
  removed: RouletteOption[];
  history: RouletteResult[];
};

/** Lo que el overlay recibe: el estado + si está en pantalla y cuándo se mostró. */
export type LiveOverlayRoulette = RouletteState & { visible: boolean; shownAt: string | null };

const DEFAULT_LABELS = ["Sobre extra", "Carta sorpresa", "Descuento 10%", "Otra vez", "Mystery pack", "Nada 😅"];

export const createDefaultRoulette = (): RouletteState => ({
  title: "Ruleta",
  options: DEFAULT_LABELS.map((label, i) => ({ id: `o${i + 1}`, label, color: ROULETTE_COLORS[i % ROULETTE_COLORS.length].id })),
  speed: "normal",
  removeWinner: false,
  autoHide: false,
  restDeg: 0,
  spin: null,
  removed: [],
  history: [],
});

const COLOR_IDS = new Set<string>(ROULETTE_COLORS.map((c) => c.id));

export const cleanLabel = (raw: unknown) =>
  String(raw ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, ROULETTE_LABEL_MAX);

const normalizeOption = (raw: unknown, i: number): RouletteOption | null => {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const label = cleanLabel(r.label);
  if (!label) return null;
  const color = typeof r.color === "string" && COLOR_IDS.has(r.color) ? (r.color as RouletteColorId) : ROULETTE_COLORS[i % ROULETTE_COLORS.length].id;
  return { id: typeof r.id === "string" && r.id ? r.id.slice(0, 24) : `o${i + 1}`, label, color };
};

const normalizeOptions = (raw: unknown, max = ROULETTE_MAX) =>
  (Array.isArray(raw) ? raw : [])
    .map(normalizeOption)
    .filter((o): o is RouletteOption => Boolean(o))
    .slice(0, max);

const finite = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

const normalizeSpin = (raw: unknown): RouletteSpin | null => {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const options = normalizeOptions(r.options);
  if (typeof r.id !== "string" || typeof r.startedAt !== "string" || !options.length) return null;
  const winner = options.find((o) => o.id === r.winnerId);
  if (!winner) return null;
  return {
    id: r.id,
    startedAt: r.startedAt,
    durationMs: Math.min(20_000, Math.max(1_000, finite(r.durationMs, 8_000))),
    fromDeg: finite(r.fromDeg, 0),
    toDeg: finite(r.toDeg, 0),
    winnerId: winner.id,
    winnerLabel: winner.label,
    winnerColor: winner.color,
    options,
  };
};

export function normalizeRoulette(raw: unknown): RouletteState {
  const base = createDefaultRoulette();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Record<string, unknown>;
  const history = (Array.isArray(r.history) ? r.history : [])
    .map((h) => {
      if (!h || typeof h !== "object") return null;
      const x = h as Record<string, unknown>;
      const label = cleanLabel(x.label);
      if (!label || typeof x.at !== "string") return null;
      const color = typeof x.color === "string" && COLOR_IDS.has(x.color) ? (x.color as RouletteColorId) : "red";
      return { id: typeof x.id === "string" ? x.id : x.at, label, color, at: x.at };
    })
    .filter((h): h is RouletteResult => Boolean(h))
    .slice(0, ROULETTE_HISTORY_MAX);
  return {
    title: typeof r.title === "string" ? r.title.trim().slice(0, 40) : base.title,
    options: Array.isArray(r.options) ? normalizeOptions(r.options) : base.options,
    speed: typeof r.speed === "string" && r.speed in ROULETTE_SPEEDS ? (r.speed as RouletteSpeed) : base.speed,
    removeWinner: r.removeWinner === true,
    autoHide: r.autoHide === true,
    restDeg: finite(r.restDeg, 0),
    spin: normalizeSpin(r.spin),
    removed: normalizeOptions(r.removed, ROULETTE_MAX * 4),
    history,
  };
}

export function normalizeRouletteSnapshot(raw: unknown): LiveOverlayRoulette | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  return { ...normalizeRoulette(raw), visible: r.visible === true, shownAt: typeof r.shownAt === "string" ? r.shownAt : null };
}

// ─── Geometría ────────────────────────────────────────────────────────────
// Rebanadas iguales. La rebanada i ocupa [i·s, (i+1)·s) grados, a favor del reloj desde ARRIBA (donde está la flecha).
// Con la ruleta girada R grados, la flecha apunta al ángulo (−R mod 360) de la ruleta.

export const sliceDeg = (count: number) => 360 / Math.max(1, count);
export const mod360 = (deg: number) => ((deg % 360) + 360) % 360;

/** Índice de la rebanada bajo la flecha con la ruleta girada `rotation` grados. */
export const indexAtPointer = (rotation: number, count: number) => Math.floor(mod360(-rotation) / sliceDeg(count)) % Math.max(1, count);

/**
 * A dónde girar para caer en `winnerIndex`: `turns` vueltas completas + lo que falta para que la flecha quede DENTRO de
 * esa rebanada (`within` 0–1: qué tan adentro; se evita la orilla para que nunca se vea «en la raya»).
 */
export function targetRotation(fromDeg: number, winnerIndex: number, count: number, turns: number, within: number) {
  const s = sliceDeg(count);
  const inside = 0.18 + Math.min(1, Math.max(0, within)) * 0.64; // 18 %–82 % de la rebanada
  const pointerAt = (winnerIndex + inside) * s; // ángulo de la ruleta que debe quedar bajo la flecha
  const wanted = mod360(-pointerAt); // giro (mod 360) que lo logra
  const delta = mod360(wanted - mod360(fromDeg));
  return fromDeg + turns * 360 + delta;
}

/**
 * Curva del giro: arranca fuerte y frena largo y suave (como una ruleta de verdad). p 0–1 → avance 0–1.
 */
export function spinEase(p: number) {
  const t = Math.min(1, Math.max(0, p));
  return 1 - Math.pow(1 - t, 5);
}

/**
 * Al final se «asienta»: se pasa un poquito y regresa. En grados y siempre menor que la orilla que deja
 * `targetRotation` (18 % de la rebanada): nunca parece que cambió de opción.
 */
const settleDeg = (p: number, count: number) => (p > 0.86 ? Math.sin(((p - 0.86) / 0.14) * Math.PI) * Math.min(3, sliceDeg(count) * 0.12) : 0);

/** Giro y fase del momento `now` (hora del servidor). */
export function rouletteFrame(state: Pick<RouletteState, "restDeg" | "spin">, now: number) {
  const spin = state.spin;
  if (!spin) return { rotation: state.restDeg, phase: "idle" as const, progress: 0, sinceEnd: Infinity };
  const start = Date.parse(spin.startedAt);
  const elapsed = now - start;
  if (!Number.isFinite(elapsed) || elapsed < 0) return { rotation: spin.fromDeg, phase: "idle" as const, progress: 0, sinceEnd: Infinity };
  if (elapsed < spin.durationMs) {
    const p = elapsed / spin.durationMs;
    const rotation = spin.fromDeg + (spin.toDeg - spin.fromDeg) * spinEase(p) + settleDeg(p, spin.options.length);
    return { rotation, phase: "spinning" as const, progress: p, sinceEnd: -1 };
  }
  return { rotation: spin.toDeg, phase: "landed" as const, progress: 1, sinceEnd: elapsed - spin.durationMs };
}

/** ¿Sigue girando? (el servidor no deja girar otra vez a la mitad). */
export const isSpinning = (state: Pick<RouletteState, "spin">, now: number) =>
  Boolean(state.spin && now - Date.parse(state.spin.startedAt) < state.spin.durationMs);

/** Lista pegada (una opción por renglón; también separadas por coma si es UN renglón). */
export function parseOptionList(text: string): string[] {
  const lines = String(text ?? "").split(/\r?\n/);
  const parts = lines.length === 1 && lines[0].includes(",") ? lines[0].split(",") : lines;
  return parts
    .map((line) => cleanLabel(line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "")))
    .filter(Boolean)
    .slice(0, ROULETTE_MAX);
}
