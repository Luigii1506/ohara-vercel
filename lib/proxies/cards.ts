import type { CardWithCollectionData, DeckCard } from "@/types";

/**
 * Cartas de /proxies (cliente): la forma de cada carta elegida y cómo pedir cartas por código exacto
 * (`GET /api/cards?exact=…`, misma región y alternas que el catálogo).
 */

/** Una carta elegida para imprimir: `base` da los datos de la carta, `version` la imagen (normal o alterna). */
export function toProxyCard(
  base: CardWithCollectionData,
  version: CardWithCollectionData,
  quantity: number,
): DeckCard {
  return {
    cardId: Number(version.id),
    id: Number(version.id),
    name: base.name,
    rarity: base.rarity ?? "",
    src: version.src,
    quantity,
    code: base.code,
    color: base.colors?.length ? base.colors[0].color : "gray",
    colors: base.colors ?? [],
    cost: base.cost ?? "",
    category: base.category,
    set: version.sets?.[0]?.set?.title ?? base.sets?.[0]?.set?.title ?? "",
    power: base.power ?? "",
    counter: base.counter ?? "",
    attribute: base.attribute ?? "",
  };
}

/**
 * Todas las versiones de una carta: la normal primero y luego sus alternas en orden FIJO (por id). El servidor puede
 * mandarlas en otro orden en cada consulta y la cuadrícula no debe brincar mientras eliges.
 */
export function versionsOf(base: CardWithCollectionData): CardWithCollectionData[] {
  const seen = new Set<string>([String(base.id)]);
  const alternates = (base.alternates ?? [])
    .filter((alt) => {
      const key = String(alt.id);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => Number(a.id) - Number(b.id));
  return [base, ...alternates];
}

/** Cómo se llama cada versión en la lista («Normal», «Alternate Art», «Manga»…). */
export function versionLabel(card: CardWithCollectionData): string {
  const alt = (card.alternateArt ?? "").trim();
  return alt || "Normal";
}

const CHUNK = 80;

/** Cartas base (con sus alternas) por código exacto. Un código puede no existir en la región elegida. */
export async function fetchCardsByCodes(
  codes: string[],
  region?: string | null,
): Promise<Map<string, CardWithCollectionData>> {
  const unique = Array.from(new Set(codes.map((code) => code.trim().toUpperCase()).filter(Boolean)));
  const result = new Map<string, CardWithCollectionData>();
  for (let i = 0; i < unique.length; i += CHUNK) {
    const chunk = unique.slice(i, i + CHUNK);
    const params = new URLSearchParams({ exact: chunk.join(","), limit: "200" });
    if (region) params.set("region", region);
    const response = await fetch(`/api/cards?${params.toString()}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`No se pudieron buscar las cartas (${response.status})`);
    const data = (await response.json()) as { items?: CardWithCollectionData[] };
    for (const card of data.items ?? []) {
      const code = card.code?.toUpperCase();
      if (!code) continue;
      // Si hay dos bases con el mismo código, se queda la que trae más versiones.
      const current = result.get(code);
      if (!current || (card.alternates?.length ?? 0) > (current.alternates?.length ?? 0)) result.set(code, card);
    }
  }
  return result;
}
