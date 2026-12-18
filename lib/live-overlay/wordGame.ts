/**
 * «Adivina la palabra» — tipos y cálculos puros (sin DB), compartidos por el servidor, el overlay y el Live Desk.
 *
 *   · El dueño arma una lista de palabras (cada una con sus puntos y, si quiere, una pista o adivinanza; puede tener
 *     varias respuestas válidas: «Luffy / Monkey D Luffy»). Él dibuja en cámara, lee la adivinanza o solo da la pista.
 *   · El chat escribe. El PRIMERO que escribe la palabra se lleva sus puntos. Sin importar mayúsculas, acentos ni signos
 *     («LUFFY!!», «luffy», «Lúffy» valen); también si la escribe dentro de una frase («es luffy»).
 *   · Al atinar: festejo unos segundos y sale sola la siguiente (o espera al dueño si apagó «siguiente sola»).
 *   · Pistas: letras que se destapan (a mano con «Dar letra» o solas cada N segundos). Nunca más de la mitad.
 *   · «¡Casi!»: a quien le falta una letra se le avisa en el overlay (como skribbl.io).
 *   · Termina cuando el dueño quiere (gana el primer lugar) o cuando alguien llega a la meta de puntos.
 *
 * Lo que se guarda (`WordGameState`) trae las respuestas: SOLO lo ve el panel del dueño. El overlay recibe
 * `LiveOverlayWordGame` (palabra tapada, pistas ya programadas y la respuesta solo cuando alguien atina).
 */

export type WordMode = "draw" | "riddle" | "free";
export type WordPhase = "idle" | "playing" | "solved" | "waiting" | "finished";

export const WORD_MODE_META: Record<WordMode, { label: string; title: string; icon: string }> = {
  draw: { label: "Dibujo", title: "Adivina el dibujo", icon: "✏️" },
  riddle: { label: "Adivinanza", title: "Adivinanza", icon: "🧩" },
  free: { label: "Palabra", title: "Adivina la palabra", icon: "💬" },
};

export const WORD_POINTS_MAX = 100;
export const WORD_TARGET_MAX = 999;
export const WORD_LIST_MAX = 200;
/** Festejo después de que alguien atina, antes de la siguiente palabra. */
export const WORD_SOLVED_PAUSE_MS = 6500;
/** Nunca se destapan más de esta parte de las letras. */
export const WORD_HINT_MAX_SHARE = 0.5;

export type WordEntry = {
  id: string;
  /** Respuestas válidas (la primera es la que se enseña). */
  answers: string[];
  points: number;
  /** Pista o adivinanza (opcional; en dibujo casi siempre va vacía). */
  hint: string;
};

export type WordScore = {
  key: string;
  username: string;
  userId: string | null;
  avatarUrl: string | null;
  points: number;
  /** Palabras atinadas. */
  words: number;
  /** Atinadas seguidas (se corta cuando otra persona atina). */
  streak: number;
  lastAt: string;
};

export type WordAward = {
  id: string;
  wordId: string | null;
  key: string;
  username: string;
  userId: string | null;
  avatarUrl: string | null;
  points: number;
  at: string;
  manual: boolean;
};

export type WordSolved = {
  wordId: string;
  /** La respuesta (la primera de la lista). */
  word: string;
  /** Lo que escribió quien atinó. */
  text: string | null;
  key: string | null;
  username: string | null;
  avatarUrl: string | null;
  points: number;
  at: string;
  /** Nadie atinó: el dueño la pasó. */
  skipped: boolean;
  /** Segundos que tardó. */
  seconds: number | null;
};

export type WordEvent = {
  id: string;
  kind: "start" | "word" | "solved" | "skip" | "hint" | "award" | "undo" | "finish" | "close" | "reset";
  at: string;
  username?: string | null;
  avatarUrl?: string | null;
  points?: number;
  word?: string;
  /** Con esta palabra pasó al primer lugar. */
  tookLead?: boolean;
  streak?: number;
};

export type WordClose = { id: string; username: string; avatarUrl: string | null; at: string };

/** Lo que se guarda (columna JSON `LiveOverlayState.wordGame`). Trae respuestas: solo para el panel. */
export type WordGameState = {
  active: boolean;
  phase: WordPhase;
  /** Id del juego (cambia con «Juego nuevo»). */
  game: string;
  mode: WordMode;
  /** Título en el overlay (vacío = el del modo). */
  title: string;
  /** Meta de puntos (null = termina cuando el dueño quiera). */
  target: number | null;
  /** Mostrar las rayitas de la palabra (_ _ _ _). */
  showMask: boolean;
  /** Destapar una letra cada N segundos (0 = solo a mano). */
  autoHintSec: number;
  /** Al atinar, la siguiente sale sola. */
  autoNext: boolean;
  defaultPoints: number;
  words: WordEntry[];
  /** Ids ya jugados (atinados o pasados), en orden. */
  played: string[];
  currentId: string | null;
  startedAt: string | null;
  /** Letras dadas a mano (horas) en la palabra actual. */
  manualHints: string[];
  solved: WordSolved | null;
  nextAt: string | null;
  scores: WordScore[];
  log: WordAward[];
  close: WordClose[];
  event: WordEvent | null;
  finishedAt: string | null;
};

/** Lo que pinta el overlay (sin respuestas de palabras que siguen en juego). */
export type LiveOverlayWordGame = {
  active: boolean;
  phase: WordPhase;
  game: string;
  mode: WordMode;
  title: string;
  target: number | null;
  /** Palabra N (de las que se han jugado, la actual incluida). */
  number: number;
  total: number;
  current: {
    id: string;
    /** Una entrada por carácter: null = letra tapada; si no, el carácter (espacio, guion…). */
    mask: (string | null)[];
    /** Letras que se destapan a su hora (`at`), en orden. */
    hints: { i: number; ch: string; at: string }[];
    showMask: boolean;
    hint: string;
    points: number;
    startedAt: string;
  } | null;
  solved: WordSolved | null;
  nextAt: string | null;
  scores: WordScore[];
  close: WordClose[];
  event: WordEvent | null;
  finishedAt: string | null;
};

export const createEmptyWordGame = (): WordGameState => ({
  active: false,
  phase: "idle",
  game: "",
  mode: "free",
  title: "",
  target: null,
  showMask: true,
  autoHintSec: 0,
  autoNext: true,
  defaultPoints: 1,
  words: [],
  played: [],
  currentId: null,
  startedAt: null,
  manualHints: [],
  solved: null,
  nextAt: null,
  scores: [],
  log: [],
  close: [],
  event: null,
  finishedAt: null,
});

// ─── Texto ────────────────────────────────────────────────────────────────

/** Minúsculas, sin acentos ni signos, espacios simples: «¡Lúffy, el Rey!» → «luffy el rey». */
export const normalizeGuess = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** «luffyyy» → «lufy» (sin letras repetidas seguidas). */
const flatten = (value: string) => value.replace(/(.)\1+/g, "$1");

function distance(a: string, b: string, cap: number) {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    let best = row[0];
    for (let j = 1; j <= b.length; j += 1) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, row[j]);
    }
    if (best > cap) return cap + 1;
    prev = row;
  }
  return prev[b.length];
}

/**
 * ¿Este mensaje atina la palabra? `hit` = la escribió (sola o dentro de una frase, junta o separada);
 * `close` = le faltó/sobró/cambió UNA letra (dos en palabras de 9+ letras).
 */
export function matchGuess(text: string | null | undefined, answers: string[]): "hit" | "close" | null {
  const msg = normalizeGuess(text ?? "");
  if (!msg) return null;
  const padded = ` ${msg} `;
  const msgSquash = msg.replace(/\s+/g, "");
  let close = false;
  for (const answer of answers) {
    const ans = normalizeGuess(answer);
    if (!ans) continue;
    const ansSquash = ans.replace(/\s+/g, "");
    if (msg === ans || padded.includes(` ${ans} `) || msgSquash === ansSquash) return "hit";
    // Letras estiradas del chat («LUFFYYYY», «zoroooo»): se comparan sin repetidas.
    const ansFlat = flatten(ansSquash);
    if (flatten(msgSquash) === ansFlat) return "hit";
    const pieces = msg.split(" ");
    const size = ans.split(" ").length;
    for (let i = 0; i + size <= pieces.length; i += 1) {
      if (flatten(pieces.slice(i, i + size).join("")) === ansFlat) return "hit";
    }
    if (ansSquash.length >= 4) {
      const cap = ansSquash.length >= 9 ? 2 : 1;
      if (distance(msgSquash, ansSquash, cap) <= cap) close = true;
      // «es luffi» → mira cada pedazo del tamaño de la respuesta.
      const words = msg.split(" ");
      const size = ans.split(" ").length;
      for (let i = 0; !close && i + size <= words.length; i += 1) {
        if (distance(words.slice(i, i + size).join(""), ansSquash, cap) <= cap) close = true;
      }
    }
  }
  return close ? "close" : null;
}

/**
 * Lista escrita por el dueño, una por renglón: `respuesta[/otra] [| puntos] [| pista]`.
 *   Luffy / Monkey D Luffy | 3 | El capitán del sombrero de paja
 *   Zoro | 2
 *   Sanji
 */
export function parseWordList(text: string, defaultPoints: number, makeId: () => string): WordEntry[] {
  const out: WordEntry[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const [wordPart, ...rest] = line.split("|").map((s) => s.trim());
    const answers = wordPart
      .split("/")
      .map((s) => s.trim().slice(0, 60))
      .filter((s) => normalizeGuess(s));
    if (!answers.length) continue;
    let points: number | null = null;
    const hintParts: string[] = [];
    for (const part of rest) {
      if (points === null && /^\d+$/.test(part)) points = Number(part);
      else if (part) hintParts.push(part);
    }
    const hint = hintParts.join(" | ");
    out.push({ id: makeId(), answers, points: clampPoints(points ?? defaultPoints), hint: hint.slice(0, 200) });
    if (out.length >= WORD_LIST_MAX) break;
  }
  return out;
}

/** La lista de vuelta a texto (para editarla). */
export const wordListToText = (words: WordEntry[]) =>
  words.map((w) => [w.answers.join(" / "), String(w.points), w.hint].filter((p, i) => i < 2 || p).join(" | ")).join("\n");

export const clampPoints = (n: number) => Math.min(WORD_POINTS_MAX, Math.max(1, Math.round(Number.isFinite(n) ? n : 1)));

// ─── Estado ───────────────────────────────────────────────────────────────

export const currentWord = (game: Pick<WordGameState, "words" | "currentId">) =>
  game.currentId ? game.words.find((w) => w.id === game.currentId) ?? null : null;

/** La siguiente sin jugar (en el orden de la lista). */
export const nextWord = (game: Pick<WordGameState, "words" | "played" | "currentId">) =>
  game.words.find((w) => w.id !== game.currentId && !game.played.includes(w.id)) ?? null;

export const remainingWords = (game: Pick<WordGameState, "words" | "played" | "currentId">) =>
  game.words.filter((w) => w.id !== game.currentId && !game.played.includes(w.id)).length;

/** Tabla ordenada: más puntos, luego quien llegó primero a ellos. */
export const sortScores = (scores: WordScore[]) =>
  [...scores].sort((a, b) => b.points - a.points || Date.parse(a.lastAt) - Date.parse(b.lastAt));

function seededOrder(seed: string, n: number) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i -= 1) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    const j = h % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

// Con RegExp(): el target de TS no acepta el flag /u literal.
const LETTER_RE = new RegExp("[\\p{L}\\p{N}]", "u");
const isLetter = (ch: string) => LETTER_RE.test(ch);

/** Letras destapadas de la palabra actual: a mano + solas cada N s. Siempre las mismas posiciones (por id). */
export function hintSchedule(game: WordGameState, word: WordEntry): { i: number; ch: string; at: string }[] {
  if (!game.startedAt) return [];
  const label = word.answers[0];
  const chars = Array.from(label);
  const letters = chars.map((ch, i) => (isLetter(ch) ? i : -1)).filter((i) => i >= 0);
  const max = Math.floor(letters.length * WORD_HINT_MAX_SHARE);
  if (max <= 0) return [];
  const times = [...game.manualHints];
  if (game.autoHintSec > 0) {
    const start = Date.parse(game.startedAt);
    for (let k = 1; k <= max; k += 1) times.push(new Date(start + k * game.autoHintSec * 1000).toISOString());
  }
  times.sort();
  const order = seededOrder(word.id, letters.length).map((k) => letters[k]);
  return times.slice(0, max).map((at, k) => ({ i: order[k], ch: chars[order[k]], at }));
}

/** Para el overlay: sin respuestas de lo que sigue en juego. */
export function publicWordGame(game: WordGameState): LiveOverlayWordGame {
  const word = currentWord(game);
  const playing = game.phase === "playing" && word && game.startedAt;
  return {
    active: game.active,
    phase: game.phase,
    game: game.game,
    mode: game.mode,
    title: game.title || WORD_MODE_META[game.mode].title,
    target: game.target,
    number: game.played.length + (playing ? 1 : 0),
    total: game.words.length,
    current: playing
      ? {
          id: word.id,
          mask: Array.from(word.answers[0]).map((ch) => (isLetter(ch) ? null : ch)),
          hints: hintSchedule(game, word),
          showMask: game.showMask,
          hint: word.hint,
          points: word.points,
          startedAt: game.startedAt!,
        }
      : null,
    solved: game.phase === "solved" || game.phase === "finished" || game.phase === "waiting" ? game.solved : null,
    nextAt: game.phase === "solved" ? game.nextAt : null,
    scores: sortScores(game.scores).slice(0, 30),
    close: game.close.slice(-4),
    event: game.event,
    finishedAt: game.finishedAt,
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);

/** Lo guardado (o lo que llegue) a la forma completa. */
export function normalizeWordGameState(raw: unknown): WordGameState | null {
  if (!isRecord(raw)) return null;
  const base = createEmptyWordGame();
  const mode = raw.mode === "draw" || raw.mode === "riddle" || raw.mode === "free" ? raw.mode : base.mode;
  const phase = ["idle", "playing", "solved", "waiting", "finished"].includes(String(raw.phase)) ? (raw.phase as WordPhase) : base.phase;
  return {
    ...base,
    ...(raw as Partial<WordGameState>),
    mode,
    phase,
    words: Array.isArray(raw.words) ? (raw.words as WordEntry[]).filter((w) => isRecord(w) && Array.isArray(w.answers)) : [],
    played: Array.isArray(raw.played) ? (raw.played as string[]) : [],
    manualHints: Array.isArray(raw.manualHints) ? (raw.manualHints as string[]) : [],
    scores: Array.isArray(raw.scores) ? (raw.scores as WordScore[]) : [],
    log: Array.isArray(raw.log) ? (raw.log as WordAward[]) : [],
    close: Array.isArray(raw.close) ? (raw.close as WordClose[]) : [],
  };
}

/** El overlay: lo que llegue por socket/fetch a la forma completa (o null). */
export function normalizeWordGameSnapshot(raw: unknown): LiveOverlayWordGame | null {
  if (!isRecord(raw)) return null;
  return {
    active: raw.active === true,
    phase: ["idle", "playing", "solved", "waiting", "finished"].includes(String(raw.phase)) ? (raw.phase as WordPhase) : "idle",
    game: String(raw.game ?? ""),
    mode: raw.mode === "draw" || raw.mode === "riddle" ? raw.mode : "free",
    title: String(raw.title ?? ""),
    target: typeof raw.target === "number" ? raw.target : null,
    number: typeof raw.number === "number" ? raw.number : 0,
    total: typeof raw.total === "number" ? raw.total : 0,
    current: isRecord(raw.current) ? (raw.current as LiveOverlayWordGame["current"]) : null,
    solved: isRecord(raw.solved) ? (raw.solved as WordSolved) : null,
    nextAt: typeof raw.nextAt === "string" ? raw.nextAt : null,
    scores: Array.isArray(raw.scores) ? (raw.scores as WordScore[]) : [],
    close: Array.isArray(raw.close) ? (raw.close as WordClose[]) : [],
    event: isRecord(raw.event) ? (raw.event as WordEvent) : null,
    finishedAt: typeof raw.finishedAt === "string" ? raw.finishedAt : null,
  };
}
