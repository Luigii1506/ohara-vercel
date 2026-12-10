/**
 * Break de colores — tipos y cálculos puros (sin DB), compartidos por el
 * servidor, el overlay, el Live Desk y el teclado.
 *
 *   · 6 lugares, uno por color. Se venden como productos de Palmstreet
 *     ("Break Rojo", "Break Verde"…): la primera orden de cada color toma el
 *     lugar (ver lib/live-stream/colorBreak.ts).
 *   · Con los 6 vendidos sale "¡Mesa completa!" y empieza el juego: se abre
 *     una caja (24 sobres) y el color de la primera carta de cada sobre dice
 *     de quién es. El streamer suma +1 a ese color (Live Desk o Logitech).
 *   · Racha: 2 seguidos = "entrando en calor", 3+ = en llamas. Corona al que
 *     va ganando; cambio de líder con anuncio grande.
 *
 * Los sobres se guardan como historial (en orden): de ahí salen los
 * contadores, la racha, el líder y el "deshacer".
 */

export const COLOR_BREAK_COLORS = ["red", "green", "blue", "purple", "black", "yellow"] as const;
export type ColorBreakColor = (typeof COLOR_BREAK_COLORS)[number];

/** Sobres por caja. */
export const COLOR_BREAK_BOX_SIZE = 24;
/** Racha: a partir de cuántos seguidos se prende fuego. */
export const COLOR_BREAK_FIRE_STREAK = 3;
/** "Entrando en calor". */
export const COLOR_BREAK_WARM_STREAK = 2;

export type ColorBreakColorMeta = {
  label: string;
  /** Color principal (relleno del lugar). */
  hex: string;
  /** Tono oscuro (degradado / borde). */
  deep: string;
  /** Brillo (aura, partículas). */
  glow: string;
  /** Texto encima del relleno. */
  text: string;
  /** Palabra en el nombre del producto ("Break Rojo"). */
  words: string[];
};

/**
 * Colores del overlay. OJO chroma: el lienzo es magenta (#FF00FF), así que el
 * morado es un violeta azulado, lejos del magenta.
 */
export const COLOR_BREAK_META: Record<ColorBreakColor, ColorBreakColorMeta> = {
  red: { label: "Rojo", hex: "#FF3B3B", deep: "#9F1239", glow: "#FF8A7A", text: "#FFFFFF", words: ["rojo", "roja", "red"] },
  green: { label: "Verde", hex: "#22C55E", deep: "#14532D", glow: "#86EFAC", text: "#FFFFFF", words: ["verde", "green"] },
  blue: { label: "Azul", hex: "#2F7BFF", deep: "#1E3A8A", glow: "#93C5FD", text: "#FFFFFF", words: ["azul", "blue"] },
  purple: { label: "Morado", hex: "#7C4DFF", deep: "#3B0F8C", glow: "#B9A2FF", text: "#FFFFFF", words: ["morado", "morada", "purpura", "violeta", "purple"] },
  black: { label: "Negro", hex: "#2A2A2E", deep: "#000000", glow: "#D4D4D8", text: "#FFFFFF", words: ["negro", "negra", "black"] },
  yellow: { label: "Amarillo", hex: "#FFD60A", deep: "#B45309", glow: "#FFF3A3", text: "#0E0E0E", words: ["amarillo", "amarilla", "yellow"] },
};

export const isColorBreakColor = (value: unknown): value is ColorBreakColor =>
  COLOR_BREAK_COLORS.includes(value as ColorBreakColor);

const fold = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/**
 * Color de un producto del break ("Break Rojo", "BREAK - Amarillo 🟡"…) o null
 * si no es del break. Tiene que decir "break" y nombrar UN solo color.
 */
export function parseColorBreakProduct(productName: string | null | undefined): ColorBreakColor | null {
  if (!productName) return null;
  const name = fold(productName);
  if (!/\bbreak\b/.test(name)) return null;
  const found = COLOR_BREAK_COLORS.filter((color) =>
    COLOR_BREAK_META[color].words.some((word) => new RegExp(`\\b${word}\\b`).test(name))
  );
  return found.length === 1 ? found[0] : null;
}

/** Color por nombre o posición ("rojo", "red", "1"…) — para el teclado. */
export function resolveColorBreakColor(ref: unknown): ColorBreakColor | null {
  if (ref === null || ref === undefined) return null;
  const raw = fold(String(ref).trim());
  if (!raw) return null;
  if (isColorBreakColor(raw)) return raw;
  if (/^\d$/.test(raw)) return COLOR_BREAK_COLORS[Number(raw) - 1] ?? null;
  return COLOR_BREAK_COLORS.find((color) => COLOR_BREAK_META[color].words.includes(raw)) ?? null;
}

// ─── Estado que ve el overlay ─────────────────────────────────────────────

export type ColorBreakSeat = {
  color: ColorBreakColor;
  /** Quién compró el lugar (null = disponible). */
  username: string | null;
  avatarUrl: string | null;
  claimedAt: string | null;
  /** Sobres ganados. */
  count: number;
};

export type ColorBreakPack = { id: string; color: ColorBreakColor; at: string };

/** Lo último que pasó (el overlay lo anima una vez por id). */
export type ColorBreakEvent = {
  id: string;
  kind: "pack" | "undo" | "reset";
  color: ColorBreakColor | null;
  at: string;
  /** Racha del color después del sobre. */
  streak?: number;
  /** Nuevo líder único: a quién(es) les quitó la corona. */
  overtook?: ColorBreakColor[];
  /** Empató la cima (sin ganar la corona solo). */
  tied?: boolean;
  /** Le apagó la racha (≥3) a otro color. */
  broke?: { color: ColorBreakColor; streak: number } | null;
  /** Con este sobre se terminó la caja. */
  finished?: boolean;
};

export type LiveOverlayColorBreak = {
  /** En pantalla: el overlay solo muestra el juego. */
  active: boolean;
  /** Los 6 lugares, en el orden de COLOR_BREAK_COLORS. */
  seats: ColorBreakSeat[];
  /** Sobres abiertos, del primero al último. */
  packs: ColorBreakPack[];
  boxSize: number;
  /** Cuándo se llenó la mesa (anuncio "¡Mesa completa!"). */
  fullAt: string | null;
  event: ColorBreakEvent | null;
  /** Id del break actual (cambia con "Nuevo break"). */
  round: string;
};

// ─── Cálculos ─────────────────────────────────────────────────────────────

export function countPacks(packs: ColorBreakPack[]): Record<ColorBreakColor, number> {
  const counts = Object.fromEntries(COLOR_BREAK_COLORS.map((c) => [c, 0])) as Record<ColorBreakColor, number>;
  for (const pack of packs) counts[pack.color] += 1;
  return counts;
}

/** Colores con más sobres (empate = varios). Vacío si nadie lleva nada. */
export function leadersOf(counts: Record<ColorBreakColor, number>): ColorBreakColor[] {
  const top = Math.max(...COLOR_BREAK_COLORS.map((c) => counts[c]));
  if (top <= 0) return [];
  return COLOR_BREAK_COLORS.filter((c) => counts[c] === top);
}

/** Racha actual: el color de los últimos sobres seguidos y cuántos son. */
export function streakOf(packs: ColorBreakPack[]): { color: ColorBreakColor; length: number } | null {
  const last = packs[packs.length - 1];
  if (!last) return null;
  let length = 0;
  for (let i = packs.length - 1; i >= 0 && packs[i].color === last.color; i -= 1) length += 1;
  return { color: last.color, length };
}

/**
 * Qué significó el último sobre (comparando antes / después): racha,
 * cambio de líder, empate en la cima, racha apagada, caja terminada.
 */
export function describePack(
  before: ColorBreakPack[],
  color: ColorBreakColor,
  boxSize: number
): Omit<ColorBreakEvent, "id" | "kind" | "color" | "at"> {
  const after = [...before, { id: "", color, at: "" }];
  const leadersBefore = leadersOf(countPacks(before));
  const leadersAfter = leadersOf(countPacks(after));
  const streakBefore = streakOf(before);
  const streak = streakOf(after)?.length ?? 1;
  const soleLeaderNow = leadersAfter.length === 1 && leadersAfter[0] === color;
  const wasSoleLeader = leadersBefore.length === 1 && leadersBefore[0] === color;
  const overtook =
    soleLeaderNow && !wasSoleLeader ? leadersBefore.filter((c) => c !== color) : [];
  const tied = leadersAfter.length > 1 && leadersAfter.includes(color) && !leadersBefore.includes(color);
  const broke =
    streakBefore && streakBefore.color !== color && streakBefore.length >= COLOR_BREAK_FIRE_STREAK
      ? { color: streakBefore.color, streak: streakBefore.length }
      : null;
  return {
    streak,
    overtook,
    tied,
    broke,
    finished: after.length >= boxSize,
  };
}

/** Cómo va el juego (para pintar): contadores, líderes, racha, fase. */
export function colorBreakStatus(cb: LiveOverlayColorBreak) {
  const counts = countPacks(cb.packs);
  const leaders = leadersOf(counts);
  const streak = streakOf(cb.packs);
  const claimed = cb.seats.filter((seat) => seat.username).length;
  const opened = cb.packs.length;
  const finished = opened >= cb.boxSize;
  const phase: "selling" | "playing" | "finished" = finished
    ? "finished"
    : opened > 0 || claimed >= COLOR_BREAK_COLORS.length
      ? "playing"
      : "selling";
  return { counts, leaders, streak, claimed, opened, finished, phase };
}

export const createEmptyColorBreak = (): LiveOverlayColorBreak => ({
  active: false,
  seats: COLOR_BREAK_COLORS.map((color) => ({ color, username: null, avatarUrl: null, claimedAt: null, count: 0 })),
  packs: [],
  boxSize: COLOR_BREAK_BOX_SIZE,
  fullAt: null,
  event: null,
  round: "",
});

/** Normaliza lo que llegue por socket/fetch (estado viejo sin el campo, etc.). */
export function normalizeColorBreakSnapshot(raw: unknown): LiveOverlayColorBreak | null {
  if (!raw || typeof raw !== "object") return null;
  const cb = raw as Partial<LiveOverlayColorBreak>;
  const empty = createEmptyColorBreak();
  const seats = Array.isArray(cb.seats) ? cb.seats : [];
  return {
    active: cb.active === true,
    seats: empty.seats.map((seat) => {
      const found = seats.find((s) => s && s.color === seat.color);
      return found
        ? {
            color: seat.color,
            username: typeof found.username === "string" ? found.username : null,
            avatarUrl: typeof found.avatarUrl === "string" ? found.avatarUrl : null,
            claimedAt: typeof found.claimedAt === "string" ? found.claimedAt : null,
            count: typeof found.count === "number" ? found.count : 0,
          }
        : seat;
    }),
    packs: Array.isArray(cb.packs) ? cb.packs.filter((p) => p && isColorBreakColor(p.color)) : [],
    boxSize: typeof cb.boxSize === "number" && cb.boxSize > 0 ? cb.boxSize : COLOR_BREAK_BOX_SIZE,
    fullAt: typeof cb.fullAt === "string" ? cb.fullAt : null,
    event: cb.event && typeof cb.event === "object" && typeof cb.event.id === "string" ? cb.event : null,
    round: typeof cb.round === "string" ? cb.round : "",
  };
}
