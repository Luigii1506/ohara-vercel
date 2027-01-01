import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { newCode } from "@/lib/chests/codes";
import { ChestError } from "@/lib/chests/errors";
import { takeBackBerries } from "@/lib/chests/pay";
import { takeBackPrizes } from "@/lib/chests/prizes";
import { fichasOf, fichasPerUnit, listedProducts } from "@/lib/chests/fichaProducts";
import { FICHA_DAYS, FICHA_SOURCES, productKey, type ChestSource, type GameKey } from "@/lib/chests/rules";
import { readSala } from "@/lib/chests/plan";
import { ensureCustomers, liveCustomerId } from "@/lib/customers";
import { viewerKeyOf } from "@/lib/live-assistant/chat";
import { sandboxLiveId, LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { isPlatformVoided } from "@/lib/live-stream/types";

/**
 * Las fichas (dueño 2026-12-27): cada sobre que se compra en Palmstreet da una, sola (cuántas da cada producto: lib/chests/fichaProducts.ts). Sirve para cualquier juego, no depende de si la orden ya
 * se despachó, se guarda para otros lives, vence a los 30 días y se gasta al empezar el juego. Una orden cancelada se lleva las suyas.
 * Por dentro es un `ChestPlay` sin jugar.
 */

/** De aquí en adelante; lo comprado antes no trae ficha. */
const FICHAS_SINCE = new Date("2026-12-27T14:00:00Z");

const cutoff = () => new Date(Date.now() - FICHA_DAYS * 24 * 3600_000);
/** Una ficha que todavía sirve. */
export const goodFicha = (): Prisma.ChestPlayWhereInput => ({ status: "READY", source: { in: FICHA_SOURCES }, voidedAt: null, createdAt: { gte: cutoff() } });

export type NewPlay = { game: GameKey; customerId: number; name: string; source: ChestSource; sourceKey: string; orderId?: number; liveId: string | null; createdAt?: Date; tableId?: number };
/** null = eso ya tenía la suya (dos lotes a la vez). */
export async function createPlay(input: NewPlay) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await prisma.chestPlay.create({ data: { ...input, code: newCode() } });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
      if (await prisma.chestPlay.findUnique({ where: { sourceKey: input.sourceKey }, select: { id: true } })) return null;
      // Chocó el código (rarísimo): otro.
    }
  }
  throw new ChestError("No se pudo crear la ficha. Intenta otra vez.");
}

/**
 * Quien gana su mesa conserva su ficha (dueño 2026-12-31). La que jugó queda como partida, con su lugar y sus Berries, y se le hace otra igual: de la misma
 * compra (si se cancela, también se va) y con la misma fecha para vencer. Solo si gastó una de verdad; repetirlo no da dos.
 */
const KEPT = "gano:";
export const isKept = (sourceKey: string) => sourceKey.startsWith(KEPT);
export async function keepFichas(tx: Prisma.TransactionClient, playIds: number[]) {
  const won = await tx.chestPlay.findMany({ where: { id: { in: playIds }, source: { in: FICHA_SOURCES }, voidedAt: null }, select: { id: true, customerId: true, name: true, source: true, orderId: true, liveId: true, createdAt: true } });
  for (const { id, ...play } of won) await tx.chestPlay.createMany({ data: { ...play, game: "cofres", sourceKey: `${KEPT}${id}`, code: newCode() }, skipDuplicates: true });
}

const ordersWhere = (): Prisma.LiveStreamOrderWhereInput => {
  const since = cutoff();
  return { platform: "palmstreet", createdAt: { gte: since > FICHAS_SINCE ? since : FICHAS_SINCE }, liveId: sandboxLiveId() ?? { not: LIVE_SANDBOX_LIVE_ID } };
};

/** Las fichas de las compras que todavía no las tienen. Se puede repetir: nunca da dos por el mismo sobre. */
export async function issueFichas() {
  const [{ products }, orders] = await Promise.all([
    readSala(),
    prisma.liveStreamOrder.findMany({
      where: { ...ordersWhere(), status: { not: "REJECTED" } },
      select: { id: true, liveId: true, userId: true, username: true, avatarUrl: true, productName: true, productId: true, priceCents: true, quantity: true, createdAt: true, platformStatus: true, paymentStatus: true },
    }),
  ]);
  const good = orders.filter((o) => fichasOf(o, products) > 0 && !isPlatformVoided(o));
  if (!good.length) return 0;
  const made = new Map((await prisma.chestPlay.groupBy({ by: ["orderId"], where: { orderId: { in: good.map((o) => o.id) }, NOT: { sourceKey: { startsWith: KEPT } } }, _count: { _all: true } })).map((g) => [g.orderId, g._count._all]));
  const units = (o: (typeof good)[number]) => fichasOf(o, products);
  const todo = good.filter((o) => (made.get(o.id) ?? 0) < units(o));
  if (!todo.length) return 0;
  const customers = await ensureCustomers(todo.map((o) => ({ key: `ps:${viewerKeyOf(o)}`, label: o.username, avatarUrl: o.avatarUrl })));
  let count = 0;
  for (const order of todo) {
    const customerId = customers.get(`ps:${viewerKeyOf(order)}`);
    if (!customerId) continue;
    for (let n = 0; n < units(order); n += 1)
      // Vence a los 30 días de la compra.
      if (await createPlay({ game: "cofres", customerId, name: order.username.replace(/^@+/, ""), source: "purchase", sourceKey: `order:${order.id}:${n}`, orderId: order.id, liveId: order.liveId, createdAt: order.createdAt })) count += 1;
  }
  return count;
}

/** Compra cancelada o reembolsada en Palmstreet: sus fichas ya no sirven y lo que ganó con ellas se quita. */
export async function voidCancelledPlays() {
  const plays = await prisma.chestPlay.findMany({ where: { orderId: { not: null }, voidedAt: null, createdAt: { gte: new Date(Date.now() - 60 * 24 * 3600_000) } }, select: { id: true, orderId: true } });
  if (!plays.length) return 0;
  const orders = await prisma.liveStreamOrder.findMany({ where: { id: { in: Array.from(new Set(plays.map((p) => p.orderId!))) } }, select: { id: true, platformStatus: true, paymentStatus: true } });
  // También la que el dueño borró de la fila.
  const good = new Set(orders.filter((o) => !isPlatformVoided(o)).map((o) => o.id));
  const ids = plays.filter((p) => !good.has(p.orderId!)).map((p) => p.id);
  if (!ids.length) return 0;
  const { count } = await prisma.chestPlay.updateMany({ where: { id: { in: ids } }, data: { voidedAt: new Date() } });
  await takeBackPrizes(ids);
  await takeBackBerries(ids);
  return count;
}

// ─── Lo que hace el dueño ─────────────────────────────────────────────────

/** Fichas para quien él elija: son suyas, no lo sientan en ninguna mesa. Regresa cuáles, para «Deshacer». */
export async function giftFichas(rawIds: unknown, rawCount: unknown = 1) {
  const count = Math.min(10, Math.max(1, Math.floor(Number(rawCount)) || 1));
  const asked = (Array.isArray(rawIds) ? rawIds : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 50);
  const ids = Array.from(new Set((await Promise.all(asked.map((id) => liveCustomerId(id)))).filter((id): id is number => Boolean(id))));
  if (!ids.length) throw new ChestError("Elige a quién se la das.");
  const given: number[] = [];
  for (const person of await prisma.customer.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, identities: { where: { key: { startsWith: "ps:" } }, select: { label: true }, take: 1 } } }))
    for (let n = 0; n < count; n += 1) {
      const play = await createPlay({ game: "cofres", customerId: person.id, name: (person.identities[0]?.label ?? person.name).replace(/^@+/, ""), source: "extra", sourceKey: `gift:${randomUUID()}`, liveId: null });
      if (play) given.push(play.id);
    }
  return given;
}

/** «Deshacer»: quita las que se acaban de dar, aunque la sala ya lo haya sentado con una; la que ya se está jugando se queda. */
export async function takeBackFichas(ids: number[]) {
  const filling = await prisma.gameTable.findMany({ where: { status: "WAITING", mode: "fila" }, select: { id: true } });
  const { count } = await prisma.chestPlay.updateMany({
    where: { id: { in: ids.slice(0, 500) }, source: "extra", status: "READY", voidedAt: null, OR: [{ tableId: null }, { tableId: { in: filling.map((t) => t.id) } }] },
    data: { voidedAt: new Date() },
  });
  if (!count) throw new ChestError("Ya las está usando: no se pueden quitar.");
}

/** La que se da sola al poner a mano a alguien sin fichas (dueño 2026-12-28): se gasta al jugar como cualquiera, y si lo quitas antes, se va. */
const HAND = "mano:";
export const giveByHand = (person: { customerId: number; name: string }) => createPlay({ game: "cofres", customerId: person.customerId, name: person.name, source: "extra", sourceKey: `${HAND}${randomUUID()}`, liveId: null });
/** Las que se dieron al armar un juego rápido que se canceló: solo esas, por si tiene otra dada para una mesa. */
export const dropGiven = (playIds: number[]) => prisma.chestPlay.updateMany({ where: { id: { in: playIds }, sourceKey: { startsWith: HAND }, status: "READY", tableId: null, voidedAt: null }, data: { voidedAt: new Date() } });
export const takeByHand = (customerId: number) => prisma.chestPlay.updateMany({ where: { customerId, sourceKey: { startsWith: HAND }, status: "READY", tableId: null, voidedAt: null }, data: { voidedAt: new Date() } });

/** Quitarle UNA: primero de las que dio el dueño y luego de su compra más nueva. Regresa cuál, para «Deshacer». */
export async function takeFicha(rawId: unknown) {
  const mine = await prisma.chestPlay.findMany({ where: { customerId: Math.floor(Number(rawId)) || 0, tableId: null, ...goodFicha() }, orderBy: { id: "desc" }, select: { id: true, source: true } });
  const ficha = mine.find((p) => p.source === "extra") ?? mine[0];
  const taken = ficha ? await prisma.chestPlay.updateMany({ where: { id: ficha.id, status: "READY", tableId: null, voidedAt: null }, data: { voidedAt: new Date() } }) : null;
  if (!taken?.count) throw new ChestError("No tiene fichas libres. Si está en una mesa, primero sácalo de ella.");
  return ficha!.id;
}

/** Regresar lo que se quitó; lo de una compra cancelada no vuelve. */
export async function restorePlay(id: number) {
  const play = await prisma.chestPlay.findFirst({ where: { id, status: "READY", voidedAt: { not: null } } });
  if (!play) throw new ChestError("Esa ficha ya no se puede regresar.");
  const order = play.orderId ? await prisma.liveStreamOrder.findUnique({ where: { id: play.orderId }, select: { platformStatus: true, paymentStatus: true } }) : null;
  if (order && isPlatformVoided(order)) throw new ChestError("Esa compra se canceló en Palmstreet: su ficha no puede regresar.");
  await prisma.chestPlay.update({ where: { id }, data: { voidedAt: null } });
}

export type FichaProduct = { key: string; name: string; on: boolean; orders: number; /** Cuántas da cada unidad; varias = depende de la opción que compren. */ gives: number[] };
/** Los de la lista y lo que vendiste en los últimos 30 días, y cuántas fichas da cada uno. */
export async function fichaProducts(): Promise<FichaProduct[]> {
  const [{ products }, sold] = await Promise.all([
    readSala(),
    prisma.liveStreamOrder.groupBy({ by: ["productName"], where: { ...ordersWhere(), createdAt: { gte: cutoff() } }, _count: { _all: true }, _max: { createdAt: true } }),
  ]);
  // Cómo da de aquí en adelante, no cómo dio antes.
  const now = new Date();
  const byKey = new Map<string, FichaProduct & { at: number }>();
  for (const { name, gives } of listedProducts()) {
    const key = productKey(name);
    byKey.set(key, { key, name, gives: gives.map((n) => Math.max(1, n)), on: products[key] ?? gives.some((n) => n > 0), orders: 0, at: 0 });
  }
  for (const row of sold) {
    const key = productKey(row.productName);
    const at = row._max.createdAt?.getTime() ?? 0;
    const before = byKey.get(key);
    const order = { productName: row.productName, quantity: 1, createdAt: now };
    if (!before) byKey.set(key, { key, name: row.productName.trim(), on: fichasPerUnit(order, products) > 0, orders: row._count._all, gives: [fichasPerUnit(order, { [key]: true })], at });
    else Object.assign(before, { orders: before.orders + row._count._all, ...(at > before.at ? { name: row.productName.trim(), at } : {}) });
  }
  return Array.from(byKey.values()).sort((a, b) => Number(b.on) - Number(a.on) || b.orders - a.orders).map(({ at: _at, ...p }) => p);
}

/** Apagar un producto: las fichas que dio y nadie ha usado se borran (si lo prendes otra vez, vuelven). */
export async function dropFichasOf(key: string) {
  const orders = (await prisma.liveStreamOrder.findMany({ where: ordersWhere(), select: { id: true, productName: true } })).filter((o) => productKey(o.productName) === key);
  await prisma.chestPlay.deleteMany({ where: { orderId: { in: orders.map((o) => o.id) }, source: "purchase", status: "READY", tableId: null, voidedAt: null } });
}
