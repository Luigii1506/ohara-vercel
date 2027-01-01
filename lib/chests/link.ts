import type { GameTable } from "@prisma/client";
import prisma from "@/lib/prisma";
import { rememberDoor, type Who } from "@/lib/chests/door";
import { ChestError } from "@/lib/chests/errors";
import { hostKey } from "@/lib/chests/guests";
import { FULL, setGuestRoom } from "@/lib/chests/invita";
import { readPresence, roomToken } from "@/lib/chests/room";
import { GUEST_MODE, GUEST_MS, gameOf, isRoomLink, isTableGame, tableHref } from "@/lib/chests/rules";
import { readSeats } from "@/lib/chests/tables";
import { foldName } from "@/lib/customers/names";

/**
 * El link de una sala privada (dueño 2026-12-31: «que sea un solo link… y ahí mismo escriba su nombre», para jugar con quien no está en Palmstreet).
 * Uno para todos: cada quien lo abre, escribe su nombre y queda sentado. Sirve también para «Otra vez» y «Otro juego»; si ya empezaron, entra en la que
 * sigue. Deja de servir al cerrar la sala.
 *
 *   · Quien entra así es un `Customer` SIN cuentas (como los links de una persona): no sale en Clientes, buscadores ni tablas públicas.
 *   · Si este teléfono ya es alguien (su cuenta o su usuario), entra como esa persona.
 *   · Con el nombre de alguien que ya tiene lugar y no está adentro, es esa persona (abrió el link en otro navegador). Si sí está, queda «Ana 2» (`setGuestRoom`).
 */
const NAME_MAX = 20;
const cleanName = (raw: unknown) =>
  Array.from(String(raw ?? "").normalize("NFC").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff<>]/g, " ").replace(/\s+/g, " ").trim().replace(/^@+\s*/, "")).slice(0, NAME_MAX).join("").trim();

/** La mesa de ese link: la que está abierta o, si no, la última. */
async function tableOf(link: unknown): Promise<GameTable | null> {
  if (!isRoomLink(link)) return null;
  const tables = await prisma.gameTable.findMany({ where: { mode: GUEST_MODE, mesaId: { not: null }, own: { path: ["link"], equals: link }, createdAt: { gte: new Date(Date.now() - 2 * GUEST_MS) } }, orderBy: { id: "desc" }, take: 20 });
  const found = tables.find((t) => t.status === "WAITING" || t.status === "PLAYING") ?? tables[0];
  return found && Date.now() - (found.endedAt ?? found.startedAt ?? found.createdAt).getTime() < GUEST_MS ? found : null;
}
const isFull = (table: GameTable) => readSeats(table.seats).filter((s) => !s.bot).length >= table.size;

/** Cómo va esa sala para este teléfono; null = el link ya no sirve. */
export async function roomByLink(link: unknown, who: Who | null, userId: number | null) {
  const table = await tableOf(link);
  if (!table) return null;
  const seats = readSeats(table.seats);
  const game = gameOf(table.game);
  const open = table.status === "WAITING" || table.status === "PLAYING";
  const inside = Boolean(who && open && seats.some((s) => s.customerId === who.id));
  const out = Boolean(who && !inside && table.skipped.includes(who.id));
  return {
    game,
    /** «between»: terminó una y todavía no hacen la que sigue. */
    state: table.status === "PLAYING" ? ("playing" as const) : table.status !== "WAITING" ? ("between" as const) : isFull(table) ? ("full" as const) : ("open" as const),
    in: inside,
    /** Lo sacaron de esta sala. */
    out,
    /** Es su propia sala. */
    mine: userId !== null && table.mesaId === hostKey(userId),
    people: open ? seats.filter((s) => !s.bot).map((s) => ({ name: s.name, avatarUrl: s.avatarUrl, color: s.color })) : [],
    watch: table.status === "PLAYING" && !inside && !out && isTableGame(game) ? tableHref(game, roomToken(table.key)) : null,
  };
}
export type LinkRoom = NonNullable<Awaited<ReturnType<typeof roomByLink>>>;

/** Entra. `in: false` = ya se sabe quién es, pero espera: está llena o ya empezó. */
export async function joinByLink(link: unknown, { who, key, name }: { who: Who | null; key: unknown; name: unknown }): Promise<{ key: string | null; in: boolean }> {
  const table = await tableOf(link);
  if (!table) throw new ChestError("closed");
  let [id, mine] = [who?.id ?? 0, typeof key === "string" ? key : null];
  if (!id) {
    const typed = cleanName(name);
    if (!typed) throw new ChestError("no_name");
    id = await personNamed(typed, table);
    mine = await rememberDoor(key, id);
  }
  if (table.skipped.includes(id)) return { key: mine, in: false };
  if (readSeats(table.seats).some((s) => s.customerId === id)) return { key: mine, in: table.status === "WAITING" || table.status === "PLAYING" };
  if (table.status !== "WAITING" || isFull(table)) return { key: mine, in: false };
  const host = { userId: Number(table.mesaId!.split(":")[1]), name: "Ohara", avatarUrl: null, key: null };
  try {
    await setGuestRoom(host, { id: table.id, game: table.game, level: table.level, joins: id });
    return { key: mine, in: true };
  } catch (error) {
    if (error instanceof ChestError && error.message === FULL) return { key: mine, in: false };
    throw error;
  }
}

async function personNamed(name: string, table: GameTable) {
  const taken = readSeats(table.seats).find((s) => foldName(s.name) === foldName(name));
  if (taken?.customerId && !table.skipped.includes(taken.customerId)) {
    const presence = await readPresence(true);
    if (presence && !presence.here.has(taken.customerId) && !presence.away.has(taken.customerId)) return taken.customerId;
  }
  return (await prisma.customer.create({ data: { name }, select: { id: true } })).id;
}
