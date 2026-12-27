import prisma from "@/lib/prisma";
import { gamesOnline, liveNow } from "@/lib/chests/onair";
import { gameOf, isTableGame } from "@/lib/chests/rules";

/**
 * Los turnos (`ChestPlay` sin jugar) que le sirven ahorita a alguien (dueño 2026-12-27: «la ficha está implícita en la fila de compra»):
 *   · De compra: solo en el live donde compró. En los juegos de mesa, además, mientras su orden siga en la fila.
 *   · Puesto por el dueño en un juego de mesa: también es de ese live.
 *   · Links, desempates y los de un juego de una persona que dio el dueño: siempre.
 * Lo que ya está en una tanda o a medias cuenta siempre.
 */
export async function openPlays(customerId: number) {
  const plays = await prisma.chestPlay.findMany({ where: { customerId, voidedAt: null, status: { not: "DONE" } }, orderBy: { id: "asc" }, omit: { log: true, setup: true } });
  const table = (p: { game: string }) => isTableGame(gameOf(p.game));
  const ofLive = new Set(plays.filter((p) => p.status === "READY" && p.tableId === null && (p.source === "purchase" || (p.source === "extra" && table(p)))).map((p) => p.id));
  if (!ofLive.size) return plays;
  const [online, liveId] = await Promise.all([gamesOnline(), liveNow()]);
  const here = plays.filter((p) => ofLive.has(p.id) && online && p.liveId === liveId);
  const orderIds = here.flatMap((p) => (p.source === "purchase" && table(p) && p.orderId ? [p.orderId] : []));
  const queued = new Set(orderIds.length ? (await prisma.liveStreamOrder.findMany({ where: { id: { in: orderIds }, status: "PENDING" }, select: { id: true } })).map((o) => o.id) : []);
  const good = new Set(here.filter((p) => p.source === "extra" || !table(p) || queued.has(p.orderId!)).map((p) => p.id));
  return plays.filter((p) => !ofLive.has(p.id) || good.has(p.id));
}
