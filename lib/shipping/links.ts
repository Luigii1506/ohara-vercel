import { createHash, randomBytes, randomInt } from "node:crypto";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { viewerKeyOf } from "@/lib/live-assistant/chat";
import { PALMSTREET_SELLER_ID } from "@/lib/live-stream/vips";
import { LIMITS, normalizePhone, validateAddress, type AddressInput, type AddressFieldErrors } from "./address";
import { maskAddress } from "./mask";
import { lookupPostalCode } from "./postal";

/**
 * Cómo llega la dirección de cada comprador:
 *
 *  - Link personal (/envio/<token>): el dueño lo manda al comprador (7 días; uno
 *    nuevo anula el anterior). Quien lo abre ve sus datos TAPADOS (lib/shipping/mask):
 *    "confirmar" solo llena lo que falta (teléfono, colonia…); "corregir" escribe
 *    la dirección completa de nuevo y, si ya había una, queda en revisión del dueño.
 *    Sin dirección guardada, parte de la que tiene Palmstreet (PlatformShippingSnapshot).
 *  - Formulario abierto (/envio): cualquiera lo llena y recibe un código; queda
 *    en espera hasta que escriba "!envio 1234" en el chat del live (así se
 *    comprueba que es su cuenta de Palmstreet) o el dueño lo confirme. Por
 *    defecto pide SOLO lo que Palmstreet no da (teléfono, colonia…: "extras") y
 *    se junta con la dirección de su pedido; "otra dirección" = completa.
 *    Nunca muestra nada de lo que tenemos.
 *
 * Solo se guarda el sha256 del token. Los datos personales nunca van al asistente.
 */

export const PLATFORM = "palmstreet";
const PERSONAL_DAYS = 7;
const OPEN_HOURS = 72;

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
  verifiedBy: "link" | "chat" | "owner",
  review?: { previous: AddressInput } | null
) {
  const buyerKey = buyerKeyOf(buyer);
  const username = buyer.username.replace(/^@+/, "");
  const reviewData = review
    ? { pendingReview: true, previous: review.previous as Prisma.InputJsonValue }
    : verifiedBy === "owner"
      ? { pendingReview: false, previous: Prisma.DbNull }
      : {};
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
const sameAddress = (a: AddressInput, b: AddressInput) =>
  ADDRESS_FIELDS.every((key) => String(a[key] ?? "").trim().toLowerCase() === String(b[key] ?? "").trim().toLowerCase());

/** Lo que tenemos de un comprador para su link: la guardada o, si no hay, la de Palmstreet. */
async function baseFor(buyerKey: string) {
  const saved = await prisma.shippingAddress.findUnique({
    where: { platform_buyerKey: { platform: PLATFORM, buyerKey } },
  });
  if (saved) return { source: "saved" as const, address: pickAddress(saved) as AddressInput, savedAt: saved.updatedAt, coloniaKnown: true };
  const snap = await prisma.platformShippingSnapshot.findUnique({
    where: { platform_buyerKey: { platform: PLATFORM, buyerKey } },
  });
  if (!snap) return null;
  // line2 a veces es la colonia y a veces referencias: si no fue la colonia, va a referencias.
  const line2IsColonia = Boolean(snap.coloniaGuess && snap.line2 && (snap.line2.toLowerCase().includes(snap.coloniaGuess.toLowerCase()) || snap.coloniaGuess.toLowerCase().startsWith(snap.line2.toLowerCase())));
  const address: AddressInput = {
    recipientName: snap.recipientName,
    phone: "",
    email: null,
    postalCode: snap.postalCode,
    state: snap.state,
    city: snap.city,
    colonia: snap.coloniaGuess ?? "",
    street: snap.street,
    interior: null,
    references: line2IsColonia ? null : snap.line2,
  };
  return { source: "palmstreet" as const, address, savedAt: null, coloniaKnown: false };
}

/** Campos que faltan para la guía (lo que el link pide en "confirmar"). */
function missingOf(address: AddressInput, coloniaKnown: boolean) {
  const missing: ("recipientName" | "phone" | "colonia")[] = [];
  if (String(address.recipientName ?? "").trim().length < 3) missing.push("recipientName");
  if (String(address.phone ?? "").replace(/\D/g, "").length !== 10) missing.push("phone");
  // La colonia adivinada de Palmstreet siempre se confirma.
  if (!coloniaKnown || !String(address.colonia ?? "").trim()) missing.push("colonia");
  return missing;
}

// ─── Link personal ─────────────────────────────────────────────────────────

export async function createPersonalLink(buyer: Buyer) {
  const token = newToken();
  // Un link vivo por comprador: el nuevo anula los anteriores.
  await prisma.shippingLink.updateMany({
    where: { platform: PLATFORM, buyerKey: buyerKeyOf(buyer), code: null, revokedAt: null, expiresAt: { gt: new Date() } },
    data: { revokedAt: new Date() },
  });
  await prisma.shippingLink.create({
    data: {
      platform: PLATFORM,
      tokenHash: hashToken(token),
      buyerKey: buyerKeyOf(buyer),
      username: buyer.username.replace(/^@+/, ""),
      userId: buyer.userId,
      expiresAt: new Date(Date.now() + PERSONAL_DAYS * 24 * 60 * 60 * 1000),
    },
  });
  return token;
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
    const colonias = base && missing.includes("colonia") ? (await lookupPostalCode(base.address.postalCode))?.colonias ?? [] : [];
    return {
      kind: "personal" as const,
      username: link.username,
      source: base?.source ?? null,
      masked: base ? maskAddress(base.address) : null,
      missing,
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
});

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
  if (!link.buyerKey) return submitOpen(raw, token);
  const buyer = { userId: link.userId, username: link.username ?? link.buyerKey };
  const base = await baseFor(link.buyerKey);

  if (raw.mode === "confirm") {
    if (!base) return { ok: false, error: "No tenemos datos tuyos todavía: llénalos completos." };
    const merged: Record<string, unknown> = { ...base.address };
    const fillable = new Set<string>([...missingOf(base.address, base.coloniaKnown), "interior", "references", "email"]);
    for (const key of ["recipientName", "phone", "colonia", "interior", "references", "email"] as const) {
      const value = typeof raw[key] === "string" ? (raw[key] as string).trim() : "";
      const current = String(base.address[key] ?? "").trim();
      if (value && fillable.has(key) && (!current || (key === "colonia" && !base.coloniaKnown))) merged[key] = value;
    }
    const valid = validateAddress(merged);
    if (!valid.ok) return { ok: false, errors: valid.errors };
    await upsertAddress(buyer, valid.address, "link");
  } else {
    const valid = validateAddress(raw);
    if (!valid.ok) return { ok: false, errors: valid.errors };
    const changed = base?.source === "saved" && !sameAddress(base.address, valid.address);
    await upsertAddress(buyer, valid.address, "link", changed ? { previous: base.address } : null);
  }
  await prisma.shippingLink.update({ where: { id: link.id }, data: { submittedAt: new Date(), confirmedAt: new Date() } });
  return { ok: true, kind: "personal" };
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
export type ShippingExtras = { _extras: true; phone: string; colonia: string; interior: string | null; references: string | null };

export const isExtrasDraft = (draft: unknown): draft is ShippingExtras =>
  Boolean(draft && typeof draft === "object" && (draft as { _extras?: unknown })._extras === true);

const squishTo = (value: unknown, max: number) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export function validateExtras(raw: Record<string, unknown>):
  | { ok: true; extras: ShippingExtras }
  | { ok: false; errors: AddressFieldErrors } {
  const extras: ShippingExtras = {
    _extras: true,
    phone: normalizePhone(raw.phone),
    colonia: squishTo(raw.colonia, LIMITS.colonia),
    interior: squishTo(raw.interior, LIMITS.interior) || null,
    references: squishTo(raw.references, LIMITS.references) || null,
  };
  const errors: AddressFieldErrors = {};
  if (extras.phone.length !== 10) errors.phone = "El teléfono debe tener 10 dígitos.";
  if (!extras.colonia) errors.colonia = "Escribe tu colonia.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, extras };
}

/**
 * Junta los extras con lo que ya tenemos del comprador (guardada o Palmstreet)
 * y guarda. false = aún no tenemos su dirección de Palmstreet: se queda en el
 * link confirmado y se aplica sola cuando la extensión la lea (applyPendingExtras).
 */
async function applyExtras(buyer: Buyer, extras: ShippingExtras, verifiedBy: "chat" | "owner") {
  const base = await baseFor(buyerKeyOf(buyer));
  if (!base) return false;
  const a = base.address;
  const valid = validateAddress({
    ...a,
    phone: extras.phone,
    // La que escribió el comprador gana a la adivinada; una ya guardada se respeta.
    colonia: base.source === "saved" && a.colonia ? a.colonia : extras.colonia || a.colonia,
    interior: extras.interior || a.interior,
    references: extras.references || a.references,
  });
  if (!valid.ok) return false;
  await upsertAddress(buyer, valid.address, verifiedBy);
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

/** La extensión leyó direcciones de Palmstreet: aplica los extras que estaban esperando. */
export async function applyPendingExtras(buyerKeys: string[]) {
  const links = await confirmedExtrasFor(buyerKeys);
  if (!links.length) return 0;
  const saved = new Set(
    (await prisma.shippingAddress.findMany({ where: { platform: PLATFORM, buyerKey: { in: links.map((l) => l.buyerKey!) } }, select: { buyerKey: true } })).map((r) => r.buyerKey)
  );
  let applied = 0;
  for (const link of links) {
    if (saved.has(link.buyerKey!)) continue;
    const ok = await applyExtras({ userId: link.userId, username: link.username ?? link.buyerKey! }, link.draft as ShippingExtras, "chat");
    if (ok) applied += 1;
  }
  return applied;
}

/** Para «Por confirmar»: quién ya dio su teléfono y espera su dirección de Palmstreet. */
export async function waitingExtras(buyerKeys: string[]) {
  const links = await confirmedExtrasFor(buyerKeys);
  return new Map(links.map((link) => [link.buyerKey!, link.confirmedAt!]));
}

/**
 * Formulario abierto. Sin token: crea el registro y da código. Con token (el
 * navegador lo guardó): actualiza lo que ya había mientras no esté confirmado.
 */
export async function submitOpen(raw: Record<string, unknown>, token?: string | null): Promise<SubmitResult> {
  // mode "extras" (por defecto en /envio): solo teléfono, colonia… sobre la dirección de Palmstreet.
  const parsed = raw.mode === "extras" ? validateExtras(raw) : validateAddress(raw);
  if (!parsed.ok) return { ok: false, errors: parsed.errors };
  const draft = "extras" in parsed ? parsed.extras : parsed.address;
  const claimedUsername = String(raw.username ?? "").replace(/^@+/, "").trim().slice(0, 80);
  if (claimedUsername.length < 2) return { ok: false, errors: {}, error: "Escribe tu usuario de Palmstreet." };

  if (token) {
    const link = await prisma.shippingLink.findUnique({ where: { tokenHash: hashToken(token) } });
    // Ya confirmó en el chat: cambia su dirección directo (ya sabemos quién es).
    if (link && link.buyerKey && link.confirmedAt && link.code && link.expiresAt > new Date()) {
      const buyer = { userId: link.userId, username: link.username ?? claimedUsername };
      if (isExtrasDraft(draft)) await applyExtras(buyer, draft, "chat");
      else await upsertAddress(buyer, draft, "chat");
      await prisma.shippingLink.update({ where: { id: link.id }, data: { draft: draft as Prisma.InputJsonValue, submittedAt: new Date() } });
      return { ok: true, kind: "open", code: link.code, token, confirmed: true };
    }
    if (link && !link.buyerKey && !link.confirmedAt && link.expiresAt > new Date() && link.code) {
      await prisma.shippingLink.update({
        where: { id: link.id },
        data: { draft: draft as Prisma.InputJsonValue, claimedUsername, submittedAt: new Date() },
      });
      return { ok: true, kind: "open", code: link.code, token };
    }
  }
  const fresh = newToken();
  const code = await freeCode();
  await prisma.shippingLink.create({
    data: {
      platform: PLATFORM,
      tokenHash: hashToken(fresh),
      claimedUsername,
      code,
      draft: draft as Prisma.InputJsonValue,
      submittedAt: new Date(),
      expiresAt: new Date(Date.now() + OPEN_HOURS * 60 * 60 * 1000),
    },
  });
  return { ok: true, kind: "open", code, token: fresh };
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
