/**
 * Mystery packs en el overlay (puro: lo usan servidor y overlay).
 *
 * Cada compra del producto del pool saca 1 carta real al azar (sin repetir).
 * El servidor le da a cada sobre una hora de revelado (`revealAt`) y sus
 * tiempos (`introMs`, `cardMs`, `durationMs`: dependen de los videos de Ohara
 * chan), uno tras otro, así que el overlay no guarda nada: en cada momento
 * pinta el sobre cuya ventana [revealAt, revealAt + durationMs) contiene
 * "ahora". Si el overlay se recarga a la mitad, retoma en el mismo punto.
 *
 * Línea de tiempo de un sobre:
 *   0 ─ introMs        video «venta» (agarra el sobre; solo el 1.º de cada orden)
 *   introMs ─ cardMs   video «apertura» (o el sobre animado sin videos); el
 *                      sobre se rompe en cardMs − MYSTERY_TEAR_TO_CARD_MS
 *   cardMs ─ final     la carta + reacción (hit / buena / normal / agotado)
 */

/** Tiempos sin videos (el sobre animado de la escena: cae, tiembla, estalla). */
export const MYSTERY_REVEAL_MS = 15_800;
/** Momento en que sale la carta sin videos (cambia el efecto). */
export const MYSTERY_CARD_MS = 3_800;
/** Del momento en que se rompe el sobre a la carta de frente (giro). */
export const MYSTERY_TEAR_TO_CARD_MS = 1_100;
/** Lo mínimo que la carta se queda en pantalla (leer nombre y valor, y que el comprador tome captura). */
export const MYSTERY_MIN_AFTER_MS = 12_000;
/**
 * Con fila (decisión del dueño 2026-12-15): si un sobre esperaría más de
 * MYSTERY_RUSH_WAIT_MS para empezar, la carta se queda MYSTERY_RUSH_AFTER_MS.
 * La «venta» sale SIEMPRE en el primer sobre de cada compra; solo los sobres
 * extra de una misma compra van directo a la apertura. Cada
 * MYSTERY_RUSH_BREATHER_EVERY sobres directos seguidos, uno vuelve a llevar la
 * venta (respiro en una compra de muchos sobres).
 */
export const MYSTERY_RUSH_WAIT_MS = 30_000;
export const MYSTERY_RUSH_AFTER_MS = 8_000;
export const MYSTERY_RUSH_BREATHER_EVERY = 10;
/**
 * Un reposo (acción de Ohara chan) nunca se corta: el overlay no empieza una
 * acción si la siguiente compra llega antes de que termine (+ este margen), y
 * el servidor anuncia cada compra con aviso suficiente para que la acción que
 * ya iba a la mitad termine y vuelva a la pose neutral (mysteryLeadMs).
 */
export const MYSTERY_IDLE_SAFE_MS = 600;
const BASE_LEAD_MS = 4_000;

/** Con cuánta anticipación se agenda una compra: la acción más larga + 1.2 s (que la que va a la mitad termine). */
export function mysteryLeadMs(videos: MysteryVideos | null): number {
  const idles = idleClipsOf(videos);
  if (!idles.length) return BASE_LEAD_MS;
  const longest = Math.max(...idles.map((c) => (typeof c.durationMs === "number" && c.durationMs > 0 ? c.durationMs : 8_000)));
  return Math.min(15_000, Math.max(BASE_LEAD_MS, longest + 1_200));
}

/** Ningún sobre dura más que esto (un video larguísimo no congela la fila). */
export const MYSTERY_MAX_REVEAL_MS = 60_000;
/** Respiro entre una revelación y la siguiente (1 s, decisión del dueño): la anterior sale (0.7 s) y Ohara chan vuelve a reposo antes del siguiente sobre. */
export const MYSTERY_GAP_MS = 1_000;

export type MysteryTiming = { introMs: number; cardMs: number; durationMs: number };
export const MYSTERY_DEFAULT_TIMING: MysteryTiming = { introMs: 0, cardMs: MYSTERY_CARD_MS, durationMs: MYSTERY_REVEAL_MS };

export type MysteryTier = "normal" | "good" | "hit";

/**
 * Premio que no es carta (un sobre sellado de OP13, EB05…): se carga a mano con
 * imagen, valor y cantidad. Se marca con esta «rareza» (no cuenta como rareza
 * alta) y su imagen se pinta completa (`object-contain`), sin recortar el sobre.
 */
export const MYSTERY_PRODUCT_RARITY = "Sellado";
export const isMysteryProduct = (card: { rarity?: string | null } | null | undefined) => card?.rarity === MYSTERY_PRODUCT_RARITY;

export type MysteryRevealCard = {
  name: string;
  code: string;
  imageUrl: string | null;
  rarity: string | null;
  alternateArt: string | null;
};

export type MysteryReveal = {
  id: number;
  revealAt: string;
  username: string;
  avatarUrl: string | null;
  /** null = el pool se acabó antes de este sobre. */
  card: MysteryRevealCard | null;
  /** Valor en pesos (null = sin precio). */
  valueMxn: number | null;
  tier: MysteryTier;
  /** "2 de 3" cuando una orden trae varios sobres. */
  pack: number;
  packs: number;
  /** Tiempos de este sobre (fijados al sortearlo). */
  introMs: number;
  cardMs: number;
  durationMs: number;
};

export type MysteryBoard = {
  name: string;
  priceMxn: number;
  remaining: number;
  total: number;
  /** Hits que siguen en el pool (las "buenas" no cuentan). */
  hitsLeft: number;
};

/** Una carta del carrusel "puedes ganar" (todas las cartas distintas del pool). */
export type MysteryShowcaseCard = {
  key: string;
  name: string;
  code: string;
  imageUrl: string | null;
  tier: MysteryTier;
  /** Copias que quedan de esa carta (0 = ya salió; sigue en el carrusel, marcada). */
  left: number;
  /** Sobre sellado u otro premio (imagen completa, sin recortar). */
  product?: boolean;
};

/**
 * Videos de Ohara chan (capa a pantalla completa, detrás de todo):
 *   idle     en bucle cuando no pasa nada (o una imagen fija)
 *   idles    (lista) varios reposos que se encadenan al azar, sin audio; si hay, mandan sobre `idle`
 *            (todos empiezan y terminan en la misma pose: se pegan sin brinco)
 *   sale     al llegar una compra: va al estante y agarra el sobre (1 vez por orden)
 *   opening  abre el sobre (cada sobre); `tearAtMs` = cuándo se rompe
 *   hit / good / normal  cuando sale la carta (según el nivel)
 *   soldOut  cuando el sobre llegó sin carta (pool agotado)
 * Cada video empieza en el cuadro en que termina el anterior; las reacciones
 * terminan en la pose de reposo.
 */
export const MYSTERY_VIDEO_SLOTS = ["idle", "sale", "opening", "hit", "good", "normal", "soldOut"] as const;
export type MysteryVideoSlot = (typeof MYSTERY_VIDEO_SLOTS)[number];
export type MysteryVideo = {
  url: string;
  /** Duración medida al subirlo (el admin la mide en el navegador). */
  durationMs?: number;
  /** Solo «opening»: en qué momento del video se rompe el sobre. */
  tearAtMs?: number;
};
export type MysteryVideos = Partial<Record<MysteryVideoSlot, MysteryVideo>> & { idles?: MysteryVideo[] };

/** Máximo de reposos al azar (cada uno se precarga en OBS). */
export const MYSTERY_MAX_IDLES = 40;

/** Los reposos que se van a reproducir: la lista al azar o, si no hay, el reposo único (si es video). */
export function idleClipsOf(videos: MysteryVideos | null | undefined): MysteryVideo[] {
  if (!videos) return [];
  if (videos.idles?.length) return videos.idles;
  return videos.idle && !isMysteryImage(videos.idle.url) ? [videos.idle] : [];
}

/**
 * Bolsa barajada de reposos: salen todos antes de repetir uno, y el primero de la bolsa nueva nunca es
 * el último que se vio (no se ve el mismo dos veces seguidas). Puro: `random` se inyecta.
 */
export function shuffleIdleBag(count: number, last: number | null, random: () => number = Math.random): number[] {
  const bag = Array.from({ length: count }, (_, i) => i);
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  if (count > 1 && bag[0] === last) [bag[0], bag[1]] = [bag[1], bag[0]];
  return bag;
}



/** Duraciones de respaldo si un video no trae la suya (no debería pasar). */
const FALLBACK_MS: Partial<Record<MysteryVideoSlot, number>> = { sale: 6_000, opening: 5_000 };
const clampMs = (ms: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(ms)));
const videoMs = (videos: MysteryVideos, slot: MysteryVideoSlot) => {
  const v = videos[slot];
  if (!v) return 0;
  const ms = typeof v.durationMs === "number" && v.durationMs > 0 ? v.durationMs : (FALLBACK_MS[slot] ?? 0);
  return clampMs(ms, 0, 20_000);
};

export type MysteryPace = "normal" | "rush" | "breather";

/**
 * Ritmo de un sobre según la fila: `waitMs` = cuánto esperaría para empezar;
 * `directInARow` = sobres seguidos sin «venta» justo antes de él.
 */
export function mysteryPace({ waitMs, directInARow, hasSale }: { waitMs: number; directInARow: number; hasSale: boolean }): MysteryPace {
  if (waitMs < MYSTERY_RUSH_WAIT_MS) return "normal";
  if (hasSale && directInARow >= MYSTERY_RUSH_BREATHER_EVERY) return "breather";
  return "rush";
}

/**
 * Tiempos de un sobre según los videos que haya (null = sin videos: el sobre
 * animado de siempre). `firstPack` = primer sobre de la orden: SIEMPRE lleva
 * «venta». `pace`: rush = la carta 8 s y los sobres extra sin «venta»;
 * breather = con «venta» aunque no sea el primer sobre de su orden.
 */
export function mysteryTiming(
  videos: MysteryVideos | null,
  { firstPack, tier, hasCard, pace = "normal" }: { firstPack: boolean; tier: MysteryTier; hasCard: boolean; pace?: MysteryPace }
): MysteryTiming {
  if (!videos) return MYSTERY_DEFAULT_TIMING;
  const withSale = firstPack || pace === "breather";
  const introMs = withSale ? videoMs(videos, "sale") : 0;
  const hold = pace === "rush" ? MYSTERY_RUSH_AFTER_MS : MYSTERY_MIN_AFTER_MS;
  let openMs = MYSTERY_CARD_MS; // sin video de apertura: el sobre animado
  if (videos.opening) {
    const length = videoMs(videos, "opening");
    const tear = typeof videos.opening.tearAtMs === "number" && videos.opening.tearAtMs >= 0 ? videos.opening.tearAtMs : length - MYSTERY_TEAR_TO_CARD_MS;
    openMs = clampMs(tear, 0, 20_000) + MYSTERY_TEAR_TO_CARD_MS;
  }
  const cardMs = introMs + openMs;
  const reaction = videoMs(videos, hasCard ? tier : "soldOut");
  const durationMs = Math.min(MYSTERY_MAX_REVEAL_MS, cardMs + Math.max(hold, reaction));
  return { introMs, cardMs: Math.min(cardMs, durationMs - hold), durationMs };
}

/** Tiempos de un revelado (los viejos sin tiempos = los de siempre). */
export const timingOf = (reveal: Pick<MysteryReveal, "introMs" | "cardMs" | "durationMs">): MysteryTiming =>
  typeof reveal.durationMs === "number" && reveal.durationMs > 0
    ? { introMs: reveal.introMs ?? 0, cardMs: reveal.cardMs ?? MYSTERY_CARD_MS, durationMs: reveal.durationMs }
    : MYSTERY_DEFAULT_TIMING;

export type LiveOverlayMystery = {
  /** Tablerito del pool activo (si el dueño lo prendió). */
  board: MysteryBoard | null;
  /** Carrusel de cartas que se pueden ganar (si el dueño lo prendió). */
  showcase: MysteryShowcaseCard[] | null;
  /** Revelaciones en curso o por venir (en orden). */
  reveals: MysteryReveal[];
  /** Videos de Ohara chan (null = capa apagada). */
  videos: MysteryVideos | null;
};

/**
 * Qué video toca en `now` y cuántos ms lleva: «venta» (hasta introMs),
 * «apertura» (hasta cardMs) y la reacción (desde que sale la carta). Sin
 * video de reacción, la apertura sigue hasta terminar. null = ninguno → se ve
 * el reposo (también si un video ya terminó aunque la revelación siga).
 */
export function mysteryVideoAt(mystery: LiveOverlayMystery | null, now = Date.now()) {
  const videos = mystery?.videos;
  const current = currentReveal(mystery, now);
  if (!videos || !current) return null;
  const { reveal, elapsed } = current;
  const { introMs, cardMs } = timingOf(reveal);
  const at = (slot: MysteryVideoSlot, offsetMs: number) => ({ slot, key: `${reveal.id}:${slot}`, offsetMs });
  if (elapsed < introMs) return videos.sale ? at("sale", elapsed) : null;
  if (elapsed < cardMs) return videos.opening ? at("opening", elapsed - introMs) : null;
  const slot: MysteryVideoSlot = reveal.card ? reveal.tier : "soldOut";
  if (videos[slot]) return at(slot, elapsed - cardMs);
  if (videos.opening && elapsed - introMs < videoMs(videos, "opening")) return at("opening", elapsed - introMs);
  return null;
}

const TIERS: MysteryTier[] = ["normal", "good", "hit"];
export const isMysteryTier = (value: unknown): value is MysteryTier => TIERS.includes(value as MysteryTier);

/** Sin precio: rarezas/versiones que cuentan como hit o como buena. */
const HIT_RARITY = /\b(SEC|SP|TR|secret|treasure|manga|special)\b/i;
const HIT_VARIANT = /\b(manga|special|sp)\b/i;
const GOOD_VARIANT = /\b(alternate|alterna|parallel|anniversary|full art)\b/i;

/**
 * Nivel del efecto: hit = vale 3× el sobre (o rareza alta sin precio),
 * good = vale al menos el sobre (o es alterna sin precio), normal = lo demás.
 */
export function mysteryTier(input: {
  valueMxn: number | null;
  priceMxn: number;
  rarity: string | null;
  alternateArt: string | null;
}): MysteryTier {
  if (input.valueMxn != null && input.valueMxn > 0) {
    if (input.valueMxn >= input.priceMxn * 3) return "hit";
    if (input.valueMxn >= input.priceMxn) return "good";
    return "normal";
  }
  if ((input.rarity && HIT_RARITY.test(input.rarity)) || (input.alternateArt && HIT_VARIANT.test(input.alternateArt))) return "hit";
  if (input.alternateArt && GOOD_VARIANT.test(input.alternateArt)) return "good";
  return "normal";
}

/** Quita acentos y mayúsculas para comparar nombres de producto. */
export const foldText = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** ¿Este producto de Palmstreet es el del pool? (contiene el texto, sin acentos). */
export function matchesMysteryProduct(productName: string, productMatch: string) {
  const needle = foldText(productMatch);
  return needle.length > 0 && foldText(productName).includes(needle);
}

/** La revelación que toca en `now` (o null) y cuántos ms lleva. */
export function currentReveal(mystery: LiveOverlayMystery | null, now = Date.now()) {
  if (!mystery) return null;
  for (const reveal of mystery.reveals) {
    const elapsed = now - Date.parse(reveal.revealAt);
    if (elapsed >= 0 && elapsed < timingOf(reveal).durationMs) return { reveal, elapsed };
  }
  return null;
}

/** Cuántos sobres esperan su turno después de `now`. */
export const upcomingReveals = (mystery: LiveOverlayMystery | null, now = Date.now()) =>
  mystery ? mystery.reveals.filter((r) => Date.parse(r.revealAt) > now).length : 0;

export function normalizeMysterySnapshot(raw: unknown): LiveOverlayMystery | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<LiveOverlayMystery>;
  const board = r.board && typeof r.board === "object" && typeof r.board.remaining === "number" ? r.board : null;
  const reveals = Array.isArray(r.reveals)
    ? r.reveals.filter(
        (x): x is MysteryReveal =>
          Boolean(x) && typeof x.id === "number" && typeof x.revealAt === "string" && typeof x.username === "string"
      )
    : [];
  const showcase = Array.isArray(r.showcase)
    ? r.showcase.filter((c): c is MysteryShowcaseCard => Boolean(c) && typeof c.key === "string" && typeof c.name === "string")
    : null;
  const videos = r.videos && typeof r.videos === "object" ? normalizeMysteryVideos(r.videos) : null;
  return {
    board,
    showcase: showcase?.length ? showcase : null,
    reveals: reveals.map((x) => ({ ...x, ...timingOf(x), tier: isMysteryTier(x.tier) ? x.tier : "normal" })),
    videos,
  };
}

/** El reposo puede ser una imagen fija (fondo + Ohara chan) en vez de video. */
export function isMysteryImage(url: string) {
  return /\.(png|jpe?g|webp)(\?|$)/i.test(url);
}

/** Videos guardados (JSON) → solo lo válido. */
export function normalizeMysteryVideos(raw: unknown): MysteryVideos {
  const videos: MysteryVideos = {};
  if (!raw || typeof raw !== "object") return videos;
  for (const slot of MYSTERY_VIDEO_SLOTS) {
    const v = (raw as Record<string, Partial<Record<keyof MysteryVideo, unknown>> | undefined>)[slot];
    if (!v || typeof v.url !== "string" || !v.url) continue;
    const video: MysteryVideo = { url: v.url };
    if (typeof v.durationMs === "number" && Number.isFinite(v.durationMs) && v.durationMs > 0) video.durationMs = Math.round(v.durationMs);
    if (slot === "opening" && typeof v.tearAtMs === "number" && Number.isFinite(v.tearAtMs) && v.tearAtMs >= 0) video.tearAtMs = Math.round(v.tearAtMs);
    videos[slot] = video;
  }
  const idles = (raw as { idles?: unknown }).idles;
  if (Array.isArray(idles)) {
    const list: MysteryVideo[] = [];
    for (const v of idles) {
      if (!v || typeof v !== "object" || typeof (v as MysteryVideo).url !== "string" || isMysteryImage((v as MysteryVideo).url)) continue;
      const d = (v as MysteryVideo).durationMs;
      list.push({ url: (v as MysteryVideo).url, ...(typeof d === "number" && Number.isFinite(d) && d > 0 ? { durationMs: Math.round(d) } : {}) });
    }
    if (list.length) videos.idles = list.slice(0, MYSTERY_MAX_IDLES);
  }
  return videos;
}
