import prisma from "@/lib/prisma";

/**
 * Código postal de México → estado, municipio, ciudad y colonias.
 * Fuente: Catálogo Nacional de Códigos Postales de Correos de México (tabla PostalSettlement,
 * `npm run postal:import`). Si un C.P. no está ahí (o la tabla está vacía), zippopotam.us
 * (GeoNames, gratis; a veces incompleto). Solo viaja el C.P., nunca datos personales.
 */

export type PostalInfo = {
  postalCode: string;
  state: string;
  colonias: string[];
  municipality?: string;
  city?: string;
  /** sepomex = catálogo oficial; geonames = respaldo. */
  source?: "sepomex" | "geonames";
};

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

export { matchColonia } from "./colonia";

const cache = new Map<string, { at: number; info: PostalInfo | null }>();
const TTL = 7 * 24 * 60 * 60 * 1000;
const FALLBACK_TTL = 60 * 60 * 1000;

export async function lookupPostalCode(raw: string): Promise<PostalInfo | null> {
  const postalCode = String(raw).replace(/\D/g, "");
  if (postalCode.length !== 5) return null;
  const hit = cache.get(postalCode);
  // El catálogo de Correos se guarda 7 días; el respaldo (GeoNames) solo 1 h: en cuanto el catálogo
  // responda se usa el oficial.
  if (hit && Date.now() - hit.at < (hit.info?.source === "sepomex" ? TTL : FALLBACK_TTL)) return hit.info;
  const official = await fromCatalog(postalCode).catch(() => null);
  if (official) {
    cache.set(postalCode, { at: Date.now(), info: official });
    return official;
  }
  let info: PostalInfo | null = null;
  try {
    const res = await fetch(`https://api.zippopotam.us/MX/${postalCode}`, {
      headers: { Accept: "application/json" },
      next: { revalidate: 24 * 60 * 60 },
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
        source: "geonames",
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

/** Del catálogo oficial (SEPOMEX). null = ese C.P. no está (o la tabla aún no se carga). */
async function fromCatalog(postalCode: string): Promise<PostalInfo | null> {
  const rows = await prisma.postalSettlement.findMany({
    where: { postalCode },
    select: { name: true, state: true, municipality: true, city: true },
  });
  if (!rows.length) return null;
  const state = rows[0].state;
  return {
    postalCode,
    state: STATE_NAMES[state] ?? state,
    municipality: rows[0].municipality,
    city: rows.find((r) => r.city)?.city ?? rows[0].municipality,
    colonias: Array.from(new Set(rows.map((r) => r.name))).sort((a, b) => a.localeCompare(b, "es")),
    source: "sepomex",
  };
}
