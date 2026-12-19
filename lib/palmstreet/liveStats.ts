import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";

/**
 * Lo que Palmstreet cuenta y el chat no da (extensión 0.11.0):
 *  - Números de cada live (Seller Hub → LIVE → «View summary», /live/liveshows/{id}/summary/v2):
 *    vistas, pico de espectadores, seguidores nuevos, likes, compradores primerizos, comisiones y neto.
 *  - Movimientos del saldo (Earnings → Payout): lo que de verdad pagan por cada orden, propinas,
 *    retiros y reembolsos.
 * Solo números, ids y descripciones: nada de cuentas de banco ni datos del comprador.
 */

const LIVE_ID_RE = /^[A-Za-z0-9_-]{1,120}$/;
const MAX_STATS = 200;
const MAX_BALANCE_ROWS = 5000;

const int = (value: unknown) => {
  const n = typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) && Math.abs(n) < 2_000_000_000 ? Math.round(n) : null;
};
const money = (value: unknown) => {
  const n = typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) && Math.abs(n) < 1e9 ? new Prisma.Decimal(n.toFixed(2)) : null;
};
const date = (value: unknown) => {
  if (typeof value !== "string" || !value) return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? new Date(t) : null;
};
const str = (value: unknown, max: number) => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null);
const record = (value: unknown) => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

export type ShowStatsInput = {
  liveId?: unknown;
  title?: unknown;
  startedAt?: unknown;
  endedAt?: unknown;
  isLive?: unknown;
  stats?: unknown;
  money?: unknown;
};

/** Guarda (o actualiza) los números de cada live. */
export async function saveShowStats(platform: string, items: unknown) {
  const list = Array.isArray(items) ? (items as ShowStatsInput[]).slice(0, MAX_STATS) : [];
  let saved = 0;
  let skipped = 0;
  for (const item of list) {
    const liveId = typeof item?.liveId === "string" ? item.liveId : "";
    if (!LIVE_ID_RE.test(liveId)) {
      skipped += 1;
      continue;
    }
    const s = record(item.stats);
    const m = record(item.money);
    const raw = Object.fromEntries(
      [...Object.entries(s), ...Object.entries(m).map(([k, v]) => [`money_${k}`, v] as const)]
        .slice(0, 80)
        .map(([k, v]) => [String(k).slice(0, 60), typeof v === "number" && Number.isFinite(v) ? v : null])
    );
    const data = {
      title: str(item.title, 200),
      startedAt: date(item.startedAt),
      endedAt: date(item.endedAt),
      isLive: item.isLive === true,
      durationMs: int(s.live_duration),
      viewers: int(s.total_viewer_count),
      maxConcurrent: int(s.max_concurrent_viewer_count),
      newFollowers: int(s.new_follower_count),
      comments: int(s.comment_count),
      commentUsers: int(s.comment_user_count),
      likes: int(s.heart_hit_count),
      shares: int(s.share_count),
      orders: int(s.order_count),
      buyers: int(s.buyer_count),
      firstTimeBuyers: int(s.first_time_buyer_count),
      cancels: int(s.cancel_count),
      unsold: int(s.unsold_listings_count),
      subscribers: int(s.subscriber_count),
      pushSent: int(s.push_send_count),
      totalSales: money(m.total_sales),
      netEarnings: money(m.net_earnings),
      sellingFee: money(m.live_selling_fee),
      sellingFeeDeduction: money(m.selling_fee_deduction),
      processingFee: money(m.third_party_processing_fee),
      tax: money(m.tax),
      platformSubsidy: money(m.platform_subsides),
      tipsAmount: money(m.tips_amount),
      tipsCount: int(m.tips_count),
      raw: raw as Prisma.InputJsonValue,
      fetchedAt: new Date(),
    };
    // Las horas solo vienen en el repaso (no al abrir el resumen a mano): no borrarlas.
    const update = Object.fromEntries(
      Object.entries(data).filter(([k, v]) => !(v === null && (k === "title" || k === "startedAt" || k === "endedAt")))
    );
    await prisma.platformLiveStats.upsert({
      where: { platform_liveId: { platform, liveId } },
      create: { platform, liveId, ...data },
      update,
    });
    saved += 1;
  }
  return { saved, skipped };
}

export type BalanceRowInput = {
  id?: unknown;
  amount?: unknown;
  currency?: unknown;
  source?: unknown;
  direction?: unknown;
  description?: unknown;
  createdAt?: unknown;
  orderNumber?: unknown;
  payout?: unknown;
  refund?: unknown;
  tip?: unknown;
};

export function balanceKind(row: BalanceRowInput): "sale" | "tip" | "payout" | "refund" | "other" {
  const source = String(row.source ?? "").toLowerCase();
  if (row.tip === true || source.includes("tip")) return "tip";
  if (row.payout === true || source.includes("payout")) return "payout";
  if (row.refund === true || source.includes("refund")) return "refund";
  if (source === "order") return "sale";
  return "other";
}

/** Guarda los movimientos del saldo (idempotente por id de Palmstreet). */
export async function saveBalanceEntries(platform: string, payload: unknown) {
  const body = record(payload);
  const rows = Array.isArray(body.rows) ? (body.rows as BalanceRowInput[]).slice(0, MAX_BALANCE_ROWS) : [];
  let skipped = 0;
  const parsed = new Map<string, Prisma.PlatformBalanceEntryCreateManyInput>();
  for (const row of rows) {
    const externalId = str(row?.id, 80);
    const occurredAt = date(row?.createdAt);
    const value = typeof row?.amount === "number" && Number.isFinite(row.amount) ? row.amount : null;
    if (!externalId || !occurredAt || value === null) {
      skipped += 1;
      continue;
    }
    const direction = str(row.direction, 20);
    const signed = direction === "decrease" ? -Math.abs(value) : value;
    parsed.set(externalId, {
      platform,
      externalId,
      amount: new Prisma.Decimal(signed.toFixed(2)),
      currency: str(row.currency, 8) ?? "MXN",
      source: str(row.source, 40),
      direction,
      description: str(row.description, 200),
      orderNumber: str(row.orderNumber, 40),
      kind: balanceKind(row),
      occurredAt,
    });
  }
  const ids = Array.from(parsed.keys());
  const existing = ids.length
    ? await prisma.platformBalanceEntry.findMany({
        where: { platform, externalId: { in: ids } },
        select: { id: true, externalId: true, amount: true, description: true, orderNumber: true, kind: true },
      })
    : [];
  const known = new Map(existing.map((e) => [e.externalId, e]));
  const fresh = ids.filter((id) => !known.has(id)).map((id) => parsed.get(id)!);
  const created = fresh.length ? (await prisma.platformBalanceEntry.createMany({ data: fresh, skipDuplicates: true })).count : 0;
  // Ya guardados: solo si Palmstreet cambió algo (casi nunca).
  let updated = 0;
  for (const row of existing) {
    const next = parsed.get(row.externalId)!;
    const same =
      row.amount.equals(next.amount as Prisma.Decimal) &&
      row.description === (next.description ?? null) &&
      row.orderNumber === (next.orderNumber ?? null) &&
      row.kind === next.kind;
    if (same) continue;
    const { platform: _p, externalId: _e, ...data } = next;
    await prisma.platformBalanceEntry.update({ where: { id: row.id }, data });
    updated += 1;
  }
  return { rows: rows.length, created, updated, skipped };
}

// ─── Lectura ───────────────────────────────────────────────────────────────

export type LiveStatsView = {
  liveId: string;
  isLive: boolean;
  durationMin: number | null;
  viewers: number | null;
  maxConcurrent: number | null;
  newFollowers: number | null;
  comments: number | null;
  commentUsers: number | null;
  likes: number | null;
  shares: number | null;
  orders: number | null;
  buyers: number | null;
  firstTimeBuyers: number | null;
  cancels: number | null;
  unsold: number | null;
  subscribers: number | null;
  totalSales: number | null;
  netEarnings: number | null;
  fees: number | null;
  tipsAmount: number | null;
  fetchedAt: string;
};

const n = (d: Prisma.Decimal | null) => (d === null ? null : Number(d));

export function toLiveStatsView(row: Awaited<ReturnType<typeof prisma.platformLiveStats.findFirst>> & object): LiveStatsView {
  const totalSales = n(row.totalSales);
  const net = n(row.netEarnings);
  return {
    liveId: row.liveId,
    isLive: row.isLive,
    durationMin: row.durationMs === null ? null : Math.round(row.durationMs / 60000),
    viewers: row.viewers,
    maxConcurrent: row.maxConcurrent,
    newFollowers: row.newFollowers,
    comments: row.comments,
    commentUsers: row.commentUsers,
    likes: row.likes,
    shares: row.shares,
    orders: row.orders,
    buyers: row.buyers,
    firstTimeBuyers: row.firstTimeBuyers,
    cancels: row.cancels,
    unsold: row.unsold,
    subscribers: row.subscribers,
    totalSales,
    netEarnings: net,
    // Lo que se quedó Palmstreet (comisión + procesamiento + IVA), sin propinas.
    fees: totalSales !== null && net !== null ? Math.round((totalSales + (n(row.tipsAmount) ?? 0) - net) * 100) / 100 : null,
    tipsAmount: n(row.tipsAmount),
    fetchedAt: row.fetchedAt.toISOString(),
  };
}

/** Números de Palmstreet de varios lives (los que haya). */
export async function liveStatsFor(liveIds: string[], platform = "palmstreet") {
  if (!liveIds.length) return new Map<string, LiveStatsView>();
  const rows = await prisma.platformLiveStats.findMany({ where: { platform, liveId: { in: liveIds } } });
  return new Map(rows.map((r) => [r.liveId, toLiveStatsView(r)]));
}
