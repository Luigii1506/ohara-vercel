/**
 * Idioma de la PÁGINA (dueño 2026-12-22: «que la página esté en inglés o en español»; no es el idioma de las cartas).
 * Puro: lo usan el servidor (layout, rutas de API) y el navegador.
 *
 * Cómo se elige:
 *   1. Lo que la persona eligió en el menú (cookie `ohara-lang`, 1 año).
 *   2. El idioma de su teléfono/navegador (`Accept-Language`): si el primero es español o inglés, ese.
 *   3. Si su teléfono está en otro idioma: México → español; el resto del mundo → inglés (país de Vercel).
 */

export type Lang = "es" | "en";

export const LANGS: readonly Lang[] = ["es", "en"] as const;

export const LANG_COOKIE = "ohara-lang";

/** Un año: lo que eligió en el menú se recuerda. */
export const LANG_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function isLang(value: unknown): value is Lang {
  return value === "es" || value === "en";
}

/** Primer idioma del `Accept-Language` («es-MX,es;q=0.9,en;q=0.8» → «es»), o null. */
export function primaryLanguage(acceptLanguage: string | null | undefined): string | null {
  if (!acceptLanguage) return null;
  const ranked = acceptLanguage
    .split(",")
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const weight = q ? Number(q.slice(2)) : 1;
      return { tag: tag.trim().toLowerCase(), weight: Number.isFinite(weight) ? weight : 0, index };
    })
    .filter((item) => item.tag && item.tag !== "*" && item.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.index - b.index);
  const first = ranked[0]?.tag;
  return first ? first.split("-")[0] : null;
}

/** El idioma con el que llega alguien que nunca lo ha elegido. */
export function defaultLang({
  acceptLanguage,
  country,
}: {
  acceptLanguage?: string | null;
  country?: string | null;
}): Lang {
  const device = primaryLanguage(acceptLanguage);
  if (isLang(device)) return device;
  return (country ?? "").toUpperCase() === "MX" ? "es" : "en";
}

/** Lo elegido (cookie) o, si no hay, el de su teléfono / país. */
export function resolveLang(input: {
  cookie?: string | null;
  acceptLanguage?: string | null;
  country?: string | null;
}): Lang {
  return isLang(input.cookie) ? input.cookie : defaultLang(input);
}

/** Para fechas y números: «es-MX» / «en-US». */
export function localeOf(lang: Lang): string {
  return lang === "es" ? "es-MX" : "en-US";
}

/** Texto en el idioma pedido: `tx(lang, "Hola", "Hello")`. Para lo que no está en un componente (servidor, utilerías). */
export function tx(lang: Lang, es: string, en: string): string {
  return lang === "en" ? en : es;
}
