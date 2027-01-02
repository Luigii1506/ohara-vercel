import prisma from "@/lib/prisma";
import { isGameKey, type GameKey } from "@/lib/chests/rules";
import { realMatches } from "@/lib/chests/torneo/bracket";
import { readTorneo, type Torneo } from "@/lib/chests/torneo/data";
import { championIn, viewOf, type TorneoView } from "@/lib/chests/torneo/vista";
import { shortLabelName } from "@/lib/live-stream/orderLabel";
import { optOutKeys } from "@/lib/live-assistant/chat";
import { whoIs } from "@/lib/chests/tables";

/**
 * Lo que ve la gente (/juegos → Bracket) y el stream: nombre de Palmstreet y su foto; nunca ids de cliente, fichas ni qué tan bien juega cada quien. Con `!olvidame` sale como
 * «Jugador 3»; sin cuenta del live, con su nombre corto y sin foto (es la de su cuenta de Google).
 */

const at = (t: Torneo) => (t.endedAt ?? t.startedAt ?? t.createdAt).toISOString();

type Face = { name: string; avatarUrl: string | null };
/** Nombre y foto en público; null = pidió que lo olvidáramos. */
export async function publicFaces(ids: number[]): Promise<Map<number, Face | null>> {
  const [customers, hidden] = await Promise.all([
    prisma.customer.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true } } } }),
    optOutKeys("palmstreet"),
  ]);
  return new Map(
    customers.map((c) => {
      const keys = c.identities.map((i) => i.key);
      const gone = keys.some((k) => hidden.has(k.startsWith("ps:") ? k.slice(3) : k));
      const live = keys.some((k) => k.startsWith("ps:") || k.startsWith("tt:"));
      const name = whoIs(c).name;
      // Sin ninguna cuenta = entró con un link y ese nombre lo escogió.
      return [c.id, gone ? null : { name: live || !keys.length ? name : (shortLabelName(name) ?? name), avatarUrl: live ? c.avatarUrl : null }] as const;
    }),
  );
}

/** La llave con la gente como se ve en público. */
export async function publicViews(all: Torneo[]): Promise<TorneoView[]> {
  const tables = all.flatMap((t) => t.matches.flatMap((m) => m.table ?? []));
  const [faces, playing] = await Promise.all([
    publicFaces(Array.from(new Set(all.flatMap((t) => t.players.map((p) => p.id))))),
    tables.length ? prisma.gameTable.findMany({ where: { id: { in: tables }, status: "PLAYING" }, select: { id: true } }) : [],
  ]);
  return all.map((t) => {
    const players = t.players.map((p, i) => ({ id: p.id, place: p.place, ...(faces.has(p.id) ? (faces.get(p.id) ?? { name: `Jugador ${i + 1}`, avatarUrl: null }) : { name: p.name, avatarUrl: null }) }));
    return viewOf({ id: t.id, name: t.name, status: t.status, at: at(t), config: t.config, players, matches: t.matches }, playing.map((x) => x.id));
  });
}

export type PastTorneo = { id: number; name: string; at: string; people: number; size: number; games: GameKey[]; champion: { name: string; avatarUrl: string | null } | null };
export type PublicTorneos = { active: TorneoView[]; past: PastTorneo[] };

/** Los que se están jugando, completos, y los que ya pasaron con quién ganó. */
export async function publicTorneos(): Promise<PublicTorneos> {
  const [active, past] = await Promise.all([
    prisma.gameTournament.findMany({ where: { status: "ACTIVE" }, orderBy: { startedAt: "desc" } }),
    prisma.gameTournament.findMany({ where: { status: "DONE" }, orderBy: { endedAt: "desc" }, take: 40 }),
  ]);
  const old = past.map(readTorneo);
  const [now, before] = await Promise.all([publicViews(active.map(readTorneo)), publicViews(old)]);
  return {
    active: now,
    past: old.map((t, i): PastTorneo => {
      const winner = championIn(t);
      const face = winner ? before[i].players[t.players.findIndex((p) => p.id === winner.id)] : null;
      return { id: t.id, name: t.name, at: at(t), people: t.players.length, size: t.config.size, games: Array.from(new Set(realMatches(t.matches).flatMap((m) => m.plays.map((p) => p.game)))).filter(isGameKey), champion: face ? { name: face.name, avatarUrl: face.avatarUrl } : null };
    }),
  };
}
export async function publicTorneo(id: number): Promise<TorneoView | null> {
  const row = await prisma.gameTournament.findUnique({ where: { id } });
  return row && (row.status === "ACTIVE" || row.status === "DONE") ? (await publicViews([readTorneo(row)]))[0] : null;
}
