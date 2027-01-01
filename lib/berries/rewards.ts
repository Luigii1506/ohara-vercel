import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { liveCustomerId } from "@/lib/customers";
import { BerryError, NOT_EARNED } from "./index";
import { weekStartMx } from "@/lib/tienda/ranking";

/**
 * Tienda de canje (/canje, dueño 2026-12-21): premios que el dueño da de alta en Studio → Berries. Canjear descuenta
 * los Berries al instante (con candado por persona: nunca gasta dos veces el mismo saldo) y el canje entra a
 * Pedidos → Empaque como venta `reward:<id>` (lib/sales/center.ts), igual que Mystery y Carpeta.
 * Cancelar (dueño) = le regresan los Berries y vuelve la existencia.
 */

const INACTIVE_MS = 365 * 24 * 60 * 60 * 1000;

export type RewardRow = {
  id: number;
  name: string;
  description: string | null;
  imageUrl: string | null;
  cost: number;
  stock: number | null;
  active: boolean;
  sortOrder: number;
  redeemed: number;
};

export type RedemptionStatus = "ACTIVE" | "CANCELLED";

export async function listRewards(opts: { all?: boolean } = {}): Promise<RewardRow[]> {
  const [rows, counts] = await Promise.all([
    prisma.berryReward.findMany({
      where: opts.all ? {} : { active: true },
      orderBy: [{ sortOrder: "asc" }, { cost: "asc" }, { id: "asc" }],
    }),
    prisma.berryRedemption.groupBy({ by: ["rewardId"], where: { status: "ACTIVE" }, _count: { _all: true } }),
  ]);
  const redeemed = new Map(counts.map((row) => [row.rewardId, row._count._all]));
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    imageUrl: row.imageUrl,
    cost: row.cost,
    stock: row.stock,
    active: row.active,
    sortOrder: row.sortOrder,
    redeemed: redeemed.get(row.id) ?? 0,
  }));
}

const clean = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const intOr = (value: unknown, fallback: number | null) => {
  if (value === null || value === "" || value === undefined) return fallback;
  const n = Math.floor(Number(value));
  return Number.isFinite(n) ? n : fallback;
};

/** Crear o editar un premio (Studio). */
export async function saveReward(input: Record<string, unknown>) {
  const name = clean(input.name, 120);
  if (!name) throw new BerryError("Ponle nombre al premio");
  const cost = intOr(input.cost, null);
  if (!cost || cost < 1 || cost > 10_000_000) throw new BerryError("Pon cuántos Berries cuesta");
  const stock = intOr(input.stock, null);
  if (stock !== null && stock < 0) throw new BerryError("La existencia no puede ser negativa");
  const imageUrl = clean(input.imageUrl, 1000);
  if (imageUrl && !/^https:\/\/\S+$/.test(imageUrl)) throw new BerryError("La imagen debe ser un link https://");
  const data = {
    name,
    description: clean(input.description, 400) || null,
    imageUrl: imageUrl || null,
    cost,
    stock,
    active: input.active === undefined ? true : Boolean(input.active),
    sortOrder: intOr(input.sortOrder, 0) ?? 0,
  };
  const id = intOr(input.id, null);
  if (id) return prisma.berryReward.update({ where: { id }, data });
  return prisma.berryReward.create({ data });
}

export async function setRewardActive(id: number, active: boolean) {
  await prisma.berryReward.update({ where: { id }, data: { active } });
}

/** Borrar solo si nadie lo ha canjeado (si ya se canjeó, se apaga). */
export async function deleteReward(id: number) {
  const used = await prisma.berryRedemption.count({ where: { rewardId: id } });
  if (used) throw new BerryError("Ya lo canjearon: apágalo en vez de borrarlo");
  await prisma.berryReward.delete({ where: { id } });
}

const availableOf = async (tx: Prisma.TransactionClient, customerId: number) =>
  (await tx.berryEntry.aggregate({ where: { customerId, availableAt: { lte: new Date() } }, _sum: { amount: true } }))._sum.amount ?? 0;

/** Canjear: valida saldo y existencia dentro de una transacción con candado por persona y por premio. */
export async function redeemReward(args: { customerId: number; buyerKey: string; userId: number; rewardId: number }) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`berries:${args.customerId}`}))`;
    const rows = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM "BerryReward" WHERE id = ${args.rewardId} FOR UPDATE`;
    if (!rows.length) throw new BerryError("Ese premio ya no existe");
    const reward = await tx.berryReward.findUniqueOrThrow({ where: { id: args.rewardId } });
    if (!reward.active) throw new BerryError("Ese premio ya no está disponible");
    if (reward.stock !== null && reward.stock <= 0) throw new BerryError("Se acabó ese premio");
    const balance = await availableOf(tx, args.customerId);
    if (balance < reward.cost) throw new BerryError(`Te faltan ${(reward.cost - balance).toLocaleString("es-MX")} Berries`);

    const redemption = await tx.berryRedemption.create({
      data: {
        rewardId: reward.id,
        customerId: args.customerId,
        buyerKey: args.buyerKey,
        userId: args.userId,
        name: reward.name,
        imageUrl: reward.imageUrl,
        cost: reward.cost,
      },
    });
    await tx.berryEntry.create({
      data: {
        customerId: args.customerId,
        amount: -reward.cost,
        kind: "redeem",
        sourceKey: `redeem:${redemption.id}`,
        label: `Canjeaste ${reward.name}`,
        meta: { redemptionId: redemption.id, rewardId: reward.id },
      },
    });
    if (reward.stock !== null) await tx.berryReward.update({ where: { id: reward.id }, data: { stock: { decrement: 1 } } });
    return { id: redemption.id, name: reward.name, cost: reward.cost, balance: balance - reward.cost };
  });
}

/** Cancelar un canje (dueño): regresa los Berries y la existencia. No si ya se envió. */
export async function cancelRedemption(id: number, reason: unknown) {
  const shipped = await prisma.saleFulfillment.findUnique({ where: { saleKey: `reward:${id}` }, select: { shippedAt: true } });
  if (shipped?.shippedAt) throw new BerryError("Ya se envió: quítale el «enviado» en Pedidos antes de cancelarlo");
  return prisma.$transaction(async (tx) => {
    const row = await tx.berryRedemption.findUnique({ where: { id } });
    if (!row) throw new BerryError("Canje no encontrado");
    if (row.status !== "ACTIVE") throw new BerryError("Ese canje ya estaba cancelado");
    const why = clean(reason, 200) || null;
    await tx.berryRedemption.update({ where: { id }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: why } });
    await tx.berryEntry.create({
      data: {
        customerId: row.customerId,
        amount: row.cost,
        kind: "refund",
        sourceKey: `refund:${id}`,
        label: `Te regresamos tu canje de ${row.name}`,
        meta: { redemptionId: id, reason: why },
      },
    });
    const reward = await tx.berryReward.findUnique({ where: { id: row.rewardId }, select: { stock: true } });
    if (reward && reward.stock !== null) await tx.berryReward.update({ where: { id: row.rewardId }, data: { stock: { increment: 1 } } });
    return { ok: true };
  });
}

/** Ajuste a mano del dueño (regalo, corrección): con su razón, se ve en los movimientos de la persona. */
export async function adjustBerries(customerRef: number, amount: unknown, reason: unknown) {
  const customerId = await liveCustomerId(customerRef);
  if (!customerId) throw new BerryError("Cliente no encontrado");
  const n = Math.trunc(Number(amount));
  if (!Number.isFinite(n) || n === 0 || Math.abs(n) > 1_000_000) throw new BerryError("Escribe cuántos Berries (+ o −)");
  const label = clean(reason, 120) || (n > 0 ? "Regalo de Ohara" : "Ajuste de Ohara");
  await prisma.berryEntry.create({
    data: { customerId, amount: n, kind: "adjust", sourceKey: `adjust:${randomUUID()}`, label },
  });
  return { customerId };
}

/**
 * Caducidad (dueño 2026-12-21): 12 meses sin NINGÚN movimiento = se vencen los Berries que tenía. Se revisa al abrir
 * el perfil; cualquier movimiento (compra, live, diario) reinicia el plazo.
 */
export async function expireIfInactive(customerId: number, now = new Date()) {
  const last = await prisma.berryEntry.findFirst({ where: { customerId }, orderBy: { createdAt: "desc" }, select: { createdAt: true, kind: true } });
  if (!last || last.kind === "expire" || now.getTime() - last.createdAt.getTime() < INACTIVE_MS) return 0;
  const balance =
    (await prisma.berryEntry.aggregate({ where: { customerId, availableAt: { lte: now } }, _sum: { amount: true } }))._sum.amount ?? 0;
  if (balance <= 0) return 0;
  await prisma.berryEntry
    .create({
      data: {
        customerId,
        amount: -balance,
        kind: "expire",
        sourceKey: `expire:${customerId}:${now.toISOString().slice(0, 10)}`,
        label: "Se vencieron (12 meses sin movimientos)",
      },
    })
    .catch(() => null);
  return balance;
}

export type MyRedemption = {
  id: number;
  name: string;
  imageUrl: string | null;
  cost: number;
  status: RedemptionStatus;
  stage: "packing" | "packed" | "shipped" | "cancelled";
  at: string;
  trackingNumber: string | null;
};

const stageOf = (status: string, f: { packedAt: Date | null; shippedAt: Date | null } | undefined): MyRedemption["stage"] =>
  status === "CANCELLED" ? "cancelled" : f?.shippedAt ? "shipped" : f?.packedAt ? "packed" : "packing";

/** Mis canjes (perfil y /canje): en qué va cada uno. */
export async function redemptionsOf(customerId: number): Promise<MyRedemption[]> {
  const rows = await prisma.berryRedemption.findMany({ where: { customerId }, orderBy: { id: "desc" }, take: 50 });
  const fulfil = rows.length
    ? await prisma.saleFulfillment.findMany({
        where: { saleKey: { in: rows.map((row) => `reward:${row.id}`) } },
        select: { saleKey: true, packedAt: true, shippedAt: true, trackingNumber: true },
      })
    : [];
  const byKey = new Map(fulfil.map((row) => [row.saleKey, row]));
  return rows.map((row) => {
    const f = byKey.get(`reward:${row.id}`);
    return {
      id: row.id,
      name: row.name,
      imageUrl: row.imageUrl,
      cost: row.cost,
      status: row.status as RedemptionStatus,
      stage: stageOf(row.status, f),
      at: row.createdAt.toISOString(),
      trackingNumber: f?.trackingNumber ?? null,
    };
  });
}

export type OwnerRedemption = MyRedemption & {
  customerId: number;
  customerName: string;
  avatarUrl: string | null;
  cancelReason: string | null;
};

/** Studio → Berries → Canjes. */
export async function ownerRedemptions(days = 90): Promise<OwnerRedemption[]> {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const rows = await prisma.berryRedemption.findMany({ where: { createdAt: { gte: since } }, orderBy: { id: "desc" }, take: 500 });
  if (!rows.length) return [];
  const [fulfil, customers] = await Promise.all([
    prisma.saleFulfillment.findMany({
      where: { saleKey: { in: rows.map((row) => `reward:${row.id}`) } },
      select: { saleKey: true, packedAt: true, shippedAt: true, trackingNumber: true },
    }),
    prisma.customer.findMany({
      where: { id: { in: Array.from(new Set(rows.map((row) => row.customerId))) } },
      select: { id: true, name: true, avatarUrl: true, mergedIntoId: true },
    }),
  ]);
  const byKey = new Map(fulfil.map((row) => [row.saleKey, row]));
  const byCustomer = new Map(customers.map((row) => [row.id, row]));
  return rows.map((row) => {
    const f = byKey.get(`reward:${row.id}`);
    const customer = byCustomer.get(row.customerId);
    return {
      id: row.id,
      name: row.name,
      imageUrl: row.imageUrl,
      cost: row.cost,
      status: row.status as RedemptionStatus,
      stage: stageOf(row.status, f),
      at: row.createdAt.toISOString(),
      trackingNumber: f?.trackingNumber ?? null,
      customerId: customer?.mergedIntoId ?? row.customerId,
      customerName: customer?.name ?? "Cliente",
      avatarUrl: customer?.avatarUrl ?? null,
      cancelReason: row.cancelReason,
    };
  });
}

/** Studio → Berries → Saldos: quién tiene más Berries (y cuánto se ha dado/canjeado en total). */
/** Cómo se juntan los movimientos en «Berries de la semana» (Studio → Berries → Saldos). */
const WEEK_GROUPS: { key: string; label: string; kinds: string[] }[] = [
  { key: "purchase", label: "Compras", kinds: ["purchase", "purchase_void"] },
  { key: "live", label: "Lives", kinds: ["live", "live_streak"] },
  { key: "daily", label: "Entrar diario", kinds: ["daily", "daily_streak"] },
  { key: "game", label: "Juegos", kinds: ["game"] },
  { key: "link", label: "Vincular Palmstreet", kinds: ["link"] },
  { key: "address", label: "Dirección de envío", kinds: ["address"] },
  { key: "adjust", label: "Dados o quitados por ti", kinds: ["adjust"] },
];

export type BerryWeekRow = { key: string; label: string; thisWeek: number; lastWeek: number };
export type BerryWeek = {
  /** Lunes 00:00 de México de esta semana. */
  start: string;
  rows: BerryWeekRow[];
  /** Berries generados (todo lo de `rows`). */
  total: { thisWeek: number; lastWeek: number };
  /** Gastados en canjes (ya sin las devoluciones). */
  redeemed: { thisWeek: number; lastWeek: number };
  /** Personas que ganaron algo. */
  people: { thisWeek: number; lastWeek: number };
};

/**
 * Lo que se generó esta semana (lunes a hoy, hora de México) contra la semana pasada completa, por tipo (dueño 2026-12-22:
 * «¿por qué no veo cuántos puntos se generan en la semana?»). Cuenta por cuándo se ganó (`createdAt`), aunque aún esté
 * «en camino».
 */
export async function berryWeek(now = new Date()): Promise<BerryWeek> {
  const start = weekStartMx(now.getTime());
  const prev = weekStartMx(start.getTime() - 24 * 60 * 60 * 1000);
  const range = (from: Date, to: Date) => ({ createdAt: { gte: from, lt: to } });
  const [byKindNow, byKindPrev, peopleNow, peoplePrev] = await Promise.all([
    prisma.berryEntry.groupBy({ by: ["kind"], where: range(start, now), _sum: { amount: true } }),
    prisma.berryEntry.groupBy({ by: ["kind"], where: range(prev, start), _sum: { amount: true } }),
    prisma.berryEntry.groupBy({ by: ["customerId"], where: { ...range(start, now), amount: { gt: 0 }, kind: { notIn: NOT_EARNED } } }),
    prisma.berryEntry.groupBy({ by: ["customerId"], where: { ...range(prev, start), amount: { gt: 0 }, kind: { notIn: NOT_EARNED } } }),
  ]);
  const sumOf = (rows: { kind: string; _sum: { amount: number | null } }[], kinds: string[]) =>
    rows.filter((row) => kinds.includes(row.kind)).reduce((total, row) => total + (row._sum.amount ?? 0), 0);
  const rows = WEEK_GROUPS.map((group) => ({
    key: group.key,
    label: group.label,
    thisWeek: sumOf(byKindNow, group.kinds),
    lastWeek: sumOf(byKindPrev, group.kinds),
  }));
  return {
    start: start.toISOString(),
    rows,
    total: {
      thisWeek: rows.reduce((total, row) => total + row.thisWeek, 0),
      lastWeek: rows.reduce((total, row) => total + row.lastWeek, 0),
    },
    redeemed: {
      thisWeek: -sumOf(byKindNow, ["redeem", "refund"]),
      lastWeek: -sumOf(byKindPrev, ["redeem", "refund"]),
    },
    people: { thisWeek: peopleNow.length, lastWeek: peoplePrev.length },
  };
}

/**
 * Saldos de todos. Por persona: lo que puede usar hoy, lo que tiene en camino y con cuánto CIERRA la semana (domingo,
 * hora de México) = hoy + lo en camino que se libera antes del lunes (dueño 2026-12-22: «quiero ver cuántos Berries
 * tendrán cuando termine la semana»). Sale también quien solo tiene Berries en camino.
 */
export async function berryBalances(limit = 300) {
  const now = new Date();
  const weekEnd = weekStartMx(weekStartMx(now.getTime()).getTime() + 8 * 24 * 60 * 60 * 1000);
  const sumBy = (where: Prisma.BerryEntryWhereInput) =>
    prisma.berryEntry.groupBy({ by: ["customerId"], where, _sum: { amount: true } });
  const [availableRows, pendingRows, releasingRows, totals, week] = await Promise.all([
    sumBy({ availableAt: { lte: now } }),
    prisma.berryEntry.groupBy({ by: ["customerId"], where: { availableAt: { gt: now } }, _sum: { amount: true }, _min: { availableAt: true } }),
    sumBy({ availableAt: { gt: now, lt: weekEnd } }),
    Promise.all([
      // Una devolución de canje no es un regalo: no cuenta como «dado», resta de «canjeado».
      prisma.berryEntry.aggregate({ where: { amount: { gt: 0 }, kind: { notIn: NOT_EARNED } }, _sum: { amount: true } }),
      prisma.berryEntry.aggregate({ where: { kind: { in: ["redeem", "refund"] } }, _sum: { amount: true } }),
      prisma.berryEntry.aggregate({ where: { availableAt: { gt: now } }, _sum: { amount: true } }),
      prisma.berryEntry.aggregate({ where: { availableAt: { lte: now } }, _sum: { amount: true } }),
      prisma.berryEntry.aggregate({ where: { availableAt: { gt: now, lt: weekEnd } }, _sum: { amount: true } }),
    ]),
    berryWeek(now),
  ]);
  const toMap = (rows: { customerId: number; _sum: { amount: number | null } }[]) =>
    new Map(rows.map((row) => [row.customerId, row._sum.amount ?? 0]));
  const available = toMap(availableRows);
  const pending = toMap(pendingRows);
  const releasing = toMap(releasingRows);
  const nextRelease = new Map(pendingRows.map((row) => [row.customerId, row._min.availableAt?.toISOString() ?? null]));
  const ids = Array.from(new Set(Array.from(available.keys()).concat(Array.from(pending.keys())))).filter(
    (id) => (available.get(id) ?? 0) !== 0 || (pending.get(id) ?? 0) !== 0
  );
  const people = ids
    .map((id) => {
      const balance = available.get(id) ?? 0;
      const inTransit = pending.get(id) ?? 0;
      return {
        customerId: id,
        balance,
        pending: inTransit,
        /** Cuándo se libera lo primero que tiene en camino. */
        nextRelease: nextRelease.get(id) ?? null,
        weekEnd: balance + (releasing.get(id) ?? 0),
        /** Hoy + todo lo en camino. */
        total: balance + inTransit,
      };
    })
    .sort((a, b) => b.total - a.total || b.balance - a.balance)
    .slice(0, limit);
  const customers = people.length
    ? await prisma.customer.findMany({
        where: { id: { in: people.map((row) => row.customerId) } },
        select: { id: true, name: true, avatarUrl: true },
      })
    : [];
  const byId = new Map(customers.map((row) => [row.id, row]));
  const [given, redeemed, pendingTotal, outstanding, releasingTotal] = totals;
  return {
    week,
    /** Lunes 00:00 de México: hasta aquí cuenta «al cerrar la semana». */
    weekEnd: weekEnd.toISOString(),
    totals: {
      given: given._sum.amount ?? 0,
      redeemed: -(redeemed._sum.amount ?? 0),
      pending: pendingTotal._sum.amount ?? 0,
      outstanding: outstanding._sum.amount ?? 0,
      /** Lo que se libera antes de que termine la semana. */
      releasing: releasingTotal._sum.amount ?? 0,
    },
    rows: people.map((row) => ({
      ...row,
      name: byId.get(row.customerId)?.name ?? "Cliente",
      avatarUrl: byId.get(row.customerId)?.avatarUrl ?? null,
    })),
  };
}
