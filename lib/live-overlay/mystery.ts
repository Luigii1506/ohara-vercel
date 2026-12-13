/**
 * Mystery packs en el overlay (puro: lo usan servidor y overlay).
 *
 * Cada compra del producto del pool saca 1 carta real al azar (sin repetir).
 * El servidor le da a cada sobre una hora de revelado (`revealAt`), una tras
 * otra, así que el overlay no guarda nada: en cada momento pinta el sobre cuya
 * ventana [revealAt, revealAt + MYSTERY_REVEAL_MS) contiene "ahora". Si el
 * overlay se recarga a la mitad, retoma en el mismo punto de la animación.
 */

/** Duración de una revelación completa (sobre → carta → etiqueta). */
export const MYSTERY_REVEAL_MS = 11_000;
/** Respiro entre una revelación y la siguiente. */
export const MYSTERY_GAP_MS = 1_200;

export type MysteryTier = "normal" | "good" | "hit";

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
  /** Solo si vale al menos lo que costó el sobre (no se presume una carta barata). */
  valueMxn: number | null;
  tier: MysteryTier;
  /** "2 de 3" cuando una orden trae varios sobres. */
  pack: number;
  packs: number;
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
};

/**
 * Videos de Ohara chan (capa a pantalla completa, detrás de todo):
 *   idle     en bucle cuando no pasa nada
 *   opening  al empezar cada sobre
 *   hit / good / normal  cuando sale la carta (según el nivel)
 *   soldOut  cuando el sobre llegó sin carta (pool agotado)
 */
export const MYSTERY_VIDEO_SLOTS = ["idle", "opening", "hit", "good", "normal", "soldOut"] as const;
export type MysteryVideoSlot = (typeof MYSTERY_VIDEO_SLOTS)[number];
export type MysteryVideos = Partial<Record<MysteryVideoSlot, { url: string }>>;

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

/** Momento en que sale la carta dentro de la revelación (cambia el video). */
export const MYSTERY_CARD_MS = 3_800;

/**
 * Qué video toca en `now`: el de abrir (desde el inicio del sobre) y el de la
 * reacción (desde que sale la carta), cada uno con cuántos ms lleva. null =
 * ninguno → se ve el de reposo. Si un video ya terminó, el overlay vuelve al
 * de reposo aunque la revelación siga.
 */
export function mysteryVideoAt(mystery: LiveOverlayMystery | null, now = Date.now()) {
  const videos = mystery?.videos;
  const current = currentReveal(mystery, now);
  if (!videos || !current) return null;
  const { reveal, elapsed } = current;
  if (elapsed < MYSTERY_CARD_MS) {
    return videos.opening ? { slot: "opening" as MysteryVideoSlot, key: `${reveal.id}:opening`, offsetMs: elapsed } : null;
  }
  const slot: MysteryVideoSlot = reveal.card ? reveal.tier : "soldOut";
  return videos[slot] ? { slot, key: `${reveal.id}:${slot}`, offsetMs: elapsed - MYSTERY_CARD_MS } : null;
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
    if (elapsed >= 0 && elapsed < MYSTERY_REVEAL_MS) return { reveal, elapsed };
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
  let videos: MysteryVideos | null = null;
  if (r.videos && typeof r.videos === "object") {
    videos = {};
    for (const slot of MYSTERY_VIDEO_SLOTS) {
      const v = (r.videos as Record<string, { url?: unknown } | undefined>)[slot];
      if (v && typeof v.url === "string" && v.url) videos[slot] = { url: v.url };
    }
  }
  return {
    board,
    showcase: showcase?.length ? showcase : null,
    reveals: reveals.map((x) => ({ ...x, tier: isMysteryTier(x.tier) ? x.tier : "normal" })),
    videos,
  };
}
