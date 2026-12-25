/**
 * «Los dos cofres» — reglas puras (dueño 2026-12-25). Las usan el servidor, la web pública y Studio.
 *
 * Cada ronda hay dos cofres y uno trae la llave. Cofre con llave = +1; el primero vacío termina la partida. Sin puntos
 * ni vidas: el marcador es cuántos cofres abrió. Gana quien abra más EN ESE LIVE; un empate se resuelve con una partida
 * de desempate, que no cambia el marcador: solo decide entre los que quedaron iguales.
 */

export type ChestModel = "nueva" | "primera";
export const CHEST_MODELS: { value: ChestModel; label: string }[] = [
  { value: "nueva", label: "Ohara chan nueva" },
  { value: "primera", label: "Ohara chan original" },
];
export const isChestModel = (value: unknown): value is ChestModel => value === "nueva" || value === "primera";

export type ChestSource = "purchase" | "extra" | "tiebreak";
export type ChestStatus = "READY" | "PLAYING" | "DONE";
export const isGiftSource = (value: unknown): value is "extra" | "tiebreak" => value === "extra" || value === "tiebreak";

/** Una ronda: qué cofre tocó (0 izq., 1 der.), dónde estaba la llave y cuántos segundos lo pensó. */
export type ChestPick = { i: 0 | 1; side: 0 | 1; wait: number };

export function readLog(value: unknown): ChestPick[] {
  if (!Array.isArray(value)) return [];
  return value.map((row) => {
    const r = (row ?? {}) as Record<string, unknown>;
    return { i: r.i === 1 ? 1 : 0, side: r.side === 1 ? 1 : 0, wait: Number(r.wait) || 0 };
  });
}

// Sin 0/O, 1/I/L: se dictan y se escriben sin confundirse.
export const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const CODE_LENGTH = 8;
export const normalizeCode = (raw: unknown) => {
  const code = String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return code.length === CODE_LENGTH ? code : null;
};
export const formatCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

/** La página del juego (public/juegos/cofres): jugar con un código, ver una partida (Studio) o probar sin guardar. */
const GAME = "/juegos/cofres/index.html";
export const playHref = (code: string) => `${GAME}#c=${code}`;
export const watchHref = (playId: number) => `${GAME}#ver=${playId}`;
export const demoHref = (model: ChestModel) => `${GAME}#prueba=1&m=${model}`;

/** Partidas por unidad: el paquete da una por sobre («(3 Sobres) …» = 3); lo demás, 1. «OP18 Sobre» no son 18. */
export function playsPerUnit(productName: string) {
  const packs = Number(/(?:^|\()\s*(\d{1,2})\s*sobres?\b/i.exec(productName)?.[1] ?? 1);
  return Math.min(10, Math.max(1, packs));
}

/** Sigue con la página abierta (late cada 15 s). */
export const PLAYING_NOW_MS = 40_000;
export const isPlayingNow = (play: { status: string; seenAt: string | Date | null }, now = Date.now()) =>
  play.status === "PLAYING" && Boolean(play.seenAt) && now - new Date(play.seenAt!).getTime() < PLAYING_NOW_MS;

export type RankablePlay = { customerId: number; source: string; status: string; keys: number; createdAt: string | Date };
export type ChestRow<P> = {
  customerId: number;
  /** Lugar (los empatados comparten); null = todavía no juega. */
  place: number | null;
  /** Su mejor partida (sin desempates); null = no ha jugado ninguna. */
  best: number | null;
  /** Desempates en orden: cofres, o null si falta jugarlo. */
  tiebreaks: (number | null)[];
  /** Partidas sin terminar. */
  pending: number;
  plays: P[];
};

const at = (list: (number | null)[], i: number) => list[i] ?? -1;
function compare(a: { best: number | null; tiebreaks: (number | null)[] }, b: { best: number | null; tiebreaks: (number | null)[] }) {
  const diff = (b.best ?? -1) - (a.best ?? -1);
  if (diff) return diff;
  for (let i = 0; i < Math.max(a.tiebreaks.length, b.tiebreaks.length); i += 1) {
    const d = at(b.tiebreaks, i) - at(a.tiebreaks, i);
    if (d) return d;
  }
  return 0;
}

/** Tabla de un live: una fila por persona con su mejor partida. */
export function rankPlays<P extends RankablePlay>(plays: P[]) {
  const byCustomer = new Map<number, P[]>();
  for (const play of [...plays].sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))) {
    const list = byCustomer.get(play.customerId);
    if (list) list.push(play);
    else byCustomer.set(play.customerId, [play]);
  }
  const rows: ChestRow<P>[] = Array.from(byCustomer, ([customerId, list]) => {
    const played = list.filter((p) => p.source !== "tiebreak" && p.status !== "READY");
    return {
      customerId,
      place: null,
      best: played.length ? Math.max(...played.map((p) => p.keys)) : null,
      tiebreaks: list.filter((p) => p.source === "tiebreak").map((p) => (p.status === "READY" ? null : p.keys)),
      pending: list.filter((p) => p.status !== "DONE").length,
      plays: list,
    };
  }).sort(compare);
  rows.forEach((row, i) => {
    if (!row.best) return; // sin cofres no hay lugar
    row.place = i && compare(rows[i - 1], row) === 0 ? rows[i - 1].place : i + 1;
  });

  const top = rows.filter((row) => row.place === 1 && (row.best ?? 0) > 0);
  const pending = rows.reduce((sum, row) => sum + row.pending, 0);
  return {
    rows,
    pending,
    /** Empatados en 1.er lugar (vacío = no hay empate). Con un desempate sin jugar todavía no se vuelve a ofrecer. */
    tied: top.length > 1 ? top : [],
    /** Solo cuando ya nadie tiene partidas por jugar. */
    winner: top.length === 1 && !pending ? top[0] : null,
  };
}

// ─── En OBS ───────────────────────────────────────────────────────────────

export const CHESTS_SCENE_ID = "chests";
/** Lo que guarda la escena "chests" del overlay (`visible` = hay una partida en pantalla). */
export type ChestsOnAir = {
  /** Cada partida que empieza sale sola, una tras otra. */
  auto: boolean;
  sound: boolean;
  playId: number | null;
  name: string;
  /** Salió sola: si la persona se va a media partida, deja su lugar a la que sigue. */
  queued: boolean;
  /** Hasta qué inicio de partida ya salieron: la siguiente es la primera que empezó después. */
  cursor: string | null;
};
export function readOnAir(raw: unknown): ChestsOnAir {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const playId = Number(r.playId);
  return {
    auto: r.auto === true,
    sound: r.sound !== false,
    playId: Number.isInteger(playId) && playId > 0 ? playId : null,
    name: typeof r.name === "string" ? r.name : "",
    queued: r.queued === true,
    cursor: typeof r.cursor === "string" ? r.cursor : null,
  };
}
/** El juego dentro del overlay: sin botones, avisa cuando está listo y cuando terminó. */
export const obsHref = (token: string, onAir: Pick<ChestsOnAir, "playId" | "sound" | "queued">) =>
  `${GAME}#ver=${onAir.playId}&obs=${encodeURIComponent(token)}${onAir.sound ? "&s=1" : ""}${onAir.queued ? "&q=1" : ""}`;
