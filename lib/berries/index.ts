import { zoneOr } from "@/lib/time/shopZone";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { getUsdMxnRate } from "@/lib/fx/usdMxn";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { isLiveOnline } from "@/lib/live-stream/types";
import type { Sale } from "@/lib/sales/center";
import { baseFor, missingOf, type LinkMissing } from "@/lib/shipping/links";
import {
  ADDRESS_BONUS,
  DAILY_BERRIES,
  DAILY_STREAK_BONUS,
  LINK_BONUS,
  LIVE_BERRIES,
  LIVE_CLAIM_HOURS,
  LIVE_STREAK_BONUS,
  LIVES_SINCE,
  MIN_MY_LIVE_MESSAGES,
  PURCHASE_HOLD_DAYS,
  STREAK_BONUS_COOLDOWN_DAYS,
  PURCHASES_SINCE,
  dailyStreak,
  mxDay,
  purchaseBerries,
} from "./rules";

/**
 * Berries: el estado de cuenta (BerryEntry) y las formas de ganar. Reglas y montos en ./rules.ts.
 * Todo es idempotente por `sourceKey`: correr la sincronización dos veces nunca da dos veces lo mismo.
 */

const PALMSTREET = "palmstreet";
const DAY_MS = 24 * 60 * 60 * 1000;
/** Lives con menos mensajes que esto no cuentan para la racha (pruebas, cortes de segundos). */
const MIN_LIVE_MESSAGES = 10;

export class BerryError extends Error {}
/** Entran al saldo pero no son ganados: una devolución, o lo que le quedó de una partida de póker (lo puso la gente, no Ohara). */
export const NOT_EARNED = ["refund", "bet_win"];

export type BerryInput = {
  amount: number;
  kind: string;
  sourceKey: string;
  label: string;
  availableAt?: Date;
  meta?: Prisma.InputJsonValue;
};

/** Da (o quita) Berries una sola vez por `sourceKey`. true = se creó ahora. */
export async function award(customerId: number, input: BerryInput): Promise<boolean> {
  try {
    await prisma.berryEntry.create({
      data: {
        customerId,
        amount: Math.trunc(input.amount),
        kind: input.kind,
        sourceKey: input.sourceKey.slice(0, 190),
        label: input.label.slice(0, 160),
        availableAt: input.availableAt ?? new Date(),
        meta: input.meta,
      },
    });
    return true;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return false;
    throw error;
  }
}

export type PalmstreetAccounts = { viewerKeys: string[]; userIds: string[]; names: string[] };

/** Cuentas de Palmstreet de un cliente (de sus identidades `ps:`). */
export function palmstreetAccounts(identities: { key: string; label: string }[]): PalmstreetAccounts {
  const viewerKeys: string[] = [];
  const userIds: string[] = [];
  const names = new Set<string>();
  for (const identity of identities) {
    if (!identity.key.startsWith("ps:")) continue;
    const viewerKey = identity.key.slice(3);
    viewerKeys.push(viewerKey);
    if (viewerKey.startsWith("name:")) names.add(viewerKey.slice(5));
    else userIds.push(viewerKey);
    const label = identity.label.trim().replace(/^@+/, "").toLowerCase();
    if (label) names.add(label);
  }
  return { viewerKeys, userIds, names: Array.from(names) };
}

/** La cuenta de Palmstreet que da nombre a sus llaves (la que tiene id; si no, la primera). */
export const primaryKeyOf = (ps: PalmstreetAccounts) => ps.userIds[0] ?? ps.viewerKeys[0] ?? null;

// ─── Compras ──────────────────────────────────────────────────────────────

/**
 * Compras → Berries. Cada venta da una sola vez (`sale:<llave>`); si la venta desaparece (Palmstreet la canceló o
 * reembolsó, Mystery devuelto) se le quitan (`void:<llave>`). El % es el de hoy (VIP o no).
 */
export async function syncPurchaseBerries(customerId: number, sales: Sale[], vip: boolean, options: { dryRun?: boolean } = {}) {
  const result = { added: 0, berries: 0 };
  const counted = sales.filter((sale) => new Date(sale.at) >= PURCHASES_SINCE && sale.flag !== "no_card");
  const needsFx = counted.some((sale) => sale.amountMxn === null && sale.amountUsd);
  const fx = needsFx ? await getUsdMxnRate().then((r) => r.rate).catch(() => null) : null;

  const existing = await prisma.berryEntry.findMany({
    where: { customerId, kind: { in: ["purchase", "purchase_void"] } },
    select: { sourceKey: true, amount: true, label: true, meta: true },
  });
  const have = new Set(existing.map((row) => row.sourceKey));
  const current = new Set<string>();

  for (const sale of counted) {
    const key = `sale:${sale.key}`;
    current.add(key);
    if (have.has(key)) continue;
    const mxn = sale.amountMxn ?? (sale.amountUsd && fx ? sale.amountUsd * fx : null);
    if (!mxn) continue;
    const amount = purchaseBerries(mxn, vip);
    if (amount <= 0) continue;
    result.added += 1;
    result.berries += amount;
    if (options.dryRun) continue;
    const at = new Date(sale.at);
    await award(customerId, {
      amount,
      kind: "purchase",
      sourceKey: key,
      label: `Compra · ${sale.title}`,
      availableAt: new Date(at.getTime() + PURCHASE_HOLD_DAYS * DAY_MS),
      meta: { channel: sale.channel, mxn: Math.round(mxn * 100) / 100, vip, at: sale.at },
    });
  }

  for (const row of existing) {
    if (!row.sourceKey.startsWith("sale:") || current.has(row.sourceKey)) continue;
    // Una compra de antes de PURCHASES_SINCE no se «cancela»: no cuenta (la quita el script, sin dejar rastro).
    const at = (row.meta as { at?: unknown } | null)?.at;
    if (typeof at === "string" && new Date(at) < PURCHASES_SINCE) continue;
    const voidKey = `void:${row.sourceKey.slice(5)}`;
    if (have.has(voidKey)) continue;
    result.berries -= row.amount;
    if (options.dryRun) continue;
    await award(customerId, {
      amount: -row.amount,
      kind: "purchase_void",
      sourceKey: voidKey,
      label: `Cancelada · ${row.label.replace(/^Compra · /, "")}`,
    });
  }
  return result;
}

// ─── Lives ────────────────────────────────────────────────────────────────

const liveLabel = (date: Date, timeZone?: string | null) =>
  new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: zoneOr(timeZone) }).format(date).replace(".", "");

export type LiveStreak = {
  streak: number;
  attended: number;
  onAirNow: boolean;
  attendedNow: boolean;
  /** Lives que ya cuentan y falta RECLAMAR (con su bono de racha); `until` = el primero que se pierde. */
  claimable: { lives: number; amount: number; until: string | null } | null;
};

type LiveClaim = { liveId: string; firstSeenAt: Date; run: number; bonus: number; until: Date | null };

/**
 * Lives: escribir en el chat da LIVE_BERRIES por live; la racha = lives seguidos en los que escribió (desde
 * LIVES_SINCE). Un live al aire en el que aún no escribe no rompe la racha. NO da nada: dice qué se puede reclamar
 * (dueño 2026-12-21: todo se reclama en /perfil); un live se pierde LIVE_CLAIM_HOURS después de terminar. La racha
 * cuenta la asistencia aunque no reclame.
 */
async function liveBerriesState(customerId: number, ps: PalmstreetAccounts, now = new Date()): Promise<{ state: LiveStreak; claims: LiveClaim[] }> {
  const primary = primaryKeyOf(ps);
  const empty = { state: { streak: 0, attended: 0, onAirNow: false, attendedNow: false, claimable: null }, claims: [] };
  if (!primary) return empty;

  const lives = await prisma.liveStreamLive.findMany({
    where: { platform: PALMSTREET, liveId: { not: LIVE_SANDBOX_LIVE_ID }, lastSeenAt: { gte: LIVES_SINCE } },
    select: { liveId: true, firstSeenAt: true, lastSeenAt: true, endedAt: true },
    orderBy: { firstSeenAt: "asc" },
  });
  if (!lives.length) return empty;
  const liveIds = lives.map((live) => live.liveId);
  const [busy, mine, given] = await Promise.all([
    prisma.liveStreamEvent.groupBy({
      by: ["liveId"],
      where: { platform: PALMSTREET, kind: "chat", liveId: { in: liveIds } },
      _count: { _all: true },
    }),
    prisma.liveStreamEvent.groupBy({
      by: ["liveId"],
      where: {
        platform: PALMSTREET,
        kind: "chat",
        liveId: { in: liveIds },
        OR: [
          ...(ps.userIds.length ? [{ userId: { in: ps.userIds } }] : []),
          ...(ps.names.length ? [{ userId: null, username: { in: ps.names, mode: "insensitive" as const } }] : []),
        ],
      },
      _count: { _all: true },
    }),
    prisma.berryEntry.findMany({ where: { customerId, kind: "live" }, select: { sourceKey: true } }),
  ]);
  const messages = new Map(busy.map((row) => [row.liveId, row._count._all]));
  // Cuenta con MIN_MY_LIVE_MESSAGES mensajes suyos; lo que ya se dio antes de la regla se queda.
  const givenLives = new Set(given.map((row) => row.sourceKey.split(":")[1]));
  const attended = new Set(
    mine
      .filter((row) => row._count._all >= MIN_MY_LIVE_MESSAGES || (row.liveId && givenLives.has(row.liveId)))
      .map((row) => row.liveId)
      .filter((id): id is string => Boolean(id)),
  );
  const nowMs = now.getTime();
  const real = lives.filter((live) => (messages.get(live.liveId) ?? 0) >= MIN_LIVE_MESSAGES || isLiveOnline(live, nowMs));

  let run = 0;
  const claims: LiveClaim[] = [];
  for (const live of real) {
    const online = isLiveOnline(live, nowMs);
    if (!attended.has(live.liveId)) {
      if (!online) run = 0;
      continue;
    }
    run += 1;
    if (givenLives.has(live.liveId)) continue;
    const until = online ? null : new Date((live.endedAt ?? live.lastSeenAt).getTime() + LIVE_CLAIM_HOURS * 60 * 60 * 1000);
    if (until && until.getTime() <= nowMs) continue;
    const step = LIVE_STREAK_BONUS[run];
    const bonus = step && !(await streakBonusPaidRecently(customerId, "live_streak", run, live.firstSeenAt, live.liveId)) ? step : 0;
    claims.push({ liveId: live.liveId, firstSeenAt: live.firstSeenAt, run, bonus, until });
  }
  const last = real[real.length - 1];
  const onAirNow = Boolean(last && isLiveOnline(last, nowMs));
  const untils = claims.map((c) => c.until).filter((d): d is Date => Boolean(d)).sort((a, b) => a.getTime() - b.getTime());
  return {
    state: {
      streak: run,
      attended: real.filter((live) => attended.has(live.liveId)).length,
      onAirNow,
      attendedNow: onAirNow && attended.has(last.liveId),
      claimable: claims.length
        ? { lives: claims.length, amount: claims.reduce((sum, c) => sum + LIVE_BERRIES + c.bonus, 0), until: untils[0]?.toISOString() ?? null }
        : null,
    },
    claims,
  };
}

export async function liveStreakOf(customerId: number, ps: PalmstreetAccounts) {
  return (await liveBerriesState(customerId, ps)).state;
}

/** «Reclamar» de los lives: da cada live pendiente (y su bono de racha) que no se ha perdido. `timeZone` = la de la
 * persona (solo para el texto «Viniste al live del 22 dic»). */
export async function claimLiveBerries(customerId: number, ps: PalmstreetAccounts, timeZone?: string | null) {
  const primary = primaryKeyOf(ps);
  if (!primary) throw new BerryError("Primero vincula tu cuenta de Palmstreet.");
  const { claims } = await liveBerriesState(customerId, ps);
  if (!claims.length) throw new BerryError("No tienes Berries de lives por reclamar.");
  let amount = 0;
  let bonus = 0;
  let best = 0;
  for (const claim of claims) {
    const ok = await award(customerId, {
      amount: LIVE_BERRIES,
      kind: "live",
      sourceKey: `live:${claim.liveId}:${primary}`,
      label: `Viniste al live del ${liveLabel(claim.firstSeenAt, timeZone)}`,
      availableAt: claim.firstSeenAt,
    });
    if (!ok) continue;
    amount += LIVE_BERRIES;
    if (claim.bonus) {
      const gave = await award(customerId, {
        amount: claim.bonus,
        kind: "live_streak",
        sourceKey: `live_streak:${claim.run}:${claim.liveId}:${primary}`,
        label: `Racha de ${claim.run} lives seguidos`,
        availableAt: claim.firstSeenAt,
      });
      if (gave) {
        amount += claim.bonus;
        bonus += claim.bonus;
        best = Math.max(best, claim.run);
      }
    }
  }
  if (!amount) throw new BerryError("Ya reclamaste estos Berries.");
  return { amount, bonus, streak: best };
}

/**
 * ¿Ya se le pagó el bono de esta racha (p. ej. «3 lives seguidos») en los últimos STREAK_BONUS_COOLDOWN_DAYS? Así romper
 * la racha a propósito y volver a empezar no paga otra vez los bonos chicos. `self` = la llave de ESTE bono (no cuenta).
 */
async function streakBonusPaidRecently(customerId: number, kind: "daily_streak" | "live_streak", step: number, at: Date, self: string) {
  const since = new Date(at.getTime() - STREAK_BONUS_COOLDOWN_DAYS * DAY_MS);
  const rows = await prisma.berryEntry.findMany({
    where: {
      customerId,
      kind,
      sourceKey: { startsWith: `${kind}:${step}:` },
      // live_streak guarda la hora del live en availableAt; daily_streak, cuando se reclamó.
      ...(kind === "live_streak" ? { availableAt: { gte: since, lte: at } } : { createdAt: { gte: since } }),
    },
    select: { sourceKey: true },
  });
  return rows.some((row) => !row.sourceKey.includes(`:${self}:`));
}

// ─── Diario y dirección ───────────────────────────────────────────────────

/**
 * Diario en la hora LOCAL de la persona (`timeZone` de su navegador; sin ella, la de la tienda). «Ya reclamó hoy» = ya
 * tiene un día igual o MÁS NUEVO que su hoy: cambiar la zona del teléfono para adelantarse no da otro diario (a lo más
 * se adelanta una vez y luego espera a que su día lo alcance).
 */
export async function dailyState(customerId: number, now = new Date(), timeZone?: string | null) {
  const rows = await prisma.berryEntry.findMany({
    where: { customerId, kind: "daily", createdAt: { gte: new Date(now.getTime() - 60 * DAY_MS) } },
    select: { meta: true },
  });
  const days = new Set(rows.map((row) => (row.meta as { day?: string } | null)?.day).filter((d): d is string => Boolean(d)));
  const today = mxDay(now, timeZone);
  const latest = Array.from(days).sort().pop() ?? null;
  const claimedToday = Boolean(latest && latest >= today);
  // Si su último diario «va adelante» (lo reclamó con otra zona), la racha cuenta desde ese día.
  return { today, claimedToday, streak: dailyStreak(days, claimedToday && latest ? latest : today), days };
}

/** «Reclamar» del día (una vez por día, en su hora local) + bono si con esto llega a 3, 7, 14 o 30 días seguidos. */
export async function claimDaily(customerId: number, primary: string, now = new Date(), timeZone?: string | null) {
  const before = await dailyState(customerId, now, timeZone);
  if (before.claimedToday) throw new BerryError("Ya reclamaste hoy. Vuelve mañana.");
  const today = before.today;
  const created = await award(customerId, {
    amount: DAILY_BERRIES,
    kind: "daily",
    sourceKey: `daily:${today}:${primary}`,
    label: "Entraste hoy",
    meta: { day: today },
  });
  if (!created) throw new BerryError("Ya reclamaste hoy. Vuelve mañana.");
  const { streak } = await dailyState(customerId, now, timeZone);
  const bonus = DAILY_STREAK_BONUS[streak];
  let bonusGiven = 0;
  if (bonus && !(await streakBonusPaidRecently(customerId, "daily_streak", streak, now, today))) {
    const ok = await award(customerId, {
      amount: bonus,
      kind: "daily_streak",
      sourceKey: `daily_streak:${streak}:${today}:${primary}`,
      label: `Racha de ${streak} días seguidos`,
    });
    if (ok) bonusGiven = bonus;
  }
  return { amount: DAILY_BERRIES + bonusGiven, streak, bonus: bonusGiven };
}

/**
 * ¿Su dirección ya sirve para la guía? La MISMA regla que «Mis direcciones» en /envio y su link (`missingOf`):
 * quién recibe, calle con número, teléfono, colonia oficial de su C.P. y correo (dueño 2026-12-21: antes bastaban
 * teléfono y C.P. y daba los Berries con la colonia y el correo sin confirmar).
 * `missing` vacío y `complete: false` = no tenemos nada suyo.
 */
export async function addressCheck(ps: PalmstreetAccounts): Promise<{ complete: boolean; missing: LinkMissing[] }> {
  let best: LinkMissing[] | null = null;
  for (const key of ps.viewerKeys) {
    const base = await baseFor(key).catch(() => null);
    if (!base) continue;
    const missing = missingOf(base.address, base.coloniaKnown);
    if (!missing.length) return { complete: true, missing };
    if (!best || missing.length < best.length) best = missing;
  }
  return { complete: false, missing: best ?? [] };
}

export async function hasAddress(ps: PalmstreetAccounts) {
  return (await addressCheck(ps)).complete;
}

export async function claimAddress(customerId: number, ps: PalmstreetAccounts) {
  const primary = primaryKeyOf(ps);
  if (!primary) throw new BerryError("Primero vincula tu cuenta de Palmstreet.");
  if (!(await hasAddress(ps))) throw new BerryError("Primero completa tu dirección de envío en /envio.");
  const created = await award(customerId, {
    amount: ADDRESS_BONUS,
    kind: "address",
    sourceKey: `address:${primary}`,
    label: "Dejaste tu dirección de envío",
  });
  if (!created) throw new BerryError("Ya reclamaste estos Berries.");
  return { amount: ADDRESS_BONUS };
}

/** «Reclamar» de vincular Palmstreet: una sola vez por cliente (también a quien el dueño unió a mano). */
export async function claimLinkBonus(customerId: number, ps: PalmstreetAccounts, username: string) {
  const primary = primaryKeyOf(ps);
  if (!primary) throw new BerryError("Primero vincula tu cuenta de Palmstreet.");
  const already = await prisma.berryEntry.count({ where: { customerId, kind: "link" } });
  if (already) throw new BerryError("Ya reclamaste estos Berries.");
  const created = await award(customerId, {
    amount: LINK_BONUS,
    kind: "link",
    sourceKey: `link:${primary}`,
    label: `Vinculaste @${username}`,
  });
  if (!created) throw new BerryError("Ya reclamaste estos Berries.");
  return { amount: LINK_BONUS };
}

// ─── Saldo ────────────────────────────────────────────────────────────────

function happenedAt(row: { kind: string; createdAt: Date; availableAt: Date; meta: unknown }) {
  const at = (row.meta as { at?: unknown } | null)?.at;
  if (row.kind === "purchase" && typeof at === "string" && !Number.isNaN(Date.parse(at))) return new Date(at);
  if (row.kind === "live" || row.kind === "live_streak") return row.availableAt;
  return row.createdAt;
}

export type BerryMove = { id: number; amount: number; kind: string; label: string; at: string; pending: boolean; availableAt: string };

export async function berryStatement(customerId: number, now = new Date(), take = 60) {
  const [available, pending, moves, sourceKeys] = await Promise.all([
    prisma.berryEntry.aggregate({ where: { customerId, availableAt: { lte: now } }, _sum: { amount: true } }),
    prisma.berryEntry.aggregate({ where: { customerId, availableAt: { gt: now } }, _sum: { amount: true } }),
    prisma.berryEntry.findMany({
      where: { customerId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take,
      select: { id: true, amount: true, kind: true, label: true, createdAt: true, availableAt: true, meta: true },
    }),
    prisma.berryEntry.findMany({ where: { customerId, kind: { in: ["link", "address"] } }, select: { kind: true } }),
  ]);
  const earned = await prisma.berryEntry.aggregate({ where: { customerId, amount: { gt: 0 }, kind: { notIn: NOT_EARNED } }, _sum: { amount: true } });
  return {
    balance: available._sum.amount ?? 0,
    pending: pending._sum.amount ?? 0,
    earned: earned._sum.amount ?? 0,
    claimed: { link: sourceKeys.some((r) => r.kind === "link"), address: sourceKeys.some((r) => r.kind === "address") },
    // Fecha de lo que pasó (la compra, el live), no de cuándo se anotó.
    moves: moves
      .map(
        (row): BerryMove => ({
          id: row.id,
          amount: row.amount,
          kind: row.kind,
          label: row.label,
          at: happenedAt(row).toISOString(),
          pending: row.availableAt > now,
          availableAt: row.availableAt.toISOString(),
        })
      )
      .sort((a, b) => b.at.localeCompare(a.at) || b.id - a.id),
  };
}

// ─── Studio: recompensas y estado de cuenta de una persona (dueño 2026-12-21) ───

export type OwnerRewardStatus = {
  balance: number;
  pending: number;
  /** Bono de vincular: ya lo tocó o le falta tocar «Reclamar». */
  link: "claimed" | "ready";
  /** claimed = ya reclamó · ready = completa, falta tocar «Reclamar» · missing = le falta algo · none = no tenemos nada. */
  address: { state: "claimed" | "ready" | "missing" | "none"; missing: LinkMissing[] };
  daily: { streak: number; claimedToday: boolean; last: string | null };
  lives: { streak: number; attended: number; claimable: number };
};

/** Lo de una persona para Studio (solo lectura: no da nada). */
export async function rewardStatusOf(customerId: number, now = new Date()): Promise<OwnerRewardStatus> {
  const identities = await prisma.customerIdentity.findMany({ where: { customerId }, select: { key: true, label: true } });
  const ps = palmstreetAccounts(identities);
  const [available, pending, claimed, address, daily, lives] = await Promise.all([
    prisma.berryEntry.aggregate({ where: { customerId, availableAt: { lte: now } }, _sum: { amount: true } }),
    prisma.berryEntry.aggregate({ where: { customerId, availableAt: { gt: now } }, _sum: { amount: true } }),
    prisma.berryEntry.findMany({ where: { customerId, kind: { in: ["link", "address"] } }, select: { kind: true } }),
    ps.viewerKeys.length ? addressCheck(ps).catch(() => ({ complete: false, missing: [] as LinkMissing[] })) : null,
    dailyState(customerId, now),
    ps.viewerKeys.length ? liveStreakOf(customerId, ps).catch(() => null) : null,
  ]);
  const has = (kind: string) => claimed.some((row) => row.kind === kind);
  const days = Array.from(daily.days).sort();
  return {
    balance: available._sum.amount ?? 0,
    pending: pending._sum.amount ?? 0,
    link: has("link") ? "claimed" : "ready",
    address: has("address")
      ? { state: "claimed", missing: [] }
      : address?.complete
        ? { state: "ready", missing: [] }
        : address?.missing.length
          ? { state: "missing", missing: address.missing }
          : { state: "none", missing: [] },
    daily: { streak: daily.streak, claimedToday: daily.claimedToday, last: days[days.length - 1] ?? null },
    lives: { streak: lives?.streak ?? 0, attended: lives?.attended ?? 0, claimable: lives?.claimable?.amount ?? 0 },
  };
}

export const BERRY_KIND_LABEL: Record<string, string> = {
  purchase: "Compras",
  purchase_void: "Compras canceladas",
  link: "Vincular Palmstreet",
  address: "Dirección de envío",
  daily: "Entrar cada día",
  daily_streak: "Racha de días",
  live: "Lives",
  live_streak: "Racha de lives",
  game: "Juegos",
  bet: "Póker: lo que puso",
  bet_win: "Póker: con lo que salió",
  adjust: "Ajuste tuyo",
  redeem: "Canjes",
  refund: "Canje cancelado",
  expire: "Vencidos",
};

export type OwnerBerryMove = {
  id: number;
  at: string;
  amount: number;
  kind: string;
  label: string;
  /** Aún «en camino» (compra reciente). */
  pending: boolean;
  availableAt: string;
  /** Total (disponibles + en camino) después de este movimiento. */
  total: number;
};

/** Estado de cuenta completo de una persona: cada movimiento, por qué y cómo fue subiendo. */
export async function ownerBerryHistory(customerId: number) {
  const now = new Date();
  const [customer, rows, status] = await Promise.all([
    prisma.customer.findUnique({ where: { id: customerId }, select: { id: true, name: true, avatarUrl: true } }),
    prisma.berryEntry.findMany({
      where: { customerId },
      select: { id: true, amount: true, kind: true, label: true, createdAt: true, availableAt: true, meta: true },
    }),
    rewardStatusOf(customerId, now),
  ]);
  if (!customer) throw new BerryError("Ese cliente no existe.");
  const ordered = rows
    .map((row) => ({ row, at: happenedAt(row) }))
    .sort((a, b) => a.at.getTime() - b.at.getTime() || a.row.id - b.row.id);
  let total = 0;
  const moves: OwnerBerryMove[] = ordered.map(({ row, at }) => {
    total += row.amount;
    return {
      id: row.id,
      at: at.toISOString(),
      amount: row.amount,
      kind: row.kind,
      label: row.label,
      pending: row.availableAt > now,
      availableAt: row.availableAt.toISOString(),
      total,
    };
  });
  const byKindMap = new Map<string, { kind: string; label: string; amount: number; count: number }>();
  for (const row of rows) {
    const item = byKindMap.get(row.kind) ?? { kind: row.kind, label: BERRY_KIND_LABEL[row.kind] ?? row.kind, amount: 0, count: 0 };
    item.amount += row.amount;
    item.count += 1;
    byKindMap.set(row.kind, item);
  }
  return {
    customer,
    status,
    earned: rows.filter((r) => r.amount > 0 && !NOT_EARNED.includes(r.kind)).reduce((sum, r) => sum + r.amount, 0),
    redeemed: -rows.filter((r) => r.kind === "redeem" || r.kind === "refund").reduce((sum, r) => sum + r.amount, 0),
    byKind: Array.from(byKindMap.values()).sort((a, b) => b.amount - a.amount),
    moves: moves.reverse(),
  };
}
