import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { viewerKeyOf } from "@/lib/live-assistant/chat";
import { PALMSTREET_SELLER_ID } from "@/lib/live-stream/vips";
import { emailProblem, LIMITS, normalizePhone, phoneProblem, streetIncomplete, validateAddress, type AddressInput, type AddressFieldErrors } from "./address";
import { maskAddress } from "./mask";
import { houseNumber, onlyNumberMissing } from "./addressDoctor";
import { lookupPostalCode, matchColonia } from "./postal";
import { chosenAddress, effectivePostalCode, palmstreetAddress, palmstreetFirst } from "./merge";
import { officialPlace } from "./places";
import { cityOf } from "./states";
import { releaseColonia } from "./coloniaChecks";

/**
 * Cómo llega la dirección de cada comprador:
 *
 *  - Link personal (/envio/<token>): el dueño lo manda al comprador (7 días; uno
 *    nuevo anula el anterior). Quien lo abre ve sus datos TAPADOS (lib/shipping/mask):
 *    "confirmar" solo llena lo que falta (teléfono, colonia…); "corregir" escribe
 *    la dirección completa de nuevo y, si ya había una, queda en revisión del dueño.
 *    Sin dirección guardada, parte de la que tiene Palmstreet (PlatformShippingSnapshot).
 *  - Formulario abierto (/envio), SIN código (decisión del dueño 2026-12-14): pide
 *    teléfono, correo, C.P. + colonia, quién recibe y calle con número ("extras").
 *    Se junta al instante con la dirección de su pedido (Palmstreet manda: su calle y
 *    nombre solo se usan si allá faltan). Sin dirección de Palmstreet, con eso ya hay
 *    dirección completa (queda para que el dueño la revise: nadie comprobó quién es). Cambiar un teléfono ya guardado o «otra dirección»
 *    (completa) = revisión del dueño antes de la guía: así nadie desvía un
 *    paquete ajeno. Nunca muestra nada de lo que tenemos.
 *    (Los códigos "!envio 1234" viejos siguen funcionando: confirmFromChat.)
 *
 * Solo se guarda el sha256 del token. Los datos personales nunca van al asistente.
 */

export const PLATFORM = "palmstreet";
const PERSONAL_DAYS = 7;
/** Registro del formulario abierto (para que su navegador vea lo que mandó). */
const OPEN_DAYS = 30;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const newToken = () => randomBytes(24).toString("base64url");

export type Buyer = { userId: string | null; username: string };
export const buyerKeyOf = (buyer: Buyer) => viewerKeyOf({ userId: buyer.userId, username: buyer.username });

const addressData = (address: AddressInput) => ({
  recipientName: address.recipientName,
  phone: address.phone,
  email: address.email ?? null,
  postalCode: address.postalCode,
  state: address.state,
  city: address.city,
  colonia: address.colonia,
  street: address.street,
  interior: address.interior ?? null,
  references: address.references ?? null,
});

/**
 * Guarda (o reemplaza) la dirección de un comprador. `review` = venía de un
 * cambio por link sobre una dirección que ya existía: queda para que el dueño la
 * revise. Lo que guarda el dueño quita la revisión.
 */
export async function upsertAddress(
  buyer: Buyer,
  address: AddressInput,
  verifiedBy: "link" | "chat" | "owner" | "web",
  review?: { previous: AddressInput | null } | null
) {
  const buyerKey = buyerKeyOf(buyer);
  const username = buyer.username.replace(/^@+/, "");
  const reviewData = review
    ? { pendingReview: true, previous: review.previous ? (review.previous as Prisma.InputJsonValue) : Prisma.DbNull }
    : verifiedBy === "owner"
      ? { pendingReview: false, previous: Prisma.DbNull }
      : {};
  // El comprador escribió: lo suyo manda sobre la colonia que Ohara había puesto sola.
  if (verifiedBy !== "owner") await releaseColonia(buyerKey);
  return prisma.shippingAddress.upsert({
    where: { platform_buyerKey: { platform: PLATFORM, buyerKey } },
    create: { platform: PLATFORM, buyerKey, username, userId: buyer.userId, verifiedBy, ...addressData(address), ...reviewData },
    update: { username, userId: buyer.userId ?? undefined, verifiedBy, ...addressData(address), ...reviewData },
  });
}

/** El dueño ya revisó el cambio hecho por link. */
export async function markAddressReviewed(buyerKey: string) {
  await prisma.shippingAddress.updateMany({
    where: { platform: PLATFORM, buyerKey },
    data: { pendingReview: false, previous: Prisma.DbNull },
  });
}

const ADDRESS_FIELDS = ["recipientName", "phone", "email", "postalCode", "state", "city", "colonia", "street", "interior", "references"] as const;
export const sameAddress = (a: AddressInput, b: AddressInput) =>
  ADDRESS_FIELDS.every((key) => String(a[key] ?? "").trim().toLowerCase() === String(b[key] ?? "").trim().toLowerCase());

/**
 * Lo que tenemos de un comprador. Palmstreet manda (lib/shipping/merge.ts): calle, C.P., ciudad y
 * nombre de su pedido; de lo guardado solo teléfono, correo y respaldo de colonia/interior/referencias.
 * Sin dirección de Palmstreet: la guardada. `coloniaKnown` = es una colonia oficial de su C.P.
 */
/**
 * Correo de su cuenta web de Ohara (la que vinculó con «!cuenta», la que aceptó el dueño en Studio → Berries → Vincular o
 * la que unió a mano en Clientes). Dueño 2026-12-22: «con la vinculación obtenemos el correo»: si su dirección no trae
 * correo, se usa este y ya no se le pide. null = no tiene cuenta web unida o su correo no sirve.
 */
export async function accountEmailFor(buyerKey: string): Promise<string | null> {
  const identity = await prisma.customerIdentity.findUnique({ where: { key: `ps:${buyerKey}` }, select: { customerId: true } });
  if (!identity) return null;
  const web = await prisma.customerIdentity.findMany({
    where: { customerId: identity.customerId, key: { startsWith: "u:" } },
    select: { key: true },
    orderBy: { id: "asc" },
  });
  const userIds = web.map((w) => Number(w.key.slice(2))).filter(Number.isInteger);
  if (!userIds.length) return null;
  const users = await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, email: true } });
  for (const id of userIds) {
    const email = users.find((u) => u.id === id)?.email?.trim().toLowerCase();
    if (email && !emailProblem(email) && !email.endsWith("@privaterelay.palmstreet.com")) return email;
  }
  return null;
}

export async function baseFor(buyerKey: string) {
  const [saved, snap, accountEmail] = await Promise.all([
    prisma.shippingAddress.findUnique({ where: { platform_buyerKey: { platform: PLATFORM, buyerKey } } }),
    prisma.platformShippingSnapshot.findUnique({ where: { platform_buyerKey: { platform: PLATFORM, buyerKey } } }),
    accountEmailFor(buyerKey).catch(() => null),
  ]);
  const savedAddress = saved ? (pickAddress(saved) as AddressInput) : null;
  const postalCode = snap ? effectivePostalCode(snap.postalCode, savedAddress) : (chosenAddress(savedAddress) ?? savedAddress)?.postalCode;
  if (!postalCode) return null;
  const catalog = (await lookupPostalCode(postalCode).catch(() => null))?.colonias ?? [];
  let address: AddressInput;
  if (snap) {
    const fromPalmstreet = palmstreetAddress(snap);
    address = palmstreetFirst(fromPalmstreet, savedAddress, catalog);
  } else {
    address = chosenAddress(savedAddress) ?? savedAddress!;
    const official = matchColonia(catalog, address.colonia);
    if (official) address = { ...address, colonia: official };
  }
  // Sin correo en la dirección: el de su cuenta web (se guarda la próxima vez que se complete o confirme algo).
  if (!String(address.email ?? "").trim() && accountEmail) address = { ...address, email: accountEmail };
  // Sin catálogo para ese C.P. no hay contra qué comparar: se confía en la guardada.
  const coloniaKnown = catalog.length ? Boolean(matchColonia(catalog, address.colonia)) : Boolean(savedAddress && address.colonia && address.colonia === savedAddress.colonia);
  return {
    source: saved ? ("saved" as const) : ("palmstreet" as const),
    /** Calle y C.P. salen de Palmstreet: para cambiarlos, el comprador los cambia allá. */
    fromPalmstreet: Boolean(snap),
    address,
    savedAt: saved?.updatedAt ?? null,
    coloniaKnown,
    catalog,
  };
}

/** Campos que el link pide en "confirmar": los que faltan para la guía + el correo (lo pedimos siempre). */
export type LinkMissing = "recipientName" | "phone" | "colonia" | "email" | "street";
export function missingOf(address: AddressInput, coloniaKnown: boolean) {
  const missing: LinkMissing[] = [];
  if (String(address.recipientName ?? "").trim().length < 3) missing.push("recipientName");
  // La calle de Palmstreet sin número exterior: se le pide (solo eso; lo demás de la calle no se cambia aquí).
  if (streetIncomplete(address.street)) missing.push("street");
  if (String(address.phone ?? "").replace(/\D/g, "").length !== 10) missing.push("phone");
  // La colonia adivinada de Palmstreet siempre se confirma.
  if (!coloniaKnown || !String(address.colonia ?? "").trim()) missing.push("colonia");
  if (!String(address.email ?? "").trim()) missing.push("email");
  return missing;
}

/**
 * Qué le falta a un comprador, en sus palabras (capa 3, dueño 2026-12-20): el mensaje de «Pedir datos» dice
 * EXACTAMENTE qué necesitamos, así no llena todo otra vez ni pone algo que no es. null = no tenemos nada suyo
 * (llena todo). Nunca incluye sus datos (el mensaje viaja por el chat).
 */
export async function linkAsks(buyer: Buyer): Promise<string[] | null> {
  const base = await baseFor(buyerKeyOf(buyer));
  if (!base) return null;
  return missingOf(base.address, base.coloniaKnown).map((field) => {
    switch (field) {
      case "street":
        return onlyNumberMissing(base.address.street)
          ? "el número de tu casa (tu calle en Palmstreet no lo trae; si tu casa no tiene número, dinos «S/N»)"
          : "tu calle y número";
      case "phone":
        return "tu teléfono (10 dígitos, para la paquetería)";
      case "colonia":
        return "tu colonia (la eliges de una lista)";
      case "recipientName":
        return "el nombre de quien recibe";
      case "email":
        return "tu correo";
    }
  });
}

// ─── Link personal ─────────────────────────────────────────────────────────

/**
 * El token del link personal sale de su id con HMAC (llave del servidor): se puede volver a
 * copiar el MISMO link sin guardarlo (en la base sigue solo su sha256). Sin llave: aleatorio.
 */
const linkSecret = () => process.env.NEXTAUTH_SECRET || "";
const derivedToken = (id: number, secret: string) =>
  createHmac("sha256", secret).update(`envio-link:${id}`).digest("base64url").slice(0, 32);
const personalExpiry = () => new Date(Date.now() + PERSONAL_DAYS * 24 * 60 * 60 * 1000);

/** Link nuevo: anula los anteriores (un link vivo por comprador). */
export async function createPersonalLink(buyer: Buyer) {
  const buyerKey = buyerKeyOf(buyer);
  await prisma.shippingLink.updateMany({
    where: { platform: PLATFORM, buyerKey, code: null, revokedAt: null, expiresAt: { gt: new Date() } },
    data: { revokedAt: new Date() },
  });
  const secret = linkSecret();
  const placeholder = newToken();
  const row = await prisma.shippingLink.create({
    data: {
      platform: PLATFORM,
      tokenHash: hashToken(placeholder),
      buyerKey,
      username: buyer.username.replace(/^@+/, ""),
      userId: buyer.userId,
      expiresAt: personalExpiry(),
    },
  });
  if (!secret) return placeholder;
  const token = derivedToken(row.id, secret);
  await prisma.shippingLink.update({ where: { id: row.id }, data: { tokenHash: hashToken(token) } });
  return token;
}

/**
 * «Copiar link»: el link vivo de ese comprador (vuelve a contar 7 días) o uno nuevo si no
 * tiene. Copiarlo otra vez da el mismo: no deja muerto el que ya se le mandó.
 */
export async function personalLinkFor(buyer: Buyer): Promise<{ token: string; reused: boolean }> {
  const secret = linkSecret();
  if (secret) {
    const alive = await prisma.shippingLink.findFirst({
      where: { platform: PLATFORM, buyerKey: buyerKeyOf(buyer), code: null, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });
    if (alive) {
      const token = derivedToken(alive.id, secret);
      if (hashToken(token) === alive.tokenHash) {
        await prisma.shippingLink.update({ where: { id: alive.id }, data: { expiresAt: personalExpiry() } });
        return { token, reused: true };
      }
    }
  }
  return { token: await createPersonalLink(buyer), reused: false };
}

const linkAlive = (link: { expiresAt: Date; revokedAt: Date | null } | null) =>
  Boolean(link && link.expiresAt > new Date() && !link.revokedAt);

/** Lo que ve quien abre /envio/<token>. `opened` = cuenta la visita (GET). */
export async function readLink(token: string, opened = false) {
  const link = await prisma.shippingLink.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!link || !linkAlive(link)) return null;
  // Link personal (sin código). Los del formulario abierto tienen código y,
  // ya confirmados, también buyerKey: siguen viéndose como "open".
  if (link.buyerKey && !link.code) {
    if (opened) {
      await prisma.shippingLink.update({ where: { id: link.id }, data: { openCount: { increment: 1 }, lastOpenedAt: new Date() } });
    }
    const base = await baseFor(link.buyerKey);
    const missing = base ? missingOf(base.address, base.coloniaKnown) : [];
    // Colonias del C.P. solo si hay que elegirla (no se dice cuál es el C.P.).
    const colonias = base && missing.includes("colonia") ? base.catalog : [];
    return {
      kind: "personal" as const,
      username: link.username,
      source: base?.source ?? null,
      fromPalmstreet: base?.fromPalmstreet ?? false,
      masked: base ? maskAddress(base.address) : null,
      missing,
      // La calle ya está y solo falta el número: el link pide SOLO el número (no reescribir la calle).
      streetNeedsNumber: Boolean(base && missing.includes("street") && onlyNumberMissing(base.address.street)),
      colonias,
      suggestedColonia: base && !base.coloniaKnown && base.address.colonia ? base.address.colonia : null,
      savedAt: base?.savedAt ?? null,
      expiresAt: link.expiresAt,
    };
  }
  return {
    kind: "open" as const,
    username: link.claimedUsername,
    mode: isExtrasDraft(link.draft) ? ("extras" as const) : ("full" as const),
    address: link.draft && !isExtrasDraft(link.draft) ? (link.draft as AddressInput) : null,
    extras: isExtrasDraft(link.draft) ? link.draft : null,
    code: link.confirmedAt ? null : link.code,
    confirmed: Boolean(link.confirmedAt),
    savedAt: link.submittedAt,
  };
}

export const pickAddress = (row: AddressInput) => ({
  recipientName: row.recipientName,
  phone: row.phone,
  email: row.email ?? null,
  postalCode: row.postalCode,
  state: row.state,
  city: row.city,
  colonia: row.colonia,
  street: row.street,
  interior: row.interior ?? null,
  references: row.references ?? null,
  fixesPalmstreetCp: row.fixesPalmstreetCp ?? null,
  useAddress: row.useAddress ?? null,
  ownerAddress: row.ownerAddress ?? null,
  useChosenPs: row.useChosenPs ?? null,
});

/**
 * Formularios del comprador: la colonia tiene que ser EXACTAMENTE una oficial de Correos de su C.P.
 * (dueño 2026-12-19, caso luisbalsi: escribió «Parque de la castellana», que es del 45117, con C.P. 45136
 * y J&T no la acepta). Regresa el nombre oficial, null = no es de ese C.P., undefined = el C.P. no está
 * en el catálogo (no hay contra qué comparar: se acepta como la escribió).
 */
export const COLONIA_NOT_OFFICIAL = "Elige tu colonia de la lista. Si no aparece, revisa tu código postal.";
export async function officialColonia(postalCode: string | null | undefined, colonia: string | null | undefined) {
  const cp = String(postalCode ?? "").replace(/\D/g, "");
  if (cp.length !== 5) return undefined;
  const rows = await prisma.postalSettlement
    .findMany({ where: { postalCode: cp }, select: { name: true } })
    .catch(() => [] as { name: string }[]);
  if (!rows.length) return undefined;
  return matchColonia(rows.map((row) => row.name), colonia);
}

type SubmitResult =
  | { ok: true; kind: "personal" }
  | { ok: true; kind: "open"; code: string; token: string; confirmed?: boolean }
  | { ok: false; errors?: AddressFieldErrors; error?: string };

/**
 * Envío desde el link personal.
 *  mode "confirm": la dirección que ya tenemos + SOLO lo que faltaba (un campo
 *    que ya tenía valor no se cambia por aquí: quien tenga el link no puede
 *    cambiar el teléfono ni la calle sin escribir la dirección completa).
 *  mode "replace": dirección completa nueva. Si ya había una distinta, queda en
 *    revisión del dueño antes de la siguiente guía.
 */
export async function submitPersonal(token: string, raw: Record<string, unknown>): Promise<SubmitResult> {
  const link = await prisma.shippingLink.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!link || !linkAlive(link)) return { ok: false, error: "Este link ya venció. Pide uno nuevo." };
  // Registro del formulario abierto (tiene código): no actúa como link personal.
  if (!link.buyerKey || link.code) return submitOpen(raw);
  const buyer = { userId: link.userId, username: link.username ?? link.buyerKey };
  const base = await baseFor(link.buyerKey);

  if (raw.mode === "confirm") {
    const filled = await confirmMissing(buyer, base, raw, "link");
    if (!filled.ok) return filled;
  } else {
    // Palmstreet manda: la calle y el C.P. de su pedido no se cambian por aquí.
    if (base?.fromPalmstreet) return { ok: false, error: "Tu dirección sale de tu pedido en Palmstreet: si te cambiaste, cámbiala allá y aquí se actualiza sola." };
    const valid = validateAddress(raw, { requireEmail: true });
    if (!valid.ok) return { ok: false, errors: valid.errors };
    const official = await officialColonia(valid.address.postalCode, valid.address.colonia);
    if (official === null) return { ok: false, errors: { colonia: COLONIA_NOT_OFFICIAL } };
    if (official) valid.address.colonia = official;
    const place = await officialPlace(valid.address);
    if (place) return { ok: false, errors: place };
    const changed = base?.source === "saved" && !sameAddress(base.address, valid.address);
    await upsertAddress(buyer, valid.address, "link", changed ? { previous: base.address } : null);
  }
  await prisma.shippingLink.update({ where: { id: link.id }, data: { submittedAt: new Date(), confirmedAt: new Date() } });
  return { ok: true, kind: "personal" };
}

/**
 * «Sí, son mis datos»: la dirección que ya tenemos + SOLO lo que faltaba (un campo que ya tenía valor no se cambia por
 * aquí: quien tenga el link no puede cambiar el teléfono ni la calle sin escribir la dirección completa). Lo usan el
 * link personal y «Mis direcciones» (con sesión).
 */
export async function confirmMissing(
  buyer: Buyer,
  base: Awaited<ReturnType<typeof baseFor>>,
  raw: Record<string, unknown>,
  verifiedBy: "link" | "web"
): Promise<{ ok: true } | { ok: false; errors?: AddressFieldErrors; error?: string }> {
  if (!base) return { ok: false, error: "No tenemos datos tuyos todavía: llénalos completos." };
  // Solo el número de su casa (su calle de Palmstreet ya está): se arma la calle aquí, el comprador no la ve completa.
  if (typeof raw.streetNumber === "string" && onlyNumberMissing(base.address.street)) {
    const number = houseNumber(raw.streetNumber);
    if (!number) return { ok: false, errors: { street: "Escribe solo el número de tu casa (ej. 25 o 88A), o toca «Mi casa no tiene número»." } };
    raw = { ...raw, street: `${base.address.street} ${number}` };
  }
  const merged: Record<string, unknown> = { ...base.address };
  const fillable = new Set<string>([...missingOf(base.address, base.coloniaKnown), "interior", "references", "email"]);
  for (const key of ["recipientName", "phone", "colonia", "interior", "references", "email", "street"] as const) {
    const value = typeof raw[key] === "string" ? (raw[key] as string).trim() : "";
    const current = String(base.address[key] ?? "").trim();
    const replaceable =
      !current ||
      (key === "colonia" && !base.coloniaKnown) ||
      (key === "street" && streetIncomplete(current)) ||
      (key === "recipientName" && current.length < 3);
    if (value && fillable.has(key) && replaceable) merged[key] = value;
  }
  // Colonia con su nombre oficial (la que acepta J&T); fuera de la lista de su C.P. no se acepta.
  merged.colonia = matchColonia(base.catalog, String(merged.colonia ?? "")) ?? merged.colonia;
  if (!base.coloniaKnown) {
    const official = await officialColonia(base.address.postalCode, String(merged.colonia ?? ""));
    if (official === null) return { ok: false, errors: { colonia: COLONIA_NOT_OFFICIAL } };
    if (official) merged.colonia = official;
  }
  const valid = validateAddress(merged, { requireEmail: true });
  if (!valid.ok) return { ok: false, errors: valid.errors };
  await upsertAddress(buyer, valid.address, verifiedBy);
  return { ok: true };
}

// ─── Formulario abierto + código en el chat ────────────────────────────────

async function freeCode() {
  for (let i = 0; i < 20; i += 1) {
    const code = String(randomInt(1000, 10000));
    const taken = await prisma.shippingLink.findFirst({
      where: { code, confirmedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true },
    });
    if (!taken) return code;
  }
  return String(randomInt(10000, 100000));
}

// ─── Formulario abierto: solo lo que falta ("extras") ───────────────────────

/** Lo que Palmstreet no da. Se guarda como `draft` del link con `_extras: true`. */
export type ShippingExtras = {
  _extras: true;
  phone: string;
  /** Desde 2026-12-15 (para quien no tiene dirección en Palmstreet o allá le falta): quién recibe y calle con número. */
  recipientName?: string | null;
  street?: string | null;
  /** C.P. que escribió (desde 2026-12-15) para elegir su colonia de la lista. Palmstreet manda: no cambia el C.P. */
  postalCode?: string | null;
  colonia: string;
  interior: string | null;
  references: string | null;
  /** Obligatorio desde 2026-12-15 (los registros de antes no lo traen). */
  email?: string | null;
};

export const isExtrasDraft = (draft: unknown): draft is ShippingExtras =>
  Boolean(draft && typeof draft === "object" && (draft as { _extras?: unknown })._extras === true);

const squishTo = (value: unknown, max: number) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export function validateExtras(raw: Record<string, unknown>):
  | { ok: true; extras: ShippingExtras }
  | { ok: false; errors: AddressFieldErrors } {
  const extras: ShippingExtras = {
    _extras: true,
    phone: normalizePhone(raw.phone),
    recipientName: squishTo(raw.recipientName, LIMITS.recipientName) || null,
    street: squishTo(raw.street, LIMITS.street) || null,
    postalCode: String(raw.postalCode ?? "").replace(/\D/g, "").slice(0, 5) || null,
    colonia: squishTo(raw.colonia, LIMITS.colonia),
    interior: squishTo(raw.interior, LIMITS.interior) || null,
    references: squishTo(raw.references, LIMITS.references) || null,
    email: squishTo(raw.email, LIMITS.email).toLowerCase() || null,
  };
  const errors: AddressFieldErrors = {};
  const phoneError = phoneProblem(extras.phone);
  if (phoneError) errors.phone = phoneError;
  if (raw.postalCode !== undefined && extras.postalCode?.length !== 5) errors.postalCode = "El código postal tiene 5 dígitos.";
  // Formulario de hoy: los manda siempre (los registros viejos no los traen).
  if (raw.recipientName !== undefined && (extras.recipientName ?? "").length < 3) errors.recipientName = "Escribe el nombre completo de quien recibe.";
  if (raw.street !== undefined && streetIncomplete(extras.street)) errors.street = "Escribe la calle y el número exterior (o «S/N» si tu casa no tiene).";
  if (!extras.colonia) errors.colonia = "Elige tu colonia.";
  const emailError = emailProblem(extras.email);
  if (emailError) errors.email = emailError;
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, extras };
}

/**
 * Junta los extras con lo que ya tenemos del comprador (guardada o Palmstreet)
 * y guarda. false = aún no tenemos su dirección de Palmstreet: se queda en el
 * link confirmado y se aplica sola cuando la extensión la lea (applyPendingExtras).
 */
async function applyExtras(buyer: Buyer, extras: ShippingExtras, verifiedBy: "chat" | "owner" | "link", reviewChanges = false) {
  const base = await baseFor(buyerKeyOf(buyer));
  if (!base) return saveExtrasAlone(buyer, extras, verifiedBy, reviewChanges);
  const a = base.address;
  const sameCp = !extras.postalCode || extras.postalCode === a.postalCode;
  // Palmstreet manda: la colonia de la base se queda si es oficial de su C.P. Si no, la que eligió de la
  // lista (o escribió) con su nombre oficial; escrita fuera de la lista se guarda y el panel la marca.
  let colonia = a.colonia;
  let references = extras.references || a.references;
  if (!base.coloniaKnown && extras.colonia) {
    const typed = sameCp ? matchColonia(base.catalog, extras.colonia) : null;
    if (typed) colonia = typed;
    else if (sameCp || !colonia) colonia = extras.colonia;
    else references = [`Col. ${extras.colonia} (C.P. ${extras.postalCode})`, references].filter(Boolean).join(" · ").slice(0, LIMITS.references);
  } else if (base.coloniaKnown && extras.colonia && !matchColonia([a.colonia], extras.colonia)) {
    // Eligió otra colonia que la de su pedido: se respeta la de Palmstreet y lo suyo queda de referencia.
    references = [`Col. ${extras.colonia}`, references].filter(Boolean).join(" · ").slice(0, LIMITS.references);
  }
  // Calle y nombre: los de su pedido. Lo que escribió solo llena si allá faltan (calle sin número, nombre vacío).
  const street = streetIncomplete(a.street) && sameCp && extras.street && !streetIncomplete(extras.street) ? extras.street : a.street;
  const recipientName = a.recipientName.trim().length >= 3 ? a.recipientName : extras.recipientName || a.recipientName;
  const valid = validateAddress(
    {
      ...a,
      recipientName,
      street,
      phone: extras.phone,
      colonia,
      interior: extras.interior || a.interior,
      references,
      email: extras.email || a.email,
    },
    { baseStreet: street === a.street }
  );
  if (!valid.ok) return false;
  // Sin código nadie comprobó quién lo escribió: cambiar un teléfono ya guardado lo revisa el dueño.
  const phoneChanged = base.source === "saved" && Boolean(a.phone) && a.phone !== valid.address.phone;
  await upsertAddress(buyer, valid.address, verifiedBy, reviewChanges && phoneChanged ? { previous: a } : null);
  return true;
}

/**
 * No tenemos nada suyo (ni Palmstreet ni guardada): con lo del formulario de hoy (C.P., colonia, calle,
 * quién recibe, teléfono y correo) ya hay dirección completa; estado y ciudad salen del C.P. Del formulario
 * abierto nadie comprobó quién es: el dueño la revisa antes de la guía. Registros viejos (sin calle) o un
 * C.P. que no existe: false, y esperan a su dirección de Palmstreet como antes.
 */
async function saveExtrasAlone(buyer: Buyer, extras: ShippingExtras, verifiedBy: "chat" | "owner" | "link", reviewChanges: boolean) {
  if (!extras.street || !extras.recipientName || !extras.postalCode) return false;
  const info = await lookupPostalCode(extras.postalCode).catch(() => null);
  if (!info?.state) return false;
  const valid = validateAddress(
    {
      recipientName: extras.recipientName,
      phone: extras.phone,
      email: extras.email ?? null,
      postalCode: extras.postalCode,
      state: info.state,
      city: cityOf(info),
      colonia: matchColonia(info.colonias, extras.colonia) ?? extras.colonia,
      street: extras.street,
      interior: extras.interior,
      references: extras.references,
    },
    { requireEmail: true }
  );
  if (!valid.ok) return false;
  await upsertAddress(buyer, valid.address, verifiedBy, reviewChanges ? { previous: null } : null);
  return true;
}

/** Extras ya confirmados (por chat o dueño) de compradores que todavía no tienen dirección. */
async function confirmedExtrasFor(buyerKeys: string[]) {
  if (!buyerKeys.length) return [];
  const links = await prisma.shippingLink.findMany({
    where: { platform: PLATFORM, buyerKey: { in: buyerKeys }, code: { not: null }, confirmedAt: { not: null } },
    orderBy: { confirmedAt: "desc" },
  });
  const seen = new Set<string>();
  return links.filter((link) => {
    if (!link.buyerKey || seen.has(link.buyerKey) || !isExtrasDraft(link.draft)) return false;
    seen.add(link.buyerKey);
    return true;
  });
}

/**
 * La extensión leyó direcciones de Palmstreet: aplica los extras que estaban
 * esperando (por su llave o por el usuario que escribieron en /envio).
 */
export async function applyPendingExtras(buyers: { buyerKey: string; userId: string | null; username: string }[]) {
  const nameKey = (username: string) => `name:${username.replace(/^@+/, "").trim().toLowerCase()}`;
  const links = await confirmedExtrasFor(Array.from(new Set(buyers.flatMap((b) => [b.buyerKey, nameKey(b.username)]))));
  if (!links.length) return 0;
  const saved = new Set(
    (await prisma.shippingAddress.findMany({ where: { platform: PLATFORM, buyerKey: { in: buyers.map((b) => b.buyerKey) } }, select: { buyerKey: true } })).map((r) => r.buyerKey)
  );
  let applied = 0;
  for (const buyer of buyers) {
    if (saved.has(buyer.buyerKey)) continue;
    const link = links.find((l) => l.buyerKey === buyer.buyerKey) ?? links.find((l) => l.buyerKey === nameKey(buyer.username));
    if (!link) continue;
    const ok = await applyExtras({ userId: buyer.userId, username: buyer.username }, link.draft as ShippingExtras, "link");
    if (ok) applied += 1;
  }
  return applied;
}

/** Usuario de Palmstreet escrito a mano → comprador (con su id si lo conocemos por su pedido). */
export async function resolveBuyer(username: string): Promise<Buyer> {
  const clean = username.replace(/^@+/, "").trim();
  const snap = await prisma.platformShippingSnapshot.findFirst({
    where: { platform: PLATFORM, username: { equals: clean, mode: "insensitive" } },
    orderBy: { seenAt: "desc" },
  });
  if (snap) return { userId: snap.userId ?? null, username: snap.username };
  const order = await prisma.liveStreamOrder.findFirst({
    where: { platform: PLATFORM, userId: { not: null }, username: { equals: clean, mode: "insensitive" } },
    orderBy: { createdAt: "desc" },
    select: { userId: true, username: true },
  });
  if (order?.userId && order.userId !== PALMSTREET_SELLER_ID) return { userId: order.userId, username: order.username ?? clean };
  return { userId: null, username: clean };
}

/** Para «Por confirmar»: quién ya dio su teléfono y espera su dirección de Palmstreet. */
export async function waitingExtras(buyerKeys: string[]) {
  const links = await confirmedExtrasFor(buyerKeys);
  return new Map(links.map((link) => [link.buyerKey!, link.confirmedAt!]));
}

/**
 * Formulario abierto (/envio), sin código. Se guarda al instante a nombre del
 * usuario que escribieron (resolveBuyer). Lo que queda:
 *  - extras con dirección de Palmstreet → dirección completa ya guardada;
 *  - extras sin dirección todavía → espera en este registro (applyPendingExtras);
 *  - teléfono distinto al guardado u «otra dirección» → revisión del dueño.
 * La respuesta es la misma en todos los casos: no dice si tenemos algo de esa cuenta.
 */
export async function submitOpen(raw: Record<string, unknown>): Promise<SubmitResult> {
  const parsed = raw.mode === "extras" ? validateExtras(raw) : validateAddress(raw, { requireEmail: true });
  if (!parsed.ok) return { ok: false, errors: parsed.errors };
  // Colonia: solo una oficial del C.P. que escribió (los registros viejos sin C.P. no se revisan).
  const target = "extras" in parsed ? parsed.extras : parsed.address;
  const official = await officialColonia(target.postalCode, target.colonia);
  if (official === null) return { ok: false, errors: { colonia: COLONIA_NOT_OFFICIAL } };
  if (official) target.colonia = official;
  // Dirección completa: estado y ciudad oficiales (del C.P. o de la lista).
  if (!("extras" in parsed)) {
    const place = await officialPlace(parsed.address);
    if (place) return { ok: false, errors: place };
  }
  const claimedUsername = String(raw.username ?? "").replace(/^@+/, "").trim().slice(0, 80);
  if (claimedUsername.length < 2) return { ok: false, errors: {}, error: "Escribe tu usuario de Palmstreet." };

  const buyer = await resolveBuyer(claimedUsername);
  const buyerKey = buyerKeyOf(buyer);
  let draft: ShippingExtras | AddressInput;
  if ("extras" in parsed) {
    draft = parsed.extras;
    await applyExtras(buyer, parsed.extras, "link", true);
  } else {
    draft = parsed.address;
    const base = await baseFor(buyerKey);
    const same = base?.source === "saved" && sameAddress(base.address, parsed.address);
    if (!same) await upsertAddress(buyer, parsed.address, "link", { previous: base?.address ?? null });
  }
  const token = newToken();
  const now = new Date();
  await prisma.shippingLink.create({
    data: {
      platform: PLATFORM,
      tokenHash: hashToken(token),
      claimedUsername,
      // Marca de "formulario abierto" (no es un link personal); ya no se usa en el chat.
      code: await freeCode(),
      buyerKey,
      username: buyer.username,
      userId: buyer.userId,
      draft: draft as Prisma.InputJsonValue,
      submittedAt: now,
      confirmedAt: now,
      expiresAt: new Date(now.getTime() + OPEN_DAYS * 24 * 60 * 60 * 1000),
    },
  });
  return { ok: true, kind: "open", code: "", token, confirmed: true };
}

/** "!envio 4821", "!envío #4821", "! envio 4821". */
export function parseShippingCode(text: string | null | undefined) {
  const match = String(text ?? "").match(/^\s*!\s*env[ií]o\s*#?\s*(\d{4,5})\b/i);
  return match ? match[1] : null;
}

/**
 * Chat: alguien escribió "!envio <código>". Su cuenta (la que escribió) queda
 * dueña de esa dirección. Devuelve true si confirmó algo.
 */
export async function confirmFromChat(platform: string, author: { userId: string | null; username: string }, code: string) {
  if (author.userId && author.userId === PALMSTREET_SELLER_ID) return false;
  const link = await prisma.shippingLink.findFirst({
    where: { platform, code, buyerKey: null, confirmedAt: null, expiresAt: { gt: new Date() }, draft: { not: Prisma.DbNull } },
    orderBy: { id: "desc" },
  });
  if (!link) return false;
  if (isExtrasDraft(link.draft)) {
    // Sin su dirección de Palmstreet todavía: queda confirmado y se junta cuando llegue.
    await applyExtras(author, link.draft, "chat");
  } else {
    const valid = validateAddress((link.draft ?? {}) as Record<string, unknown>);
    if (!valid.ok) return false;
    await upsertAddress(author, valid.address, "chat");
  }
  await prisma.shippingLink.update({
    where: { id: link.id },
    data: { confirmedAt: new Date(), buyerKey: buyerKeyOf(author), username: author.username, userId: author.userId },
  });
  return true;
}

/**
 * El dueño une a mano un envío del formulario con un comprador (escribió mal su
 * usuario, o era un código viejo sin confirmar). Lo hizo el dueño: sin revisión.
 */
export async function linkSubmission(linkId: number, username: string) {
  const link = await prisma.shippingLink.findUnique({ where: { id: linkId } });
  if (!link || !link.code || !link.draft) return { ok: false as const, error: "No encontré ese envío." };
  const clean = username.replace(/^@+/, "").trim();
  if (clean.length < 2) return { ok: false as const, error: "Escribe su usuario de Palmstreet." };
  const buyer = await resolveBuyer(clean);
  const buyerKey = buyerKeyOf(buyer);
  if (isExtrasDraft(link.draft)) {
    const applied = await applyExtras(buyer, link.draft, "owner");
    if (!applied && !buyer.userId) return { ok: false as const, error: `No tengo la dirección de Palmstreet de @${clean}: revisa el usuario.` };
  } else {
    const valid = validateAddress(link.draft as Record<string, unknown>);
    if (!valid.ok) return { ok: false as const, error: "La dirección está incompleta." };
    await upsertAddress(buyer, valid.address, "owner");
  }
  // Lo que quedó a nombre del usuario mal escrito ya no sirve.
  if (link.buyerKey && link.buyerKey !== buyerKey && link.buyerKey.startsWith("name:")) {
    await prisma.shippingAddress.deleteMany({ where: { platform: PLATFORM, buyerKey: link.buyerKey } });
  }
  await prisma.shippingLink.update({
    where: { id: link.id },
    data: { buyerKey, userId: buyer.userId, username: buyer.username, confirmedAt: link.confirmedAt ?? new Date() },
  });
  return { ok: true as const, username: buyer.username };
}

/** El dueño confirma a mano una dirección del formulario abierto para un comprador. */
export async function confirmDraftForBuyer(linkId: number, buyer: Buyer) {
  const link = await prisma.shippingLink.findUnique({ where: { id: linkId } });
  if (!link || link.buyerKey || link.confirmedAt) return { ok: false as const, error: "Ya no está pendiente." };
  if (isExtrasDraft(link.draft)) {
    await applyExtras(buyer, link.draft, "owner");
  } else {
    const valid = validateAddress((link.draft ?? {}) as Record<string, unknown>);
    if (!valid.ok) return { ok: false as const, error: "La dirección está incompleta." };
    await upsertAddress(buyer, valid.address, "owner");
  }
  await prisma.shippingLink.update({
    where: { id: link.id },
    data: { confirmedAt: new Date(), buyerKey: buyerKeyOf(buyer), username: buyer.username, userId: buyer.userId },
  });
  return { ok: true as const };
}

/** Direcciones del formulario abierto esperando confirmación. */
export async function pendingDrafts(platform = PLATFORM) {
  const rows = await prisma.shippingLink.findMany({
    where: { platform, buyerKey: null, confirmedAt: null, expiresAt: { gt: new Date() }, submittedAt: { not: null } },
    orderBy: { submittedAt: "desc" },
    take: 50,
  });
  return rows.map((row) => ({
    id: row.id,
    claimedUsername: row.claimedUsername,
    code: row.code,
    address: isExtrasDraft(row.draft) ? null : (row.draft as AddressInput | null),
    extras: isExtrasDraft(row.draft) ? row.draft : null,
    submittedAt: row.submittedAt,
    expiresAt: row.expiresAt,
  }));
}
