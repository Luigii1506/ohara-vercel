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

export type LiveOverlayMystery = {
  /** Tablerito del pool activo (si el dueño lo prendió). */
  board: MysteryBoard | null;
  /** Revelaciones en curso o por venir (en orden). */
  reveals: MysteryReveal[];
};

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
  return { board, reveals: reveals.map((x) => ({ ...x, tier: isMysteryTier(x.tier) ? x.tier : "normal" })) };
}
