/**
 * Giveaway de fichas (dueño 2026-12-30), lo que comparten el servidor, Studio y el overlay. Puro.
 *
 * El dueño lo prende en Studio → Giveaway con cuántos ganan y cuánto dura. Mientras está abierto, quien escribe «!ficha» en el chat participa, SOLO si
 * ya vinculó su cuenta de Ohara con la de Palmstreet. Al acabarse el tiempo se sortea solo y cada ganador recibe una ficha para jugar.
 */

export const GIVEAWAY_COMMAND = "!ficha";
// También «¡ficha» (el teclado en español lo pone fácil) y «!fichas».
const COMMAND_RE = /^\s*[!¡]\s*fichas?(?![a-zà-öø-ÿ0-9_])/i;
export const isGiveawayCommand = (text: string | null | undefined) => COMMAND_RE.test(text ?? "");

export const GIVEAWAY_MAX_WINNERS = 50;
export const GIVEAWAY_MIN_SEC = 30;
export const GIVEAWAY_MAX_SEC = 3 * 3600;
export const GIVEAWAY_MINUTES = [1, 3, 5, 10, 15] as const;

/** Al llegar a cero se espera esto antes de sortear: un «!ficha» escrito a tiempo puede venir en camino. */
export const GIVEAWAY_GRACE_MS = 4_000;
/** En el stream: los nombres giran esto y luego salen los ganadores. */
export const GIVEAWAY_SPIN_MS = 4_500;
/** Cuántos ganadores se ven a la vez y cada cuánto pasan los demás. */
export const GIVEAWAY_PAGE = 6;
export const GIVEAWAY_PAGE_MS = 6_000;
/** Cuánto se quedan los ganadores en el stream (sin contar el giro). */
export const giveawayShowMs = (winners: number) => Math.max(20_000, Math.ceil(winners / GIVEAWAY_PAGE) * GIVEAWAY_PAGE_MS * 2);

export type GiveawayPerson = { id: number; name: string; avatarUrl: string | null };

/** Lo que viaja al overlay. Nada de clientes ni de quién se quedó fuera. */
export type LiveOverlayGiveaway = {
  id: number;
  status: "ACTIVE" | "DONE";
  /** false = el dueño quitó el anuncio (los ganadores salen igual). */
  shown: boolean;
  winners: number;
  endsAt: string;
  /** Cuántos participan. */
  total: number;
  /** Los últimos que entraron, el más nuevo primero. */
  recent: GiveawayPerson[];
  /** Ya sorteado: quién ganó, desde cuándo se enseña y hasta cuándo. */
  won: GiveawayPerson[];
  shownAt: string | null;
  hideAt: string | null;
};

const person = (raw: unknown): raw is GiveawayPerson => Boolean(raw && typeof raw === "object" && typeof (raw as GiveawayPerson).name === "string");

export function normalizeGiveawaySnapshot(raw: unknown): LiveOverlayGiveaway | null {
  const g = raw as Partial<LiveOverlayGiveaway> | null | undefined;
  if (!g || typeof g !== "object" || typeof g.id !== "number" || typeof g.endsAt !== "string") return null;
  return {
    id: g.id,
    status: g.status === "DONE" ? "DONE" : "ACTIVE",
    shown: g.shown !== false,
    winners: Number(g.winners) || 1,
    endsAt: g.endsAt,
    total: Number(g.total) || 0,
    recent: Array.isArray(g.recent) ? g.recent.filter(person) : [],
    won: Array.isArray(g.won) ? g.won.filter(person) : [],
    shownAt: g.shownAt ?? null,
    hideAt: g.hideAt ?? null,
  };
}

/** «2:05», y con horas «1:02:05». */
export function giveawayClock(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  const [h, m, s] = [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60];
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export const winnersText = (n: number) => (n === 1 ? "1 ganador" : `${n} ganadores`);

// ─── Lo que ve el dueño en Studio ─────────────────────────────────────────

export type GiveawayEntrant = GiveawayPerson & { customerId: number | null; platform: "palmstreet" | "tiktok"; at: string };
export type GiveawayWinner = GiveawayEntrant & { place: number; paid: boolean };
export type GiveawayView = {
  id: number;
  status: "ACTIVE" | "DONE" | "CANCELLED";
  winners: number;
  durationSec: number;
  shown: boolean;
  startedAt: string;
  endsAt: string;
  entrants: number;
  won: GiveawayWinner[];
  /** Los ganadores se están viendo en el stream. */
  onAir: boolean;
};
export type GiveawayBoard = {
  /** El que está abierto; con quién participa y quién escribió sin tener su cuenta vinculada. */
  active: (GiveawayView & { people: GiveawayEntrant[]; outside: GiveawayEntrant[] }) | null;
  /** Los que ya terminaron, el más nuevo primero. */
  past: GiveawayView[];
  /** ¿Hay live al aire? Sin él nadie puede escribir. */
  live: boolean;
  now: string;
};
