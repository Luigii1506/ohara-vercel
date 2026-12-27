import prisma from "@/lib/prisma";
import { livesOf } from "@/lib/chests";
import { isTapLog, readTaps, type TapReport } from "@/lib/chests/taps";
import { readSeats } from "@/lib/chests/tables";

export type TapRow = { key: string; customerId: number | null; name: string; avatarUrl: string | null; color: number | null; score: number; place: number | null; at: string; report: TapReport };

const TESTS = 6;
const ORDER = { maquina: 0, revisar: 1, normal: 2, poco: 3 } as const;

/** Studio → Juegos → Dominó → Trampas: cómo tocó cada quien en un live, y en las últimas mesas de prueba. */
export async function tapsBoard(live: string | null) {
  const { lives, liveId } = await livesOf(live, "domino");
  const [plays, tables] = await Promise.all([
    prisma.chestPlay.findMany({ where: { game: "domino", voidedAt: null, liveId, status: "DONE" }, orderBy: { id: "desc" }, take: 300, select: { id: true, customerId: true, name: true, keys: true, place: true, endedAt: true, createdAt: true, log: true } }),
    prisma.gameTable.findMany({ where: { game: "domino", test: true, status: "DONE" }, orderBy: { id: "desc" }, take: TESTS, select: { id: true, endedAt: true, createdAt: true, seats: true } }),
  ]);
  const faces = new Map((await prisma.customer.findMany({ where: { id: { in: Array.from(new Set(plays.map((p) => p.customerId))) } }, select: { id: true, avatarUrl: true } })).map((c) => [c.id, c.avatarUrl]));
  const rows = plays.flatMap((p): TapRow[] =>
    isTapLog(p.log) ? [{ key: `p${p.id}`, customerId: p.customerId, name: p.name, avatarUrl: faces.get(p.customerId) ?? null, color: null, score: p.keys, place: p.place, at: (p.endedAt ?? p.createdAt).toISOString(), report: readTaps(p.log) }] : [],
  );
  return {
    lives,
    liveId,
    /** Primero lo que hay que revisar. */
    rows: rows.sort((a, b) => ORDER[a.report.verdict] - ORDER[b.report.verdict] || b.score - a.score),
    /** Partidas de antes de que se guardara cómo toca cada quien. */
    old: plays.length - rows.length,
    tests: tables.flatMap((t) =>
      readSeats(t.seats).flatMap((s): TapRow[] => (isTapLog(s.taps) && s.taps.n ? [{ key: `t${t.id}-${s.color}`, customerId: null, name: s.name, avatarUrl: s.avatarUrl, color: s.color, score: s.score, place: s.place, at: (t.endedAt ?? t.createdAt).toISOString(), report: readTaps(s.taps) }] : [])),
    ),
  };
}
export type TapsBoard = Awaited<ReturnType<typeof tapsBoard>>;
