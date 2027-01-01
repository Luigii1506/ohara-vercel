import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { ChestError } from "@/lib/chests/errors";

/**
 * Apostar Berries en una mesa («Póker en el Gran Tesoro», dueño 2027-01-01). Cada quien entra con los suyos y sale con lo que le quede enfrente: entre todos siempre suman lo mismo,
 * Ohara no da ni quita. Tres movimientos, cada uno una sola vez por persona y mesa (`sourceKey` único):
 *   al empezar la mesa   → `poker:in:<mesa>:<partida>`  −entrada
 *   al terminar          → `poker:fin:<mesa>:<partida>` +lo que le quedó
 *   si se cancela        → `poker:fin:<mesa>:<partida>` +entrada (la misma llave: nunca se paga Y se devuelve)
 * Todo va en la misma transacción que empieza, termina o cancela la mesa.
 */

const inKey = (tableId: number) => `poker:in:${tableId}:`;
const outKey = (tableId: number, playId: number) => `poker:fin:${tableId}:${playId}`;

/** Lo que tiene para usar ahorita (lo que viene en camino no cuenta). */
export const berriesToBet = async (customerId: number, tx: Prisma.TransactionClient = prisma) =>
  (await tx.berryEntry.aggregate({ where: { customerId, availableAt: { lte: new Date() } }, _sum: { amount: true } }))._sum.amount ?? 0;

type Player = { playId: number | null; customerId: number | null; name: string; /** Con cuántos aceptó entrar. */ bet?: number; host?: true };

/** Cobra la entrada de todos. Si a alguien no le alcanza o no ha aceptado, no empieza nadie. */
export async function chargeBets(tx: Prisma.TransactionClient, tableId: number, players: Player[], entrada: number) {
  // Siempre en el mismo orden, para que dos cobros a la vez no se esperen el uno al otro.
  const all = [...players].sort((a, b) => (a.customerId ?? 0) - (b.customerId ?? 0));
  for (const p of all) {
    if (!p.customerId || !p.playId) throw new ChestError(`@${p.name} no tiene cuenta para apostar Berries. Quita a esa persona de la mesa.`);
    if (!p.host && p.bet !== entrada) throw new ChestError(`@${p.name} todavía no acepta la entrada de ฿${entrada} en su teléfono.`);
  }
  for (const p of all) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`berries:${p.customerId}`}))`;
  for (const p of all) if ((await berriesToBet(p.customerId!, tx)) < entrada) throw new ChestError(`A @${p.name} ya no le alcanzan los Berries para entrar con ฿${entrada}. Quita a esa persona de la mesa o baja la entrada.`);
  await tx.berryEntry.createMany({
    data: all.map((p) => ({ customerId: p.customerId!, amount: -entrada, kind: "bet", sourceKey: `${inKey(tableId)}${p.playId}`, label: "Póker: tu entrada", meta: { tableId, playId: p.playId } })),
  });
}

/** Lo que entró en esa mesa, por partida. */
async function betsOf(tx: Prisma.TransactionClient, tableId: number) {
  const rows = await tx.berryEntry.findMany({ where: { sourceKey: { startsWith: inKey(tableId) } }, select: { customerId: true, amount: true, sourceKey: true } });
  return rows.map((row) => ({ customerId: row.customerId, playId: Number(row.sourceKey.slice(inKey(tableId).length)), put: -row.amount }));
}
type Bet = Awaited<ReturnType<typeof betsOf>>[number];
const give = (tx: Prisma.TransactionClient, tableId: number, bets: (Bet & { gets: number })[], label: (b: Bet & { gets: number }) => string) =>
  tx.berryEntry.createMany({
    data: bets.filter((b) => b.gets > 0).map((b) => ({ customerId: b.customerId, amount: b.gets, kind: "bet_win", sourceKey: outKey(tableId, b.playId), label: label(b), meta: { tableId, playId: b.playId, entrada: b.put } })),
    skipDuplicates: true,
  });

/** Devuelve la entrada a todos. Sin apuesta no hace nada. */
export async function refundBets(tx: Prisma.TransactionClient, tableId: number) {
  const bets = await betsOf(tx, tableId);
  if (bets.length) await give(tx, tableId, bets.map((b) => ({ ...b, gets: b.put })), () => "Póker: se canceló, tu entrada de regreso");
}

/**
 * Terminó: cada quien se lleva lo que tenía enfrente (`left`: partida → cuánto). Si lo que dice la sala no suma exactamente lo que entró, no se adivina: se le devuelve la
 * entrada a cada quien. true = en esta mesa se apostó.
 */
export async function payBets(tx: Prisma.TransactionClient, tableId: number, left: Map<number, number>) {
  const bets = await betsOf(tx, tableId);
  if (!bets.length) return false;
  const gets = bets.map((b) => ({ ...b, gets: left.get(b.playId) ?? NaN }));
  const fair = gets.every((b) => Number.isInteger(b.gets) && b.gets >= 0) && gets.reduce((sum, b) => sum + b.gets, 0) === bets.reduce((sum, b) => sum + b.put, 0);
  if (!fair) {
    console.error("[juegos] póker: no cuadra, se devuelve la entrada", tableId, JSON.stringify(gets));
    await refundBets(tx, tableId);
    return true;
  }
  await give(tx, tableId, gets, (b) => `Póker: te quedaste con ${b.gets} (${b.gets >= b.put ? "+" : "−"}${Math.abs(b.gets - b.put)})`);
  return true;
}
