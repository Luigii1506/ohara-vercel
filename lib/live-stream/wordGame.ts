import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import {
  WORD_LIST_MAX,
  WORD_SOLVED_PAUSE_MS,
  WORD_TARGET_MAX,
  clampPoints,
  createEmptyWordGame,
  currentWord,
  matchGuess,
  nextWord,
  normalizeWordGameState,
  parseWordList,
  publicWordGame,
  sortScores,
  type LiveOverlayWordGame,
  type WordEntry,
  type WordGameState,
  type WordMode,
  type WordScore,
} from "@/lib/live-overlay/wordGame";
import { recordGameResult } from "./gameLog";
import { PALMSTREET_SELLER_ID } from "./vips";

/**
 * «Adivina la palabra» (servidor). Vive en LiveOverlayState.wordGame (JSON). Reglas en lib/live-overlay/wordGame.ts.
 *
 *   idle     → armando la lista
 *   playing  → una palabra en juego: el chat escribe (applyWordGuesses desde la ingesta)
 *   solved   → alguien atinó (o el dueño la pasó): festejo; a `nextAt` sale sola la siguiente (settleWordGame)
 *   waiting  → no quedan palabras (o «siguiente sola» apagado): espera al dueño
 *   finished → ganador (el dueño terminó o alguien llegó a la meta)
 *
 * No hay cron: `settleWordGame` corre al leer el overlay/panel y con cada lote del chat.
 */

export class WordGameError extends Error {
  constructor(
    message: string,
    readonly status = 400
  ) {
    super(message);
    this.name = "WordGameError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

const newId = () => randomUUID().slice(0, 12);
const iso = (ms = Date.now()) => new Date(ms).toISOString();

const readGame = (raw: unknown): WordGameState => normalizeWordGameState(raw) ?? createEmptyWordGame();

/** Lee → cambia → guarda sin pisar otra escritura (mismo esquema que el duelo). `mutate` puede correr más de una vez. */
async function updateWordGame(
  token: string,
  mutate: (game: WordGameState) => boolean | void | Promise<boolean | void>
): Promise<{ game: WordGameState; changed: boolean }> {
  for (let attempt = 0; ; attempt += 1) {
    const row = await prisma.liveOverlayState.findUnique({ where: { token }, select: { wordGame: true, updatedAt: true } });
    const game = readGame(row?.wordGame);
    const phaseBefore = game.phase;
    const result = await mutate(game);
    if (result === false) return { game, changed: false };
    const json = game as unknown as Prisma.InputJsonValue;
    if (!row || attempt >= 6) {
      await prisma.liveOverlayState.upsert({
        where: { token },
        create: { token, counters: [] as unknown as Prisma.InputJsonValue, wordGame: json },
        update: { wordGame: json },
      });
      await logFinished(token, phaseBefore, game);
      return { game, changed: true };
    }
    const written = await prisma.liveOverlayState.updateMany({ where: { token, updatedAt: row.updatedAt }, data: { wordGame: json } });
    if (written.count > 0) {
      await logFinished(token, phaseBefore, game);
      return { game, changed: true };
    }
    await new Promise((resolve) => setTimeout(resolve, 10 + Math.random() * 40));
  }
}

/** Al terminar un juego queda su podio en la historia del live (rivalidades, apuestas de Ohara chan). */
async function logFinished(token: string, phaseBefore: WordGameState["phase"], game: WordGameState) {
  if (phaseBefore === "finished" || game.phase !== "finished") return;
  const podium = sortScores(game.scores)
    .slice(0, 3)
    .map((s) => ({ username: s.username, userId: s.userId, points: s.points, words: s.words }));
  await recordGameResult(token, game.finishedAt ?? iso(), {
    game: "word",
    title: game.title,
    winner: podium[0] ? { username: podium[0].username, userId: podium[0].userId } : null,
    podium,
    words: game.played.length,
  });
}

const isDue = (game: WordGameState, now = Date.now()) =>
  game.phase === "solved" && Boolean(game.nextAt) && Date.parse(game.nextAt!) <= now;

// ─── Pasos del juego (sobre el estado en memoria) ─────────────────────────

function startWord(game: WordGameState, word: WordEntry) {
  game.phase = "playing";
  game.currentId = word.id;
  game.startedAt = iso();
  game.manualHints = [];
  game.solved = null;
  game.nextAt = null;
  game.close = [];
  game.event = { id: newId(), kind: "word", at: iso(), points: word.points };
}

/** Pasa a la siguiente palabra (o a «esperando» si ya no hay). */
function advance(game: WordGameState) {
  const word = nextWord(game);
  if (word) startWord(game, word);
  else {
    game.phase = "waiting";
    game.currentId = null;
    game.nextAt = null;
  }
}

type Who = { userId: string | null; username: string; avatarUrl: string | null };
const keyOf = (who: { userId: string | null; username: string }) =>
  who.userId ? who.userId : `name:${who.username.replace(/^@+/, "").trim().toLowerCase()}`;

/** Suma puntos a alguien; devuelve si con esto pasó al primer lugar. */
function addPoints(game: WordGameState, who: Who, points: number, opts: { manual: boolean; wordId: string | null }) {
  const key = keyOf(who);
  const leaderBefore = sortScores(game.scores)[0]?.key ?? null;
  let score = game.scores.find((s) => s.key === key);
  if (!score) {
    score = { key, username: who.username.replace(/^@+/, ""), userId: who.userId, avatarUrl: who.avatarUrl, points: 0, words: 0, streak: 0, lastAt: iso() };
    game.scores.push(score);
  }
  if (who.avatarUrl) score.avatarUrl = who.avatarUrl;
  score.points = Math.max(0, score.points + points);
  score.lastAt = iso();
  if (opts.wordId) {
    score.words += 1;
    for (const s of game.scores) s.streak = s.key === key ? s.streak + 1 : 0;
  }
  game.scores = game.scores.filter((s) => s.points > 0 || s.key === key);
  game.log.push({ id: newId(), wordId: opts.wordId, key, username: score.username, userId: who.userId, avatarUrl: score.avatarUrl, points, at: iso(), manual: opts.manual });
  if (game.log.length > 300) game.log = game.log.slice(-300);
  const leaderAfter = sortScores(game.scores)[0]?.key ?? null;
  return { score, tookLead: leaderAfter === key && leaderBefore !== key && score.points > 0 };
}

/** Alguien atinó la palabra actual. */
function solve(game: WordGameState, who: Who, text: string | null, manual: boolean) {
  const word = currentWord(game);
  if (!word || game.phase !== "playing") return;
  const { score, tookLead } = addPoints(game, who, word.points, { manual, wordId: word.id });
  game.played.push(word.id);
  const seconds = game.startedAt ? Math.max(0, Math.round((Date.now() - Date.parse(game.startedAt)) / 1000)) : null;
  game.solved = {
    wordId: word.id,
    word: word.answers[0],
    text: text ? text.slice(0, 120) : null,
    key: score.key,
    username: score.username,
    avatarUrl: score.avatarUrl,
    points: word.points,
    at: iso(),
    skipped: false,
    seconds,
  };
  const base = { username: score.username, avatarUrl: score.avatarUrl, points: word.points, word: word.answers[0], tookLead, streak: score.streak };
  if (game.target && score.points >= game.target) {
    finish(game, { ...base });
    return;
  }
  game.phase = "solved";
  game.nextAt = game.autoNext && nextWord(game) ? iso(Date.now() + WORD_SOLVED_PAUSE_MS) : null;
  game.event = { id: newId(), kind: "solved", at: iso(), ...base };
}

function finish(game: WordGameState, extra: Partial<NonNullable<WordGameState["event"]>> = {}) {
  game.phase = "finished";
  game.nextAt = null;
  game.finishedAt = iso();
  const winner = sortScores(game.scores)[0];
  game.event = {
    id: newId(),
    kind: "finish",
    at: iso(),
    ...extra,
    // En el anuncio final manda el ganador (primer lugar), no quien atinó la última.
    username: winner?.username ?? extra.username ?? null,
    avatarUrl: winner?.avatarUrl ?? extra.avatarUrl ?? null,
    points: winner?.points ?? 0,
  };
}

// ─── Lectura ──────────────────────────────────────────────────────────────

/** Si ya pasó el festejo, sale la siguiente palabra. Idempotente. */
export async function settleWordGame(token: string): Promise<boolean> {
  const { changed } = await updateWordGame(token, (game) => {
    if (!isDue(game)) return false;
    advance(game);
  });
  return changed;
}

/** El juego tal como lo pinta el overlay (+ firma), o null si nunca se usó. */
export async function getOverlayWordGame(
  token: string,
  preloadedRaw?: unknown
): Promise<{ wordGame: LiveOverlayWordGame; signature: string } | null> {
  let raw =
    preloadedRaw !== undefined
      ? preloadedRaw
      : (await prisma.liveOverlayState.findUnique({ where: { token }, select: { wordGame: true } }))?.wordGame;
  if (!raw) return null;
  let game = readGame(raw);
  if (isDue(game)) {
    await settleWordGame(token).catch(() => false);
    raw = (await prisma.liveOverlayState.findUnique({ where: { token }, select: { wordGame: true } }))?.wordGame;
    game = readGame(raw);
  }
  const wordGame = publicWordGame(game);
  const signature = createHash("sha1").update(JSON.stringify(wordGame)).digest("hex").slice(0, 10);
  return { wordGame, signature };
}

/** Todo (con respuestas) para el panel del dueño. */
export async function getWordGameForOwner(token: string): Promise<WordGameState> {
  await settleWordGame(token).catch(() => false);
  const row = await prisma.liveOverlayState.findUnique({ where: { token }, select: { wordGame: true } });
  return readGame(row?.wordGame);
}

// ─── Acciones del panel ───────────────────────────────────────────────────

export async function setWordGameActive(token: string, active: boolean | "toggle") {
  return updateWordGame(token, (game) => {
    game.active = active === "toggle" ? !game.active : active;
  });
}

export async function setWordGameSettings(
  token: string,
  patch: { mode?: unknown; title?: unknown; target?: unknown; showMask?: unknown; autoHintSec?: unknown; autoNext?: unknown; defaultPoints?: unknown }
) {
  return updateWordGame(token, (game) => {
    if (patch.mode === "draw" || patch.mode === "riddle" || patch.mode === "free") game.mode = patch.mode as WordMode;
    if (typeof patch.title === "string") game.title = patch.title.trim().slice(0, 40);
    if (patch.target !== undefined) {
      const n = Number(patch.target);
      game.target = patch.target === null || patch.target === "" || !Number.isFinite(n) || n <= 0 ? null : Math.min(WORD_TARGET_MAX, Math.round(n));
      // Si alguien ya llegó a la nueva meta, gana.
      const leader = sortScores(game.scores)[0];
      if (game.target && leader && leader.points >= game.target && game.phase !== "idle" && game.phase !== "finished") finish(game);
    }
    if (typeof patch.showMask === "boolean") game.showMask = patch.showMask;
    if (patch.autoHintSec !== undefined) {
      const n = Number(patch.autoHintSec);
      game.autoHintSec = Number.isFinite(n) && n > 0 ? Math.min(600, Math.max(5, Math.round(n))) : 0;
    }
    if (typeof patch.autoNext === "boolean") {
      game.autoNext = patch.autoNext;
      if (game.phase === "solved") game.nextAt = patch.autoNext && nextWord(game) ? iso(Date.now() + 2500) : null;
    }
    if (patch.defaultPoints !== undefined) game.defaultPoints = clampPoints(Number(patch.defaultPoints));
  });
}

/** Cambia la lista (texto, un renglón por palabra). Lo ya jugado y la palabra en juego se conservan. */
export async function setWordList(token: string, text: string) {
  if (typeof text !== "string") throw new WordGameError("Falta la lista");
  return updateWordGame(token, (game) => {
    const parsed = parseWordList(text, game.defaultPoints, newId);
    // Conserva el id de lo que ya existía (misma respuesta): así lo jugado no se vuelve a jugar.
    const byAnswer = new Map(game.words.map((w) => [w.answers[0].toLowerCase(), w]));
    const current = currentWord(game);
    const words = parsed.map((w) => {
      const prev = byAnswer.get(w.answers[0].toLowerCase());
      return prev ? { ...w, id: prev.id } : w;
    });
    // La que está en juego no se puede quitar a medias.
    if (current && game.phase === "playing" && !words.some((w) => w.id === current.id)) words.unshift(current);
    game.words = words.slice(0, WORD_LIST_MAX);
    if (game.phase === "waiting" && nextWord(game) && game.autoNext) advance(game);
  });
}

export async function shuffleWordList(token: string) {
  return updateWordGame(token, (game) => {
    const fixed = game.words.filter((w) => w.id === game.currentId || game.played.includes(w.id));
    const rest = game.words.filter((w) => !fixed.includes(w));
    for (let i = rest.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    game.words = [...fixed, ...rest];
  });
}

/** Juego nuevo: puntos en cero, la lista vuelve a empezar y sale la primera palabra. */
export async function startWordGame(token: string) {
  return updateWordGame(token, (game) => {
    if (!game.words.length) throw new WordGameError("Primero agrega palabras a la lista");
    game.game = newId();
    game.active = true;
    game.played = [];
    game.scores = [];
    game.log = [];
    game.close = [];
    game.solved = null;
    game.finishedAt = null;
    game.currentId = null;
    startWord(game, game.words[0]);
    game.event = { id: newId(), kind: "start", at: iso(), points: game.words[0].points };
  });
}

/** Juega una palabra en especial (o la siguiente). */
export async function playWord(token: string, wordId?: string | null) {
  return updateWordGame(token, (game) => {
    if (game.phase === "finished" || game.phase === "idle") throw new WordGameError("Primero empieza el juego");
    const word = wordId ? game.words.find((w) => w.id === wordId) : nextWord(game);
    if (!word) throw new WordGameError("Ya no quedan palabras: agrega más a la lista");
    // La que estaba en juego sin atinar regresa a la lista (no cuenta como jugada).
    game.played = game.played.filter((id) => id !== word.id);
    startWord(game, word);
  });
}

/** Nadie atina: se enseña la palabra y sigue la otra. */
export async function skipWord(token: string) {
  return updateWordGame(token, (game) => {
    const word = currentWord(game);
    if (!word || game.phase !== "playing") throw new WordGameError("No hay palabra en juego");
    game.played.push(word.id);
    game.solved = { wordId: word.id, word: word.answers[0], text: null, key: null, username: null, avatarUrl: null, points: 0, at: iso(), skipped: true, seconds: null };
    game.phase = "solved";
    game.nextAt = game.autoNext && nextWord(game) ? iso(Date.now() + WORD_SOLVED_PAUSE_MS - 2000) : null;
    game.event = { id: newId(), kind: "skip", at: iso(), word: word.answers[0] };
  });
}

/** Siguiente palabra ya (sin esperar el festejo). */
export async function nextWordNow(token: string) {
  return updateWordGame(token, (game) => {
    if (game.phase === "playing") throw new WordGameError("Todavía hay una palabra en juego: pásala o espera a que la atinen");
    if (game.phase !== "solved" && game.phase !== "waiting") throw new WordGameError("Primero empieza el juego");
    if (!nextWord(game)) throw new WordGameError("Ya no quedan palabras: agrega más o termina el juego");
    advance(game);
  });
}

/** Destapa una letra. */
export async function giveWordHint(token: string) {
  return updateWordGame(token, (game) => {
    if (game.phase !== "playing") throw new WordGameError("No hay palabra en juego");
    game.manualHints.push(iso());
    game.event = { id: newId(), kind: "hint", at: iso() };
  });
}

/** Datos de alguien del chat por su usuario (foto e id del mensaje más reciente). */
async function findChatter(username: string): Promise<Who> {
  const name = username.replace(/^@+/, "").trim();
  if (!name) throw new WordGameError("Falta el usuario");
  const row = await prisma.liveStreamEvent.findFirst({
    where: { kind: "chat", username: { equals: name, mode: "insensitive" } },
    orderBy: { id: "desc" },
    select: { userId: true, username: true, avatarUrl: true },
  });
  return { userId: row?.userId ?? null, username: row?.username ?? name, avatarUrl: row?.avatarUrl ?? null };
}

/**
 * Puntos a mano. `solve` = darle la palabra en juego a esa persona (el chat la escribió distinto y no la agarró);
 * si no, suma/resta `points` (corrección).
 */
export async function awardWordPoints(token: string, input: { key?: unknown; username?: unknown; points?: unknown; solve?: unknown }) {
  const existingKey = typeof input.key === "string" ? input.key : null;
  let who: Who | null = null;
  if (!existingKey) who = await findChatter(String(input.username ?? ""));
  return updateWordGame(token, (game) => {
    const target = existingKey ? game.scores.find((s) => s.key === existingKey) : null;
    const person: Who | null = target ? { userId: target.userId, username: target.username, avatarUrl: target.avatarUrl } : who;
    if (!person) throw new WordGameError("No encontré a esa persona en la tabla");
    if (input.solve === true) {
      if (game.phase !== "playing") throw new WordGameError("No hay palabra en juego");
      solve(game, person, null, true);
      return;
    }
    const points = Math.round(Number(input.points));
    if (!Number.isFinite(points) || points === 0 || Math.abs(points) > 100) throw new WordGameError("Puntos inválidos");
    const { score, tookLead } = addPoints(game, person, points, { manual: true, wordId: null });
    game.event = { id: newId(), kind: "award", at: iso(), username: score.username, avatarUrl: score.avatarUrl, points, tookLead };
    if (game.target && points > 0 && score.points >= game.target && game.phase !== "idle" && game.phase !== "finished") finish(game);
  });
}

/** Deshace los últimos puntos. Si eran los de la palabra que se acaba de atinar, esa palabra vuelve a jugarse. */
export async function undoWordGame(token: string) {
  return updateWordGame(token, (game) => {
    const last = game.log.pop();
    if (!last) throw new WordGameError("No hay nada que deshacer");
    const score = game.scores.find((s) => s.key === last.key);
    if (score) {
      score.points = Math.max(0, score.points - last.points);
      if (last.wordId) {
        score.words = Math.max(0, score.words - 1);
        score.streak = Math.max(0, score.streak - 1);
      }
    }
    game.scores = game.scores.filter((s) => s.points > 0);
    if (last.wordId && game.solved?.wordId === last.wordId && (game.phase === "solved" || game.phase === "finished" || game.phase === "waiting")) {
      // Vuelve a jugarse esa palabra (sin perder el tiempo que ya llevaba).
      game.played = game.played.filter((id) => id !== last.wordId);
      game.currentId = last.wordId;
      game.phase = "playing";
      game.solved = null;
      game.nextAt = null;
      game.finishedAt = null;
    }
    game.event = { id: newId(), kind: "undo", at: iso(), username: last.username, points: -last.points };
  });
}

export async function finishWordGame(token: string) {
  return updateWordGame(token, (game) => {
    if (game.phase === "idle") throw new WordGameError("El juego no ha empezado");
    if (!game.scores.length) throw new WordGameError("Nadie tiene puntos todavía");
    finish(game);
  });
}

/** Regresa del final a seguir jugando (se terminó por error). */
export async function resumeWordGame(token: string) {
  return updateWordGame(token, (game) => {
    if (game.phase !== "finished") throw new WordGameError("El juego no ha terminado");
    game.finishedAt = null;
    game.solved = null;
    advance(game);
  });
}

/** Borra puntos y vuelve a armar (la lista se queda). */
export async function resetWordGame(token: string) {
  return updateWordGame(token, (game) => {
    const keep = { words: game.words, mode: game.mode, title: game.title, target: game.target, showMask: game.showMask, autoHintSec: game.autoHintSec, autoNext: game.autoNext, defaultPoints: game.defaultPoints, active: game.active };
    Object.assign(game, createEmptyWordGame(), keep, { event: { id: newId(), kind: "reset", at: iso() } });
  });
}

// ─── Chat ─────────────────────────────────────────────────────────────────

export type WordGuessMessage = { userId: string | null; username: string; avatarUrl: string | null; text: string };

/**
 * Revisa los mensajes nuevos del chat (en orden): el PRIMERO que atina se lleva la palabra. Los «¡Casi!» se avisan.
 * Devuelve si cambió algo (para empujar el overlay).
 */
export async function applyWordGuesses(token: string, messages: WordGuessMessage[]): Promise<boolean> {
  const candidates = messages.filter((m) => m.username && m.text && m.userId !== PALMSTREET_SELLER_ID);
  if (!candidates.length) return false;
  // Lectura rápida: sin palabra en juego no se escribe nada.
  const row = await prisma.liveOverlayState.findUnique({ where: { token }, select: { wordGame: true } });
  const peek = readGame(row?.wordGame);
  if (!peek.active || (peek.phase !== "playing" && !isDue(peek))) return false;

  const { changed } = await updateWordGame(token, (game) => {
    let touched = false;
    if (isDue(game)) {
      advance(game);
      touched = true;
    }
    if (!game.active || game.phase !== "playing") return touched;
    const word = currentWord(game);
    if (!word) return touched;
    for (const m of candidates) {
      const result = matchGuess(m.text, word.answers);
      if (result === "hit") {
        solve(game, { userId: m.userId, username: m.username, avatarUrl: m.avatarUrl }, m.text, false);
        return true;
      }
      if (result === "close") {
        const name = m.username.replace(/^@+/, "");
        const recent = game.close.some((c) => c.username === name && Date.now() - Date.parse(c.at) < 8000);
        if (!recent) {
          game.close = [...game.close, { id: newId(), username: name, avatarUrl: m.avatarUrl, at: iso() }].slice(-6);
          touched = true;
        }
      }
    }
    return touched;
  });
  return changed;
}

export type { WordScore };
