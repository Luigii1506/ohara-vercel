import type { GameTournament, Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { readConfig, type TorneoConfig, type TorneoMatch, type TorneoPlayer } from "@/lib/chests/torneo/bracket";

/** Un torneo como está guardado. */
export type Torneo = Omit<GameTournament, "config" | "players" | "matches"> & { config: TorneoConfig; players: TorneoPlayer[]; matches: TorneoMatch[] };
const list = <T>(value: unknown) => (Array.isArray(value) ? (value as T[]) : []);
export const readTorneo = (row: GameTournament): Torneo => ({ ...row, config: readConfig(row.config), players: list<TorneoPlayer>(row.players), matches: list<TorneoMatch>(row.matches) });

const json = (value: unknown) => value as Prisma.InputJsonValue;

/** Un cambio a la vez en todos los torneos: dos admins, o el aviso de una partida, no se pisan. */
export const locked = <T>(run: (tx: Prisma.TransactionClient) => Promise<T>) =>
  prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('torneos'))`;
      return run(tx);
    },
    { timeout: 20_000, maxWait: 10_000 },
  );
export const save = (tx: Prisma.TransactionClient, t: Torneo) => tx.gameTournament.update({ where: { id: t.id }, data: { name: t.name, status: t.status, startedAt: t.startedAt, endedAt: t.endedAt, config: json(t.config), players: json(t.players), matches: json(t.matches) } });

/** Se unieron dos clientes: quien estaba con un nombre sigue con el otro. Si los dos estaban en el mismo torneo, se queda como está. */
export async function joinInTorneos(from: number, into: number) {
  await locked(async (tx) => {
    for (const t of (await tx.gameTournament.findMany()).map(readTorneo)) {
      // Confirmó con una cuenta y juega con la otra: al unirlas queda en verde.
      const said = t.config.roll?.people ?? [];
      if (t.config.roll && said.some((p) => p.id === from)) {
        t.config.roll.people = said.some((p) => p.id === into) ? said.filter((p) => p.id !== from) : said.map((p) => (p.id === from ? { ...p, id: into } : p));
        await save(tx, t);
      }
      if (!t.players.some((p) => p.id === from) || t.players.some((p) => p.id === into)) continue;
      const id = (x: number) => (x === from ? into : x);
      await save(tx, {
        ...t,
        players: t.players.map((p) => ({ ...p, id: id(p.id) })),
        matches: t.matches.map((m) => ({ ...m, slots: m.slots.map((s) => ({ ...s, id: s.id === null ? null : id(s.id) })), rank: m.rank?.map(id) ?? null, plays: m.plays.map((play) => ({ ...play, places: play.places.map((x) => ({ ...x, id: id(x.id) })) })) })),
      });
    }
  });
}
