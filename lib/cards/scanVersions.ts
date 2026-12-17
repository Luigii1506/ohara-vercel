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
/**
 * Acabados de las Premium Booster (PRB): la misma carta con otro brillo. La imagen oficial casi no cambia y la cámara
 * no ve el brillo: entre ellos NUNCA es «segura» (prueba 2026-12-17: 2 errores «seguros» Reprint ↔ Jolly Roger).
 */
export const FINISH_VERSIONS = new Set<string>(["Reprint", "Jolly Roger Foil", "Textured Foil"]);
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
  /** Nombre (para juntar el DON!! normal con su dorado). */
  name?: string;
  /**
   * Sets de booster de los que sale esta carta según TCGplayer (`boosterSetsOfGroup`): [] = promo, starter, LT01…;
   * null/ausente = sin producto de TCGplayer (se usa set + versión).
   */
  pack?: string[] | null;
};

/**
 * Grupo de TCGplayer → sets de booster («OP18: The Dominance of God» → [OP18]; «OP14-EB04: …» → [OP14, EB04]).
 * La BD etiqueta como «Alternate Art» de OP12 promos de LT01, ST-32 o torneo (mismo arte + sello): el grupo de
 * TCGplayer es lo que de verdad dice si sale de un sobre. Release Event / Pre-Release, starters y promos = []; dentro
 * del grupo, los productos de `NON_BOOSTER_PRODUCT` también (vienen en otra caja).
 */
/** Productos dentro del grupo de un booster que NO salen de sus sobres (DON!! del Double Pack, Dash Pack, sets especiales). */
export const NON_BOOSTER_PRODUCT = /double pack|dash pack|special set|pre-release|release event/i;

export function boosterSetsOfGroup(groupName: string | null | undefined, productName?: string | null): string[] {
  if (!groupName || /release event|pre-release/i.test(groupName)) return [];
  if (productName && NON_BOOSTER_PRODUCT.test(productName)) return [];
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
      : // Sin producto: set + versión. Las PRB solo por TCGplayer (la BD trae «base de PRB01» = copia de la original).
        !/^PRB/i.test(card.setCode) && open.has(card.setCode.toUpperCase()) && PACK_VERSIONS.has(card.alt ?? null);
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

const isDon = (c: VersionCard) => /-DON$|^DON-/i.test(c.code);
/**
 * DON!! normal y su dorado: mismo nombre sin «(Gold)» y del mismo set. Viejos: «DON!! OP13» ×2 (código OP13-DON);
 * nuevos: «DON!! Alternate Art» / «DON!! Alternate Art (Gold)» (código DON-001 para todos; el set lo da TCGplayer).
 */
const donKey = (c: VersionCard) =>
  `${(c.name ?? "").replace(/\s*\(gold\)/i, "").trim().toLowerCase()}|${c.pack?.join(",") ?? c.setCode}`;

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
  /** Zonas: error de la 2ª ÷ el de la elegida (≥ SURE_RATIO = clara). Solo cuando decidieron las zonas. */
  ratio?: number;
  /** Zonas: la 2ª opción sale de tus sobres. */
  runnerUpPack?: boolean;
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

/**
 * Desempate de CÓDIGO cuando la huella no le saca `CODE_SURE_MARGIN` al segundo código: se comparan las dos cartas
 * por zonas (pesan los pixeles donde difieren). Prueba 2026-12-17 (todos los sets): las zonas acertaron 15/15 —en 4
 * corrigieron a la huella—; con ventaja ≥ CODE_TIE_RATIO y ganadora del sobre, el código queda seguro.
 */
export const CODE_TIE_RATIO = 1.5;

/** Las zonas de la foto contra dos referencias: quién gana y por cuánto (error del perdedor ÷ el del ganador). */
export function codeTieBreak(q: Float32Array, a: Float32Array, b: Float32Array): { winner: 0 | 1; ratio: number } {
  const [sa, sb] = zoneScores(q, [a, b]);
  const lo = Math.min(sa, sb);
  return { winner: sa <= sb ? 0 : 1, ratio: lo > 0 ? Math.max(sa, sb) / lo : Infinity };
}

/**
 * ¿Las zonas cambian el código de la huella (a = 1º, b = 2º)? Solo con ventaja clara y nunca de una carta de tus
 * sobres a una de fuera (prueba 2026-12-17: con ventaja < 1.5 cambiaron mal 4 de 5; OP14-089 → OP08-002 con 2.29).
 */
export function tieFlips(t: { winner: 0 | 1; ratio: number }, aInPack: boolean, bInPack: boolean) {
  return t.winner === 1 && t.ratio >= CODE_TIE_RATIO && (bInPack || !aInPack);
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
  // Gemelas: primero la del sobre CON producto de TCGplayer (la BD trae duplicados sin producto, p. ej. los DON!! de
  // PRB01 base = Alternate Art con la misma imagen), luego la del sobre, la base y lo demás.
  const linked = (c: C) => Boolean(c.pack?.length);
  const rank = (c: C) => (pack(c) ? (linked(c) ? 0 : 1) : c.alt == null ? 2 : 3);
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
  // Segura entre gemelas solo si UNA es del sobre (contando solo las que tienen producto, si alguna lo tiene).
  const twinsSure = (g: Group) => {
    const inPack = g.cards.filter(pack);
    const real = inPack.some(linked) ? inPack.filter(linked) : inPack;
    return real.length <= 1 && (g.cards.length === 1 || pack(g.cards[0]));
  };
  const finish = (c: C) => c.alt != null && FINISH_VERSIONS.has(c.alt);
  const result = (g: Group, method: VersionPick<C>["method"], clear: boolean, others: Group[]): VersionPick<C> => {
    // Otro acabado PRB del mismo código (aunque la huella o las zonas lo separen): la cámara no ve el brillo.
    // Solo si la elegida tiene ESE dibujo (base o acabado); una AA / Full Art / SP es otro dibujo y la huella lo separa.
    const chosen = g.cards[0];
    const sameArt = finish(chosen) || chosen.alt == null;
    const finishes = sameArt
      ? family.map((f) => f.card).filter((c) => finish(c) && !g.cards.includes(c) && (finish(chosen) || pack(c)))
      : [];
    // DON!!: normal y dorado del mismo dibujo y set son iguales salvo el color (la luz lo engaña).
    const donSiblings = isDon(chosen)
      ? family.map((f) => f.card).filter((c) => !g.cards.includes(c) && donKey(c) === donKey(chosen))
      : [];
    const sure = clear && twinsSure(g) && !finishes.length && !donSiblings.length;
    const alts = [...g.cards.slice(1), ...(clear ? [] : others.flatMap((o) => o.cards)), ...finishes, ...donSiblings];
    return {
      card: g.cards[0],
      method: method === "huella" && g.cards.length > 1 ? "gemela" : method,
      sure,
      alternatives: alts.filter((c, i) => alts.indexOf(c) === i),
    };
  };

  if (groups.length === 1) return result(groups[0], groups[0].cards.length > 1 ? "gemela" : "unica", true, []);

  groups.sort((a, b) => b.embed - a.embed);
  let near = groups.filter((g) => g.embed >= groups[0].embed - EMBED_CLEAR);
  const isPackGroup = (g: Group) => g.cards.some(pack);
  // La huella prefiere una versión que NO sale de tus sobres (Pre-Errata, promo) habiendo una del sobre: deciden las
  // zonas entre ambas (con la preferencia por el sobre) y nunca es «segura» (prueba 2026-12-17: OP01-041 base →
  // Pre-Errata; cambia solo el texto).
  const promoOverPack = !isPackGroup(near[0]) && !near.some(isPackGroup) && groups.some(isPackGroup);
  if (promoOverPack) near = [near[0], groups.find(isPackGroup)!];
  else if (near.length === 1) return result(near[0], "huella", true, []);

  const scores = zoneScores(q, near.map((g) => g.zone));
  const order = near.map((g, i) => ({ g, s: scores[i] })).sort((a, b) => a.s - b.s);
  let chosen = order[0];
  let method: VersionPick<C>["method"] = "zonas";
  if (!isPackGroup(chosen.g)) {
    const bestPack = order.find((o) => isPackGroup(o.g));
    if (bestPack && chosen.s >= PROMO_RATIO * bestPack.s) {
      chosen = bestPack;
      method = "sobre";
    }
  }
  const runnerUp = order.find((o) => o !== chosen)!;
  const clear = !promoOverPack && runnerUp.s >= SURE_RATIO * chosen.s;
  return {
    ...result(chosen.g, method, clear, [runnerUp.g]),
    ratio: chosen.s > 0 ? runnerUp.s / chosen.s : Infinity,
    runnerUpPack: isPackGroup(runnerUp.g),
  };
}
