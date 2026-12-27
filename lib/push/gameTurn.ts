import type { GameTable } from "@prisma/client";
import prisma from "@/lib/prisma";
import { GAMES, gameOf } from "@/lib/chests/rules";
import { messageFor } from "@/lib/push/rules";
import { deliver, pushConfigured, PUSH_TARGET_SELECT, type PushTarget } from "@/lib/push/send";
import { getPushSettings } from "@/lib/push/settings";

/**
 * «¡Te toca!» (dueño 2026-12-25): en cuanto tiene lugar en la mesa que sigue le llega a sus teléfonos y lo lleva a /juegos, donde entra. A quien tiene
 * cuenta con notificaciones y a quien tocó «Avísame cuando me toque» (`PushSubscription.customerId`). Una sola vez por persona y mesa
 * (PushNotice). Se apaga en Studio → Notificaciones → Automáticas.
 */

const TTL_S = 10 * 60;

export async function notifyTurn(table: Pick<GameTable, "id" | "game">, customerIds: number[]) {
  if (!pushConfigured() || !customerIds.length || !(await getPushSettings()).game.enabled) return;
  const identities = await prisma.customerIdentity.findMany({ where: { customerId: { in: customerIds }, key: { startsWith: "u:" } }, select: { key: true, customerId: true } });
  const customerOfUser = new Map(identities.map((i) => [Number(i.key.slice(2)), i.customerId]));
  const subs = await prisma.pushSubscription.findMany({
    where: { OR: [{ userId: { in: Array.from(customerOfUser.keys()) }, topics: { isEmpty: false } }, { customerId: { in: customerIds } }] },
    select: { ...PUSH_TARGET_SELECT, customerId: true },
  });
  const byCustomer = new Map<number, PushTarget[]>();
  for (const { customerId, ...target } of subs) {
    const who = customerOfUser.get(target.userId ?? 0) ?? customerId!;
    byCustomer.set(who, [...(byCustomer.get(who) ?? []), target]);
  }
  // La llave se aparta primero: si lo sacan y lo regresan a la misma mesa, no se le repite.
  const targets: PushTarget[] = [];
  for (const [customerId, mine] of Array.from(byCustomer)) {
    const fresh = await prisma.pushNotice.createMany({ data: [{ key: `juego:${table.id}:${customerId}`, userId: mine[0].userId ?? 0 }], skipDuplicates: true });
    if (fresh.count) targets.push(...mine);
  }
  if (!targets.length) return;
  const game = GAMES[gameOf(table.game)].name;
  const message = {
    title: "¡Te toca! 🎮",
    body: `Ya tienes lugar en «${game.es}». Entra: Ohara la empieza en un momento.`,
    titleEn: "Your turn! 🎮",
    bodyEn: `You have a spot in “${game.en}”. Jump in: Ohara starts it in a moment.`,
  };
  const campaign = await prisma.pushCampaign.create({ data: { kind: "game", ...message, url: "/juegos", audience: "game", targeted: targets.length } });
  const result = await deliver(campaign.id, targets, (target) => ({ ...messageFor(target.lang, message), url: "/juegos", tag: "juego" }), { ttlSec: TTL_S, urgency: "high", topic: "juego" });
  await prisma.pushCampaign.update({ where: { id: campaign.id }, data: { ...result, status: "sent", finishedAt: new Date() } });
}

/** Ligar este teléfono (ya con notificaciones) a quien va a jugar; null = desligarlo. */
export async function followTurn(endpoint: unknown, customerId: number | null) {
  if (typeof endpoint !== "string" || !endpoint) return false;
  return (await prisma.pushSubscription.updateMany({ where: { endpoint }, data: { customerId } })).count > 0;
}

/** Quiénes tienen notificaciones que les avisarían. */
export async function reachable(people: { id: number; userIds: number[] }[]) {
  const subs = await prisma.pushSubscription.findMany({
    where: { OR: [{ userId: { in: people.flatMap((p) => p.userIds) }, topics: { isEmpty: false } }, { customerId: { in: people.map((p) => p.id) } }] },
    select: { userId: true, customerId: true },
  });
  const users = new Set(subs.map((s) => s.userId));
  const customers = new Set(subs.map((s) => s.customerId));
  return new Set(people.filter((p) => customers.has(p.id) || p.userIds.some((id) => users.has(id))).map((p) => p.id));
}
