/**
 * «eb05 sp», «op05 luffy rojo», «EB05 Extra Booster… Vol. 2 sp»: separa el SET de lo demás que se escribió, para buscar lo
 * demás DENTRO de ese set (dueño 2027-01-01). Puro: lo usan el servidor (`lib/cards/query.ts`) y la página.
 */

export type SetQueryGroup = { code: string; name: string; kind: string };

const alnum = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

/** «op18», «op-18», «st01», «st-01», «eb04» (de OP14-EB04)… */
export function codeKeys(code: string): string[] {
  if (!code) return [];
  const keys = [alnum(code)];
  const twoCodes = code.match(/^([A-Z]+\d+)-([A-Z]+\d+)$/);
  if (twoCodes) keys.push(alnum(twoCodes[1]), alnum(twoCodes[2]));
  return keys;
}

/** Palabras de la búsqueda; «eb 05» cuenta como «eb05». */
const wordsOf = (search: string) =>
  search
    .replace(/\b(op|st|eb|prb)\s+(\d{2})(?=\s|$)/gi, "$1$2")
    .split(/\s+/)
    .filter(Boolean);

/** Cuántas palabras seguidas del nombre del set vienen escritas (al elegirlo de la lista queda su nombre completo). */
function nameWordsTyped(words: string[], name: string) {
  const nameWords = name.split(/\s+/).filter(Boolean);
  let n = 0;
  while (n < nameWords.length && n < words.length && alnum(words[n]) === alnum(nameWords[n])) n += 1;
  // Una sola palabra suelta («luffy») es lo que se busca, no el nombre del set.
  return n >= 2 || n === nameWords.length ? n : 0;
}

const PRERELEASE_WORDS = new Set(["pre", "release", "prerelease"]);

/** El set que se escribió y el resto de la búsqueda; null si no hay un set claro (ninguno, o dos códigos distintos). */
export function splitSetQuery<G extends SetQueryGroup>(search: string, groups: G[]): { group: G; rest: string } | null {
  const words = wordsOf(search);
  const options: { group: G; typed: number; at: number }[] = [];
  const codeAt = new Set<number>();

  words.forEach((word, at) => {
    const key = alnum(word);
    for (const group of groups) {
      if (!codeKeys(group.code).includes(key)) continue;
      codeAt.add(at);
      options.push({ group, at, typed: nameWordsTyped(words.slice(at + 1), group.name) });
    }
  });
  if (codeAt.size > 1) return null;

  if (!codeAt.size) {
    // Sets sin código en TCGplayer: solo con su nombre completo al principio.
    for (const group of groups) {
      const total = group.name.split(/\s+/).filter(Boolean).length;
      if (!group.code && total > 1 && nameWordsTyped(words, group.name) === total) {
        return { group, rest: words.slice(total).join(" ") };
      }
    }
    return null;
  }

  // El booster y su pre-release comparten código: gana el nombre más completo y luego el que se pidió («op10 pre release»).
  const wantsPre = words.some((word) => PRERELEASE_WORDS.has(alnum(word)));
  const rank = (o: (typeof options)[number]) => o.typed * 10 + ((o.group.kind === "prerelease") === wantsPre ? 1 : 0);
  const best = options.reduce((a, b) => (rank(b) > rank(a) ? b : a));

  let rest = [...words.slice(0, best.at), ...words.slice(best.at + 1 + best.typed)];
  if (best.group.kind === "prerelease" && !best.typed) {
    rest = rest.filter((word) => !PRERELEASE_WORDS.has(alnum(word)) && !/^(events?|cards?)$/i.test(word));
  }
  return { group: best.group, rest: rest.join(" ") };
}

/** «op05 119» = la carta OP05-119, no «algo dentro del set». */
export const isCodeInTwoWords = (rest: string) => rest.split(/\s+/).some((word) => /^\d{3}$/.test(word));

/**
 * `hasVersionFilter` = trae prendido un filtro de versión (SP, alterna…): «eb05» solo ya cuenta como el set.
 * Lo que la PÁGINA vuelve a revisar sobre lo que ya filtró el servidor. Con «set + algo» no revisa nada: una SP de EB05 trae
 * el código de otro set (OP01-016) y la página la escondería.
 */
export function clientSearchOf(search: string, hasVersionFilter = false): string {
  const words = wordsOf(search);
  const hasSet = words.some((word) => /^(op|st|eb|prb)-?\d{2}(-?(op|eb)\d{2})?$/i.test(word));
  return hasSet && (words.length > 1 || hasVersionFilter) ? "" : search;
}
