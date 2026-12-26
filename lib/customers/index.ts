import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";

/**
 * Clientes: una persona = un Customer con varias identidades (CustomerIdentity):
 *
 *   ps:<viewerKey>  cuenta de Palmstreet (userId, o name:usuario si no hubo id)
 *   u:<User.id>     cuenta web (carpeta con sesión)
 *   g:<sha256>      invitado de la carpeta (llave de su navegador)
 *   tt:<userId>     cuenta de TikTok LIVE (comentó o regaló; lib/tiktok/people.ts)
 *
 * Se crean solos la primera vez que se ve la identidad (ensureCustomers). Unir
 * clientes mueve identidades; separar saca una identidad a un cliente nuevo.
 * Quien lee de aquí (Ventas, VIP, Envíos, la ficha) ve a la persona completa.
 */

export const IDENTITY_KEY_RE = /^(ps|u|g|tt):.{1,200}$/;
export type IdentityKind = "ps" | "u" | "g" | "tt";
export type IdentityInput = { key: string; label: string; avatarUrl?: string | null };

export class CustomerError extends Error {}

export const kindOf = (key: string) => key.slice(0, key.indexOf(":")) as IdentityKind;
/** "ps:abc" → viewerKey de Palmstreet "abc" (null si no es de Palmstreet). */
export const viewerKeyOfIdentity = (key: string) => (key.startsWith("ps:") ? key.slice(3) : null);

/**
 * Cliente de cada identidad (lo crea si no existe). Devuelve llave → customerId.
 * Llena la foto del cliente si no tenía.
 */
export async function ensureCustomers(inputs: IdentityInput[]): Promise<Map<string, number>> {
  const byKey = new Map<string, IdentityInput>();
  for (const input of inputs) {
    if (!IDENTITY_KEY_RE.test(input.key)) continue;
    const prev = byKey.get(input.key);
    byKey.set(input.key, { ...input, avatarUrl: input.avatarUrl ?? prev?.avatarUrl ?? null });
  }
  const keys = Array.from(byKey.keys());
  const result = new Map<string, number>();
  if (!keys.length) return result;

  const existing = await prisma.customerIdentity.findMany({
    where: { key: { in: keys } },
    select: { key: true, customerId: true, customer: { select: { avatarUrl: true } } },
  });
  const needAvatar: { id: number; url: string }[] = [];
  for (const row of existing) {
    result.set(row.key, row.customerId);
    const url = byKey.get(row.key)?.avatarUrl;
    if (url && !row.customer.avatarUrl) needAvatar.push({ id: row.customerId, url });
  }

  for (const key of keys) {
    if (result.has(key)) continue;
    const input = byKey.get(key)!;
    const label = input.label.trim().replace(/^@+/, "").slice(0, 120) || "Cliente";
    try {
      const created = await prisma.customer.create({
        data: { name: label, avatarUrl: input.avatarUrl ?? null, identities: { create: { key, label } } },
        select: { id: true },
      });
      result.set(key, created.id);
    } catch (error) {
      // Otra petición la creó al mismo tiempo: usar esa.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const row = await prisma.customerIdentity.findUnique({ where: { key }, select: { customerId: true } });
        if (row) result.set(key, row.customerId);
      } else {
        throw error;
      }
    }
  }

  if (needAvatar.length) {
    await Promise.all(
      needAvatar
        .slice(0, 50)
        .map(({ id, url }) => prisma.customer.updateMany({ where: { id, avatarUrl: null }, data: { avatarUrl: url } }))
    );
  }
  return result;
}

/** Sigue las uniones: el cliente vigente de un id viejo. */
export async function liveCustomerId(id: number): Promise<number | null> {
  let current = id;
  for (let hop = 0; hop < 10; hop += 1) {
    const row = await prisma.customer.findUnique({ where: { id: current }, select: { id: true, mergedIntoId: true } });
    if (!row) return null;
    if (!row.mergedIntoId) return row.id;
    current = row.mergedIntoId;
  }
  return current;
}

/**
 * Referencia de una URL o del panel → cliente: un id numérico, o una identidad
 * ("ps:…", "u:…", "g:…", "tt:…"; se crea si no existía, con `label` como nombre).
 */
export async function resolveCustomerRef(ref: string, label?: string | null): Promise<number | null> {
  const value = decodeURIComponent(ref).trim();
  if (/^\d+$/.test(value)) return liveCustomerId(Number(value));
  if (!IDENTITY_KEY_RE.test(value)) return null;
  const map = await ensureCustomers([{ key: value, label: label || value.replace(/^(ps:|u:|g:|tt:)(name:)?/, "") }]);
  return map.get(value) ?? null;
}

/** Para cada llave, todas las identidades de su cliente (ella incluida). Sin cliente = solo ella. */
export async function siblingKeys(keys: string[]): Promise<Map<string, string[]>> {
  const result = new Map<string, string[]>(keys.map((key) => [key, [key]]));
  if (!keys.length) return result;
  const own = await prisma.customerIdentity.findMany({ where: { key: { in: keys } }, select: { key: true, customerId: true } });
  if (!own.length) return result;
  const all = await prisma.customerIdentity.findMany({
    where: { customerId: { in: Array.from(new Set(own.map((row) => row.customerId))) } },
    select: { key: true, customerId: true },
  });
  const byCustomer = new Map<number, string[]>();
  for (const row of all) {
    const list = byCustomer.get(row.customerId);
    if (list) list.push(row.key);
    else byCustomer.set(row.customerId, [row.key]);
  }
  for (const row of own) result.set(row.key, byCustomer.get(row.customerId) ?? [row.key]);
  return result;
}

/** «Es la misma persona»: las identidades de `fromId` pasan a `intoId`. */
export async function mergeCustomers(fromRaw: number, intoRaw: number) {
  const [fromId, intoId] = await Promise.all([liveCustomerId(fromRaw), liveCustomerId(intoRaw)]);
  if (!fromId || !intoId) throw new CustomerError("Cliente no encontrado");
  if (fromId === intoId) throw new CustomerError("Ya son el mismo cliente");
  const [from, into] = await Promise.all([
    prisma.customer.findUnique({ where: { id: fromId } }),
    prisma.customer.findUnique({ where: { id: intoId } }),
  ]);
  if (!from || !into) throw new CustomerError("Cliente no encontrado");
  const notes = [into.ownerNotes, from.ownerNotes].filter((note) => note && note.trim()).join("\n");
  // Cumpleaños: el que puso el dueño gana; si no, el más reciente que dijo en el chat.
  const rank = (c: typeof into) =>
    c.birthMonth == null ? -1 : c.birthdaySource === "owner" ? Number.MAX_SAFE_INTEGER : c.birthdayAt?.getTime() ?? 0;
  const bday = rank(from) > rank(into) ? from : into;
  await prisma.$transaction([
    prisma.customerIdentity.updateMany({ where: { customerId: fromId }, data: { customerId: intoId } }),
    // Sus Berries (lib/berries) se van con la persona.
    prisma.berryEntry.updateMany({ where: { customerId: fromId }, data: { customerId: intoId } }),
    prisma.berryRedemption.updateMany({ where: { customerId: fromId }, data: { customerId: intoId } }),
    // Y sus partidas y las cartas que ganó en los juegos (lib/chests).
    prisma.chestPlay.updateMany({ where: { customerId: fromId }, data: { customerId: intoId } }),
    prisma.gamePrize.updateMany({ where: { customerId: fromId }, data: { customerId: intoId } }),
    prisma.gameDoor.updateMany({ where: { customerId: fromId }, data: { customerId: intoId } }),
    prisma.pushSubscription.updateMany({ where: { customerId: fromId }, data: { customerId: intoId } }),
    prisma.customer.update({
      where: { id: intoId },
      data: {
        ownerNotes: notes || null,
        avatarUrl: into.avatarUrl ?? from.avatarUrl,
        birthMonth: bday.birthMonth,
        birthDay: bday.birthDay,
        birthdaySource: bday.birthdaySource,
        birthdayText: bday.birthdayText,
        birthdayAt: bday.birthdayAt,
      },
    }),
    prisma.customer.update({ where: { id: fromId }, data: { mergedIntoId: intoId } }),
  ]);
  return intoId;
}

/** Separa una identidad a un cliente propio (deshacer una unión). */
export async function splitIdentity(key: string) {
  if (!IDENTITY_KEY_RE.test(key)) throw new CustomerError("Cuenta inválida");
  const identity = await prisma.customerIdentity.findUnique({ where: { key } });
  if (!identity) throw new CustomerError("Cuenta no encontrada");
  const count = await prisma.customerIdentity.count({ where: { customerId: identity.customerId } });
  if (count < 2) throw new CustomerError("Es su única cuenta");
  const created = await prisma.customer.create({ data: { name: identity.label }, select: { id: true } });
  await prisma.customerIdentity.update({ where: { key }, data: { customerId: created.id } });
  return created.id;
}

/**
 * Quien cambió su usuario en Palmstreet sale con el nuevo en Clientes y en los juegos (dueño 2026-12-26: LuisMartinez
 * seguía como «card_lucky_grove_01»). La cuenta es la misma (`ps:<userId>`), así que no se mueve nada más. El nombre del
 * cliente solo cambia si era el usuario de antes: el que puso el dueño se queda.
 */
export async function syncPalmstreetNames(): Promise<number> {
  return prisma.$executeRaw`
    WITH changed AS (
      SELECT i.id, i."customerId", i.label AS old, left(ltrim(btrim(v.username), '@'), 120) AS now
      FROM "CustomerIdentity" i
      JOIN "LiveViewer" v ON v.platform = 'palmstreet' AND i.key = 'ps:' || v."userId"
      WHERE ltrim(btrim(v.username), '@') <> '' AND i.label <> left(ltrim(btrim(v.username), '@'), 120)
    ), customers AS (
      UPDATE "Customer" c SET name = changed.now, "updatedAt" = now()
      FROM changed WHERE c.id = changed."customerId" AND c.name = changed.old
    ), plays AS (
      UPDATE "ChestPlay" p SET name = changed.now
      FROM changed WHERE p."customerId" = changed."customerId" AND p.name = changed.old
    )
    UPDATE "CustomerIdentity" i SET label = changed.now FROM changed WHERE i.id = changed.id
  `;
}

export async function setCustomerNotes(id: number, notes: unknown) {
  const live = await liveCustomerId(id);
  if (!live) throw new CustomerError("Cliente no encontrado");
  const text = typeof notes === "string" ? notes.trim().slice(0, 4000) : "";
  await prisma.customer.update({ where: { id: live }, data: { ownerNotes: text || null } });
}

export async function renameCustomer(id: number, name: unknown) {
  const live = await liveCustomerId(id);
  if (!live) throw new CustomerError("Cliente no encontrado");
  const text = typeof name === "string" ? name.trim().slice(0, 120) : "";
  if (!text) throw new CustomerError("Escribe un nombre");
  await prisma.customer.update({ where: { id: live }, data: { name: text } });
}

/**
 * Unión segura y automática: en Palmstreet el usuario es único, así que
 * "ps:name:<usuario>" (compras viejas sin id) y "ps:<userId>" con ese usuario son
 * la misma persona. Devuelve cuántos clientes se unieron.
 */
export async function unifyPalmstreetNames(rows: { userId: string | null; username: string | null }[]) {
  const pairs = new Map<string, string>();
  for (const row of rows) {
    const name = (row.username ?? "").trim().replace(/^@+/, "").toLowerCase();
    if (row.userId && name) pairs.set(`ps:name:${name}`, `ps:${row.userId}`);
  }
  if (!pairs.size) return 0;
  const keys = Array.from(new Set([...Array.from(pairs.keys()), ...Array.from(pairs.values())]));
  const identities = await prisma.customerIdentity.findMany({ where: { key: { in: keys } }, select: { key: true, customerId: true } });
  const owner = new Map(identities.map((row) => [row.key, row.customerId]));
  let merged = 0;
  for (const [nameKey, idKey] of Array.from(pairs.entries())) {
    const from = owner.get(nameKey);
    const into = owner.get(idKey);
    if (!from || !into || from === into) continue;
    const intoId = await mergeCustomers(from, into);
    for (const [key, id] of Array.from(owner.entries())) if (id === from) owner.set(key, intoId);
    merged += 1;
  }
  return merged;
}
