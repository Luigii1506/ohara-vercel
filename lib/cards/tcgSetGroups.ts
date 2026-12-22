import prisma from "@/lib/prisma";
import { isOneEditAway, normalizeSetSearchText } from "@/lib/cards/setSearch";

/**
 * Sets «como TCGplayer» (dueño 2026-12-22: al escribir «op18» salían OP10/OP11/OP12 Release Event y montones de promos
 * sueltas, sin código). Nuestra tabla `Set` tiene ~430 filas (cada torneo, Winner, Store Championship… es su propio set);
 * TCGplayer agrupa todo en ~90 sets: boosters, Extra/Premium, mazos de inicio, «Release Event Cards» (pre-release) y una
 * sola bolsa de promos. El buscador solo ofrece ESOS, con su código (OP18, ST-01, EB05, OP14-EB04…).
 *
 * Cada set nuestro cae en el set de TCGplayer al que pertenece la MAYORÍA de sus cartas US ligadas a un producto
 * (`TcgCatalogProduct.metadata.groupId`, del espejo diario de tcgcsv). Sin listas a mano: un set nuevo entra solo cuando
 * el catálogo se sincroniza y sus cartas se ligan. Elegir uno = filtrar por TODOS nuestros sets de ese grupo
 * (`setIdsForSearchSet`, en `lib/cards/query.ts`).
 */

export type TcgSetKind = "booster" | "prerelease" | "starter" | "extra" | "premium" | "promo" | "other";

export type TcgSetGroup = {
  groupId: number;
  /** Código de TCGplayer: OP18, ST-01, EB05, OP14-EB04, OP-PR… */
  code: string;
  /** Nombre de TCGplayer sin el código: «The Dominance of God», «… Release Event Cards». */
  name: string;
  kind: TcgSetKind;
  /** Nuestros sets que caen aquí. */
  setIds: number[];
  /** El nuestro con más cartas del grupo: es el id que viaja como `searchSetId`. */
  primarySetId: number;
  /** Fecha del set principal (para ordenar: lo más nuevo primero). */
  releasedAt: number;
};

export const TCG_SET_KIND_LABEL: Record<TcgSetKind, string> = {
  booster: "Booster",
  prerelease: "Pre-release",
  starter: "Mazo de inicio",
  extra: "Extra booster",
  premium: "Premium booster",
  promo: "Promos",
  other: "Especial",
};

/** Lo mismo en inglés (idioma de la página, dueño 2026-12-22). */
export const TCG_SET_KIND_LABEL_EN: Record<TcgSetKind, string> = {
  booster: "Booster",
  prerelease: "Pre-release",
  starter: "Starter deck",
  extra: "Extra booster",
  premium: "Premium booster",
  promo: "Promos",
  other: "Special",
};

/** Los sets de TCGplayer sin código en el nombre usan su abreviatura oficial. */
const UNPREFIXED_CODES: Record<string, string> = {
  "one piece promotion cards": "OP-PR",
  "one piece collection sets": "OP-CS",
  "revision pack cards": "OP-RP",
  "one piece demo deck cards": "OP-DD",
};

/** Palabras extra para encontrar cada tipo («pre», «promo», «inicio»…). */
const KIND_WORDS: Record<TcgSetKind, string[]> = {
  booster: ["booster"],
  prerelease: ["prerelease", "pre", "release", "event"],
  starter: ["starter", "deck", "inicio", "mazo"],
  extra: ["extra", "booster"],
  premium: ["premium", "booster"],
  promo: ["promo", "promos", "promocion", "promociones"],
  other: [],
};

const CODE_PREFIX_RE = /^([A-Z]{1,4}-?\d{2}(?:-[A-Z]{1,4}\d{2})?):\s*(.+)$/;

export function parseTcgGroupName(groupName: string): { code: string; name: string; kind: TcgSetKind } {
  const trimmed = groupName.trim();
  const match = trimmed.match(CODE_PREFIX_RE);
  const code = match ? match[1] : UNPREFIXED_CODES[trimmed.toLowerCase()] ?? "";
  const name = match ? match[2].trim() : trimmed;
  let kind: TcgSetKind = "other";
  if (/release event cards|pre-?release/i.test(name)) kind = "prerelease";
  else if (code === "OP-PR") kind = "promo";
  else if (/^(ST|SD|LT)/.test(code)) kind = "starter";
  else if (/^EB/.test(code)) kind = "extra";
  else if (/^PRB/.test(code)) kind = "premium";
  else if (/^OP\d/.test(code)) kind = "booster";
  return { code, name, kind };
}

const TTL_MS = 60 * 60 * 1000;
let cache: { at: number; groups: TcgSetGroup[]; bySetId: Map<number, TcgSetGroup> } | null = null;

async function loadGroups() {
  const rows = await prisma.$queryRaw<
    { setId: number; groupId: number; groupName: string; n: number; releaseDate: Date | null }[]
  >`
    SELECT cs."setId" AS "setId",
           (t.metadata->>'groupId')::int AS "groupId",
           max(t.metadata->>'groupName') AS "groupName",
           count(*)::int AS n,
           max(s.release_date) AS "releaseDate"
    FROM "CardSet" cs
    JOIN "Card" c ON c.id = cs."cardId" AND c.region = 'US'
    JOIN "Set" s ON s.id = cs."setId"
    JOIN "TcgCatalogProduct" t ON t."linkedCardId" = c.id
    WHERE t.metadata->>'groupId' IS NOT NULL
    GROUP BY 1, 2`;

  // Cada set nuestro → el grupo con más de sus cartas (empate: el grupo más chico en id, estable).
  const best = new Map<number, (typeof rows)[number]>();
  for (const row of rows) {
    const current = best.get(row.setId);
    if (!current || row.n > current.n || (row.n === current.n && row.groupId < current.groupId)) best.set(row.setId, row);
  }

  const byGroup = new Map<number, { groupName: string; sets: { setId: number; n: number; releasedAt: number }[] }>();
  for (const row of Array.from(best.values())) {
    const entry = byGroup.get(row.groupId) ?? { groupName: row.groupName, sets: [] };
    entry.sets.push({ setId: row.setId, n: row.n, releasedAt: row.releaseDate ? new Date(row.releaseDate).getTime() : 0 });
    byGroup.set(row.groupId, entry);
  }

  const groups: TcgSetGroup[] = [];
  for (const [groupId, entry] of Array.from(byGroup.entries())) {
    const sets = entry.sets.sort((a, b) => b.n - a.n || a.setId - b.setId);
    const parsed = parseTcgGroupName(entry.groupName ?? "");
    if (!parsed.name) continue;
    groups.push({
      groupId,
      ...parsed,
      setIds: sets.map((s) => s.setId),
      primarySetId: sets[0].setId,
      releasedAt: sets[0].releasedAt,
    });
  }

  const bySetId = new Map<number, TcgSetGroup>();
  for (const group of groups) for (const setId of group.setIds) bySetId.set(setId, group);
  return { groups, bySetId };
}

export async function getTcgSetGroups(forceRefresh = false) {
  if (!forceRefresh && cache && Date.now() - cache.at < TTL_MS) return cache;
  const loaded = await loadGroups();
  cache = { at: Date.now(), ...loaded };
  return cache;
}

/** El set elegido en el buscador → TODOS nuestros sets de su set de TCGplayer (si no cae en ninguno, solo ese). */
export async function setIdsForSearchSet(setId: number): Promise<number[]> {
  try {
    const { bySetId } = await getTcgSetGroups();
    return bySetId.get(setId)?.setIds ?? [setId];
  } catch (error) {
    console.error("tcgSetGroups: no se pudo agrupar el set", error);
    return [setId];
  }
}

const alnum = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

/** «op18», «op-18», «st01», «st-01», «eb04» (de OP14-EB04)… */
function codeKeys(code: string): string[] {
  if (!code) return [];
  const keys = [alnum(code)];
  const twoCodes = code.match(/^([A-Z]+\d+)-([A-Z]+\d+)$/);
  if (twoCodes) keys.push(alnum(twoCodes[1]), alnum(twoCodes[2]));
  return keys;
}

function wordMatches(token: string, words: string[]) {
  if (/^\d+$/.test(token)) return words.includes(token);
  return words.some(
    (word) =>
      word.startsWith(token) ||
      (token.length >= 4 && word.length >= 4 && !/\d/.test(word) && isOneEditAway(token, word)),
  );
}

export type TcgSetSuggestion = TcgSetGroup & { score: number };

/**
 * Lo que sale al escribir en el buscador. El código manda: «op18» = OP18 (y luego su pre-release), nunca OP10 por
 * «error de dedo» (los números deben ser exactos). Las palabras buscan en el nombre de TCGplayer («romance», «luffy»).
 */
export async function rankTcgSetSuggestions(query: string, limit = 8): Promise<TcgSetSuggestion[]> {
  const raw = query.trim();
  const whole = alnum(raw);
  if (whole.length < 2) return [];
  const tokens = normalizeSetSearchText(raw).split(/\s+/).filter(Boolean);
  const { groups } = await getTcgSetGroups();

  const ranked: TcgSetSuggestion[] = [];
  for (const group of groups) {
    const keys = codeKeys(group.code);
    const words = normalizeSetSearchText(`${group.name} ${KIND_WORDS[group.kind].join(" ")}`).split(/\s+/).filter(Boolean);
    let score = 0;

    if (keys.includes(whole)) {
      score = 1000;
    } else {
      // «op18 god»: una palabra es el código y las demás van en el nombre.
      const codeToken = tokens.find((token) => keys.includes(alnum(token)));
      const rest = tokens.filter((token) => token !== codeToken);
      const restMatch = rest.length > 0 && rest.every((token) => wordMatches(token, words));
      if (codeToken && (rest.length === 0 || restMatch)) score = 900;
      else if (keys.some((key) => key.startsWith(whole)) && /[a-z]/.test(whole)) score = 600;
      else if (tokens.length > 0 && tokens.every((token) => wordMatches(token, words))) score = 300;
    }
    if (!score) continue;
    // Con el mismo código va primero el booster/mazo y después su pre-release.
    if (group.kind === "prerelease") score -= 50;
    ranked.push({ ...group, score });
  }

  return ranked
    .sort((a, b) => b.score - a.score || b.releasedAt - a.releasedAt || a.code.localeCompare(b.code))
    .slice(0, Math.min(Math.max(limit, 1), 12));
}
