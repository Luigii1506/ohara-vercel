import prisma from "@/lib/prisma";
import { ensureCustomers } from "@/lib/customers";
import { syncPalmstreetNames } from "@/lib/customers/palmstreetNames";
import { applyPendingExtras, buyerKeyOf, PLATFORM } from "./links";
import { lookupPostalCode } from "./postal";
import { releaseColonia } from "./coloniaChecks";
import { foldColonia, matchColonia } from "./colonia";

/**
 * Direcciones que Palmstreet tiene de los compradores (Seller Hub → Shipping
 * orders → Ready to ship). La extensión las lee con la sesión de la página
 * (POST oms/order/bundle/users/summary, solo lectura) y las manda saneadas.
 *
 * Se guardan aparte (PlatformShippingSnapshot): no traen teléfono, así que NO
 * son una dirección lista para guía. El link /envio las muestra tapadas para
 * que el comprador confirme y agregue lo que falta. Nunca pisan una dirección
 * que el comprador o el dueño ya guardaron (ShippingAddress).
 */

/** Códigos ISO 3166-2:MX de Palmstreet → nombre como lo usa J&T (y lib/shipping/postal). */
export const MX_STATES: Record<string, string> = {
  AGU: "Aguascalientes",
  BCN: "Baja California",
  BCS: "Baja California Sur",
  CAM: "Campeche",
  CHP: "Chiapas",
  CHH: "Chihuahua",
  CMX: "Ciudad de México",
  DIF: "Ciudad de México",
  COA: "Coahuila",
  COL: "Colima",
  DUR: "Durango",
  GUA: "Guanajuato",
  GRO: "Guerrero",
  HID: "Hidalgo",
  JAL: "Jalisco",
  MEX: "Estado de México",
  MIC: "Michoacán",
  MOR: "Morelos",
  NAY: "Nayarit",
  NLE: "Nuevo León",
  OAX: "Oaxaca",
  PUE: "Puebla",
  QUE: "Querétaro",
  ROO: "Quintana Roo",
  SLP: "San Luis Potosí",
  SIN: "Sinaloa",
  SON: "Sonora",
  TAB: "Tabasco",
  TAM: "Tamaulipas",
  TLA: "Tlaxcala",
  VER: "Veracruz",
  YUC: "Yucatán",
  ZAC: "Zacatecas",
};

/**
 * La colonia oficial (catálogo de Correos) de lo que escribió en Palmstreet, o null si no es seguro.
 * Nunca adivina con el nombre de la calle («2a. Privada Constitución» no es la colonia Constitución)
 * ni con la ciudad («Magdalena de Kino»): en la duda se le pide al comprador o al dueño.
 *  1. El C.P. tiene una sola colonia → esa.
 *  2. La línea 2 (donde casi todos la escriben).
 *  3. Un pedazo de la calle después de una coma («Niños Héroes 310, Fátima, Magdalena de Kino»)
 *     o después de «Col.» / «Fracc.».
 */
export function guessColonia(colonias: string[], line2?: string | null, street?: string | null, city?: string | null) {
  if (!colonias.length) return null;
  if (colonias.length === 1) return colonias[0];
  const fromLine2 = matchColonia(colonias, line2);
  if (fromLine2) return fromLine2;
  const notCity = (name: string) => !city || foldColonia(name) !== foldColonia(city);
  const text = street ?? "";
  const pieces = [
    ...text.split(",").slice(1),
    ...Array.from(text.matchAll(/\b(?:col|colonia|fracc|fraccionamiento)\b\.?\s*([^,]+)/gi), (m) => m[1]),
  ];
  for (const piece of pieces) {
    const hit = colonias.find((name) => notCity(name) && foldColonia(name) === foldColonia(piece));
    if (hit) return hit;
  }
  return null;
}

const str = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");

export type PlatformAddressInput = {
  userId?: unknown;
  username?: unknown;
  firstName?: unknown;
  lastName?: unknown;
  line1?: unknown;
  line2?: unknown;
  city?: unknown;
  state?: unknown;
  postalCode?: unknown;
  country?: unknown;
  orderCount?: unknown;
  oldestOrderAt?: unknown;
};

/** Lo que manda la extensión: { complete, buyers: [...] }. Devuelve cuántas guardó. */
export async function savePlatformAddresses(platform: string, data: { complete?: unknown; buyers?: unknown }) {
  if (platform !== PLATFORM || !Array.isArray(data.buyers)) return { saved: 0 };
  const rows = (data.buyers as PlatformAddressInput[]).slice(0, 2000).flatMap((raw) => {
    const userId = str(raw.userId, 80) || null;
    const username = str(raw.username, 80).replace(/^@+/, "");
    const postalCode = str(raw.postalCode, 10).replace(/\D/g, "").slice(0, 5);
    const country = str(raw.country, 4).toUpperCase();
    const street = str(raw.line1, 160);
    if (!username || !street || postalCode.length !== 5 || (country && country !== "MX")) return [];
    const stateCode = str(raw.state, 8).toUpperCase() || null;
    const oldest = typeof raw.oldestOrderAt === "string" ? new Date(raw.oldestOrderAt) : null;
    return [
      {
        buyerKey: buyerKeyOf({ userId, username }),
        userId,
        username,
        recipientName: [str(raw.firstName, 60), str(raw.lastName, 60)].filter(Boolean).join(" ").slice(0, 60),
        street,
        line2: str(raw.line2, 160) || null,
        city: str(raw.city, 80),
        stateCode,
        state: (stateCode && MX_STATES[stateCode]) || str(raw.state, 60),
        postalCode,
        pendingOrders: Math.max(0, Math.min(999, Math.round(Number(raw.orderCount) || 0))),
        oldestOrderAt: oldest && !Number.isNaN(oldest.getTime()) ? oldest : null,
      },
    ];
  });
  if (!rows.length) return { saved: 0 };

  const existing = await prisma.platformShippingSnapshot.findMany({
    where: { platform, buyerKey: { in: rows.map((r) => r.buyerKey) } },
    select: { buyerKey: true, postalCode: true, street: true, line2: true, coloniaGuess: true },
  });
  const before = new Map(existing.map((row) => [row.buyerKey, row]));

  // Colonia: se adivina si cambió la dirección o si nunca se buscó (null), con tope
  // por corrida: la primera lectura trae cientos y las siguientes completan el resto.
  // "" = ya se buscó y no hubo coincidencia (no se repite); null = falta buscar.
  let lookups = 0;
  const now = new Date();
  const ordered = [...rows].sort((a, b) => Number(Boolean(before.get(a.buyerKey))) - Number(Boolean(before.get(b.buyerKey))));
  for (const row of ordered) {
    const prev = before.get(row.buyerKey);
    let coloniaGuess = prev?.coloniaGuess ?? null;
    const changed = !prev || prev.postalCode !== row.postalCode || prev.street !== row.street || prev.line2 !== row.line2;
    if (changed) coloniaGuess = null;
    if (coloniaGuess === null && lookups < 40) {
      lookups += 1;
      const info = await lookupPostalCode(row.postalCode);
      if (info) coloniaGuess = guessColonia(info.colonias, row.line2, row.street, row.city) ?? "";
    }
    await prisma.platformShippingSnapshot.upsert({
      where: { platform_buyerKey: { platform, buyerKey: row.buyerKey } },
      create: { platform, ...row, coloniaGuess, seenAt: now },
      update: { ...row, coloniaGuess, seenAt: now },
    });
    // Se cambió de casa (o la corrigió) allá: la que Ohara completó con la colonia ya no es la buena.
    if (prev && changed) await releaseColonia(row.buyerKey);
  }

  // Cada comprador queda como cliente (lib/customers) para el panel y su ficha.
  await ensureCustomers(rows.map((row) => ({ key: `ps:${row.buyerKey}`, label: row.username }))).catch(() => null);
  // Trae el @ de hoy de cada comprador, aunque no haya live: quien lo cambió sale con el nuevo.
  await syncPalmstreetNames().catch((error) => console.error("[clientes] nombres", error));
  // Quien ya dio su teléfono en /envio (y confirmó con !envio) sin que tuviéramos su dirección: se junta ahora.
  await applyPendingExtras(rows.map((row) => ({ buyerKey: row.buyerKey, userId: row.userId, username: row.username }))).catch((error) => console.error("[shipping] extras:", error));
  return { saved: rows.length };
}
