import { createHash, randomBytes, randomInt } from "crypto";
import type { GameDoor } from "@prisma/client";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { ChestError } from "@/lib/chests/errors";
import { openGuests } from "@/lib/chests/guests";
import { gamesOnline } from "@/lib/chests/onair";
import { kickOut, pingLobby, readPresence } from "@/lib/chests/room";
import { DOOR_CODE_RE } from "@/lib/chests/rules";
import { readSeats, rekeySeat, whoIs } from "@/lib/chests/tables";
import { ensureCustomers, liveCustomerId } from "@/lib/customers";
import { viewerKeyOf } from "@/lib/live-assistant/chat";
import { PALMSTREET_SELLER_ID } from "@/lib/live-stream/vips";
import { existingWebCustomerId, linkedPalmstreetOf } from "@/lib/profile/link";

/**
 * Quién es cada teléfono en los juegos (dueño 2026-12-27: «ya no ocuparíamos códigos, solo que escriba su nombre»): escribe su usuario de
 * Palmstreet, ve su foto, «Sí, soy yo» y ese teléfono lo recuerda para siempre (`keyHash`). Con su cuenta de Ohara vinculada, ni eso.
 *
 *   · No hay nada que robar: los Berries y premios siempre son de la cuenta que compró.
 *   · Si esa persona ya está adentro, o ya lo comprobó en el chat desde otro teléfono hoy, el nombre solo no alcanza: la página enseña
 *     un número y ella escribe «!jugar 4821» en Palmstreet. Palmstreet dice quién lo escribió: ese teléfono entra y los demás se salen.
 */

const NUMBER_MS = 10 * 60_000;
/** Cuánto manda haberlo comprobado en el chat sobre quien solo escribe el nombre. */
const CHECKED_MS = 24 * 3600_000;
const hash = (key: string) => createHash("sha256").update(key).digest("hex");

export type Who = { id: number; /** Con su cuenta de Ohara. */ own: boolean; /** Qué teléfono es (vacío = con su cuenta). */ door: string; name: string; avatarUrl: string | null };

async function doorOf(rawKey: unknown) {
  return typeof rawKey === "string" && /^[\w-]{20,60}$/.test(rawKey) ? prisma.gameDoor.findUnique({ where: { keyHash: hash(rawKey) } }) : null;
}
async function describe(id: number, own: boolean, door: string): Promise<Who | null> {
  const person = await prisma.customer.findUnique({ where: { id }, select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true } } } });
  return person && { id, own, door, name: whoIs(person).name, avatarUrl: person.avatarUrl };
}

/** A quién se invitó a una sala privada (lib/chests/invita.ts). */
const invitedIds = async () => Array.from(new Set((await openGuests()).flatMap((t) => readSeats(t.seats).map((s) => s.customerId!))));

/** Quién está del otro lado: su cuenta con Palmstreet vinculado (o invitada así, sin vincular) o, si no, el nombre que puso en este teléfono. */
export async function whoPlays(userId: number | null, rawKey: unknown): Promise<Who | null> {
  const mine = userId === null ? null : await existingWebCustomerId(userId);
  if (mine && (await linkedPalmstreetOf(mine)).length) return describe(mine, true, "");
  if (mine && (await invitedIds()).includes(mine)) return describe(mine, true, "");
  const door = await doorOf(rawKey);
  const id = door?.customerId ? await liveCustomerId(door.customerId) : null;
  return id ? describe(id, false, String(door!.id)) : null;
}

/** Un invitado entra con cualquiera de sus nombres, también sin Palmstreet (TikTok, o el nombre con el que lo ve el admin). */
async function guestOfName(name: string) {
  const plain = (raw: string) => raw.trim().replace(/^@+/, "").toLowerCase();
  const seats = (await openGuests()).flatMap((t) => readSeats(t.seats));
  if (!seats.length) return null;
  const seated = seats.find((s) => plain(s.name) === name)?.customerId;
  if (seated) return seated;
  const known = await prisma.customerIdentity.findMany({ where: { customerId: { in: seats.map((s) => s.customerId!) }, key: { not: { startsWith: "g:" } } }, select: { label: true, customerId: true } });
  return known.find((i) => plain(i.label) === name)?.customerId ?? null;
}

/** El usuario EXACTO (sin importar mayúsculas ni la @), también uno que ya cambió; null = no lo conocemos. */
async function customerOfName(raw: unknown) {
  const typed = String(raw ?? "").trim().replace(/^@+/, "");
  const name = typed.toLowerCase();
  if (name.length < 2 || name.length > 60) return null;
  const same = { equals: name, mode: "insensitive" as const };
  const invited = await guestOfName(name);
  if (invited) return invited;
  const known = await prisma.customerIdentity.findMany({ where: { key: { startsWith: "ps:" }, OR: [{ label: same }, { label: { equals: `@${name}`, mode: "insensitive" } }] }, select: { key: true, customerId: true } });
  // Primero su cuenta con id; la que solo tiene nombre es de una compra vieja.
  const found = known.sort((a, b) => Number(a.key.startsWith("ps:name:")) - Number(b.key.startsWith("ps:name:")))[0]?.customerId;
  if (found) return found;
  const viewer = await prisma.liveViewer.findFirst({ where: { platform: "palmstreet", OR: [{ username: same }, { aliases: { hasSome: [typed, name] } }] }, orderBy: { lastSeenAt: "desc" }, select: { viewerKey: true, username: true, avatarUrl: true } });
  if (!viewer) return null;
  return (await ensureCustomers([{ key: `ps:${viewer.viewerKey}`, label: viewer.username, avatarUrl: viewer.avatarUrl }])).get(`ps:${viewer.viewerKey}`) ?? null;
}

/** «¿Eres tú?»: su nombre y su foto, que en Palmstreet son públicos. */
export async function findPlayer(name: unknown) {
  const id = await customerOfName(name);
  const who = id && (await describe(id, false, ""));
  return who ? { name: who.name, avatarUrl: who.avatarUrl } : null;
}

export type Entry = { key: string } & ({ in: true } | { in: false; number: string });

/** «Sí, soy yo». `in: false` = tiene que comprobarlo en el chat con ese número. */
export async function enter(name: unknown, rawKey: unknown): Promise<Entry> {
  const id = await customerOfName(name);
  if (!id) throw new ChestError("not_found");
  const door = await doorOf(rawKey);
  if (door?.customerId === id && !door.number) return { key: String(rawKey), in: true };
  const [checked, presence] = await Promise.all([prisma.gameDoor.count({ where: { customerId: id, byChat: true, usedAt: { gte: new Date(Date.now() - CHECKED_MS) }, ...(door ? { id: { not: door.id } } : {}) } }), readPresence(true)]);
  if ((checked || presence?.here.has(id) || presence?.away.has(id)) && (await canCheck(id))) return askNumber(rawKey, door);
  const key = door ? String(rawKey) : newKey();
  const data = { customerId: id, number: null, tried: null, byChat: false, usedAt: new Date(), expiresAt: new Date() };
  if (door) await prisma.gameDoor.update({ where: { id: door.id }, data });
  else await prisma.gameDoor.create({ data: { ...data, keyHash: hash(key) } });
  return { key, in: true };
}
/** ¿Puede comprobarlo en el chat? Sin live no hay dónde escribirlo, y sin Palmstreet tampoco: entra con su nombre (su lugar sigue siendo de un teléfono a la vez). */
const canCheck = async (id: number) => (await prisma.customerIdentity.count({ where: { customerId: id, key: { startsWith: "ps:" } } })) > 0 && (await gamesOnline());
const newKey = () => randomBytes(18).toString("base64url");

/** Un número para escribirlo en el chat: el de este teléfono si sigue sirviendo, o uno nuevo. */
async function askNumber(rawKey: unknown, door: GameDoor | null): Promise<Entry> {
  const now = new Date();
  if (door?.number && door.expiresAt.getTime() > now.getTime() + 60_000) return { key: String(rawKey), in: false, number: door.number };
  await prisma.gameDoor.updateMany({ where: { number: { not: null }, expiresAt: { lt: now } }, data: { number: null } });
  await prisma.gameDoor.deleteMany({ where: { customerId: null, expiresAt: { lt: new Date(now.getTime() - CHECKED_MS) } } });
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const key = door ? String(rawKey) : newKey();
    const data = { customerId: null, byChat: false, number: String(randomInt(1000, 10_000)), createdAt: now, expiresAt: new Date(now.getTime() + NUMBER_MS), tried: null };
    try {
      if (door) await prisma.gameDoor.update({ where: { id: door.id }, data });
      else await prisma.gameDoor.create({ data: { ...data, keyHash: hash(key) } });
      return { key, in: false, number: data.number };
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error; // ese número lo tiene otro
    }
  }
  throw new Error("No quedan números libres");
}

/** «No soy yo»: este teléfono olvida quién es. */
export async function leave(rawKey: unknown) {
  const door = await doorOf(rawKey);
  if (door) await prisma.gameDoor.delete({ where: { id: door.id } }).catch(() => null);
}

export const parseDoorNumber = (text: string | null | undefined) => String(text ?? "").match(DOOR_CODE_RE)?.[1] ?? null;

/** Chat: alguien escribió «!jugar 4821». true = ese teléfono ya es suyo y los otros que entraron como él se salen. */
export async function claimDoorFromChat(author: { userId: string | null; username: string }, number: string, at: Date) {
  if (author.userId && author.userId === PALMSTREET_SELLER_ID) return false;
  const door = await prisma.gameDoor.findUnique({ where: { number } });
  // Un mensaje viejo que llegó tarde no es para el número de ahorita.
  if (!door || door.expiresAt < new Date() || at.getTime() < door.createdAt.getTime() - 60_000) return false;
  const key = `ps:${viewerKeyOf(author)}`;
  const customerId = (await ensureCustomers([{ key, label: author.username.replace(/^@+/, "") }])).get(key);
  if (!customerId) return false;
  const claimed = await prisma.gameDoor.updateMany({ where: { id: door.id, number }, data: { number: null, customerId, byChat: true, usedAt: new Date() } });
  if (!claimed.count) return false;
  const others = await prisma.gameDoor.deleteMany({ where: { customerId, id: { not: door.id } } });
  await kickOut(customerId, String(door.id));
  if (others.count) await prisma.pushSubscription.updateMany({ where: { customerId }, data: { customerId: null } });
  await rekeySeat(customerId).catch((error) => console.error("[juegos] cambiar llave del lugar", error));
  await pingLobby();
  return true;
}
