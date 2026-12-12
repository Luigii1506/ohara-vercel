import { createHash, randomBytes, randomInt } from "node:crypto";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { viewerKeyOf } from "@/lib/live-assistant/chat";
import { PALMSTREET_SELLER_ID } from "@/lib/live-stream/vips";
import { validateAddress, type AddressInput, type AddressFieldErrors } from "./address";

/**
 * Cómo llega la dirección de cada comprador:
 *
 *  - Link personal (/envio/<token>): el dueño lo copia en el panel y se lo
 *    manda al comprador. Quien lo abre llena SU dirección (ya sabemos de quién es).
 *  - Formulario abierto (/envio): cualquiera lo llena y recibe un código; la
 *    dirección queda en espera hasta que escriba "!envio 1234" en el chat del
 *    live (así se comprueba que es su cuenta de Palmstreet) o el dueño la confirme.
 *
 * Solo se guarda el sha256 del token. Los datos personales nunca van al asistente.
 */

export const PLATFORM = "palmstreet";
const PERSONAL_DAYS = 30;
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

/** Guarda (o reemplaza) la dirección de un comprador. */
export async function upsertAddress(buyer: Buyer, address: AddressInput, verifiedBy: "link" | "chat" | "owner") {
  const buyerKey = buyerKeyOf(buyer);
  const username = buyer.username.replace(/^@+/, "");
  return prisma.shippingAddress.upsert({
    where: { platform_buyerKey: { platform: PLATFORM, buyerKey } },
    create: { platform: PLATFORM, buyerKey, username, userId: buyer.userId, verifiedBy, ...addressData(address) },
    update: { username, userId: buyer.userId ?? undefined, verifiedBy, ...addressData(address) },
  });
}

// ─── Link personal ─────────────────────────────────────────────────────────

export async function createPersonalLink(buyer: Buyer) {
  const token = newToken();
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

/** Lo que ve quien abre /envio/<token>. */
export async function readLink(token: string) {
  const link = await prisma.shippingLink.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!link || link.expiresAt < new Date()) return null;
  // Link personal (sin código). Los del formulario abierto tienen código y,
  // ya confirmados, también buyerKey: siguen viéndose como "open".
  if (link.buyerKey && !link.code) {
    const address = await prisma.shippingAddress.findUnique({
      where: { platform_buyerKey: { platform: link.platform, buyerKey: link.buyerKey } },
    });
    return {
      kind: "personal" as const,
      username: link.username,
      address: address ? pickAddress(address) : null,
      savedAt: address?.updatedAt ?? null,
    };
  }
  return {
    kind: "open" as const,
    username: link.claimedUsername,
    address: link.draft ? (link.draft as AddressInput) : null,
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

/** Envío desde el link personal. */
export async function submitPersonal(token: string, raw: Record<string, unknown>): Promise<SubmitResult> {
  const link = await prisma.shippingLink.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!link || link.expiresAt < new Date()) return { ok: false, error: "Este link ya venció. Pide uno nuevo." };
  const valid = validateAddress(raw);
  if (!valid.ok) return { ok: false, errors: valid.errors };
  if (!link.buyerKey) return submitOpen(raw, token);
  await upsertAddress({ userId: link.userId, username: link.username ?? link.buyerKey }, valid.address, "link");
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

/**
 * Formulario abierto. Sin token: crea el registro y da código. Con token (el
 * navegador lo guardó): actualiza lo que ya había mientras no esté confirmado.
 */
export async function submitOpen(raw: Record<string, unknown>, token?: string | null): Promise<SubmitResult> {
  const valid = validateAddress(raw);
  if (!valid.ok) return { ok: false, errors: valid.errors };
  const claimedUsername = String(raw.username ?? "").replace(/^@+/, "").trim().slice(0, 80);
  if (claimedUsername.length < 2) return { ok: false, errors: {}, error: "Escribe tu usuario de Palmstreet." };

  if (token) {
    const link = await prisma.shippingLink.findUnique({ where: { tokenHash: hashToken(token) } });
    // Ya confirmó en el chat: cambia su dirección directo (ya sabemos quién es).
    if (link && link.buyerKey && link.confirmedAt && link.code && link.expiresAt > new Date()) {
      await upsertAddress({ userId: link.userId, username: link.username ?? claimedUsername }, valid.address, "chat");
      await prisma.shippingLink.update({ where: { id: link.id }, data: { draft: valid.address as Prisma.InputJsonValue, submittedAt: new Date() } });
      return { ok: true, kind: "open", code: link.code, token, confirmed: true };
    }
    if (link && !link.buyerKey && !link.confirmedAt && link.expiresAt > new Date() && link.code) {
      await prisma.shippingLink.update({
        where: { id: link.id },
        data: { draft: valid.address as Prisma.InputJsonValue, claimedUsername, submittedAt: new Date() },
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
      draft: valid.address as Prisma.InputJsonValue,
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
  const valid = validateAddress((link.draft ?? {}) as Record<string, unknown>);
  if (!valid.ok) return false;
  await upsertAddress(author, valid.address, "chat");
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
  const valid = validateAddress((link.draft ?? {}) as Record<string, unknown>);
  if (!valid.ok) return { ok: false as const, error: "La dirección está incompleta." };
  await upsertAddress(buyer, valid.address, "owner");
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
    address: row.draft as AddressInput | null,
    submittedAt: row.submittedAt,
    expiresAt: row.expiresAt,
  }));
}
