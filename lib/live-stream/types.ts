/**
 * Tipos compartidos del módulo Live Stream (chat de plataformas de venta).
 * Puro: se puede importar desde componentes cliente.
 */

export const LIVE_STREAM_PLATFORMS = ["palmstreet"] as const;
export type LiveStreamPlatform = (typeof LIVE_STREAM_PLATFORMS)[number];

export type LiveStreamEventKind =
  | "chat"
  | "purchase"
  /** Texto "X purchased" leído de la pantalla (no verificable, no crea orden). */
  | "purchase_hint"
  | "join"
  | "leave"
  | "broadcast"
  | "system"
  | "raw";

/** Evento ya normalizado, listo para guardar (salida de un parser). */
export type NormalizedLiveEvent = {
  kind: LiveStreamEventKind;
  source: "ws" | "dom";
  externalId?: string | null;
  username?: string | null;
  userId?: string | null;
  avatarUrl?: string | null;
  text?: string | null;
  /** Datos de la compra si kind === "purchase". */
  purchase?: LiveStreamPurchase | null;
  /** Cuántos espectadores hay (LiveRoomMemberCountUpdate). No se guarda como evento. */
  viewerCount?: number | null;
  /** true = no guardar como evento (solo actualiza la conexión). */
  ephemeral?: boolean;
  payload?: unknown;
  /** Momento del evento según la plataforma (ms) si lo trae. */
  at?: number | null;
  /**
   * Cuarto al que pertenece el evento (roomId / channel_name). El socket de
   * Palmstreet también trae el cuarto personal del vendedor (inbox); lo que no
   * sea del live se descarta.
   */
  roomId?: string | null;
};

export type LiveStreamPurchase = {
  productName: string;
  quantity: number;
  /** Id de la orden en la plataforma (si viene del aviso oficial). */
  orderId?: string | null;
  productId?: string | null;
  priceCents?: number | null;
  currency?: string | null;
  firstPurchase?: boolean | null;
};

/** Lo que manda la extensión en cada lote. */
export type IngestFrame =
  | { type: "ws"; t: number; data: string }
  /** Resumen de ventas que la página de la plataforma pide a su API. */
  | { type: "summary"; t: number; data: Record<string, unknown> }
  /** v0.1: texto leído de la pantalla (solo pista). */
  | { type: "dom"; t: number; username?: string; text: string };

export type IngestBody = {
  platform: string;
  liveId?: string | null;
  extVersion?: string;
  frames?: IngestFrame[];
  /** Contadores de la extensión (para mostrar salud en el panel). */
  stats?: Record<string, number | string | null>;
  /** Pestañas del broadcast abiertas para este live (latido). */
  tabs?: { count: number; discarded: number };
};

/** Versión más reciente de la extensión (el panel avisa si hay una vieja). */
export const LIVE_STREAM_EXT_LATEST = "0.2.0";

/** Sin latido en este tiempo = la extensión dejó de leer ese live. */
export const LIVE_STREAM_ONLINE_MS = 90_000;

/** Compara "0.1.0" < "0.2.0". */
export function isOlderVersion(version: string | null | undefined, latest: string) {
  if (!version) return false;
  const a = version.split(".").map(Number);
  const b = latest.split(".").map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff < 0;
  }
  return false;
}

export type LiveStreamPollOption = {
  key: string;
  label: string;
  emojis: string[];
  keywords: string[];
};

export const LIVE_STREAM_ORDER_STATUSES = [
  "PENDING",
  "ACCEPTED",
  "OPENED",
  "DONE",
  "REJECTED",
] as const;
export type LiveStreamOrderStatusValue = (typeof LIVE_STREAM_ORDER_STATUSES)[number];

export const LIVE_STREAM_ORDER_STATUS_LABEL: Record<LiveStreamOrderStatusValue, string> = {
  PENDING: "Pendiente",
  ACCEPTED: "Aceptada",
  OPENED: "Abierta",
  DONE: "Entregada",
  REJECTED: "Rechazada",
};

/** Quita variation selectors / ZWJ para comparar emojis (🌶️ vs 🌶). */
export const normalizeEmoji = (value: string) =>
  value.replace(/[︎️‍]/g, "");

export const normalizeVoter = (username: string) => username.trim().toLowerCase();

/** Separa "🌶️, no, nel" → ["🌶️","no","nel"]. */
export const splitPollTokens = (value: string) =>
  value
    .split(/[,\s]+/)
    .map((token) => token.trim())
    .filter(Boolean);

/** Regex para detectar un emoji (Extended_Pictographic) en un token. */
export const EMOJI_RE = new RegExp("\\p{Extended_Pictographic}", "u");

/**
 * Decide a qué opción vota un mensaje. Reglas:
 * - Emojis: el mensaje contiene el emoji de la opción (🌶️🌶️🌶️ cuenta como 🌶️).
 * - Palabras: el mensaje completo es la palabra, o la contiene como palabra suelta
 *   ("no", "yo digo no"). Sin acentos ni mayúsculas.
 * - Si coincide con varias opciones, gana la que aparece primero en el texto.
 */
export function matchPollOption(
  options: LiveStreamPollOption[],
  text: string
): LiveStreamPollOption | null {
  const raw = normalizeEmoji(text);
  const plain = stripAccents(text.toLowerCase());
  let best: { option: LiveStreamPollOption; index: number } | null = null;

  for (const option of options) {
    for (const emoji of option.emojis) {
      const needle = normalizeEmoji(emoji);
      if (!needle) continue;
      const index = raw.indexOf(needle);
      if (index >= 0 && (!best || index < best.index)) best = { option, index };
    }
    for (const keyword of option.keywords) {
      const needle = stripAccents(keyword.toLowerCase().trim());
      if (!needle) continue;
      const re = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(needle)}($|[^\\p{L}\\p{N}])`, "u");
      const found = re.exec(plain);
      if (found) {
        const index = found.index + found[1].length;
        if (!best || index < best.index) best = { option, index };
      }
    }
  }
  return best?.option ?? null;
}

export const stripAccents = (value: string) =>
  value.normalize("NFD").replace(/[̀-ͯ]/g, "");

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
