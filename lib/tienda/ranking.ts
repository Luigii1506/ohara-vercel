import { unstable_cache } from "next/cache";
import { loadSales } from "@/lib/sales/center";
import { getUsdMxnRate } from "@/lib/fx/usdMxn";
import { optOutKeys } from "@/lib/live-assistant/chat";
import { PALMSTREET_SELLER_ID } from "@/lib/live-stream/vips";

/**
 * Ranking de la semana en /tienda (dueño 2026-12-19): los que más compraron de lunes a domingo (hora de México),
 * con títulos de One Piece. Se muestra la ÚLTIMA SEMANA COMPLETA (la que va a la mitad no cuenta): cada lunes sale
 * la que acaba de terminar. Cuenta TODO lo de la tienda por cliente (live, Mystery y
 * carpetas; las cuentas unidas en Clientes suman juntas) con `loadSales`.
 *
 * Público: SOLO el orden, el @ de Palmstreet y su foto. Nunca montos, órdenes ni nada que diga cuánto gastó.
 * Fuera: la cuenta de la tienda, quien pidió `!olvidame` y quien no tiene cuenta de Palmstreet (su nombre de la
 * cuenta web puede ser su nombre real).
 */

export type RankTitle = "king" | "yonko";

export type RankEntry = { title: RankTitle; username: string; avatarUrl: string | null };

export type TiendaRanking = {
  /** Lunes 00:00 de la semana que se muestra (la última completa, hora de México), ISO. */
  weekStart: string;
  /** Rey de los Piratas + los 4 Yonko, en orden. */
  entries: RankEntry[];
};

export const RANK_SEATS: RankTitle[] = ["king", "yonko", "yonko", "yonko", "yonko"];

const MX_OFFSET_MS = 6 * 60 * 60 * 1000; // México no tiene horario de verano desde 2022.

/** Lunes 00:00 hora de México de la semana de `now`. */
export function weekStartMx(now = Date.now()): Date {
  const mx = new Date(now - MX_OFFSET_MS);
  const sinceMonday = (mx.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(mx.getUTCFullYear(), mx.getUTCMonth(), mx.getUTCDate() - sinceMonday) + MX_OFFSET_MS);
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

async function computeRanking(): Promise<TiendaRanking> {
  // La última semana completa: del lunes pasado-pasado 00:00 al lunes de esta semana 00:00.
  const end = weekStartMx();
  const start = new Date(end.getTime() - WEEK_MS);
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
    .map(([key]) => byKey.get(key))
    .filter((buyer): buyer is NonNullable<typeof buyer> => Boolean(buyer));

  const entries: RankEntry[] = [];
  for (const buyer of ranked) {
    if (entries.length >= RANK_SEATS.length) break;
    const ps = buyer.identities.filter((i) => i.kind === "ps");
    if (!ps.length) continue;
    const viewerKeys = ps.map((i) => i.key.slice(3));
    if (viewerKeys.some((vk) => vk === PALMSTREET_SELLER_ID || hidden.has(vk))) continue;
    const handle = ps.map((i) => i.label.trim().replace(/^@+/, "")).find(Boolean);
    if (!handle) continue;
    // Foto de Palmstreet (la del cliente o la de sus órdenes); nunca la de Google/Discord de una cuenta web.
    const url = buyer.avatarUrl;
    entries.push({ title: RANK_SEATS[entries.length], username: handle, avatarUrl: url && !/googleusercontent|discord/i.test(url) ? url : null });
  }

  return { weekStart: startIso, entries };
}

/** Cada 5 min como mucho (la página es pública y `loadSales` es pesado). La llave lleva la semana: el lunes cambia sola. */
export const getTiendaRanking = () =>
  unstable_cache(computeRanking, ["tienda-ranking-v3", weekStartMx().toISOString()], { revalidate: 300 })();
