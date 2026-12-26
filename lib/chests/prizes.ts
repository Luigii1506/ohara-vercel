import { randomInt } from "crypto";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { ChestError } from "@/lib/chests/errors";
import type { PrizeCard } from "@/lib/chests/rules";

/**
 * Cartas FÍSICAS que se ganan en «El expreso del tesoro» (dueño 2026-12-25: «yo elegir las cartas que se darán» y «guardar
 * el registro»). Una fila de `GamePrize` = una copia en la mano del dueño.
 *
 *   AVAILABLE → alguien empieza a jugar → HELD (nadie más juega por esa copia) → terminó la ruta → WON, a su nombre y a
 *   Pedidos → Empaque como venta `game:<id>` (lib/sales/center.ts). Si no la gana, se acaba la partida o se va, regresa.
 */

const LIMIT = 200;
export const cardOf = (row: { name: string; code: string; imageUrl: string | null }): PrizeCard => ({ name: row.name, code: row.code, image: row.imageUrl });

/** Aparta una copia al azar para esta partida; null = ya no hay. */
export async function holdPrize(tx: Prisma.TransactionClient, playId: number) {
  const free = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM "GamePrize" WHERE status = 'AVAILABLE' ORDER BY id FOR UPDATE SKIP LOCKED`;
  if (!free.length) return null;
  return tx.gamePrize.update({ where: { id: free[randomInt(free.length)].id }, data: { status: "HELD", playId } });
}

/** Ya no se la puede ganar: la copia queda libre para la siguiente partida. */
export const releasePrize = (tx: Prisma.TransactionClient, playIds: number[]) =>
  tx.gamePrize.updateMany({ where: { playId: { in: playIds }, status: "HELD" }, data: { status: "AVAILABLE", playId: null } });

/** Terminó la ruta: la carta es suya. Una sola vez por partida. */
export const winPrize = async (tx: Prisma.TransactionClient, play: { id: number; customerId: number }) =>
  (await tx.gamePrize.updateMany({ where: { playId: play.id, status: "HELD" }, data: { status: "WON", customerId: play.customerId, wonAt: new Date() } })).count > 0;

/** Compra cancelada: su carta ganada regresa, si todavía no se empaca ni se envía. */
export async function takeBackPrizes(playIds: number[]) {
  const rows = await prisma.gamePrize.findMany({ where: { playId: { in: playIds }, status: { in: ["HELD", "WON"] } }, select: { id: true } });
  if (!rows.length) return 0;
  const gone = await handledKeys(rows.map((r) => r.id));
  const ids = rows.map((r) => r.id).filter((id) => !gone.has(prizeKey(id)));
  return (await prisma.gamePrize.updateMany({ where: { id: { in: ids } }, data: { status: "AVAILABLE", playId: null, customerId: null, wonAt: null } })).count;
}

export const prizeKey = (id: number) => `game:${id}`;
async function handledKeys(ids: number[]) {
  const rows = await prisma.saleFulfillment.findMany({ where: { saleKey: { in: ids.map(prizeKey) } }, select: { saleKey: true, packedAt: true, shippedAt: true } });
  return new Map(rows.filter((r) => r.packedAt || r.shippedAt).map((r) => [r.saleKey, r]));
}

/** Studio → Juegos → Cartas de premio: lo que se puede ganar y lo que ya se ganó. */
export async function prizeBoard() {
  const rows = await prisma.gamePrize.findMany({ orderBy: [{ wonAt: "desc" }, { id: "asc" }], take: 2000 });
  const won = rows.filter((r) => r.status === "WON");
  const stock = rows.filter((r) => r.status !== "WON");
  const [customers, handled, folders] = await Promise.all([
    prisma.customer.findMany({
      where: { id: { in: Array.from(new Set(won.map((r) => r.customerId).filter((id): id is number => Boolean(id)))) } },
      select: { id: true, name: true, avatarUrl: true, identities: { where: { key: { startsWith: "ps:" } }, select: { label: true }, take: 1 } },
    }),
    handledKeys(won.map((r) => r.id)),
    // La misma carta a la venta en una carpeta: si es la misma copia, se podría vender Y ganar.
    prisma.userListCard.findMany({
      where: { cardId: { in: Array.from(new Set(stock.map((r) => r.cardId))) }, isSold: false, isMissing: false, list: { claimsEnabled: true } },
      select: { cardId: true, page: true, list: { select: { name: true } } },
    }),
  ]);
  const personOf = new Map(customers.map((c) => [c.id, c]));
  const groups = new Map<number, { cardId: number; card: PrizeCard; free: number; held: number; folder: string | null }>();
  for (const row of stock) {
    const folder = folders.find((f) => f.cardId === row.cardId);
    const group = groups.get(row.cardId) ?? { cardId: row.cardId, card: cardOf(row), free: 0, held: 0, folder: folder ? `${folder.list.name}${folder.page ? `, pág. ${folder.page}` : ""}` : null };
    if (row.status === "HELD") group.held += 1;
    else group.free += 1;
    groups.set(row.cardId, group);
  }
  return {
    stock: Array.from(groups.values()),
    won: won.map((row) => {
      const person = row.customerId ? personOf.get(row.customerId) : null;
      const sent = handled.get(prizeKey(row.id));
      return {
        id: row.id,
        card: cardOf(row),
        playId: row.playId,
        customerId: row.customerId,
        name: (person?.identities[0]?.label ?? person?.name ?? "?").replace(/^@+/, ""),
        avatarUrl: person?.avatarUrl ?? null,
        wonAt: row.wonAt?.toISOString() ?? null,
        stage: (sent?.shippedAt ? "shipped" : sent?.packedAt ? "packed" : "todo") as "todo" | "packed" | "shipped",
      };
    }),
  };
}
export type PrizeBoard = Awaited<ReturnType<typeof prizeBoard>>;

export async function addPrize(cardId: number, quantity: number) {
  const qty = Math.trunc(quantity);
  if (!(qty >= 1 && qty <= 50)) throw new ChestError("Elige de 1 a 50 copias.");
  const card = await prisma.card.findUnique({ where: { id: cardId }, select: { id: true, name: true, code: true, src: true } });
  if (!card) throw new ChestError("Esa carta no existe.");
  if ((await prisma.gamePrize.count({ where: { status: { not: "WON" } } })) + qty > LIMIT) throw new ChestError(`Máximo ${LIMIT} cartas de premio a la vez.`);
  await prisma.gamePrize.createMany({ data: Array.from({ length: qty }, () => ({ cardId: card.id, name: card.name, code: card.code, imageUrl: card.src })) });
}

/** Quitar una copia que nadie está jugando. */
export async function removePrize(cardId: number) {
  const row = await prisma.gamePrize.findFirst({ where: { cardId, status: "AVAILABLE" }, orderBy: { id: "desc" }, select: { id: true } });
  const removed = row ? await prisma.gamePrize.deleteMany({ where: { id: row.id, status: "AVAILABLE" } }) : null;
  if (!removed?.count) throw new ChestError("Alguien está jugando por esa carta. Espera a que termine.");
}

/** El dueño anula un premio: la carta vuelve a estar en juego. */
export async function returnPrize(id: number) {
  if ((await handledKeys([id])).size) throw new ChestError("Esa carta ya está empacada o enviada. Regrésala primero en Empaque.");
  const back = await prisma.gamePrize.updateMany({ where: { id, status: "WON" }, data: { status: "AVAILABLE", playId: null, customerId: null, wonAt: null } });
  if (!back.count) throw new ChestError("Esa carta ya había regresado.");
}
