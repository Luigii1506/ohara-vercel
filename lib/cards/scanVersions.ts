/**
 * Versión de la carta (escáner por huella). La huella encuentra el CÓDIGO; entre las versiones de ese código decide
 * esto. Puro (sin DOM): lo usan el navegador y las pruebas. Ver docs/ESCANER_HUELLA.md.
 *
 * 1. «Lo que sale de tus sobres» (`isPackCard`): la carta está en el grupo de BOOSTER de TCGplayer de un set que
 *    abres (sin producto de TCGplayer: set + versión base/AA/SP/Manga/TR). Las promos con sello (Pre-Release, Judge, Release event…), reimpresiones y aniversarios casi
 *    nunca salen de un sobre: solo ganan si la cámara las ve CLARAMENTE distintas (`PROMO_RATIO`).
 * 2. Versiones con imagen idéntica («gemelas», p. ej. Reprint) no se pueden separar con cámara: se queda la del sobre.
 * 3. Las demás se comparan SOLO en las zonas donde difieren (sello, marco, firma, arte): la foto se iguala en
 *    luz/color y cada pixel pesa lo que cambian las versiones ahí. Prueba 2026-12-17: versión correcta 85 % → 98 %.
 */

import { maskRows } from "./scanEmbedding";

/** Versiones que salen de un sobre de booster (`Card.alternateArt`; null = base). */
export const PACK_VERSIONS = new Set<string | null>([null, "Alternate Art", "Special Card", "Manga Art", "Treasure Rare"]);
/** Resolución de la comparación por zonas (la carta estirada a ZONE_PX×ZONE_PX). */
export const ZONE_PX = 160;
/** Diferencia media (0–255) por debajo de la cual dos referencias son la MISMA imagen. */
export const TWIN_DIFF = 2.5;
/** Una versión que no sale de sobres gana solo si su error es < PROMO_RATIO × el de la mejor del sobre. */
export const PROMO_RATIO = 0.6;
/** «Segura»: la segunda opción tiene al menos SURE_RATIO × el error de la elegida. */
export const SURE_RATIO = 1.5;

const BLUR_SIGMA = 1.2;
const CLIP = 3 * 60 * 60; // un reflejo no decide: error máximo por pixel

export type VersionCard = {
  id: number;
  code: string;
  setCode: string;
  alt: string | null;
  /**
   * Sets de booster de los que sale esta carta según TCGplayer (`boosterSetsOfGroup`): [] = promo, starter, LT01…;
   * null/ausente = sin producto de TCGplayer (se usa set + versión).
   */
  pack?: string[] | null;
};

/**
 * Grupo de TCGplayer → sets de booster («OP18: The Dominance of God» → [OP18]; «OP14-EB04: …» → [OP14, EB04]).
 * La BD etiqueta como «Alternate Art» de OP12 promos de LT01, ST-32 o torneo (mismo arte + sello): el grupo de
 * TCGplayer es lo que de verdad dice si sale de un sobre. Release Event / Pre-Release, starters y promos = [].
 */
export function boosterSetsOfGroup(groupName: string | null | undefined): string[] {
  if (!groupName || /release event|pre-release/i.test(groupName)) return [];
  const m = /^([A-Z]+\d+(?:-[A-Z]+\d+)*):/.exec(groupName.trim());
  if (!m) return [];
  return m[1].split("-").filter((s) => /^(OP|EB|PRB)\d+$/.test(s));
}

/** ¿Puede salir de los sobres que abres? (arma el filtro una vez; úsalo en ciclos). */
export function packMatcher(sets: readonly string[]) {
  const open = new Set(sets.map((s) => s.toUpperCase()));
  return (card: Pick<VersionCard, "setCode" | "alt" | "pack">) =>
    card.pack
      ? card.pack.some((set) => open.has(set))
      : open.has(card.setCode.toUpperCase()) && PACK_VERSIONS.has(card.alt ?? null);
}

export function isPackCard(card: Pick<VersionCard, "setCode" | "alt" | "pack">, sets: readonly string[]) {
  return packMatcher(sets)(card);
}

const KERNEL = (() => {
  const r = Math.ceil(BLUR_SIGMA * 3);
  const k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * BLUR_SIGMA ** 2)));
  const s = k.reduce((a, b) => a + b, 0);
  return k.map((v) => v / s);
})();

/**
 * RGBA de ZONE_PX×ZONE_PX (la carta completa estirada) → RGB desenfocado en Float32; la franja «SAMPLE» = NaN
 * (no se compara: la carta física no la trae).
 */
export function zonePixels(rgba: Uint8ClampedArray | Uint8Array): Float32Array {
  const P = ZONE_PX;
  const r = (KERNEL.length - 1) / 2;
  const tmp = new Float32Array(P * P * 3);
  for (let y = 0; y < P; y++)
    for (let x = 0; x < P; x++)
      for (let c = 0; c < 3; c++) {
        let s = 0;
        for (let k = -r; k <= r; k++) s += KERNEL[k + r] * rgba[(y * P + Math.min(P - 1, Math.max(0, x + k))) * 4 + c];
        tmp[(y * P + x) * 3 + c] = s;
      }
  const out = new Float32Array(P * P * 3);
  const band = maskRows(P);
  for (let y = 0; y < P; y++)
    for (let x = 0; x < P; x++)
      for (let c = 0; c < 3; c++) {
        if (y >= band.top && y < band.top + band.height) {
          out[(y * P + x) * 3 + c] = NaN;
          continue;
        }
        let s = 0;
        for (let k = -r; k <= r; k++) s += KERNEL[k + r] * tmp[(Math.min(P - 1, Math.max(0, y + k)) * P + x) * 3 + c];
        out[(y * P + x) * 3 + c] = s;
      }
  return out;
}

/** Diferencia media (0–255) entre dos zonas: ~0 = misma imagen. */
export function zoneDiff(a: Float32Array, b: Float32Array) {
  let s = 0;
  let n = 0;
  for (let i = 0; i < a.length; i++) {
    if (Number.isNaN(a[i])) continue;
    s += Math.abs(a[i] - b[i]);
    n++;
  }
  return n ? s / n : 0;
}

/** Error de la foto contra cada referencia, solo donde las referencias difieren (menor = más parecida). */
export function zoneScores(q: Float32Array, refs: Float32Array[]): number[] {
  const n = ZONE_PX * ZONE_PX;
  const mu = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) {
    let s = 0;
    for (const r of refs) s += r[i];
    mu[i] = s / refs.length;
  }
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (Number.isNaN(mu[i * 3])) continue;
    let v = 0;
    for (const r of refs) for (let k = 0; k < 3; k++) v += (r[i * 3 + k] - mu[i * 3 + k]) ** 2;
    w[i] = v / refs.length;
  }
  // Igualar la foto a la referencia promedio por canal (a·x + b, mínimos cuadrados): quita cambios de luz.
  const qn = new Float32Array(n * 3);
  for (let k = 0; k < 3; k++) {
    let sx = 0, sy = 0, sxx = 0, sxy = 0, m = 0;
    for (let i = 0; i < n; i++) {
      const y = mu[i * 3 + k];
      if (Number.isNaN(y)) continue;
      const x = q[i * 3 + k];
      sx += x;
      sy += y;
      sxx += x * x;
      sxy += x * y;
      m++;
    }
    const a = (m * sxy - sx * sy) / (m * sxx - sx * sx || 1);
    const b = (sy - a * sx) / (m || 1);
    for (let i = 0; i < n; i++) qn[i * 3 + k] = a * q[i * 3 + k] + b;
  }
  return refs.map((r) => {
    let s = 0;
    let ws = 0;
    for (let i = 0; i < n; i++) {
      if (!w[i]) continue;
      let d = 0;
      for (let k = 0; k < 3; k++) d += (qn[i * 3 + k] - r[i * 3 + k]) ** 2;
      s += w[i] * Math.min(d, CLIP);
      ws += w[i];
    }
    return ws ? s / ws : 0;
  });
}

export type VersionPick<C extends VersionCard> = {
  card: C;
  /**
   * unica = no hay otra versión · gemela = hay otra con la MISMA imagen · huella = otro dibujo, la huella lo separa ·
   * zonas = casi iguales, se comparó donde cambian · sobre = casi iguales y ganó la que sale de tus sobres
   */
  method: "unica" | "gemela" | "huella" | "zonas" | "sobre";
  /** false = mostrar «versión por confirmar» (o preguntar) en vez de afirmarla. */
  sure: boolean;
  /** Las demás versiones posibles (misma imagen o muy parecidas), para elegir con un toque. */
  alternatives: C[];
};

/**
 * El CÓDIGO es seguro si la huella le saca al menos esto a cualquier otro código. Menos = cartas de otro código con
 * el mismo dibujo (reimpresiones OP12-021 / OP09-092): «por confirmar». Prueba 2026-12-17 (índice real, 426 cartas de
 * sobre, bono 0.04): con 0.02 hubo 1 error «seguro»; con 0.03, 0 errores y ~93 % de lecturas seguras.
 */
export const CODE_SURE_MARGIN = 0.03;

/** Ventaja del primer código sobre el siguiente código distinto (`top` ordenado, con bono). */
export function codeMargin(top: { card: { code: string }; score: number }[]) {
  if (!top.length) return 0;
  const next = top.find((m) => m.card.code !== top[0].card.code);
  return top[0].score - (next ? next.score : top[top.length - 1].score);
}

/** Si la huella prefiere un dibujo por al menos esto, es OTRO dibujo: decide la huella, no las zonas. */
export const EMBED_CLEAR = 0.04;

/**
 * Elige la versión entre las del MISMO código. `family` = todas las versiones US de ese código con su zona
 * (`zonePixels` de la imagen oficial) y `embed` = similitud de la huella de la foto con la suya (sin bono).
 * `sets` = los sets que abres.
 *  1. Versiones con la misma imagen se juntan (gemelas): gana la del sobre, si no la base.
 *  2. Dibujo distinto (la huella separa por ≥ EMBED_CLEAR): decide la huella.
 *  3. Casi iguales (sello, marco, firma): zonas SOLO entre esas, y la del sobre gana salvo que la otra se vea
 *     claramente (`PROMO_RATIO`).
 */
export function pickVersion<C extends VersionCard>(
  q: Float32Array,
  family: { card: C; zone: Float32Array; embed: number }[],
  sets: string[]
): VersionPick<C> {
  const pack = packMatcher(sets);
  const rank = (c: C) => (pack(c) ? 0 : c.alt == null ? 1 : 2);
  type Group = { cards: C[]; zone: Float32Array; embed: number };
  const groups: Group[] = [];
  for (const f of family) {
    const g = groups.find((x) => zoneDiff(x.zone, f.zone) < TWIN_DIFF);
    if (g) {
      g.cards.push(f.card);
      g.embed = Math.max(g.embed, f.embed);
    } else groups.push({ cards: [f.card], zone: f.zone, embed: f.embed });
  }
  for (const g of groups) g.cards.sort((a, b) => rank(a) - rank(b));
  const twinsSure = (g: Group) => g.cards.filter(pack).length <= 1 && (g.cards.length === 1 || pack(g.cards[0]));
  const result = (g: Group, method: VersionPick<C>["method"], clear: boolean, others: Group[]): VersionPick<C> => ({
    card: g.cards[0],
    method: method === "huella" && g.cards.length > 1 ? "gemela" : method,
    sure: clear && twinsSure(g),
    alternatives: [...g.cards.slice(1), ...(clear ? [] : others.flatMap((o) => o.cards))],
  });

  if (groups.length === 1) return result(groups[0], groups[0].cards.length > 1 ? "gemela" : "unica", true, []);

  groups.sort((a, b) => b.embed - a.embed);
  const near = groups.filter((g) => g.embed >= groups[0].embed - EMBED_CLEAR);
  if (near.length === 1) return result(near[0], "huella", true, []);

  const scores = zoneScores(q, near.map((g) => g.zone));
  const order = near.map((g, i) => ({ g, s: scores[i] })).sort((a, b) => a.s - b.s);
  let chosen = order[0];
  let method: VersionPick<C>["method"] = "zonas";
  const isPackGroup = (g: Group) => g.cards.some(pack);
  if (!isPackGroup(chosen.g)) {
    const bestPack = order.find((o) => isPackGroup(o.g));
    if (bestPack && chosen.s >= PROMO_RATIO * bestPack.s) {
      chosen = bestPack;
      method = "sobre";
    }
  }
  const runnerUp = order.find((o) => o !== chosen)!;
  const clear = runnerUp.s >= SURE_RATIO * chosen.s;
  return result(chosen.g, method, clear, [runnerUp.g]);
}
