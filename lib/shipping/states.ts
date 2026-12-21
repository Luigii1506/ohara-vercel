/**
 * Estados de México y cómo se llaman (puro: lo usan el formulario y el servidor). Fuente de los municipios y del
 * estado de cada C.P.: el catálogo de Correos de México (SEPOMEX, tabla PostalSettlement, lib/shipping/places.ts).
 */

/** Nombres del catálogo / GeoNames → como los conoce la gente (y J&T). */
export const STATE_NAMES: Record<string, string> = {
  "Distrito Federal": "Ciudad de México",
  "Mexico": "Estado de México",
  "México": "Estado de México",
  "Coahuila de Zaragoza": "Coahuila",
  "Michoacan de Ocampo": "Michoacán",
  "Michoacán de Ocampo": "Michoacán",
  "Veracruz de Ignacio de la Llave": "Veracruz",
  "Veracruz-Llave": "Veracruz",
  "Nuevo Leon": "Nuevo León",
  "Queretaro": "Querétaro",
  "Queretaro de Arteaga": "Querétaro",
  "San Luis Potosi": "San Luis Potosí",
  "Yucatan": "Yucatán",
};

/** Los 32, en orden alfabético (como en la lista del formulario). */
export const MX_STATE_NAMES = [
  "Aguascalientes",
  "Baja California",
  "Baja California Sur",
  "Campeche",
  "Chiapas",
  "Chihuahua",
  "Ciudad de México",
  "Coahuila",
  "Colima",
  "Durango",
  "Estado de México",
  "Guanajuato",
  "Guerrero",
  "Hidalgo",
  "Jalisco",
  "Michoacán",
  "Morelos",
  "Nayarit",
  "Nuevo León",
  "Oaxaca",
  "Puebla",
  "Querétaro",
  "Quintana Roo",
  "San Luis Potosí",
  "Sinaloa",
  "Sonora",
  "Tabasco",
  "Tamaulipas",
  "Tlaxcala",
  "Veracruz",
  "Yucatán",
  "Zacatecas",
] as const;

export const publicStateName = (raw: string) => STATE_NAMES[raw] ?? raw;

/** Para comparar nombres sin importar mayúsculas, acentos ni espacios de más. */
export const placeKey = (value: string | null | undefined) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, " ")
    .trim();

/** «edo mex», «cdmx», «Veracruz de Ignacio de la Llave» → el nombre de la lista (o null). */
export function matchState(value: string | null | undefined): string | null {
  const key = placeKey(value);
  if (!key) return null;
  const alias: Record<string, string> = {
    cdmx: "Ciudad de México",
    df: "Ciudad de México",
    "distrito federal": "Ciudad de México",
    mexico: "Estado de México",
    "edo mex": "Estado de México",
    "edo de mexico": "Estado de México",
    edomex: "Estado de México",
    bc: "Baja California",
    bcs: "Baja California Sur",
    nl: "Nuevo León",
    qroo: "Quintana Roo",
    slp: "San Luis Potosí",
  };
  if (alias[key]) return alias[key];
  const named = publicStateName(String(value).trim());
  return MX_STATE_NAMES.find((s) => placeKey(s) === key || placeKey(s) === placeKey(named)) ?? null;
}

/**
 * Ciudad de un C.P. del catálogo: la ciudad (d_ciudad) o, si no tiene o es el mismo estado (Ciudad de México), el
 * municipio / alcaldía («Coyoacán»). Así nunca sale «Ciudad de México, Ciudad de México».
 */
export function cityOf(info: { state: string; city?: string | null; municipality?: string | null }) {
  const city = String(info.city ?? "").trim();
  const municipality = String(info.municipality ?? "").trim();
  if (city && placeKey(city) !== placeKey(info.state)) return city;
  return municipality || city;
}
