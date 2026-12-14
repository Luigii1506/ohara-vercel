import prisma from "@/lib/prisma";
import { ensureCustomers } from "@/lib/customers";
import { applyPendingExtras, buyerKeyOf, PLATFORM } from "./links";
import { lookupPostalCode } from "./postal";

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

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\b(col|colonia|fracc|fraccionamiento|barrio|unidad|u\.?\s*hab)\b\.?/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** La colonia de las del C.P. que aparece en lo que escribió (o la única que hay). */
export function guessColonia(colonias: string[], ...texts: (string | null | undefined)[]) {
  if (!colonias.length) return null;
  if (colonias.length === 1) return colonias[0];
  const haystack = ` ${fold(texts.filter(Boolean).join(" "))} `;
  const hits = colonias
    .map((name) => ({ name, key: fold(name) }))
    .filter(({ key }) => key.length >= 3 && haystack.includes(` ${key} `))
    .sort((a, b) => b.key.length - a.key.length);
  if (hits[0]) return hits[0].name;
  // "Del Valle" escrito por el comprador ↔ "Del Valle Centro" oficial: solo si es la única que empieza así.
  for (const text of texts) {
    const key = fold(text ?? "");
    if (key.length < 4) continue;
    const starts = colonias.filter((name) => fold(name).startsWith(`${key} `) || fold(name) === key);
    if (starts.length === 1) return starts[0];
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
      if (info) coloniaGuess = guessColonia(info.colonias, row.line2, row.street) ?? "";
    }
    await prisma.platformShippingSnapshot.upsert({
      where: { platform_buyerKey: { platform, buyerKey: row.buyerKey } },
      create: { platform, ...row, coloniaGuess, seenAt: now },
      update: { ...row, coloniaGuess, seenAt: now },
    });
  }

  // Cada comprador queda como cliente (lib/customers) para el panel y su ficha.
  await ensureCustomers(rows.map((row) => ({ key: `ps:${row.buyerKey}`, label: row.username }))).catch(() => null);
  // Quien ya dio su teléfono en /envio (y confirmó con !envio) sin que tuviéramos su dirección: se junta ahora.
  await applyPendingExtras(rows.map((row) => ({ buyerKey: row.buyerKey, userId: row.userId, username: row.username }))).catch((error) => console.error("[shipping] extras:", error));
  return { saved: rows.length };
}
