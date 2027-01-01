import prisma from "@/lib/prisma";
import { livesOf } from "@/lib/chests";
import { isPullLog, readPulls, type PullReport } from "@/lib/chests/pulls";
import { isReactionLog, readReactions, type ReactionReport } from "@/lib/chests/reactions";
import { isTapLog, readTaps, type TapReport, type TapVerdict } from "@/lib/chests/taps";
import { readSeats } from "@/lib/chests/tables";

type Row<R> = { key: string; /** De qué mesa: así se encuentra contra quién jugó. */ table: number | null; customerId: number | null; name: string; avatarUrl: string | null; color: number | null; score: number; place: number | null; at: string; report: R };
export type TapRow = Row<TapReport>;
export type ReactionRow = Row<ReactionReport>;
export type PullRow = Row<PullReport>;

const TESTS = 6;
const ORDER = { maquina: 0, revisar: 1, normal: 2, poco: 3 } as const;

/** Studio → Juegos → (Dominó | Duelo de espadas | La cuerda) → Trampas: cómo tocó cada quien en un live, y en las últimas mesas de prueba. */
async function board<R extends { verdict: TapVerdict }>(game: "domino" | "espadas" | "jala", live: string | null, read: (log: unknown) => R | null) {
  const { lives, liveId } = await livesOf(live, game);
  const [plays, tables] = await Promise.all([
    prisma.chestPlay.findMany({ where: { game, voidedAt: null, liveId, status: "DONE" }, orderBy: { id: "desc" }, take: 300, select: { id: true, tableId: true, customerId: true, name: true, keys: true, place: true, endedAt: true, createdAt: true, log: true } }),
    prisma.gameTable.findMany({ where: { game, test: true, status: "DONE" }, orderBy: { id: "desc" }, take: TESTS, select: { id: true, endedAt: true, createdAt: true, seats: true } }),
  ]);
  const faces = new Map((await prisma.customer.findMany({ where: { id: { in: Array.from(new Set(plays.map((p) => p.customerId))) } }, select: { id: true, avatarUrl: true } })).map((c) => [c.id, c.avatarUrl]));
  const rows = plays.flatMap((p): Row<R>[] => {
    const report = read(p.log);
    return report ? [{ key: `p${p.id}`, table: p.tableId, customerId: p.customerId, name: p.name, avatarUrl: faces.get(p.customerId) ?? null, color: null, score: p.keys, place: p.place, at: (p.endedAt ?? p.createdAt).toISOString(), report }] : [];
  });
  return {
    lives,
    liveId,
    /** Primero lo que hay que revisar. */
    rows: rows.sort((a, b) => ORDER[a.report.verdict] - ORDER[b.report.verdict] || b.score - a.score),
    /** Partidas de antes de que se guardara cómo toca cada quien. */
    old: plays.length - rows.length,
    tests: tables.flatMap((t) =>
      readSeats(t.seats).flatMap((s): Row<R>[] => {
        const report = read(s.taps);
        return report ? [{ key: `t${t.id}-${s.color}`, table: t.id, customerId: null, name: s.name, avatarUrl: s.avatarUrl, color: s.color, score: s.score, place: s.place, at: (t.endedAt ?? t.createdAt).toISOString(), report }] : [];
      }),
    ),
  };
}
export const tapsBoard = (live: string | null) => board("domino", live, (log) => (isTapLog(log) && log.n ? readTaps(log) : null));
export const reactionsBoard = (live: string | null) => board("espadas", live, (log) => (isReactionLog(log) ? readReactions(log) : null));
export const pullsBoard = (live: string | null) => board("jala", live, (log) => (isPullLog(log) && log.n ? readPulls(log) : null));
export type TapsBoard = Awaited<ReturnType<typeof tapsBoard>>;
export type ReactionsBoard = Awaited<ReturnType<typeof reactionsBoard>>;
export type PullsBoard = Awaited<ReturnType<typeof pullsBoard>>;
