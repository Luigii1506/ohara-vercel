/**
 * Encuentra la carta dentro del recuadro (cámara cenital) para la huella: un borde de más o unos grados de giro
 * bajan el acierto de ~97 % a ~35 % (experimento 2026-12-16). Puro (sin DOM): recibe RGBA y devuelve la caja
 * girada de la carta; el navegador la dibuja enderezada (`drawRectified` en components/live-scan/embedder.ts).
 *
 * Cómo: bordes (Sobel) → el giro dominante (histograma de orientaciones, ±10°) → perfiles de los bordes
 * proyectados sobre ese giro → el borde EXTERIOR fuerte de cada lado (no las líneas del marco de adentro) →
 * caja que debe tener la forma de una carta (63×88) o no se usa.
 */

export const CARD_RATIO = 63 / 88;

export type CardBox = {
  /** Centro, tamaño (ancho × alto de la carta parada) y giro en radianes, en píxeles de la imagen recibida. */
  cx: number;
  cy: number;
  w: number;
  h: number;
  angle: number;
  /** 0–1: qué tan clara se vio (fuerza de los 4 bordes contra el ruido). */
  confidence: number;
};

const MAX_ANGLE_DEG = 10;
const BIN_DEG = 0.5;

export function findCardBox(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number): CardBox | null {
  const n = width * height;
  const gray = new Float32Array(n);
  for (let i = 0; i < n; i++) gray[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];

  // Sobel.
  const gx = new Float32Array(n);
  const gy = new Float32Array(n);
  const mag = new Float32Array(n);
  let magSum = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const a = gray[i - width - 1], b = gray[i - width], c = gray[i - width + 1];
      const d = gray[i - 1], f = gray[i + 1];
      const g = gray[i + width - 1], h = gray[i + width], k = gray[i + width + 1];
      const sx = c + 2 * f + k - a - 2 * d - g;
      const sy = g + 2 * h + k - a - 2 * b - c;
      gx[i] = sx;
      gy[i] = sy;
      const m = Math.hypot(sx, sy);
      mag[i] = m;
      magSum += m;
    }
  }
  const strong = (magSum / n) * 2.5;

  // Giro dominante: orientaciones dobladas a ±45° (bordes verticales y horizontales cuentan igual).
  const bins = Math.round((2 * MAX_ANGLE_DEG) / BIN_DEG) + 1;
  const hist = new Float32Array(bins);
  for (let i = 0; i < n; i++) {
    if (mag[i] < strong) continue;
    let deg = (Math.atan2(gy[i], gx[i]) * 180) / Math.PI;
    deg = ((((deg + 45) % 90) + 90) % 90) - 45;
    if (Math.abs(deg) > MAX_ANGLE_DEG) continue;
    hist[Math.round((deg + MAX_ANGLE_DEG) / BIN_DEG)] += mag[i];
  }
  let peak = 0;
  for (let b = 1; b < bins; b++) if (hist[b] > hist[peak]) peak = b;
  // Suavizado: promedio ponderado con los vecinos.
  let wsum = 0, asum = 0;
  for (let b = Math.max(0, peak - 2); b <= Math.min(bins - 1, peak + 2); b++) {
    wsum += hist[b];
    asum += hist[b] * (b * BIN_DEG - MAX_ANGLE_DEG);
  }
  const angle = ((wsum ? asum / wsum : 0) * Math.PI) / 180;
  const cos = Math.cos(angle), sin = Math.sin(angle);

  // Perfiles: bordes «verticales» (gradiente horizontal en el marco girado) sobre u; «horizontales» sobre v.
  const cx0 = width / 2, cy0 = height / 2;
  const span = Math.ceil(Math.hypot(width, height));
  const pu = new Float32Array(span * 2 + 1);
  const pv = new Float32Array(span * 2 + 1);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      if (mag[i] < strong) continue;
      const dx = x - cx0, dy = y - cy0;
      const u = dx * cos + dy * sin;
      const v = -dx * sin + dy * cos;
      const gu = gx[i] * cos + gy[i] * sin;
      const gv = -gx[i] * sin + gy[i] * cos;
      if (Math.abs(gu) > 2 * Math.abs(gv)) pu[Math.round(u) + span] += Math.abs(gu);
      else if (Math.abs(gv) > 2 * Math.abs(gu)) pv[Math.round(v) + span] += Math.abs(gv);
    }
  }
  const smooth = (p: Float32Array) => {
    const out = new Float32Array(p.length);
    for (let i = 2; i < p.length - 2; i++) out[i] = (p[i - 2] + 2 * p[i - 1] + 3 * p[i] + 2 * p[i + 1] + p[i + 2]) / 9;
    return out;
  };
  const su = smooth(pu), sv = smooth(pv);

  /** El borde exterior: el pico fuerte (≥ 45 % del más fuerte de ese lado) más alejado del centro. */
  const outer = (p: Float32Array, from: number, to: number, outward: 1 | -1) => {
    let max = 0;
    for (let i = from; i <= to; i++) max = Math.max(max, p[i]);
    if (max <= 0) return null;
    const start = outward === 1 ? to : from;
    const end = outward === 1 ? from : to;
    for (let i = start; outward === 1 ? i >= end : i <= end; i -= outward) {
      if (p[i] >= 0.45 * max && p[i] >= p[i - 1] && p[i] >= p[i + 1]) return { at: i - span, strength: p[i] / max };
    }
    return null;
  };
  const halfW = width / 2, halfH = height / 2;
  const left = outer(su, span - Math.round(halfW), span - Math.round(halfW * 0.2), -1);
  const right = outer(su, span + Math.round(halfW * 0.2), span + Math.round(halfW), 1);
  const top = outer(sv, span - Math.round(halfH), span - Math.round(halfH * 0.2), -1);
  const bottom = outer(sv, span + Math.round(halfH * 0.2), span + Math.round(halfH), 1);
  if (!left || !right || !top || !bottom) return null;

  let w = right.at - left.at;
  let h = bottom.at - top.at;
  let rotated = 0;
  // ¿Carta acostada? (más ancha que alta) Arriba de la carta = izquierda de la imagen, igual que
  // `drawForEmbedding(…, { rotate: 90 })`.
  if (w > h) {
    [w, h] = [h, w];
    rotated = -Math.PI / 2;
  }
  const ratio = w / h;
  if (Math.abs(ratio - CARD_RATIO) > 0.12 * CARD_RATIO) return null;
  if (h < Math.min(width, height) * 0.35) return null;

  const mu = (left.at + right.at) / 2;
  const mv = (top.at + bottom.at) / 2;
  return {
    cx: cx0 + mu * cos - mv * sin,
    cy: cy0 + mu * sin + mv * cos,
    w,
    h,
    angle: angle + rotated,
    confidence: Math.min(left.strength, right.strength, top.strength, bottom.strength),
  };
}

/**
 * La carta enderezada a size×size (RGBA, bilineal) desde la caja: mismo resultado en navegador y en Node.
 * Fuera de la imagen = gris neutro.
 */
export function warpToSquare(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  box: Pick<CardBox, "cx" | "cy" | "w" | "h" | "angle">,
  size: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const cos = Math.cos(box.angle), sin = Math.sin(box.angle);
  for (let v = 0; v < size; v++) {
    for (let u = 0; u < size; u++) {
      const lx = ((u + 0.5) / size - 0.5) * box.w;
      const ly = ((v + 0.5) / size - 0.5) * box.h;
      const sx = box.cx + lx * cos - ly * sin - 0.5;
      const sy = box.cy + lx * sin + ly * cos - 0.5;
      const o = (v * size + u) * 4;
      const x0 = Math.floor(sx), y0 = Math.floor(sy);
      if (x0 < 0 || y0 < 0 || x0 + 1 >= width || y0 + 1 >= height) {
        out[o] = out[o + 1] = out[o + 2] = 128;
        out[o + 3] = 255;
        continue;
      }
      const fx = sx - x0, fy = sy - y0;
      const i00 = (y0 * width + x0) * 4, i10 = i00 + 4, i01 = i00 + width * 4, i11 = i01 + 4;
      for (let c = 0; c < 3; c++) {
        const top = rgba[i00 + c] * (1 - fx) + rgba[i10 + c] * fx;
        const bot = rgba[i01 + c] * (1 - fx) + rgba[i11 + c] * fx;
        out[o + c] = top * (1 - fy) + bot * fy;
      }
      out[o + 3] = 255;
    }
  }
  return out;
}
