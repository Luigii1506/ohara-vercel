/**
 * Duelo 1vs1 — tipos y cálculos puros (sin DB), compartidos por el servidor,
 * el overlay, el Live Desk y el teclado.
 *
 *   · Pelean los dos primeros de la fila de compras (dos compradores distintos).
 *     Cada uno es UNA orden: abre todos sus sobres.
 *   · Lobby: cada uno escribe en el chat un número (solo el número, ej. "30").
 *     Lo pueden cambiar hasta que empiece. Sin los dos números no se inicia.
 *   · Batalla: se abren los sobres alternando (A, B, A, B…). Por cada carta se
 *     suma su poder EN MILES (5000 = 5) a quien tiene el turno.
 *   · Gana el que quede más cerca de su número (por arriba o por abajo).
 *     Misma distancia = empate.
 *   · Desde que entran al lobby los peleadores quedan fijos: un VIP que compre
 *     o un cambio en la fila no les quita el lugar.
 *
 * Todo sale de un historial (`log`): puntos y "siguiente sobre". De ahí se
 * calculan marcador, turno, sobres abiertos y el "deshacer".
 */

export const DUEL_SIDES = ["a", "b"] as const;
export type DuelSide = (typeof DUEL_SIDES)[number];
export const otherSide = (side: DuelSide): DuelSide => (side === "a" ? "b" : "a");
export const isDuelSide = (value: unknown): value is DuelSide => value === "a" || value === "b";

export type DuelPhase = "idle" | "lobby" | "fight" | "result";

/** Números que se pueden elegir (puntos en miles). */
export const DUEL_TARGET_MIN = 1;
export const DUEL_TARGET_MAX = 999;
/** Puntos de un golpe (en miles): una carta (botones +1…+12) o la suma de un sobre que el dueño escribe. */
export const DUEL_POINTS_MAX = 300;

/** Colores de cada lado (lejos del verde/magenta del chroma). */
export const DUEL_SIDE_META: Record<DuelSide, { label: string; hex: string; deep: string; glow: string }> = {
  a: { label: "Rojo", hex: "#FF3B3B", deep: "#9F1239", glow: "#FF9A8A" },
  b: { label: "Azul", hex: "#2F7BFF", deep: "#1E3A8A", glow: "#9CC3FF" },
};

export type DuelFighter = {
  orderId: number | null;
  username: string;
  userId: string | null;
  avatarUrl: string | null;
  vip: boolean;
  /** Sobres de su orden. */
  packs: number;
  /** Lo que compró ("3× Sobre OP09"). */
  detail: string;
  /** Su número (null = todavía no lo dice). */
  target: number | null;
  targetFrom: "chat" | "manual" | null;
  targetAt: string | null;
};

export type DuelLogEntry =
  | { id: string; kind: "hit"; side: DuelSide; points: number; at: string }
  | { id: string; kind: "pack"; side: DuelSide; at: string };

export type DuelResult = {
  /** null = empate. */
  winner: DuelSide | null;
  score: Record<DuelSide, number>;
  distance: Record<DuelSide, number>;
};

/** Lo último que pasó: el overlay lo anima una vez por id. */
export type DuelEvent = {
  id: string;
  kind: "load" | "target" | "start" | "hit" | "pack" | "undo" | "finish" | "cancel";
  side: DuelSide | null;
  at: string;
  points?: number;
  /** Con este golpe quedó exacto en su número. */
  exact?: boolean;
  /** Con este golpe pasó a ser el más cercano. */
  tookLead?: boolean;
};

export type LiveOverlayDuel = {
  /** En pantalla. */
  active: boolean;
  phase: DuelPhase;
  /** Id del duelo actual (cambia con cada duelo nuevo). */
  round: string;
  /** Cuántos duelos van en el live (para "Duelo #3"). */
  number: number;
  a: DuelFighter | null;
  b: DuelFighter | null;
  log: DuelLogEntry[];
  startedAt: string | null;
  finishedAt: string | null;
  result: DuelResult | null;
  event: DuelEvent | null;
};

// ─── Cálculos ─────────────────────────────────────────────────────────────

export const fighterOf = (duel: Pick<LiveOverlayDuel, "a" | "b">, side: DuelSide) => (side === "a" ? duel.a : duel.b);

/** Marcador, sobres abiertos, turno y quién va más cerca. */
export function duelStatus(duel: LiveOverlayDuel) {
  const score: Record<DuelSide, number> = { a: 0, b: 0 };
  const opened: Record<DuelSide, number> = { a: 0, b: 0 };
  const packs: Record<DuelSide, number> = { a: duel.a?.packs ?? 0, b: duel.b?.packs ?? 0 };
  const best: Record<DuelSide, number> = { a: 0, b: 0 };
  let turn: DuelSide | null = "a";

  const nextTurn = (from: DuelSide): DuelSide | null => {
    const other = otherSide(from);
    if (opened[other] < packs[other]) return other;
    if (opened[from] < packs[from]) return from;
    return null;
  };

  for (const entry of duel.log) {
    if (entry.kind === "hit") {
      score[entry.side] += entry.points;
      best[entry.side] = Math.max(best[entry.side], entry.points);
    } else {
      opened[entry.side] = Math.min(packs[entry.side], opened[entry.side] + 1);
      turn = nextTurn(entry.side);
    }
  }
  // Si A no tiene sobres (orden rara), empieza B.
  if (duel.log.length === 0) turn = packs.a > 0 ? "a" : packs.b > 0 ? "b" : null;

  const distance = (side: DuelSide) => {
    const target = fighterOf(duel, side)?.target;
    return target === null || target === undefined ? null : Math.abs(target - score[side]);
  };
  const dist: Record<DuelSide, number | null> = { a: distance("a"), b: distance("b") };
  const anyPoints = score.a > 0 || score.b > 0;
  const leader: DuelSide | null =
    !anyPoints || dist.a === null || dist.b === null || dist.a === dist.b ? null : dist.a < dist.b ? "a" : "b";
  const ready = Boolean(duel.a && duel.b && duel.a.target !== null && duel.b.target !== null);
  const allOpened = packs.a + packs.b > 0 && opened.a >= packs.a && opened.b >= packs.b;
  /** El sobre que se está abriendo ahora (1-based) del que tiene el turno. */
  const currentPack = turn ? Math.min(packs[turn], opened[turn] + 1) : 0;
  return { score, opened, packs, best, turn, dist, leader, ready, allOpened, currentPack };
}

/** Ganador por distancia (null = empate). */
export function decideDuel(duel: LiveOverlayDuel): DuelResult {
  const { score } = duelStatus(duel);
  const distance: Record<DuelSide, number> = {
    a: Math.abs((duel.a?.target ?? 0) - score.a),
    b: Math.abs((duel.b?.target ?? 0) - score.b),
  };
  const winner = distance.a === distance.b ? null : distance.a < distance.b ? "a" : "b";
  return { winner, score, distance };
}

/**
 * El número que alguien escribió en el chat: el mensaje tiene que ser SOLO un
 * número ("30", " 30 ", "#30"). null si no.
 */
export function parseDuelTarget(text: string | null | undefined): number | null {
  if (!text) return null;
  const match = text.trim().match(/^#?(\d{1,3})$/);
  if (!match) return null;
  const n = Number(match[1]);
  return n >= DUEL_TARGET_MIN && n <= DUEL_TARGET_MAX ? n : null;
}

export const createEmptyDuel = (): LiveOverlayDuel => ({
  active: false,
  phase: "idle",
  round: "",
  number: 0,
  a: null,
  b: null,
  log: [],
  startedAt: null,
  finishedAt: null,
  result: null,
  event: null,
});

const str = (v: unknown) => (typeof v === "string" ? v : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function normalizeDuelFighter(raw: unknown): DuelFighter | null {
  if (!raw || typeof raw !== "object") return null;
  const f = raw as Record<string, unknown>;
  const username = str(f.username);
  if (!username) return null;
  return {
    orderId: num(f.orderId),
    username,
    userId: str(f.userId),
    avatarUrl: str(f.avatarUrl),
    vip: f.vip === true,
    packs: Math.max(1, num(f.packs) ?? 1),
    detail: str(f.detail) ?? "",
    target: num(f.target),
    targetFrom: f.targetFrom === "chat" || f.targetFrom === "manual" ? f.targetFrom : null,
    targetAt: str(f.targetAt),
  };
}

export function normalizeDuelLog(raw: unknown): DuelLogEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((e): e is DuelLogEntry => {
    if (!e || typeof e !== "object") return false;
    const entry = e as Record<string, unknown>;
    if (typeof entry.id !== "string" || !isDuelSide(entry.side)) return false;
    return entry.kind === "pack" || (entry.kind === "hit" && typeof entry.points === "number");
  });
}

/** Normaliza lo que llegue por socket/fetch (estado viejo sin el campo, etc.). */
export function normalizeDuelSnapshot(raw: unknown): LiveOverlayDuel | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  const phase: DuelPhase =
    d.phase === "lobby" || d.phase === "fight" || d.phase === "result" ? d.phase : "idle";
  const result = d.result && typeof d.result === "object" ? (d.result as DuelResult) : null;
  const event = d.event && typeof d.event === "object" && typeof (d.event as DuelEvent).id === "string" ? (d.event as DuelEvent) : null;
  return {
    active: d.active === true,
    phase,
    round: str(d.round) ?? "",
    number: num(d.number) ?? 0,
    a: normalizeDuelFighter(d.a),
    b: normalizeDuelFighter(d.b),
    log: normalizeDuelLog(d.log),
    startedAt: str(d.startedAt),
    finishedAt: str(d.finishedAt),
    result: result && result.score && result.distance ? result : null,
    event,
  };
}
