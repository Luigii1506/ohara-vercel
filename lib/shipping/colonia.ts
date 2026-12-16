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
