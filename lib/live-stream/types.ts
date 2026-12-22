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
  /** Lista de órdenes del live que la extensión lee de la API de la plataforma. */
  | { type: "orders"; t: number; data: PlatformOrdersSnapshot }
  /** v0.1: texto leído de la pantalla (solo pista). */
  | { type: "dom"; t: number; username?: string; text: string };

/**
 * Una orden de la lista de la plataforma, ya saneada por la extensión: nada de
 * dirección, tarjeta, correo ni ids de pago. El servidor vuelve a validar todo.
 */
export type PlatformOrder = {
  orderId: string;
  orderNumber?: string | null;
  /** Estado de la orden (Palmstreet: "created", …). */
  status?: string | null;
  /** Estado del pago (Palmstreet: "paid", …). */
  paymentStatus?: string | null;
  reason?: string | null;
  /** ISO. */
  createdAt?: string | null;
  saleType?: string | null;
  scenario?: string | null;
  stage?: string | null;
  currency?: string | null;
  /** Lo que pagó el cliente, en centavos. */
  totalCents?: number | null;
  customer?: { userId?: string | null; name?: string | null; photoURL?: string | null } | null;
  items?: {
    productId?: string | null;
    title?: string | null;
    quantity?: number | null;
    priceCents?: number | null;
    totalCents?: number | null;
  }[];
};

export type PlatformOrdersSnapshot = {
  /** total_count de la plataforma. */
  total?: number | null;
  /** gmv_amount (centavos). */
  gmvCents?: number | null;
  /** true = se leyeron todas las páginas (la lista es la verdad completa). */
  complete?: boolean;
  orders: PlatformOrder[];
};

/** Estado de orden/pago de la plataforma que significa que ya no cuenta. */
export const PLATFORM_VOID_RE = /cancel|refund|void|fail|reject|revers|declin|expire|chargeback/i;

export const isPlatformVoided = (order: { platformStatus?: string | null; paymentStatus?: string | null }) =>
  PLATFORM_VOID_RE.test(order.platformStatus ?? "") || PLATFORM_VOID_RE.test(order.paymentStatus ?? "");

export type IngestBody = {
  platform: string;
  liveId?: string | null;
  extVersion?: string;
  frames?: IngestFrame[];
  /** Contadores de la extensión (para mostrar salud en el panel). */
  stats?: Record<string, number | string | null>;
  /** Pestañas del broadcast abiertas para este live (latido). */
  tabs?: { count: number; discarded: number };
  /** Links de repeticiones leídos del portal del vendedor (sin liveId ni frames). */
  recordings?: { url: string; title?: string | null; startedAt?: string | null; endedAt?: string | null }[];
  /** Stock de los productos de la tienda (Listings del portal; sin liveId ni frames). */
  stock?: { complete?: boolean; products?: unknown[] };
  /** Direcciones de «Ready to ship» del portal (sin teléfono; lib/shipping/platformImport). */
  shippingAddresses?: { complete?: boolean; buyers?: unknown[] };
};

/** Versión más reciente de la extensión (el panel avisa si hay una vieja). */
export const LIVE_STREAM_EXT_LATEST = "0.11.0";

/** Sin latido en este tiempo = la extensión dejó de leer ese live. */
export const LIVE_STREAM_ONLINE_MS = 90_000;

/**
 * ¿El live está al aire? Latido reciente de la extensión y Palmstreet no ha
 * avisado que terminó (la pestaña puede quedarse abierta horas después).
 */
export function isLiveOnline(row: { lastSeenAt: Date; endedAt?: Date | null }, now = Date.now()) {
  return !row.endedAt && now - row.lastSeenAt.getTime() < LIVE_STREAM_ONLINE_MS;
}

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

/**
 * Sobres que hay que abrir en una orden: cantidad × los sobres del producto
 * ("(3 Sobres) Sobre de One Piece TCG" ×2 = 6). Sin "(N Sobres)" en el nombre,
 * 1 por unidad.
 */
/** Misma persona de Palmstreet en la fila (sus órdenes van juntas): por su id, o por su usuario si la orden no trae id. */
export const queueBuyerKey = (row: { userId?: string | null; username?: string | null }) =>
  row.userId ? `id:${row.userId}` : `name:${(row.username ?? "").trim().replace(/^@+/, "").toLowerCase()}`;

export function packsOf(order: { quantity: number; productName: string }): number {
  const match = /\((\d{1,2})\s*sobres?\)/i.exec(order.productName ?? "");
  const perUnit = match ? Math.max(1, Number(match[1])) : 1;
  return Math.max(1, order.quantity) * perUnit;
}

/** En fila → despachada (la orden completa). Rechazada = fuera de la fila. */
export const LIVE_STREAM_ORDER_STATUSES = ["PENDING", "OPENED", "REJECTED"] as const;
export type LiveStreamOrderStatusValue = (typeof LIVE_STREAM_ORDER_STATUSES)[number];

export const LIVE_STREAM_ORDER_STATUS_LABEL: Record<LiveStreamOrderStatusValue, string> = {
  PENDING: "En fila",
  OPENED: "Despachada",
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

const EXPLICIT_VOTE_RE = /^(?:!\s*(?:voto|vota|vote|v)\s*|#)?([1-9]|[a-j])\s*[.!]*$/;

/**
 * Voto explícito por posición: el mensaje ES solo "1", "2️⃣", "b", "#3",
 * "!voto 2" o "!v b" (1/A = primera opción). Una letra suelta solo cuenta
 * si es el mensaje completo ("voy a ir" no vota por la A).
 */
export function explicitPollIndex(text: string, count: number): number | null {
  const clean = stripAccents(normalizeEmoji(text).replace(/\u20E3/g, "").trim().toLowerCase());
  const match = EXPLICIT_VOTE_RE.exec(clean);
  if (!match) return null;
  const token = match[1];
  const index = /[0-9]/.test(token) ? Number(token) - 1 : token.charCodeAt(0) - 97;
  return index >= 0 && index < count ? index : null;
}

/** Letra de una opción por posición (A, B, C…). */
export const pollOptionLetter = (index: number) => String.fromCharCode(65 + index);

/**
 * Decide a qué opción vota un mensaje. Reglas:
 * - Posición: "1" / "2️⃣" / "b" / "!voto 2" (ver explicitPollIndex). Manda.
 * - Emojis: el mensaje contiene el emoji de la opción (🌶️🌶️🌶️ cuenta como 🌶️).
 * - Palabras: el mensaje completo es la palabra, o la contiene como palabra suelta
 *   ("no", "yo digo no"). Sin acentos ni mayúsculas.
 * - Si coincide con varias opciones, gana la que aparece primero en el texto.
 */
export function matchPollOption(
  options: LiveStreamPollOption[],
  text: string
): LiveStreamPollOption | null {
  const explicit = explicitPollIndex(text, options.length);
  if (explicit !== null) return options[explicit];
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
