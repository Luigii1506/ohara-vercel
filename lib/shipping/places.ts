import prisma from "@/lib/prisma";
import type { AddressFieldErrors, AddressInput } from "./address";
import { lookupPostalCode } from "./postal";
import { cityOf, matchState, placeKey, publicStateName } from "./states";

/**
 * Estado y ciudad SIN errores (dueño 2026-12-21: «que el estado y las ciudades sean automáticos… un lugar donde estén
 * todos los estados con todas sus ciudades»). Fuente: el catálogo de Correos de México (SEPOMEX, PostalSettlement):
 * los 32 estados, sus ~2,500 municipios y sus ciudades.
 *  - C.P. en el catálogo → estado y ciudad salen de ahí (el comprador no los escribe).
 *  - C.P. que no está → los elige de una lista: el estado (32) y su ciudad/municipio.
 */

let cache: { at: number; byState: Map<string, string[]> } | null = null;
const TTL = 24 * 60 * 60 * 1000;

/** Estado (como lo conoce la gente) → municipios y ciudades del catálogo, sin repetir, en orden. */
async function placesByState() {
  if (cache && Date.now() - cache.at < TTL) return cache.byState;
  const rows = await prisma.$queryRaw<{ state: string; place: string }[]>`
    SELECT DISTINCT state, municipality AS place FROM "PostalSettlement"
    UNION
    SELECT DISTINCT state, city AS place FROM "PostalSettlement" WHERE city IS NOT NULL AND city <> ''`;
  const sets = new Map<string, Map<string, string>>();
  for (const row of rows) {
    const state = publicStateName(row.state);
    const place = row.place.trim();
    // Ciudad de México como «ciudad» de sí misma no sirve: van sus alcaldías.
    if (!place || placeKey(place) === placeKey(state)) continue;
    const byKey = sets.get(state) ?? new Map<string, string>();
    if (!byKey.has(placeKey(place))) byKey.set(placeKey(place), place);
    sets.set(state, byKey);
  }
  const byState = new Map<string, string[]>();
  for (const [state, byKey] of Array.from(sets)) byState.set(state, Array.from(byKey.values()).sort((a, b) => a.localeCompare(b, "es")));
  if (byState.size) cache = { at: Date.now(), byState };
  return byState;
}

/** Municipios y ciudades de un estado (vacío = el catálogo no lo tiene o no respondió). */
export async function placesOf(state: string): Promise<string[]> {
  const name = matchState(state);
  if (!name) return [];
  return (await placesByState().catch(() => new Map<string, string[]>())).get(name) ?? [];
}

/**
 * Pone el estado y la ciudad oficiales en una dirección del comprador (la cambia). Devuelve el error de campo si
 * escribió un estado o una ciudad que no existe (solo cuando su C.P. no está en el catálogo).
 */
export async function officialPlace(address: AddressInput): Promise<AddressFieldErrors | null> {
  const info = await lookupPostalCode(address.postalCode).catch(() => null);
  if (info?.source === "sepomex" && info.state) {
    address.state = info.state;
    address.city = cityOf(info) || address.city;
    return null;
  }
  const state = matchState(address.state) ?? (info?.state ? matchState(info.state) : null);
  if (!state) return { state: "Elige tu estado de la lista." };
  address.state = state;
  const places = await placesOf(state);
  if (!places.length) return null; // Sin catálogo no hay contra qué comparar.
  const city = places.find((p) => placeKey(p) === placeKey(address.city));
  if (!city) return { city: `Elige tu ciudad o municipio de ${state}.` };
  address.city = city;
  return null;
}
