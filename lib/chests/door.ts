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
import { oneOff } from "@/lib/customers/matching";
import { foldName, nameRank } from "@/lib/customers/names";
import { searchPeople } from "@/lib/customers/search";
import { viewerKeyOf } from "@/lib/live-assistant/chat";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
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

export type Who = { id: number; /** Con su cuenta de Ohara. */ own: boolean; /** Qué teléfono es (vacío = con su cuenta). */ door: string; /** Solo es un nombre que escribió al entrar con un link: no es cliente de nada. */ guest: boolean; name: string; avatarUrl: string | null };

async function doorOf(rawKey: unknown) {
  return typeof rawKey === "string" && /^[\w-]{20,60}$/.test(rawKey) ? prisma.gameDoor.findUnique({ where: { keyHash: hash(rawKey) } }) : null;
}
async function describe(id: number, own: boolean, door: string): Promise<Who | null> {
  const person = await prisma.customer.findUnique({ where: { id }, select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true } } } });
  return person && { id, own, door, guest: !person.identities.length, name: whoIs(person).name, avatarUrl: person.avatarUrl };
}

/** Entran con su cuenta aunque no tenga Palmstreet: a quién se invitó a una sala privada (lib/chests/invita.ts) y el dueño, si él también juega. */
async function invitedIds() {
  const [guests, quick] = await Promise.all([openGuests(), prisma.gameTable.findMany({ where: { test: false, mode: { in: ["fila", "elige", "rapidos"] }, status: { in: ["WAITING", "PLAYING"] } }, select: { seats: true } })]);
  return new Set([...guests.flatMap((t) => readSeats(t.seats)), ...quick.flatMap((t) => readSeats(t.seats).filter((s) => s.host))].map((s) => s.customerId));
}

/** Quién está del otro lado: su cuenta con Palmstreet vinculado (o invitada así, sin vincular) o, si no, el nombre que puso en este teléfono. */
export async function whoPlays(userId: number | null, rawKey: unknown): Promise<Who | null> {
  const mine = userId === null ? null : await existingWebCustomerId(userId);
  if (mine && (await linkedPalmstreetOf(mine)).length) return describe(mine, true, "");
  if (mine && (await invitedIds()).has(mine)) return describe(mine, true, "");
  const door = await doorOf(rawKey);
  const id = door?.customerId ? await liveCustomerId(door.customerId) : null;
  return id ? describe(id, false, String(door!.id)) : null;
}

/** Un invitado entra con cualquiera de sus nombres, también sin Palmstreet (TikTok, o el nombre con el que lo ve el admin). */
async function guestOfName(name: string) {
  const typed = foldName(name);
  const seats = (await openGuests()).flatMap((t) => readSeats(t.seats)).filter((s) => s.customerId);
  if (!seats.length) return null;
  const seated = seats.find((s) => foldName(s.name) === typed)?.customerId;
  if (seated) return seated;
  const known = await prisma.customerIdentity.findMany({ where: { customerId: { in: seats.map((s) => s.customerId!) }, key: { not: { startsWith: "g:" } } }, select: { label: true, customerId: true } });
  return known.find((i) => foldName(i.label) === typed)?.customerId ?? null;
}

/** Este teléfono es de esa persona, sin comprobar nada: lo usa el link de una sala privada (lib/chests/link.ts). */
export async function rememberDoor(rawKey: unknown, customerId: number) {
  const door = await doorOf(rawKey);
  const key = door ? String(rawKey) : newKey();
  const data = { customerId, number: null, tried: null, byChat: false, usedAt: new Date(), expiresAt: new Date() };
  if (door) await prisma.gameDoor.update({ where: { id: door.id }, data });
  else await prisma.gameDoor.create({ data: { ...data, keyHash: hash(key) } });
  return key;
}

type Found = { name: string; /** Escribió uno que tuvo antes. */ was: string | null; avatarUrl: string | null };
type Named = { id: number; now: string[]; before: string[]; seenAt: number; hidden: boolean };

/** Lo que devuelve `read`, guardado `ms`. */
function kept<T>(ms: number, read: () => Promise<T>) {
  let last: { at: number; value: Promise<T> } | null = null;
  return () => {
    if (last && Date.now() - last.at < ms) return last.value;
    const mine = { at: Date.now(), value: read() };
    last = mine;
    mine.value.catch(() => last === mine && (last = null));
    return mine.value;
  };
}
/** Con qué otros nombres ha entrado o comprado cada cuenta: `aliases` solo sabe de quien escribe. Recorre todo el historial, por eso se guarda más. */
const heardNames = kept(10 * 60_000, async () => {
  const rows = await prisma.$queryRaw<{ key: string; name: string }[]>`
    SELECT DISTINCT i.key, e.username AS name FROM "LiveStreamEvent" e JOIN "CustomerIdentity" i ON i.key = 'ps:' || e."userId"
    WHERE e.platform = 'palmstreet' AND e.kind IN ('join', 'purchase') AND e.username <> '' AND lower(e.username) <> lower(i.label) AND e."liveId" IS DISTINCT FROM ${LIVE_SANDBOX_LIVE_ID}`;
  const names = new Map<string, string[]>();
  for (const { key, name } of rows) names.set(key, [...(names.get(key) ?? []), name]);
  return names;
});
/** Todos los de Palmstreet con ficha: quien compra o escribe por primera vez ya la tiene (`registerPalmstreetPeople`). */
const allNames = kept(5000, async (): Promise<Named[]> => {
  const [accounts, viewers, heard] = await Promise.all([
    prisma.customerIdentity.findMany({ where: { key: { startsWith: "ps:" } }, select: { key: true, label: true, customerId: true } }),
    prisma.liveViewer.findMany({ where: { platform: "palmstreet" }, select: { viewerKey: true, username: true, aliases: true, lastSeenAt: true, optOut: true } }),
    heardNames(),
  ]);
  const viewerOf = new Map(viewers.map((v) => [`ps:${v.viewerKey}`, v]));
  const people = new Map<number, Named>();
  for (const { key, label, customerId } of accounts) {
    if (key === `ps:${PALMSTREET_SELLER_ID}`) continue;
    const viewer = viewerOf.get(key);
    const person = people.get(customerId) ?? { id: customerId, now: [], before: [], seenAt: 0, hidden: false };
    person.now.push(label);
    person.before.push(...(viewer ? [viewer.username, ...viewer.aliases] : []), ...(heard.get(key) ?? []));
    person.seenAt = Math.max(person.seenAt, viewer?.lastSeenAt.getTime() ?? 0);
    person.hidden ||= viewer?.optOut ?? false;
    people.set(customerId, person);
  }
  return Array.from(people.values());
});

const SUGGEST_FROM = 3;
const SUGGEST_MAX = 5;
const bare = (name: string) => name.trim().replace(/^@+/, "");
/**
 * Mientras escribe: a quién se parece (con o sin @, «_», puntos o mayúsculas, con una letra mal, o por un nombre que tuvo antes).
 * Solo nombre y foto, que en Palmstreet son públicos.
 */
export async function suggestPlayers(raw: unknown): Promise<Found[]> {
  const typed = foldName(String(raw ?? "").slice(0, 60));
  if (typed.length < SUGGEST_FROM) return [];
  const rank = (name: string) => nameRank(name, typed) ?? (typed.length > SUGGEST_FROM && oneOff(foldName(name), typed) ? 3 : 9);
  const best = (await allNames())
    .map((p) => {
      const now = Math.min(...p.now.map(rank));
      const old = p.before.map((name) => ({ name, rank: rank(name) + 0.5 })).sort((a, b) => a.rank - b.rank)[0];
      return old && old.rank < now ? { ...p, rank: old.rank, was: bare(old.name) } : { ...p, rank: now, was: null };
    })
    // Quien escribió !olvidame solo sale si ya puso su nombre completo.
    .filter((p) => p.rank < 9 && (!p.hidden || p.rank < 1))
    .sort((a, b) => a.rank - b.rank || b.seenAt - a.seenAt)
    .slice(0, SUGGEST_MAX);
  const people = await prisma.customer.findMany({ where: { id: { in: best.map((p) => p.id) } }, select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true } } } });
  return best.flatMap(({ id, was }) => {
    const person = people.find((p) => p.id === id);
    return person ? [{ name: whoIs(person).name, was, avatarUrl: person.avatarUrl }] : [];
  });
}

type Account = { id: number | null; key: string; name: string; avatarUrl: string | null };
/** Su usuario, con o sin @, mayúsculas, «_» ni puntos, y también uno que ya cambió. Sin ficha (solo ha entrado al live) = `id` null. */
async function accountOfName(raw: unknown): Promise<Account | null> {
  const typed = String(raw ?? "").trim().replace(/^@+/, "");
  const name = typed.toLowerCase();
  if (name.length < 2 || name.length > 60) return null;
  const same = { equals: name, mode: "insensitive" as const };
  const account = (id: number): Account => ({ id, key: "", name: typed, avatarUrl: null });
  const invited = await guestOfName(name);
  if (invited) return account(invited);
  const known = await prisma.customerIdentity.findMany({ where: { key: { startsWith: "ps:" }, OR: [{ label: same }, { label: { equals: `@${name}`, mode: "insensitive" } }] }, select: { key: true, customerId: true } });
  // Primero su cuenta con id; la que solo tiene nombre es de una compra vieja.
  const found = known.sort((a, b) => Number(a.key.startsWith("ps:name:")) - Number(b.key.startsWith("ps:name:")))[0]?.customerId;
  if (found) return account(found);
  // Escrito distinto, un nombre de antes o alguien nuevo que apenas entró. Entre varios: quien se llama así HOY, luego igual letra por letra, luego con ficha.
  const flat = foldName(typed);
  const people = (await searchPeople(typed)).filter((p) => p.key.startsWith("ps:"));
  const today = people.filter((p) => foldName(p.name) === flat);
  const alike = today.length ? today : people.filter((p) => p.was && foldName(p.was) === flat);
  const best = alike.find((p) => bare(today.length ? p.name : p.was!).toLowerCase() === name) ?? alike.find((p) => p.customerId) ?? alike[0];
  if (best) return { ...best, id: best.customerId };
  const before = (await allNames()).find((p) => p.before.some((old) => foldName(old) === flat));
  return before ? account(before.id) : null;
}

/** «¿Eres tú?»: su nombre y su foto, que en Palmstreet son públicos. */
export async function findPlayer(raw: unknown): Promise<Found | null> {
  const account = await accountOfName(raw);
  const who = account && (account.id ? await describe(account.id, false, "") : account);
  if (!who) return null;
  const typed = bare(String(raw));
  return { name: who.name, was: foldName(who.name) === foldName(typed) ? null : typed, avatarUrl: who.avatarUrl };
}
async function customerOfName(raw: unknown) {
  const account = await accountOfName(raw);
  if (!account || account.id) return account?.id ?? null;
  return (await ensureCustomers([{ key: account.key, label: account.name, avatarUrl: account.avatarUrl }])).get(account.key) ?? null;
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
  return { key: await rememberDoor(rawKey, id), in: true };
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
