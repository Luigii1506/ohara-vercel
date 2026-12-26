import { randomInt } from "crypto";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { ChestError } from "@/lib/chests/errors";
import { gameOf, type PrizeCard } from "@/lib/chests/rules";

/**
 * Premios FÍSICOS de los juegos: cartas y productos (dueño 2026-12-25: «yo elegir las cartas que se darán», «guardar el registro» y
 * «agregar cartas o productos como recompensa a quien gana»). Una fila de `GamePrize` = una copia en la mano del dueño.
 *
 * Tres maneras de ganarlos: la ruta dorada del tren (abajo), el primer lugar de una mesa (`tableId`, lib/chests/tables.ts) o el
 * dueño se lo da a quien ganó el live (`givePrize`).
 *
 *   AVAILABLE → alguien empieza a jugar → HELD (nadie más juega por esa copia) → terminó la ruta → WON, a su nombre y a
 *   Pedidos → Empaque como venta `game:<id>` (lib/sales/center.ts). Si no la gana, se acaba la partida o se va, regresa.
 */

const LIMIT = 200;
const FREE = { status: "AVAILABLE", playId: null, tableId: null, customerId: null, wonAt: null };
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
  return (await prisma.gamePrize.updateMany({ where: { id: { in: ids } }, data: { ...FREE } })).count;
}

export const prizeKey = (id: number) => `game:${id}`;
async function handledKeys(ids: number[]) {
  const rows = await prisma.saleFulfillment.findMany({ where: { saleKey: { in: ids.map(prizeKey) } }, select: { saleKey: true, packedAt: true, shippedAt: true } });
  return new Map(rows.filter((r) => r.packedAt || r.shippedAt).map((r) => [r.saleKey, r]));
}

/** Las copias del mismo premio van juntas: por carta o, si no es carta, por nombre e imagen. */
const groupKey = (row: { cardId: number | null; name: string; code: string; imageUrl: string | null }) => (row.cardId ? `c${row.cardId}` : `p${row.name}|${row.code}|${row.imageUrl ?? ""}`);
export type PrizeGroup = { key: string; cardId: number | null; card: PrizeCard; /** Copias libres (para darlas o quitarlas). */ free: number[]; held: number; folder: string | null };

/** Lo que queda por ganar. */
export async function prizeStock(): Promise<PrizeGroup[]> {
  const rows = await prisma.gamePrize.findMany({ where: { status: { not: "WON" } }, orderBy: { id: "asc" }, take: LIMIT });
  const cardIds = Array.from(new Set(rows.map((r) => r.cardId).filter((id): id is number => id !== null)));
  // La misma carta a la venta en una carpeta: si es la misma copia, se podría vender Y ganar.
  const folders = cardIds.length
    ? await prisma.userListCard.findMany({
        where: { cardId: { in: cardIds }, isSold: false, isMissing: false, list: { claimsEnabled: true } },
        select: { cardId: true, page: true, list: { select: { name: true } } },
      })
    : [];
  const groups = new Map<string, PrizeGroup>();
  for (const row of rows) {
    const key = groupKey(row);
    const folder = folders.find((f) => f.cardId === row.cardId);
    const group = groups.get(key) ?? { key, cardId: row.cardId, card: cardOf(row), free: [], held: 0, folder: folder ? `${folder.list.name}${folder.page ? `, pág. ${folder.page}` : ""}` : null };
    if (row.status === "HELD") group.held += 1;
    else group.free.push(row.id);
    groups.set(key, group);
  }
  return Array.from(groups.values());
}

/** Studio → Juegos → Premios: lo que se puede ganar y lo que ya se ganó. */
export async function prizeBoard() {
  const won = await prisma.gamePrize.findMany({ where: { status: "WON" }, orderBy: [{ wonAt: "desc" }, { id: "asc" }], take: 2000 });
  const [stock, customers, handled, plays, tables] = await Promise.all([
    prizeStock(),
    prisma.customer.findMany({
      where: { id: { in: Array.from(new Set(won.map((r) => r.customerId).filter((id): id is number => Boolean(id)))) } },
      select: { id: true, name: true, avatarUrl: true, identities: { where: { key: { startsWith: "ps:" } }, select: { label: true }, take: 1 } },
    }),
    handledKeys(won.map((r) => r.id)),
    prisma.chestPlay.findMany({ where: { id: { in: won.map((r) => r.playId).filter((id): id is number => id !== null) } }, select: { id: true, game: true } }),
    prisma.gameTable.findMany({ where: { id: { in: won.map((r) => r.tableId).filter((id): id is number => id !== null) } }, select: { id: true, game: true } }),
  ]);
  const personOf = new Map(customers.map((c) => [c.id, c]));
  return {
    stock,
    won: won.map((row) => {
      const person = row.customerId ? personOf.get(row.customerId) : null;
      const sent = handled.get(prizeKey(row.id));
      return {
        id: row.id,
        card: cardOf(row),
        playId: row.playId,
        game: gameOf(row.tableId !== null ? tables.find((t) => t.id === row.tableId)?.game : plays.find((p) => p.id === row.playId)?.game),
        table: row.tableId !== null,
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

export async function addPrize(input: { cardId?: unknown; key?: unknown; name?: unknown; code?: unknown; imageUrl?: unknown; quantity?: unknown }) {
  const qty = Math.trunc(Number(input.quantity ?? 1));
  if (!(qty >= 1 && qty <= 50)) throw new ChestError("Elige de 1 a 50 copias.");
  const data = await prizeData(input);
  if ((await prisma.gamePrize.count({ where: { status: { not: "WON" } } })) + qty > LIMIT) throw new ChestError(`Máximo ${LIMIT} premios a la vez.`);
  await prisma.gamePrize.createMany({ data: Array.from({ length: qty }, () => data) });
}

async function prizeData(input: { cardId?: unknown; key?: unknown; name?: unknown; code?: unknown; imageUrl?: unknown }) {
  if (typeof input.key === "string") {
    const same = (await prizeStock()).find((g) => g.key === input.key);
    if (!same) throw new ChestError("Ese premio ya no está.");
    return { cardId: same.cardId, name: same.card.name, code: same.card.code, imageUrl: same.card.image };
  }
  if (input.cardId) {
    const card = await prisma.card.findUnique({ where: { id: Math.floor(Number(input.cardId)) || 0 }, select: { id: true, name: true, code: true, src: true } });
    if (!card) throw new ChestError("Esa carta no existe.");
    return { cardId: card.id, name: card.name, code: card.code, imageUrl: card.src };
  }
  const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
  const name = text(input.name, 80);
  const imageUrl = text(input.imageUrl, 500);
  if (name.length < 2) throw new ChestError("Escribe el nombre del producto.");
  if (imageUrl && !/^https:\/\//.test(imageUrl)) throw new ChestError("El link de la imagen debe empezar con https://");
  return { cardId: null, name, code: text(input.code, 20), imageUrl: imageUrl || null };
}

/** Quitar una copia que nadie está jugando. */
export async function removePrize(key: unknown) {
  const id = (await prizeStock()).find((g) => g.key === key)?.free.at(-1);
  const removed = id ? await prisma.gamePrize.deleteMany({ where: { id, status: "AVAILABLE" } }) : null;
  if (!removed?.count) throw new ChestError("Ese premio está en juego. Espera a que termine la partida.");
}

/** Dárselo a quien ganó (juegos de una persona: el ganador del live). */
export async function givePrize(prizeId: unknown, playId: unknown) {
  const play = await prisma.chestPlay.findFirst({ where: { id: Math.floor(Number(playId)) || 0, status: "DONE", voidedAt: null }, select: { id: true, customerId: true } });
  if (!play) throw new ChestError("Esa partida ya no existe.");
  const given = await prisma.gamePrize.updateMany({ where: { id: Math.floor(Number(prizeId)) || 0, status: "AVAILABLE" }, data: { status: "WON", playId: play.id, customerId: play.customerId, wonAt: new Date() } });
  if (!given.count) throw new ChestError("Ese premio ya no está libre.");
}

/** El dueño anula un premio: vuelve a estar en juego. */
export async function returnPrize(id: number) {
  if ((await handledKeys([id])).size) throw new ChestError("Ese premio ya está empacado o enviado. Regrésalo primero en Empaque.");
  const back = await prisma.gamePrize.updateMany({ where: { id, status: "WON" }, data: { ...FREE } });
  if (!back.count) throw new ChestError("Ese premio ya había regresado.");
}
