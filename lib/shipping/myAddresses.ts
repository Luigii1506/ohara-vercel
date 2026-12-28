import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { existingWebCustomerId, linkedPalmstreetOf, type WebUser } from "@/lib/profile/link";
import { validateAddress, type AddressFieldErrors, type AddressInput } from "./address";
import {
  baseFor,
  buyerKeyOf,
  confirmMissing,
  COLONIA_NOT_OFFICIAL,
  missingOf,
  officialColonia,
  pickAddress,
  PLATFORM,
  sameAddress,
  upsertAddress,
  type Buyer,
  type LinkMissing,
} from "./links";
import { onlyNumberMissing } from "./addressDoctor";
import { officialPlace } from "./places";
import { addressPrint, chosenAddress, choiceOf, ownerAddressOf, palmstreetAddress, palmstreetFirst } from "./merge";
import { needsReview } from "./review";

/**
 * «Mis direcciones» en /envio (dueño 2026-12-21: «si ya tengo mi dirección, ¿no debería poder ver aquí mis direcciones
 * y agregar una nueva o cambiarla?»). SOLO con sesión y Palmstreet vinculado (lib/profile/link: «!cuenta» prueba que
 * la cuenta es suya), así que se ven COMPLETAS (decisión del dueño). Cada quien ve solo las suyas.
 *
 * Las mismas 3 de Studio (lib/shipping/merge.ts): la de su pedido en Palmstreet, la que nos dio y la que anotó Ohara;
 * «Con esta te enviamos» = la que usa la guía. Cambiar (agregar otra o elegir otra) lo APRUEBA el dueño (decisión
 * 2026-12-21): queda `pendingReview` con la de antes en `previous` y la guía no sale hasta que la acepte. Llenar lo
 * que falta (teléfono, correo, colonia…) de la que ya se usa no cambia nada: entra directo, como en su link.
 */

export type MyAddressKey = "palmstreet" | "saved" | "owner";
export type MyAddressCard = { key: MyAddressKey; address: AddressInput; inUse: boolean };
export type MyAddresses =
  | { state: "unlinked" }
  | {
      state: "linked";
      username: string;
      cards: MyAddressCard[];
      inUse: MyAddressKey | null;
      /** Lo que le falta a la que se usa para poder hacer la guía. */
      missing: LinkMissing[];
      /** Colonias de su C.P. (solo si falta elegirla). */
      colonias: string[];
      /** Su calle de Palmstreet ya está y solo falta el número. */
      streetNeedsNumber: boolean;
      /** Pidió un cambio que el dueño aún no aprueba. */
      pending: { at: string } | null;
    };

export class MyAddressError extends Error {}

/** La cuenta de Palmstreet de esta cuenta web (la que tenga datos de envío; si no, la de id). */
async function buyerOf(user: WebUser): Promise<(Buyer & { buyerKey: string }) | null> {
  const identities = await linkedPalmstreetOf(await existingWebCustomerId(user.id));
  if (!identities.length) return null;
  const accounts = identities
    .map((identity) => {
      const viewerKey = identity.key.slice(3);
      const userId = viewerKey.startsWith("name:") ? null : viewerKey;
      const buyer = { userId, username: identity.label.replace(/^@+/, "") };
      return { ...buyer, buyerKey: buyerKeyOf(buyer) };
    })
    .sort((a, b) => Number(Boolean(b.userId)) - Number(Boolean(a.userId)));
  const keys = accounts.map((a) => a.buyerKey);
  const [saved, snaps] = await Promise.all([
    prisma.shippingAddress.findMany({ where: { platform: PLATFORM, buyerKey: { in: keys } }, select: { buyerKey: true } }),
    prisma.platformShippingSnapshot.findMany({ where: { platform: PLATFORM, buyerKey: { in: keys } }, select: { buyerKey: true } }),
  ]);
  const withData = new Set([...saved, ...snaps].map((row) => row.buyerKey));
  return accounts.find((a) => withData.has(a.buyerKey)) ?? accounts[0];
}

async function rowsOf(buyerKey: string) {
  const where = { platform_buyerKey: { platform: PLATFORM, buyerKey } };
  const [row, snap] = await Promise.all([prisma.shippingAddress.findUnique({ where }), prisma.platformShippingSnapshot.findUnique({ where })]);
  const saved = row ? (pickAddress(row) as AddressInput) : null;
  const fromPs = snap ? palmstreetAddress(snap) : null;
  return { row, saved, fromPs };
}

/** Las direcciones que tiene, sin repetir, y cuál usa la guía. */
function cardsOf(saved: AddressInput | null, fromPs: AddressInput | null, catalog: string[]) {
  const owner = ownerAddressOf(saved?.ownerAddress);
  const inUse: MyAddressKey | null = choiceOf(saved) ?? (fromPs ? "palmstreet" : saved ? "saved" : null);
  const candidates: { key: MyAddressKey; address: AddressInput }[] = [
    ...(fromPs ? [{ key: "palmstreet" as const, address: palmstreetFirst(fromPs, saved ? { ...saved, useAddress: null } : null, inUse === "palmstreet" ? catalog : []) }] : []),
    ...(saved ? [{ key: "saved" as const, address: chosenAddress({ ...saved, useAddress: "saved" }, fromPs) ?? saved }] : []),
    ...(owner && saved ? [{ key: "owner" as const, address: chosenAddress({ ...saved, useAddress: "owner" }, fromPs) ?? owner }] : []),
  ];
  const cards: MyAddressCard[] = [];
  // Sin repetir: si dos dicen lo mismo se queda la que se usa (o la primera).
  for (const option of [...candidates].sort((a, b) => Number(b.key === inUse) - Number(a.key === inUse))) {
    if (!cards.some((c) => addressPrint(c.address) === addressPrint(option.address))) cards.push({ ...option, inUse: option.key === inUse });
  }
  cards.sort((a, b) => candidates.findIndex((c) => c.key === a.key) - candidates.findIndex((c) => c.key === b.key));
  return { cards, inUse: cards.some((c) => c.inUse) ? inUse : null };
}

export async function getMyAddresses(user: WebUser): Promise<MyAddresses> {
  const buyer = await buyerOf(user);
  if (!buyer) return { state: "unlinked" };
  const [{ row, saved, fromPs }, base] = await Promise.all([rowsOf(buyer.buyerKey), baseFor(buyer.buyerKey)]);
  const { cards, inUse } = cardsOf(saved, fromPs, base?.catalog ?? []);
  const missing = base ? missingOf(base.address, base.coloniaKnown) : [];
  return {
    state: "linked",
    username: buyer.username,
    cards,
    inUse,
    missing,
    colonias: base && missing.includes("colonia") ? base.catalog : [],
    streetNeedsNumber: Boolean(base && missing.includes("street") && onlyNumberMissing(base.address.street)),
    pending: row && saved && needsReview(row, saved, fromPs) ? { at: row.updatedAt.toISOString() } : null,
  };
}

type Result = { ok: true } | { ok: false; error?: string; errors?: AddressFieldErrors };

/** Llenar lo que le falta a la que se usa (no cambia de dirección: entra directo, como en su link). */
export async function completeMyAddress(user: WebUser, raw: Record<string, unknown>): Promise<Result> {
  const buyer = await buyerOf(user);
  if (!buyer) throw new MyAddressError("Vincula tu cuenta de Palmstreet en tu perfil.");
  const base = await baseFor(buyer.buyerKey);
  if (!base) return { ok: false, error: "Aún no tenemos tu dirección: agrégala completa." };
  return confirmMissing(buyer, base, raw, "web");
}

/** Marca el cambio para que el dueño lo apruebe: la guía no sale hasta que lo acepte. */
async function askReview(buyerKey: string, previous: AddressInput | null, data: Prisma.ShippingAddressUpdateInput) {
  await prisma.shippingAddress.update({
    where: { platform_buyerKey: { platform: PLATFORM, buyerKey } },
    data: { ...data, pendingReview: true, previous: previous ? (previous as Prisma.InputJsonValue) : Prisma.DbNull },
  });
}

/** Otra dirección (nueva o la de una tarjeta corregida): se guarda como «la que nos diste» y se pide usarla. */
export async function addMyAddress(user: WebUser, raw: Record<string, unknown>): Promise<Result> {
  const buyer = await buyerOf(user);
  if (!buyer) throw new MyAddressError("Vincula tu cuenta de Palmstreet en tu perfil.");
  const valid = validateAddress(raw, { requireEmail: true });
  if (!valid.ok) return { ok: false, errors: valid.errors };
  const official = await officialColonia(valid.address.postalCode, valid.address.colonia);
  if (official === null) return { ok: false, errors: { colonia: COLONIA_NOT_OFFICIAL } };
  if (official) valid.address.colonia = official;
  const place = await officialPlace(valid.address);
  if (place) return { ok: false, errors: place };

  const [{ fromPs }, base] = await Promise.all([rowsOf(buyer.buyerKey), baseFor(buyer.buyerKey)]);
  if (base && sameAddress(base.address, valid.address)) return { ok: true };
  await upsertAddress(buyer, valid.address, "web");
  await askReview(buyer.buyerKey, base?.address ?? null, { useAddress: "saved", useChosenPs: addressPrint(fromPs) });
  return { ok: true };
}

/** Usar otra de sus direcciones para sus envíos (la aprueba el dueño). */
export async function useMyAddress(user: WebUser, key: unknown): Promise<Result> {
  if (key !== "palmstreet" && key !== "saved" && key !== "owner") throw new MyAddressError("¿Cuál dirección?");
  const buyer = await buyerOf(user);
  if (!buyer) throw new MyAddressError("Vincula tu cuenta de Palmstreet en tu perfil.");
  const [{ row, saved, fromPs }, base] = await Promise.all([rowsOf(buyer.buyerKey), baseFor(buyer.buyerKey)]);
  const { cards, inUse } = cardsOf(saved, fromPs, base?.catalog ?? []);
  if (!cards.some((c) => c.key === key)) return { ok: false, error: "Esa dirección ya no está." };
  if (key === inUse) return { ok: true };
  if (!row) return { ok: true }; // Sin fila guardada solo existe la de Palmstreet, que ya es la automática.
  await askReview(buyer.buyerKey, base?.address ?? null, {
    useAddress: key === "palmstreet" ? null : key,
    useChosenPs: key === "palmstreet" ? null : addressPrint(fromPs),
  });
  return { ok: true };
}
