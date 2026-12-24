import { unstable_cache } from "next/cache";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { shopWeekStart } from "@/lib/time/shopZone";
import { loadSales } from "@/lib/sales/center";
import { getUsdMxnRate } from "@/lib/fx/usdMxn";
import { optOutKeys } from "@/lib/live-assistant/chat";
import { PALMSTREET_SELLER_ID } from "@/lib/live-stream/vips";

/**
 * Ranking de la semana en /tienda (dueño 2026-12-19): los que más compraron de lunes a domingo (hora de la tienda),
 * con títulos de One Piece. Se muestra la ÚLTIMA SEMANA COMPLETA (la que va a la mitad no cuenta): cada lunes sale
 * la que acaba de terminar y **se congela** (dueño 2026-12-23, `RankingWeek`): el lunes a las 3 am se guarda y ya no
 * cambia en toda la semana aunque después se cancele algo, se unan cuentas o cambie la hora. Cuenta TODO lo de la tienda por cliente (live, Mystery y
 * carpetas; las cuentas unidas en Clientes suman juntas) con `loadSales`.
 *
 * Público: SOLO el orden, el @ de Palmstreet y su foto. Nunca montos, órdenes ni nada que diga cuánto gastó.
 * Fuera: la cuenta de la tienda, quien pidió `!olvidame` y quien no tiene cuenta de Palmstreet (su nombre de la
 * cuenta web puede ser su nombre real).
 */

export type RankTitle = "king" | "yonko";

export type RankEntry = { title: RankTitle; username: string; avatarUrl: string | null };

export type TiendaRanking = {
  /** Lunes 00:00 de la semana que se muestra (la última completa, hora de la tienda), ISO. */
  weekStart: string;
  /** Rey de los Piratas + los 4 Yonko, en orden. */
  entries: RankEntry[];
};

export const RANK_SEATS: RankTitle[] = ["king", "yonko", "yonko", "yonko", "yonko"];

/** Lunes 00:00 hora de la tienda (Tijuana, `lib/time/shopZone.ts`) de la semana de `now`. */
export function weekStartMx(now = Date.now()): Date {
  return shopWeekStart(now);
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** Lunes de la semana anterior / siguiente (Tijuana cambia de horario: una semana no siempre mide 7 × 24 h). */
const prevWeekStart = (start: Date) => shopWeekStart(start.getTime() - DAY_MS);
const nextWeekStart = (start: Date) => shopWeekStart(start.getTime() + 8 * DAY_MS);

/** Un lugar del ranking con lo que solo ve el servidor: sus cuentas de Palmstreet (para reconocerlo en el live) y
 * cuánto lleva (solo para Studio). NUNCA sale a la página pública. */
export type RankSeatInternal = RankEntry & {
  customerKey: string;
  /** viewerKey de Palmstreet de TODAS sus cuentas unidas (userId o `name:<usuario>`). */
  viewerKeys: string[];
  spentMxn: number;
};

export type RankingInternal = { weekStart: string; weekEnd: string; seats: RankSeatInternal[] };

/** Los que más compraron entre `start` y `end` (los 5 lugares; con `limit` trae más para la carrera de Studio). */
async function computeRankingRange(start: Date, end: Date, limit = RANK_SEATS.length): Promise<RankingInternal> {
  const startIso = start.toISOString();
  const endIso = end.toISOString();
  const [{ sales, buyers }, rate, hidden] = await Promise.all([
    loadSales(15, { includeShipping: false }),
    getUsdMxnRate()
      .then((r) => r.rate)
      .catch(() => null),
    optOutKeys("palmstreet"),
  ]);

  const spent = new Map<string, number>();
  for (const sale of sales) {
    if (sale.at < startIso || sale.at >= endIso) continue;
    const mxn = sale.amountMxn ?? (sale.amountUsd !== null && rate ? sale.amountUsd * rate : 0);
    if (mxn > 0) spent.set(sale.buyerKey, (spent.get(sale.buyerKey) ?? 0) + mxn);
  }

  const byKey = new Map(buyers.map((b) => [b.key, b]));
  const ranked = Array.from(spent.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([key, mxn]) => ({ buyer: byKey.get(key), mxn }))
    .filter((row): row is { buyer: NonNullable<typeof row.buyer>; mxn: number } => Boolean(row.buyer));

  const seats: RankSeatInternal[] = [];
  for (const { buyer, mxn } of ranked) {
    if (seats.length >= limit) break;
    const ps = buyer.identities.filter((i) => i.kind === "ps");
    if (!ps.length) continue;
    const viewerKeys = ps.map((i) => i.key.slice(3));
    if (viewerKeys.some((vk) => vk === PALMSTREET_SELLER_ID || hidden.has(vk))) continue;
    const handle = ps.map((i) => i.label.trim().replace(/^@+/, "")).find(Boolean);
    if (!handle) continue;
    // Foto de Palmstreet (la del cliente o la de sus órdenes); nunca la de Google/Discord de una cuenta web.
    const url = buyer.avatarUrl;
    const names = ps.map((i) => `name:${i.label.trim().replace(/^@+/, "").toLowerCase()}`).filter((k) => k !== "name:");
    seats.push({
      title: RANK_SEATS[Math.min(seats.length, RANK_SEATS.length - 1)],
      username: handle,
      avatarUrl: url && !/googleusercontent|discord/i.test(url) ? url : null,
      customerKey: buyer.key,
      viewerKeys: Array.from(new Set([...viewerKeys, ...names])),
      spentMxn: Math.round(mxn),
    });
  }

  return { weekStart: startIso, weekEnd: endIso, seats };
}

/** Desde cuándo se guarda la semana: lunes 3 am (hora de la tienda). Antes se sigue calculando, para que entren las
 * órdenes del domingo en la noche que la extensión o Mercado Pago avisan un poco tarde. */
const FREEZE_AFTER_MS = 3 * 60 * 60 * 1000;

/** Semanas que ya se habían anunciado antes del congelado: se guardan con las horas con las que se vieron. La del 14 al
 * 20 dic se vio lunes y martes con la hora del centro de México (Rey = RoyVerduras); el cambio a hora de Tijuana
 * (2026-12-23) la recalculó a media semana y la cambió. Dueño: «regresa a Roy como estaba». */
const ANNOUNCED_RANGES: Record<string, { start: string; end: string }> = {
  "2026-12-14T08:00:00.000Z": { start: "2026-12-14T06:00:00.000Z", end: "2026-12-21T06:00:00.000Z" },
};

const isSeat = (value: unknown): value is RankSeatInternal => {
  const seat = value as RankSeatInternal | null;
  return Boolean(
    seat &&
      (seat.title === "king" || seat.title === "yonko") &&
      typeof seat.username === "string" &&
      typeof seat.customerKey === "string" &&
      Array.isArray(seat.viewerKeys),
  );
};

async function readFrozenWeek(start: Date): Promise<RankingInternal | null> {
  const row = await prisma.rankingWeek.findUnique({ where: { weekStart: start } });
  if (!row || !Array.isArray(row.seats)) return null;
  const seats = (row.seats as unknown[]).filter(isSeat);
  return { weekStart: row.weekStart.toISOString(), weekEnd: row.weekEnd.toISOString(), seats };
}

/** La última semana completa (la que se muestra en /tienda y la que manda en el stream): la guardada o, si aún no se
 * guarda, se calcula (y desde el lunes 3 am se guarda; si otro la guardó primero, manda la de él). */
async function computeShownWeek(): Promise<RankingInternal> {
  const end = weekStartMx();
  const start = prevWeekStart(end);
  try {
    const frozen = await readFrozenWeek(start);
    if (frozen) return frozen;
  } catch (error) {
    console.error("[ranking] no se pudo leer la semana guardada", error);
  }

  const announced = ANNOUNCED_RANGES[start.toISOString()];
  const computed = await computeRankingRange(
    announced ? new Date(announced.start) : start,
    announced ? new Date(announced.end) : end,
  );
  const result: RankingInternal = { ...computed, weekStart: start.toISOString(), weekEnd: end.toISOString() };
  if (Date.now() < end.getTime() + FREEZE_AFTER_MS) return result;

  try {
    await prisma.rankingWeek.create({
      data: { weekStart: start, weekEnd: end, seats: result.seats as unknown as Prisma.InputJsonValue },
    });
    return result;
  } catch {
    // Otra petición la guardó al mismo tiempo: todos ven la misma.
    return (await readFrozenWeek(start).catch(() => null)) ?? result;
  }
}

/** Ranking con las cuentas de cada lugar (servidor: stream y Studio). 5 min de caché (ya guardada no cambia); la llave
 * lleva la semana. */
export const getRankingSeats = () =>
  unstable_cache(computeShownWeek, ["ranking-seats-v1", weekStartMx().toISOString()], { revalidate: 300 })();

/** La semana que va a la mitad (solo Studio: quién va ganando el trono del lunes). Hasta 8 lugares. */
export const getRankingRace = () => {
  const start = weekStartMx();
  return unstable_cache(() => computeRankingRange(start, nextWeekStart(start), 8), ["ranking-race-v1", start.toISOString()], {
    revalidate: 120,
  })();
};

async function computeRanking(): Promise<TiendaRanking> {
  // La última semana completa: del lunes pasado-pasado 00:00 al lunes de esta semana 00:00.
  const { weekStart, seats } = await computeShownWeek();
  // Público: SOLO título, @ y foto.
  return { weekStart, entries: seats.map(({ title, username, avatarUrl }) => ({ title, username, avatarUrl })) };
}

/** Cada 5 min como mucho (la página es pública y `loadSales` es pesado). La llave lleva la semana: el lunes cambia sola. */
export const getTiendaRanking = () =>
  unstable_cache(computeRanking, ["tienda-ranking-v3", weekStartMx().toISOString()], { revalidate: 300 })();
