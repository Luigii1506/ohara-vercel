/**
 * Huella de imagen de las cartas (escáner en vivo). Puro: lo usan el navegador (Web Worker con WebGPU) y el
 * servidor (índice). Ver docs/ESCANER_HUELLA.md y reports «Reconocimiento rápido de cartas TCG».
 *
 * Cómo se hace una huella (IGUAL en la imagen oficial y en la cámara, si no, no se parecen):
 *  1. La carta COMPLETA (sin recorte central) estirada a SIZE×SIZE.
 *  2. La franja «SAMPLE» de las imágenes oficiales tapada con un gris fijo (también en la cámara: la carta física
 *     no la trae y así ninguna de las dos «ve» algo que la otra no).
 *  3. Normalización de ImageNet → DINOv2-small → CLS y promedio de los parches, cada uno L2 → juntos → L2.
 *  4. Se guarda cuantizada a int8 (×127).
 * Solo cartas región US.
 */

export const SCAN_EMBED_HF_MODEL = "Xenova/dinov2-small";
export const SCAN_EMBED_SIZE = 224;
/** Lo que se guarda en CardEmbedding.model: cambia si cambia CUALQUIER paso de arriba (y se recalcula todo). */
export const SCAN_EMBED_MODEL = "dinov2-small@224-mask1-clsmean";
export const SCAN_EMBED_DIM = 768;
/** Franja «SAMPLE» (fracción del alto) y su gris. */
export const SCAN_EMBED_MASK = { top: 0.415, height: 0.15, rgb: [124, 116, 104] as const };
import { packMatcher } from "./scanVersions";

const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

/**
 * Bono de similitud para lo que sale de los sobres que abres (`isPackCard`: sets abiertos + versión de booster):
 * empuja, no encierra (lo de la OP12-037).
 */
export const SCAN_SET_BONUS = 0.04;

/**
 * Para que la huella mande (sale al instante, sin Claude) la mejor carta debe parecerse a su imagen oficial al menos
 * esto (coseno, sin el bono del sobre). Lives del 17–18 dic: con el recuadro abarcando la mesa o la carta inclinada en
 * la mano, la huella daba 0.50–0.74 y SIEMPRE otra carta que Claude (2 veces «segura»: salió mal al instante). La
 * ventaja contra la segunda opción no basta: si nada se parece, todas quedan cerca y una gana por poco.
 */
export const SCAN_SURE_MIN_SCORE = 0.85;

/** RGB(A) intercalado SIZE×SIZE (la franja ya tapada) → tensor NCHW normalizado. */
export function pixelsToTensorData(pixels: Uint8ClampedArray | Uint8Array, channels: 3 | 4): Float32Array {
  const n = SCAN_EMBED_SIZE * SCAN_EMBED_SIZE;
  const data = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) data[c * n + i] = (pixels[i * channels + c] / 255 - MEAN[c]) / STD[c];
  }
  return data;
}

/** Filas de la franja «SAMPLE» en una imagen de SIZE de alto. */
export function maskRows(size = SCAN_EMBED_SIZE) {
  const top = Math.round(size * SCAN_EMBED_MASK.top);
  return { top, height: Math.round(size * SCAN_EMBED_MASK.height) };
}

const l2 = (v: Float32Array) => {
  let s = 0;
  for (let i = 0; i < v.length; i++) s += v[i] * v[i];
  s = Math.sqrt(s) || 1;
  for (let i = 0; i < v.length; i++) v[i] /= s;
  return v;
};

/** Salida de DINOv2 (last_hidden_state [1, 1+N, D]) → huella (CLS ‖ promedio de parches), L2. */
export function embeddingFromHidden(hidden: Float32Array, tokens: number, dim: number): Float32Array {
  const cls = l2(hidden.slice(0, dim));
  const mean = new Float32Array(dim);
  for (let t = 1; t < tokens; t++) for (let j = 0; j < dim; j++) mean[j] += hidden[t * dim + j];
  l2(mean);
  const out = new Float32Array(dim * 2);
  out.set(cls, 0);
  out.set(mean, dim);
  return l2(out);
}

export function quantize(v: Float32Array): Int8Array {
  const q = new Int8Array(v.length);
  for (let i = 0; i < v.length; i++) q[i] = Math.max(-127, Math.min(127, Math.round(v[i] * 127)));
  return q;
}

export type ScanIndexCard = {
  id: number;
  code: string;
  setCode: string;
  name: string;
  alt: string | null;
  /** Imagen oficial (para comparar versiones por zonas). */
  src?: string;
  /** Sets de booster de los que sale (grupo de TCGplayer); null = sin producto de TCGplayer. Ver `boosterSetsOfGroup`. */
  pack?: string[] | null;
};
export type ScanMatch = { card: ScanIndexCard; score: number; raw: number };

/**
 * Mejores `k` por coseno (vectores int8 ×127 contra la huella float L2) + bono de sets. `raw` = similitud sin bono.
 * 7,000 × 768 ≈ 5 M multiplicaciones: unos ms en el navegador.
 */
export function searchIndex(
  query: Float32Array,
  vectors: Int8Array,
  cards: ScanIndexCard[],
  opts: { sets?: string[]; k?: number } = {}
): ScanMatch[] {
  const dim = query.length;
  const isPack = packMatcher(opts.sets ?? []);
  const k = opts.k ?? 5;
  const top: ScanMatch[] = [];
  for (let c = 0; c < cards.length; c++) {
    let s = 0;
    const off = c * dim;
    for (let i = 0; i < dim; i++) s += query[i] * vectors[off + i];
    const raw = s / 127;
    const score = raw + (isPack(cards[c]) ? SCAN_SET_BONUS : 0);
    if (top.length < k || score > top[top.length - 1].score) {
      top.push({ card: cards[c], score, raw });
      top.sort((a, b) => b.score - a.score);
      if (top.length > k) top.pop();
    }
  }
  return top;
}

/** Binario del índice: [u32 largo del JSON][JSON de cartas][padding a 4][int8 vectores]. */
export function decodeScanIndex(buf: ArrayBuffer): { model: string; dim: number; cards: ScanIndexCard[]; vectors: Int8Array } {
  const view = new DataView(buf);
  const len = view.getUint32(0, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
  const start = 4 + len + ((4 - ((4 + len) % 4)) % 4);
  return { model: meta.model, dim: meta.dim, cards: meta.cards, vectors: new Int8Array(buf, start) };
}
