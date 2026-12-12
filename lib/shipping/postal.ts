/**
 * Código postal de México → estado y colonias (zippopotam.us, datos de
 * GeoNames; gratis y sin llave). Solo viaja el C.P., nunca datos personales.
 * No trae la ciudad: esa la escribe la persona (J&T la llena sola con el C.P.).
 */

export type PostalInfo = { postalCode: string; state: string; colonias: string[] };

/** Nombres de GeoNames → como los conoce la gente (y J&T). */
const STATE_NAMES: Record<string, string> = {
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

const cache = new Map<string, { at: number; info: PostalInfo | null }>();
const TTL = 7 * 24 * 60 * 60 * 1000;

export async function lookupPostalCode(raw: string): Promise<PostalInfo | null> {
  const postalCode = String(raw).replace(/\D/g, "");
  if (postalCode.length !== 5) return null;
  const hit = cache.get(postalCode);
  if (hit && Date.now() - hit.at < TTL) return hit.info;
  let info: PostalInfo | null = null;
  try {
    const res = await fetch(`https://api.zippopotam.us/MX/${postalCode}`, {
      headers: { Accept: "application/json" },
      next: { revalidate: 7 * 24 * 60 * 60 },
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const json = (await res.json()) as { places?: { "place name"?: string; state?: string }[] };
      const places = json.places ?? [];
      const state = places.find((p) => p.state)?.state ?? "";
      info = {
        postalCode,
        state: STATE_NAMES[state] ?? state,
        colonias: Array.from(new Set(places.map((p) => (p["place name"] ?? "").trim()).filter(Boolean))).sort((a, b) =>
          a.localeCompare(b, "es")
        ),
      };
    } else if (res.status !== 404) {
      return null; // falla del servicio: no se guarda en caché
    }
  } catch {
    return null;
  }
  cache.set(postalCode, { at: Date.now(), info });
  return info;
}
