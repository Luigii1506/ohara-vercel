import type { GameSacrifice } from "@prisma/client";
import prisma from "@/lib/prisma";
import { livesOf } from "@/lib/chests";
import { GUEST_MODE, gameOf, type GameKey } from "@/lib/chests/rules";
import { readSeats, whoIs } from "@/lib/chests/tables";
import { liveCustomerId } from "@/lib/customers";

/**
 * Récord de sacrificios (dueño 2026-12-28: «guardar quién se ha sacrificado, a quién mató»). La sala apunta cada uno durante la partida
 * (`muertes` en public/juegos/motor/sacrificio-reglas.js) y lo manda al terminar. Las mesas de prueba no se guardan; las salas privadas se
 * guardan aparte (`guest`) y no cuentan con los del live. Se ve en Studio → Juegos → Sacrificios y en la ficha de cada quien.
 */

/** `raw` = [[lugar, lugar, hora], …]. Repetirlo no los cuenta dos veces. */
export async function saveSacrifices(id: number, present: string[], raw: unknown) {
  if (!Array.isArray(raw) || !raw.length) return;
  const table = await prisma.gameTable.findUnique({ where: { id }, select: { status: true, test: true, mode: true, game: true, liveId: true, seats: true } });
  if (table?.status !== "DONE" || table.test) return;
  const seats = readSeats(table.seats);
  // A alguien lo pudieron unir con su otra cuenta a media partida.
  const who = await Promise.all(present.map((k) => liveCustomerId(seats.find((s) => s.k === k)?.customerId ?? 0)));
  const data = raw.flatMap((one, n) => {
    const [a, b, at] = Array.isArray(one) ? one.map(Number) : [];
    const [killerId, victimId] = [who[a], who[b]];
    return killerId && victimId && at > 0 ? [{ tableId: id, n, game: table.game, liveId: table.liveId, guest: table.mode === GUEST_MODE, killerId, victimId, at: new Date(at) }] : [];
  });
  if (data.length) await prisma.gameSacrifice.createMany({ data, skipDuplicates: true });
}

export type SacrificeFace = { id: number; name: string; avatarUrl: string | null };
/** Alguien y cuántas veces. */
export type SacrificeCount = SacrificeFace & { times: number };
/** Cuántas veces se sacrificó y a quién mató; cuántas murió y a manos de quién. */
export type SacrificeRecord = { kills: number; killed: SacrificeCount[]; deaths: number; killedBy: SacrificeCount[] };
export type SacrificePerson = SacrificeFace & SacrificeRecord;
export type SacrificeRow = { id: number; game: GameKey; at: string; killer: SacrificeFace; victim: SacrificeFace };

async function facesOf(rows: GameSacrifice[]) {
  const ids = Array.from(new Set(rows.flatMap((r) => [r.killerId, r.victimId])));
  const customers = await prisma.customer.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true } } } });
  const faces = new Map(customers.map((c): [number, SacrificeFace] => [c.id, { id: c.id, name: whoIs(c).name, avatarUrl: c.avatarUrl }]));
  return (id: number): SacrificeFace => faces.get(id) ?? { id, name: "?", avatarUrl: null };
}
const count = (ids: number[], face: (id: number) => SacrificeFace): SacrificeCount[] => {
  const times = new Map<number, number>();
  for (const id of ids) times.set(id, (times.get(id) ?? 0) + 1);
  return Array.from(times, ([id, n]) => ({ ...face(id), times: n })).sort((a, b) => b.times - a.times || a.name.localeCompare(b.name));
};
function recordOf(id: number, rows: GameSacrifice[], face: (id: number) => SacrificeFace): SacrificeRecord {
  const victims = rows.filter((r) => r.killerId === id).map((r) => r.victimId);
  const killers = rows.filter((r) => r.victimId === id).map((r) => r.killerId);
  return { kills: victims.length, killed: count(victims, face), deaths: killers.length, killedBy: count(killers, face) };
}

const SHOWN = 300;

/** `live`: "all" (sin elegir), un live o "guest" (salas privadas). */
export async function sacrificeBoard(live: string | null) {
  const [{ lives }, byLive, guests] = await Promise.all([
    livesOf(null),
    prisma.gameSacrifice.groupBy({ by: ["liveId"], where: { guest: false }, _count: { _all: true } }),
    prisma.gameSacrifice.count({ where: { guest: true } }),
  ]);
  const inLive = new Map(byLive.map((g) => [g.liveId, g._count._all]));
  const chosen = live === "guest" || lives.some((l) => l.id === live) ? live! : "all";
  const rows = await prisma.gameSacrifice.findMany({
    where: chosen === "guest" ? { guest: true } : { guest: false, ...(chosen === "all" ? {} : { liveId: chosen }) },
    orderBy: [{ at: "desc" }, { id: "desc" }],
    take: 5000,
  });
  const face = await facesOf(rows);
  const people = Array.from(new Set(rows.flatMap((r) => [r.killerId, r.victimId]))).map((id): SacrificePerson => ({ ...face(id), ...recordOf(id, rows, face) }));
  return {
    live: chosen,
    /** Los lives donde hubo alguno; `plays` = cuántos. */
    lives: lives.flatMap((l) => (inLive.get(l.id) || l.id === chosen ? [{ ...l, plays: inLive.get(l.id) ?? 0 }] : [])),
    guests,
    total: rows.length,
    tables: new Set(rows.map((r) => r.tableId)).size,
    /** Primero quien más se sacrificó. */
    people: people.sort((a, b) => b.kills - a.kills || b.deaths - a.deaths || a.name.localeCompare(b.name)),
    /** Del más nuevo al más viejo. */
    rows: rows.slice(0, SHOWN).map((r): SacrificeRow => ({ id: r.id, game: gameOf(r.game), at: r.at.toISOString(), killer: face(r.killerId), victim: face(r.victimId) })),
  };
}
export type SacrificeBoard = Awaited<ReturnType<typeof sacrificeBoard>>;

/** El récord de una persona, sin contar salas privadas. */
export async function sacrificesOf(customerId: number) {
  const rows = await prisma.gameSacrifice.findMany({ where: { guest: false, OR: [{ killerId: customerId }, { victimId: customerId }] } });
  return recordOf(customerId, rows, await facesOf(rows));
}
