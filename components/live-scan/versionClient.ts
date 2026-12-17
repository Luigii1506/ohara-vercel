/**
 * Versión de la carta en el navegador: la huella ya dio el código; aquí se comparan por zonas las versiones US de
 * ese código (`lib/cards/scanVersions.ts`). Las imágenes oficiales se bajan una vez y su zona queda en memoria.
 */
import type { ScanIndexCard } from "@/lib/cards/scanEmbedding";
import {
  CODE_SURE_MARGIN,
  CODE_TIE_RATIO,
  ZONE_PX,
  codeMargin,
  codeTieBreak,
  packMatcher,
  pickVersion,
  tieFlips,
  zonePixels,
  type VersionPick,
} from "@/lib/cards/scanVersions";
import type { ScanIndex } from "./scanIndexClient";

const families = new WeakMap<ScanIndex, Map<string, ScanIndexCard[]>>();
const positions = new WeakMap<ScanIndex, Map<number, number>>();

/** Similitud de la huella con la de una carta del índice (sin bono). */
function embedScore(index: ScanIndex, embedding: Float32Array, cardId: number) {
  let pos = positions.get(index);
  if (!pos) {
    pos = new Map(index.cards.map((c, i) => [c.id, i]));
    positions.set(index, pos);
  }
  const i = pos.get(cardId);
  if (i === undefined) return -1;
  const off = i * index.dim;
  let s = 0;
  for (let k = 0; k < index.dim; k++) s += embedding[k] * index.vectors[off + k];
  return s / 127;
}
const zones = new Map<number, Promise<Float32Array | null>>();

export function familyOf(index: ScanIndex, code: string): ScanIndexCard[] {
  let byCode = families.get(index);
  if (!byCode) {
    byCode = new Map();
    for (const c of index.cards) {
      const list = byCode.get(c.code);
      if (list) list.push(c);
      else byCode.set(c.code, [c]);
    }
    families.set(index, byCode);
  }
  return byCode.get(code) ?? [];
}

function zoneCanvas() {
  return typeof OffscreenCanvas !== "undefined"
    ? new OffscreenCanvas(ZONE_PX, ZONE_PX)
    : Object.assign(document.createElement("canvas"), { width: ZONE_PX, height: ZONE_PX });
}

/** Zona de cualquier imagen/lienzo con la carta COMPLETA (se estira a ZONE_PX×ZONE_PX). */
export function zoneOf(source: CanvasImageSource, w: number, h: number): Float32Array {
  const canvas = zoneCanvas();
  const ctx = canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, w, h, 0, 0, ZONE_PX, ZONE_PX);
  return zonePixels(ctx.getImageData(0, 0, ZONE_PX, ZONE_PX).data);
}

function refZone(card: ScanIndexCard): Promise<Float32Array | null> {
  let p = zones.get(card.id);
  if (!p) {
    p = (async () => {
      if (!card.src) return null;
      const res = await fetch(card.src);
      if (!res.ok) return null;
      const bitmap = await createImageBitmap(await res.blob());
      const z = zoneOf(bitmap, bitmap.width, bitmap.height);
      bitmap.close();
      return z;
    })().catch(() => null);
    zones.set(card.id, p);
    // Si falló, que se reintente la próxima vez.
    p.then((z) => z || zones.delete(card.id));
  }
  return p;
}

/** Baja de antemano las versiones de unos códigos (p. ej. los mejores de la lectura previa). */
export function warmFamilies(index: ScanIndex, codes: string[]) {
  for (const code of codes) {
    const fam = familyOf(index, code);
    if (fam.length > 1) fam.forEach((c) => void refZone(c));
  }
}

/**
 * Precarga por detrás las versiones de TODAS las cartas de los sets que abres (pocas a la vez), para que la primera
 * lectura de cada carta no espere a bajar imágenes.
 */
export async function warmSets(index: ScanIndex, sets: string[], isCancelled: () => boolean = () => false) {
  const isPack = packMatcher(sets);
  const codes = Array.from(new Set(index.cards.filter(isPack).map((c) => c.code)));
  const cards = codes.flatMap((code) => {
    const fam = familyOf(index, code);
    return fam.length > 1 ? fam : [];
  });
  let next = 0;
  const worker = async () => {
    while (next < cards.length && !isCancelled()) await refZone(cards[next++]);
  };
  await Promise.all(Array.from({ length: 4 }, worker));
}

/**
 * ¿Qué CÓDIGO es? La huella decide si le saca `CODE_SURE_MARGIN` al siguiente código; si no, desempatan las zonas
 * entre esas dos cartas (puede subir la segunda al primer lugar). Seguro = margen claro, o zonas claras
 * (`CODE_TIE_RATIO`) y la ganadora sale de tus sobres.
 */
export async function resolveCode<T extends { card: ScanIndexCard; score: number }>(
  top: T[],
  query: { source: CanvasImageSource; w: number; h: number; rectified: boolean },
  sets: string[]
): Promise<{ top: T[]; codeSure: boolean; tie: number | null }> {
  if (!top.length) return { top, codeSure: false, tie: null };
  if (codeMargin(top) >= CODE_SURE_MARGIN) return { top, codeSure: true, tie: null };
  const a = top[0];
  const b = top.find((m) => m.card.code !== a.card.code);
  if (!b || !query.rectified) return { top, codeSure: false, tie: null };
  const [za, zb] = await Promise.all([refZone(a.card), refZone(b.card)]);
  if (!za || !zb) return { top, codeSure: false, tie: null };
  const t = codeTieBreak(zoneOf(query.source, query.w, query.h), za, zb);
  const isPack = packMatcher(sets);
  const flip = tieFlips(t, isPack(a.card), isPack(b.card));
  const win = flip ? b : a;
  const ordered = flip ? [b, ...top.filter((m) => m !== b)] : top;
  // Seguro solo si las zonas eligieron esa misma y con ventaja clara.
  const agrees = flip || t.winner === 0;
  return { top: ordered, codeSure: agrees && t.ratio >= CODE_TIE_RATIO && isPack(win.card), tie: t.ratio };
}

/**
 * Decide la versión. `query` = la carta enderezada (lienzo completo de la carta). Sin enderezar no se puede
 * comparar por zonas con confianza: sale con `sure: false`.
 */
export async function decideVersion(
  index: ScanIndex,
  code: string,
  embedding: Float32Array,
  query: { source: CanvasImageSource; w: number; h: number; rectified: boolean },
  sets: string[]
): Promise<VersionPick<ScanIndexCard> | null> {
  const fam = familyOf(index, code);
  if (!fam.length) return null;
  const loaded = await Promise.all(
    fam.map(async (card) => ({ card, zone: await refZone(card), embed: embedScore(index, embedding, card.id) }))
  );
  const family = loaded.filter((f): f is { card: ScanIndexCard; zone: Float32Array; embed: number } => Boolean(f.zone));
  if (!family.length) return null;
  const pick = pickVersion(zoneOf(query.source, query.w, query.h), family, sets);
  // Una versión cuya imagen no cargó no se comparó: la elección no puede ser «segura».
  const incomplete = family.length < fam.length;
  return { ...pick, sure: pick.sure && query.rectified && !incomplete };
}
