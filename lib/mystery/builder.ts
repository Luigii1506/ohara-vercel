import { mysteryTier, type MysteryTier } from "@/lib/live-overlay/mystery";

/**
 * Armador de pools de Mystery desde la carpeta (puro: lo usa el admin).
 *
 * El dueño dice cuántos sobres, cuánto valor quiere repartir en total y
 * cuántos hits; esto propone las cartas (de las libres que pasan sus filtros):
 *   1. Premio mayor: el hit más caro que no pase el tope (por defecto 12 % del total).
 *   2. Los demás hits: los más baratos (los hits cuestan; así alcanza para más).
 *   3. El resto: carta por carta, la más cercana a lo que falta ÷ lugares que
 *      faltan, así el total cae cerca del objetivo sin cartas raras.
 * Prefiere cartas distintas (no dos Kaido iguales) mientras haya opciones.
 * Es una SUGERENCIA: el dueño la ajusta a mano antes de agregar.
 */

export type BuilderCard = {
  listCardId: number;
  cardId: number;
  valueMxn: number | null;
  rarity: string | null;
  alternateArt: string | null;
};

export type BuilderInput = {
  count: number;
  targetMxn: number;
  hits: number;
  priceMxn: number;
  /** Tope del premio mayor (MXN). Por defecto 12 % del objetivo. */
  topPrizeMaxMxn?: number | null;
};

export type BuilderResult = {
  ids: number[];
  totalMxn: number;
  hits: number;
  topPrizeMxn: number | null;
  /** Avisos para el dueño (no alcanzan las cartas, el objetivo es muy bajo…). */
  notes: string[];
};

export const tierOfCard = (c: Pick<BuilderCard, "valueMxn" | "rarity" | "alternateArt">, priceMxn: number): MysteryTier =>
  mysteryTier({ valueMxn: c.valueMxn, priceMxn, rarity: c.rarity, alternateArt: c.alternateArt });

export function summarize(cards: Pick<BuilderCard, "valueMxn" | "rarity" | "alternateArt">[], priceMxn: number) {
  const tiers = { hit: 0, good: 0, normal: 0 } as Record<MysteryTier, number>;
  let total = 0;
  let unpriced = 0;
  let top = 0;
  for (const c of cards) {
    tiers[tierOfCard(c, priceMxn)] += 1;
    if (c.valueMxn == null) unpriced += 1;
    total += c.valueMxn ?? 0;
    top = Math.max(top, c.valueMxn ?? 0);
  }
  const revenue = cards.length * priceMxn;
  return { count: cards.length, total, revenue, margin: revenue - total, avg: cards.length ? total / cards.length : 0, tiers, unpriced, top };
}

export function suggestMysteryPool(candidates: BuilderCard[], input: BuilderInput): BuilderResult {
  const count = Math.max(0, Math.floor(input.count));
  const target = Math.max(0, input.targetMxn);
  const notes: string[] = [];
  // Sin precio no se puede planear el valor: fuera.
  const priced = candidates.filter((c) => c.valueMxn != null && c.valueMxn > 0);
  if (priced.length < candidates.length) notes.push(`${candidates.length - priced.length} carta(s) sin precio no se usan.`);
  if (!count) return { ids: [], totalMxn: 0, hits: 0, topPrizeMxn: null, notes };
  if (priced.length < count) notes.push(`Solo hay ${priced.length} carta(s) con precio para ${count} sobres.`);

  const isHit = (c: BuilderCard) => tierOfCard(c, input.priceMxn) === "hit";
  const hitsPool = priced.filter(isHit).sort((a, b) => a.valueMxn! - b.valueMxn!);
  const restPool = priced.filter((c) => !isHit(c));
  const wantHits = Math.min(Math.max(0, Math.floor(input.hits)), count, hitsPool.length);
  if (wantHits < input.hits) notes.push(`Solo hay ${hitsPool.length} hit(s) libres con estos filtros.`);

  const chosen: BuilderCard[] = [];
  const usedIds = new Set<number>();
  const usedCards = new Set<number>();
  const take = (c: BuilderCard) => {
    chosen.push(c);
    usedIds.add(c.listCardId);
    usedCards.add(c.cardId);
  };

  // 1. Premio mayor.
  let topPrize: number | null = null;
  if (wantHits > 0) {
    const cap = input.topPrizeMaxMxn && input.topPrizeMaxMxn > 0 ? input.topPrizeMaxMxn : target * 0.12;
    const prize = [...hitsPool].reverse().find((c) => c.valueMxn! <= cap) ?? hitsPool[0];
    take(prize);
    topPrize = prize.valueMxn;
  }
  // 2. Los demás hits, de los más baratos (distintos primero).
  const fillFrom = (pool: BuilderCard[], n: number) => {
    for (const pass of [true, false]) {
      for (const c of pool) {
        if (n <= 0) return;
        if (usedIds.has(c.listCardId) || (pass && usedCards.has(c.cardId))) continue;
        take(c);
        n -= 1;
      }
    }
  };
  fillFrom(hitsPool, wantHits - chosen.length);

  // 3. El resto, siguiendo lo que falta para el objetivo.
  let slots = count - chosen.length;
  const rest = [...restPool].sort((a, b) => a.valueMxn! - b.valueMxn!);
  while (slots > 0) {
    const sum = chosen.reduce((s, c) => s + c.valueMxn!, 0);
    const want = Math.max(0, (target - sum) / slots);
    let best: BuilderCard | null = null;
    let bestScore = Infinity;
    for (const c of rest) {
      if (usedIds.has(c.listCardId)) continue;
      // Repetir carta cuesta (se prefiere variedad), pero no la prohíbe.
      const score = Math.abs(c.valueMxn! - want) + (usedCards.has(c.cardId) ? want * 0.6 + 15 : 0);
      if (score < bestScore) {
        best = c;
        bestScore = score;
      }
    }
    if (!best) break;
    take(best);
    slots -= 1;
  }
  if (chosen.length < count) notes.push(`Faltaron ${count - chosen.length} carta(s): agrega más a la carpeta o afloja los filtros.`);

  const totalMxn = chosen.reduce((s, c) => s + c.valueMxn!, 0);
  if (target > 0 && Math.abs(totalMxn - target) > Math.max(150, target * 0.05)) {
    notes.push(
      totalMxn > target
        ? `Con estos hits no baja de ${Math.round(totalMxn).toLocaleString("es-MX")}: pide menos hits o súbele al objetivo.`
        : `No llega al objetivo con las cartas libres: pide más hits o súbele al tope del premio.`
    );
  }
  return { ids: chosen.map((c) => c.listCardId), totalMxn, hits: chosen.filter(isHit).length, topPrizeMxn: topPrize, notes };
}
