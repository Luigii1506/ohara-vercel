import prisma from "@/lib/prisma";
import { addressCheck, dailyState, liveStreakOf, palmstreetAccounts } from "@/lib/berries";
import { fichasOf } from "@/lib/chests";
import { ADDRESS_BONUS, DAILY_BERRIES, LINK_BONUS } from "@/lib/berries/rules";

/**
 * «Tienes Berries por reclamar» (dueño 2026-12-22: como todo se reclama en /perfil, avisarle a la persona en el menú
 * para que entre). Versión LIGERA de lo que calcula el perfil: solo lo que ya ganó y le falta tocar. No da nada ni
 * sincroniza compras (eso lo hace /perfil al abrir).
 *
 *   daily   = no ha reclamado el de hoy (+5; se pierde al terminar el día)
 *   lives   = lives a los que vino sin reclamar (se pierden 48 h después de cada live: `until`)
 *   link    = ya vinculó Palmstreet y no ha tocado su bono
 *   address = su dirección ya está completa y no ha tocado su bono
 *
 * Sin Palmstreet vinculado no puede reclamar nada: `linked: false` (el menú le invita a vincular, sin punto dorado).
 */

export type PendingRewardKind = "daily" | "lives" | "link" | "address";
export type PendingReward = { kind: PendingRewardKind; amount: number; count?: number; until?: string | null };
/** `balance` = Berries disponibles (el mismo saldo de /perfil) y `fichas` = las de los juegos: los dos siempre a la vista en la barra (dueño 2026-12-31). */
export type PendingRewards = { linked: boolean; items: PendingReward[]; total: number; linkBonus: number; balance: number; fichas: number };

const NONE: PendingRewards = { linked: false, items: [], total: 0, linkBonus: LINK_BONUS, balance: 0, fichas: 0 };

export async function pendingRewardsFor(userId: number, now = new Date(), timeZone?: string | null): Promise<PendingRewards> {
  const own = await prisma.customerIdentity.findUnique({ where: { key: `u:${userId}` }, select: { customerId: true } });
  if (!own) return NONE;
  const customerId = own.customerId;
  const [identities, fichas, available] = await Promise.all([
    prisma.customerIdentity.findMany({
      where: { customerId, key: { startsWith: "ps:" } },
      select: { key: true, label: true },
    }),
    fichasOf(customerId),
    prisma.berryEntry.aggregate({ where: { customerId, availableAt: { lte: now } }, _sum: { amount: true } }),
  ]);
  const balance = available._sum.amount ?? 0;
  if (!identities.length) return { ...NONE, balance, fichas };
  const ps = palmstreetAccounts(identities);

  const [daily, claimed, address, lives] = await Promise.all([
    dailyState(customerId, now, timeZone),
    prisma.berryEntry.findMany({ where: { customerId, kind: { in: ["link", "address"] } }, select: { kind: true } }),
    addressCheck(ps).catch(() => ({ complete: false, missing: [] })),
    liveStreakOf(customerId, ps).catch(() => null),
  ]);
  const has = (kind: string) => claimed.some((row) => row.kind === kind);

  const items: PendingReward[] = [];
  // Lo que se pierde primero, primero.
  if (lives?.claimable?.amount)
    items.push({ kind: "lives", amount: lives.claimable.amount, count: lives.claimable.lives, until: lives.claimable.until });
  if (!daily.claimedToday) items.push({ kind: "daily", amount: DAILY_BERRIES });
  if (!has("link")) items.push({ kind: "link", amount: LINK_BONUS });
  if (!has("address") && address.complete) items.push({ kind: "address", amount: ADDRESS_BONUS });

  return { linked: true, items, total: items.reduce((sum, item) => sum + item.amount, 0), linkBonus: LINK_BONUS, balance, fichas };
}
