import { randomInt } from "crypto";
import prisma from "@/lib/prisma";
import { ensureCustomers, mergeCustomers, unifyPalmstreetNames } from "@/lib/customers";
import { viewerKeyOf } from "@/lib/live-assistant/chat";
import { PALMSTREET_SELLER_ID } from "@/lib/live-stream/vips";
import { award } from "@/lib/berries";
import { LINK_BONUS } from "@/lib/berries/rules";

/**
 * Vincular la cuenta web (Google/Discord) con la de Palmstreet (dueño 2026-12-21).
 *
 *   1. En /perfil escribe su usuario de Palmstreet EXACTO (no hay lista de usuarios para buscar) y ve su foto.
 *   2. Se crea un pedido PENDING con un código de 6 dígitos, de un solo uso, que dura LINK_TTL_MS (7 días: el
 *      live puede ser hasta la noche; dueño 2026-12-21).
 *   3. Escribe «!cuenta 123456» en el chat del live. Solo cuenta si lo escribe ESA cuenta de Palmstreet
 *      (Palmstreet manda quién escribió; nadie escribe desde la cuenta de otro). Entonces se unen sus
 *      clientes (lib/customers) y gana LINK_BONUS Berries una sola vez por cuenta de Palmstreet.
 *
 * Una cuenta de Palmstreet va con UNA cuenta web y viceversa. Que el código se vea en el chat no importa: desde otra
 * cuenta no sirve. Varias cuentas web pueden pedir código para la MISMA cuenta de Palmstreet (cualquiera dice «es
 * mía»): gana la primera cuyo código escribe esa cuenta en el chat, y a las demás se les quita (`TAKEN`, dueño
 * 2026-12-21).
 */

const PALMSTREET = "palmstreet";
export const LINK_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const ACCOUNT_CODE_RE = /^\s*!\s*cuenta\s*#?\s*(\d{6})\b/i;

export const parseAccountCode = (text: string | null | undefined) => String(text ?? "").match(ACCOUNT_CODE_RE)?.[1] ?? null;

export class LinkError extends Error {}

const normName = (value: string) => value.trim().replace(/^@+/, "").trim();

export type WebUser = { id: number; name: string | null; image: string | null };

/** Cliente de la cuenta web, si ya existe (no se crea solo por abrir el perfil). */
export async function existingWebCustomerId(userId: number) {
  const row = await prisma.customerIdentity.findUnique({ where: { key: `u:${userId}` }, select: { customerId: true } });
  return row?.customerId ?? null;
}

/** Identidades de Palmstreet del cliente de esta cuenta web (vacío = sin vincular). */
export async function linkedPalmstreetOf(customerId: number | null) {
  if (!customerId) return [];
  return prisma.customerIdentity.findMany({
    where: { customerId, key: { startsWith: "ps:" } },
    select: { key: true, label: true },
    orderBy: { createdAt: "asc" },
  });
}

export type PalmstreetMatch = { viewerKey: string; username: string; avatarUrl: string | null };

/** Usuario de Palmstreet EXACTO (sin importar mayúsculas ni la @): primero quien ya escribió en el chat. */
export async function findPalmstreetUser(raw: string): Promise<PalmstreetMatch | null> {
  const name = normName(raw);
  if (name.length < 2 || name.length > 60) return null;
  const viewer = await prisma.liveViewer.findFirst({
    where: { platform: PALMSTREET, username: { equals: name, mode: "insensitive" } },
    orderBy: { lastSeenAt: "desc" },
    select: { viewerKey: true, userId: true, username: true, avatarUrl: true },
  });
  if (viewer) {
    if (viewer.userId === PALMSTREET_SELLER_ID) return null;
    return { viewerKey: viewer.viewerKey, username: viewer.username, avatarUrl: viewer.avatarUrl };
  }
  // Compró pero nunca escribió en el chat: su cuenta está en Clientes.
  const identity = await prisma.customerIdentity.findFirst({
    where: { key: { startsWith: "ps:" }, label: { equals: name, mode: "insensitive" } },
    orderBy: { createdAt: "desc" },
    select: { key: true, label: true, customer: { select: { avatarUrl: true } } },
  });
  if (!identity || identity.key.slice(3) === PALMSTREET_SELLER_ID) return null;
  return { viewerKey: identity.key.slice(3), username: identity.label, avatarUrl: identity.customer.avatarUrl };
}

/** ¿Esa cuenta de Palmstreet ya va con OTRA cuenta web? */
async function takenByOther(viewerKey: string, userId: number) {
  const identity = await prisma.customerIdentity.findUnique({ where: { key: `ps:${viewerKey}` }, select: { customerId: true } });
  if (!identity) return false;
  const web = await prisma.customerIdentity.findMany({
    where: { customerId: identity.customerId, key: { startsWith: "u:" } },
    select: { key: true },
  });
  return web.some((row) => row.key !== `u:${userId}`);
}

export async function previewLink(userId: number, username: string) {
  const match = await findPalmstreetUser(username);
  if (!match) return null;
  return { ...match, taken: await takenByOther(match.viewerKey, userId) };
}

/** Pedido pendiente vigente de esta cuenta web. */
export async function pendingLinkOf(userId: number) {
  return prisma.accountLinkRequest.findFirst({
    where: { userId, status: "PENDING", expiresAt: { gt: new Date() } },
    orderBy: { id: "desc" },
    select: { id: true, username: true, avatarUrl: true, code: true, expiresAt: true },
  });
}

/** Paso 2: crea el código (anula el anterior de esta cuenta web). */
export async function startLink(user: WebUser, username: string) {
  const customerId = await existingWebCustomerId(user.id);
  if ((await linkedPalmstreetOf(customerId)).length) throw new LinkError("Tu cuenta ya está vinculada.");
  const match = await findPalmstreetUser(username);
  if (!match) {
    throw new LinkError(
      "No encontramos ese usuario. Escríbelo exacto como sale en Palmstreet; si nunca has escrito en el chat de nuestro live, escribe algo primero."
    );
  }
  if (await takenByOther(match.viewerKey, user.id)) throw new LinkError("Esa cuenta de Palmstreet ya está vinculada a otra cuenta.");

  await prisma.accountLinkRequest.updateMany({ where: { userId: user.id, status: "PENDING" }, data: { status: "CANCELLED" } });
  const now = new Date();
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = String(randomInt(100000, 1000000));
    const clash = await prisma.accountLinkRequest.findFirst({
      where: { code, status: "PENDING", expiresAt: { gt: now } },
      select: { id: true },
    });
    if (clash) continue;
    return prisma.accountLinkRequest.create({
      data: {
        userId: user.id,
        platform: PALMSTREET,
        viewerKey: match.viewerKey,
        username: match.username,
        avatarUrl: match.avatarUrl,
        code,
        expiresAt: new Date(now.getTime() + LINK_TTL_MS),
      },
      select: { id: true, username: true, avatarUrl: true, code: true, expiresAt: true },
    });
  }
  throw new LinkError("No pudimos crear el código. Intenta otra vez.");
}

export async function cancelLink(userId: number) {
  await prisma.accountLinkRequest.updateMany({ where: { userId, status: "PENDING" }, data: { status: "CANCELLED" } });
}

/**
 * Chat: alguien escribió «!cuenta 123456». Vincula SOLO si el pedido con ese código es de la cuenta que lo escribió.
 * Devuelve el usuario vinculado (para avisar en el overlay) o null.
 */
export async function confirmLinkFromChat(author: { userId: string | null; username: string; avatarUrl?: string | null }, code: string) {
  if (author.userId && author.userId === PALMSTREET_SELLER_ID) return null;
  const viewerKey = viewerKeyOf(author);
  const request = await prisma.accountLinkRequest.findFirst({
    where: { code, status: "PENDING", expiresAt: { gt: new Date() } },
    orderBy: { id: "desc" },
  });
  if (!request) return null;
  const sameAccount =
    request.viewerKey === viewerKey ||
    // Pedido hecho con una cuenta vieja sin id («name:x») y ahora escribe con id: mismo usuario de Palmstreet.
    (request.viewerKey.startsWith("name:") && request.viewerKey === `name:${normName(author.username).toLowerCase()}`);
  if (!sameAccount) return null;

  const done = await completeLink(request, { viewerKey, username: author.username, avatarUrl: author.avatarUrl ?? request.avatarUrl });
  return done ? { username: author.username, avatarUrl: author.avatarUrl ?? request.avatarUrl ?? null } : null;
}

/**
 * Vincula un pedido PENDING (desde el chat o porque el dueño lo aceptó en Studio). Primero lo reclama (dos mensajes
 * iguales seguidos no vinculan dos veces), une los clientes y les quita el código a los demás que pidieron esa cuenta
 * de Palmstreet (primero gana). false = alguien ya lo había usado.
 */
async function completeLink(
  request: { id: number; userId: number; viewerKey: string },
  ps: { viewerKey: string; username: string; avatarUrl: string | null }
) {
  const claimed = await prisma.accountLinkRequest.updateMany({
    where: { id: request.id, status: "PENDING" },
    data: { status: "LINKED", linkedAt: new Date() },
  });
  if (!claimed.count) return false;
  try {
    await linkAccounts(request.userId, ps);
  } catch (error) {
    await prisma.accountLinkRequest.update({ where: { id: request.id }, data: { status: "CANCELLED", linkedAt: null } });
    throw error;
  }
  await prisma.accountLinkRequest
    .updateMany({
      where: { status: "PENDING", id: { not: request.id }, viewerKey: { in: Array.from(new Set([request.viewerKey, ps.viewerKey])) } },
      data: { status: "TAKEN" },
    })
    .catch(() => null);
  return true;
}

// ─── Studio → Berries → Vincular (dueño 2026-12-21: «aceptarles como admin sin que tengan que esperar al live») ───

export type OwnerLinkRequest = {
  id: number;
  status: "PENDING" | "LINKED" | "CANCELLED" | "TAKEN";
  /** Pedido vencido (sigue PENDING pero ya no sirve en el chat; el dueño igual lo puede aceptar). */
  expired: boolean;
  web: { userId: number; name: string | null; email: string | null; image: string | null };
  palmstreet: { viewerKey: string; username: string; avatarUrl: string | null };
  /** Otras cuentas web que piden ESTA cuenta de Palmstreet ahora. */
  rivals: number;
  /** Cliente de la cuenta de Palmstreet (para abrir su ficha). */
  customerId: number | null;
  createdAt: string;
  linkedAt: string | null;
};

export async function ownerLinkRequests(days = 30): Promise<OwnerLinkRequest[]> {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const rows = await prisma.accountLinkRequest.findMany({
    where: { OR: [{ status: "PENDING" }, { createdAt: { gte: since } }] },
    orderBy: { id: "desc" },
    take: 300,
  });
  if (!rows.length) return [];
  const [users, identities] = await Promise.all([
    prisma.user.findMany({
      where: { id: { in: Array.from(new Set(rows.map((r) => r.userId))) } },
      select: { id: true, name: true, email: true, image: true },
    }),
    prisma.customerIdentity.findMany({
      where: { key: { in: Array.from(new Set(rows.map((r) => `ps:${r.viewerKey}`))) } },
      select: { key: true, customerId: true },
    }),
  ]);
  const userById = new Map(users.map((u) => [u.id, u]));
  const customerByPs = new Map(identities.map((i) => [i.key.slice(3), i.customerId]));
  const now = Date.now();
  const pendingByAccount = new Map<string, Set<number>>();
  for (const row of rows) {
    if (row.status !== "PENDING") continue;
    const set = pendingByAccount.get(row.viewerKey) ?? new Set<number>();
    set.add(row.userId);
    pendingByAccount.set(row.viewerKey, set);
  }
  return rows.map((row) => {
    const user = userById.get(row.userId);
    return {
      id: row.id,
      status: row.status as OwnerLinkRequest["status"],
      expired: row.status === "PENDING" && row.expiresAt.getTime() <= now,
      web: { userId: row.userId, name: user?.name ?? null, email: user?.email ?? null, image: user?.image ?? null },
      palmstreet: { viewerKey: row.viewerKey, username: row.username, avatarUrl: row.avatarUrl },
      rivals: row.status === "PENDING" ? Math.max(0, (pendingByAccount.get(row.viewerKey)?.size ?? 1) - 1) : 0,
      customerId: customerByPs.get(row.viewerKey) ?? null,
      createdAt: row.createdAt.toISOString(),
      linkedAt: row.linkedAt?.toISOString() ?? null,
    };
  });
}

/** El dueño lo acepta sin esperar el «!cuenta» (él ya revisó que es esa persona). Vencido también se puede. */
export async function approveLinkRequest(idRaw: unknown) {
  const id = Math.floor(Number(idRaw));
  const request = Number.isInteger(id) && id > 0 ? await prisma.accountLinkRequest.findUnique({ where: { id } }) : null;
  if (!request || request.status !== "PENDING") throw new LinkError("Ese pedido ya no está pendiente.");
  const ok = await completeLink(request, { viewerKey: request.viewerKey, username: request.username, avatarUrl: request.avatarUrl });
  if (!ok) throw new LinkError("Ese pedido ya no está pendiente.");
  return { username: request.username };
}

export async function rejectLinkRequest(idRaw: unknown) {
  const id = Math.floor(Number(idRaw));
  const done = await prisma.accountLinkRequest.updateMany({
    where: { id: Number.isInteger(id) && id > 0 ? id : -1, status: "PENDING" },
    data: { status: "CANCELLED" },
  });
  if (!done.count) throw new LinkError("Ese pedido ya no está pendiente.");
}

/** Su último código se lo ganó otra cuenta web (la de Palmstreet ya es de alguien más): para avisarle en /perfil. */
export async function takenLinkOf(userId: number) {
  const last = await prisma.accountLinkRequest.findFirst({
    where: { userId },
    orderBy: { id: "desc" },
    select: { status: true, username: true },
  });
  return last?.status === "TAKEN" ? { username: last.username } : null;
}

/** Une el cliente de la cuenta web con el de Palmstreet (se queda el de Palmstreet) y da el bono una vez. */
async function linkAccounts(userId: number, ps: { viewerKey: string; username: string; avatarUrl: string | null }) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, image: true } });
  if (!user) throw new LinkError("Cuenta web no encontrada");
  const webKey = `u:${user.id}`;
  const psKey = `ps:${ps.viewerKey}`;
  const ids = await ensureCustomers([
    { key: webKey, label: user.name || ps.username, avatarUrl: user.image },
    { key: psKey, label: ps.username, avatarUrl: ps.avatarUrl },
  ]);
  const webCustomer = ids.get(webKey);
  const psCustomer = ids.get(psKey);
  if (!webCustomer || !psCustomer) throw new LinkError("No pudimos vincular");
  if (await takenByOther(ps.viewerKey, user.id)) throw new LinkError("Esa cuenta de Palmstreet ya está vinculada a otra cuenta.");

  let customerId = psCustomer;
  if (webCustomer !== psCustomer) {
    const otherPs = await prisma.customerIdentity.findFirst({
      where: { customerId: webCustomer, key: { startsWith: "ps:" }, NOT: { key: psKey } },
      select: { key: true },
    });
    if (otherPs) throw new LinkError("Tu cuenta ya está vinculada con otro usuario de Palmstreet.");
    customerId = await mergeCustomers(webCustomer, psCustomer);
  }
  // Compras viejas guardadas solo con su nombre («ps:name:x») = la misma cuenta de Palmstreet.
  if (!ps.viewerKey.startsWith("name:")) {
    await unifyPalmstreetNames([{ userId: ps.viewerKey, username: ps.username }]).catch(() => 0);
  }
  await award(customerId, {
    amount: LINK_BONUS,
    kind: "link",
    sourceKey: `link:${ps.viewerKey}`,
    label: `Vinculaste @${ps.username}`,
  });
  return customerId;
}
