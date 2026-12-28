/**
 * Comparar colonias sin acentos ni «Col.»/«Fracc.». Puro (sin base de datos): lo usan el servidor
 * y el navegador (panel de envíos, formularios).
 */

export const foldColonia = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\b(col|colonia|fracc|fraccionamiento|barrio|unidad|u\.?\s*hab)\b\.?/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * La colonia oficial del C.P. que corresponde a lo escrito, o null si no está entre ellas
 * (J&T solo acepta las de su lista para ese C.P.).
 */
export function matchColonia(colonias: string[], text: string | null | undefined): string | null {
  const key = foldColonia(text ?? "");
  if (!key || !colonias.length) return null;
  const exact = colonias.find((name) => foldColonia(name) === key);
  if (exact) return exact;
  const haystack = ` ${key} `;
  const inside = colonias
    .filter((name) => foldColonia(name).length >= 4 && haystack.includes(` ${foldColonia(name)} `))
    .sort((a, b) => foldColonia(b).length - foldColonia(a).length);
  if (inside[0]) return inside[0];
  const starts = key.length >= 4 ? colonias.filter((name) => foldColonia(name).startsWith(`${key} `)) : [];
  return starts.length === 1 ? starts[0] : null;
}

// ─── Errores de dedo y sugerencias (dueño 2026-12-20: corregir solo lo seguro, sugerir lo probable) ──

/** Palabras de «tipo» mal escritas («Fraccionamkento», «Colnia») que no son parte del nombre. */
const TYPE_WORDS = ["colonia", "fraccionamiento", "barrio"];

export function editDistance(a: string, b: string, max = 99): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      if (row[j] < best) best = row[j];
    }
    if (best > max) return max + 1;
    prev = row;
  }
  return prev[b.length];
}

/** Como foldColonia, y además quita una palabra de tipo mal escrita al inicio («Fraccionamkento los pinos» → «los pinos»). */
export function looseColonia(text: string) {
  const words = foldColonia(text).split(" ").filter(Boolean);
  while (words.length > 1 && words[0].length >= 5 && TYPE_WORDS.some((w) => editDistance(words[0], w, 2) <= 2)) words.shift();
  return words.join(" ");
}

/**
 * Error de dedo SEGURO: lo escrito se parece a UNA sola colonia oficial del C.P. por 1–2 letras
 * («Fontana 3» no; «Fraccionamkento los pinos» → «Los Pinos», «Las Puentes 1er Sectr» → «Las Puentes 1er Sector»).
 * Solo se usa si `matchColonia` no encontró nada. null = no es seguro (se sugiere, no se pone).
 */
export function typoColonia(colonias: string[], text: string | null | undefined): string | null {
  const exact = matchColonia(colonias, text);
  if (exact) return exact;
  const key = looseColonia(text ?? "");
  if (key.length < 5 || !colonias.length) return null;
  const allowed = key.length >= 12 ? 2 : 1;
  // Los números no son errores de dedo: «Chihuahua 2000» nunca es «Chihuahua 2094» (caso JhonDoe).
  const digits = (t: string) => (t.match(/\d+/g) ?? []).join(" ");
  const scored = colonias
    .filter((name) => digits(looseColonia(name)) === digits(key))
    .map((name) => ({ name, d: editDistance(key, looseColonia(name), allowed + 1) }))
    .sort((a, b) => a.d - b.d);
  const [best, second] = scored;
  if (!best || best.d > allowed) return null;
  // Debe ser la única así de cerca (dos colonias parecidas = ya no es seguro).
  if (second && second.d <= best.d + 1) return null;
  return best.name;
}

export type ColoniaSuggestion = { name: string; why: string };

/**
 * Colonias probables (máx. 3) a partir de lo que escribió (línea 2, colonia, referencias, calle). El dueño
 * confirma con un clic: aquí sí vale adivinar porque nadie lo aplica solo.
 */
export function suggestColonias(colonias: string[], texts: (string | null | undefined)[]): ColoniaSuggestion[] {
  const out = new Map<string, ColoniaSuggestion>();
  const add = (name: string, why: string) => {
    if (!out.has(name)) out.set(name, { name, why });
  };
  const pieces = texts
    .flatMap((t) => String(t ?? "").split(/[,;·\n]| col\.? /i))
    .map((t) => t.trim())
    .filter((t) => looseColonia(t).length >= 3);
  for (const piece of pieces) {
    const typo = typoColonia(colonias, piece);
    if (typo) add(typo, `Escribió «${piece}»`);
  }
  for (const piece of pieces) {
    const key = looseColonia(piece);
    const words = new Set(key.split(" ").filter((w) => w.length >= 3));
    if (!words.size) continue;
    const scored = colonias
      .map((name) => {
        const theirs = looseColonia(name).split(" ").filter((w) => w.length >= 3);
        if (!theirs.length) return { name, score: 0 };
        const shared = theirs.filter((w) => words.has(w) || Array.from(words).some((x) => x.length >= 5 && editDistance(x, w, 1) <= 1)).length;
        // Parecido letra por letra solo entre textos de largo parecido (un renglón largo no «se parece» a todo).
        const theirKey = looseColonia(name);
        const comparable = Math.max(key.length, theirKey.length) <= Math.min(key.length, theirKey.length) * 1.5;
        const d = comparable ? editDistance(key, theirKey, 12) : 99;
        const near = d <= 12 ? 1 - d / Math.max(key.length, theirKey.length, 1) : 0;
        // Palabras: todas las de la colonia oficial están en lo que escribió («Centro» ⊂ «Mexticacán Centro» cuenta a medias).
        return { name, score: Math.max(shared === theirs.length ? Math.max(0.6, shared / Math.max(theirs.length, words.size)) : shared / Math.max(theirs.length, words.size), near) };
      })
      .filter((s) => s.score >= 0.5)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
    for (const s of scored) add(s.name, `Se parece a «${piece}»`);
  }
  return Array.from(out.values()).slice(0, 3);
}
