import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { loadOrderQueue } from "@/lib/live-stream/orderQueue";
import { liveStatsFor, type LiveStatsView } from "@/lib/palmstreet/liveStats";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { PLATFORM_VOID_RE, isPlatformVoided } from "@/lib/live-stream/types";
import { PALMSTREET_SELLER_ID, getVipMatcher } from "@/lib/live-stream/vips";
import { at, dayLabel, liveEventsWhere, optOutKeys, viewerKeyOf } from "./chat";
import { DEFAULT_TIKTOK_USERNAME } from "@/lib/tiktok/defaultAccount";
import { currentLive } from "./run";
import { ASSISTANT_PLATFORM } from "./types";

/**
 * Herramienta `numeros_live` del conector de Muse: los números EXACTOS de un live, ya contados por Ohara con SQL
 * (todo el live, no los últimos mensajes). Dueño 2026-12-17: Muse contestó mal «¿quién comentó más?» porque contaba a
 * mano lo poco que veía. Aquí: quién comentó/compró/dio propina más, suscripciones, regalos, compradores nuevos, likes,
 * fila y órdenes sin despachar. Texto compacto para voz.
 */

const P = ASSISTANT_PLATFORM;
const SYSTEM_UID = "live_show_system_uid";
const mxn = (n: number) => `$${Math.round(n).toLocaleString("es-MX")}`;

/** Lo que cuenta Palmstreet de un live (su resumen): lo que el chat no da. */
function palmstreetLines(stats: LiveStatsView) {
  const parts = [
    stats.viewers != null ? `${stats.viewers} vistas` : null,
    stats.maxConcurrent != null ? `pico de ${stats.maxConcurrent} viendo al mismo tiempo` : null,
    stats.newFollowers != null ? `${stats.newFollowers} seguidores nuevos` : null,
    stats.likes != null ? `${stats.likes} likes` : null,
    stats.shares != null ? `${stats.shares} compartidos` : null,
    stats.commentUsers != null ? `comentaron ${stats.commentUsers} personas` : null,
    stats.firstTimeBuyers != null ? `${stats.firstTimeBuyers} compradores primerizos en Palmstreet` : null,
  ].filter(Boolean);
  const money = [
    stats.netEarnings != null ? `te paga ${mxn(stats.netEarnings)} netos` : null,
    stats.fees != null ? `comisiones ${mxn(stats.fees)}` : null,
  ].filter(Boolean);
  return [
    "",
    "## Según Palmstreet (su resumen del live)",
    `${parts.join(" · ")}.${money.length ? ` Dinero: ${money.join(" · ")}.` : ""}`,
  ];
}

type LiveRef = { liveId: string; firstSeenAt: Date; lastSeenAt: Date; online: boolean };

/** El live actual (o el último) y, con `anterior`, el de antes. */
async function pickLive(cual: string | undefined): Promise<LiveRef | null> {
  const current = await currentLive(P);
  if (!current) return null;
  if (cual !== "anterior") return current;
  const prev = await prisma.liveStreamLive.findFirst({
    where: { platform: P, liveId: { not: LIVE_SANDBOX_LIVE_ID }, firstSeenAt: { lt: current.firstSeenAt } },
    orderBy: { firstSeenAt: "desc" },
    select: { liveId: true, firstSeenAt: true, lastSeenAt: true },
  });
  return prev ? { ...prev, online: false } : null;
}

/**
 * Quién compró por PRIMERA vez con nosotros en estas órdenes (nada antes de `before`, ni en el live ni en el export de
 * Palmstreet). Solo compras de verdad: quien solo ganó un regalo no «compró». Devuelve usuarios.
 */
export async function firstTimeBuyers(
  orders: { userId: string | null; username: string; saleType: string | null }[],
  before: Date
): Promise<string[]> {
  const paid = new Map<string, string>();
  for (const o of orders) if (o.saleType !== "giveaway") paid.set(viewerKeyOf(o), o.username);
  if (!paid.size) return [];
  const keys = Array.from(paid.keys());
  const names = Array.from(paid.values()).map((n) => n.toLowerCase());
  const [olderLive, olderExport] = await Promise.all([
    prisma.liveStreamOrder.findMany({
      where: { platform: P, createdAt: { lt: before }, OR: [{ userId: { in: keys } }, { username: { in: names, mode: "insensitive" } }] },
      select: { userId: true, username: true },
      distinct: ["username"],
    }),
    prisma.platformOrderRecord.findMany({
      where: { platform: P, orderedAt: { lt: before }, OR: [{ buyerKey: { in: keys } }, { username: { in: names, mode: "insensitive" } }] },
      select: { buyerKey: true, username: true },
      distinct: ["username"],
    }),
  ]);
  const seen = new Set<string>([
    ...olderLive.flatMap((o) => [o.userId ?? "", o.username.toLowerCase()]),
    ...olderExport.flatMap((o) => [o.buyerKey, o.username.toLowerCase()]),
  ]);
  return Array.from(paid.entries())
    .filter(([key, name]) => !seen.has(key) && !seen.has(name.toLowerCase()))
    .map(([, name]) => name);
}

const VOID_SQL = PLATFORM_VOID_RE.source;

export type BuyerTotal = { key: string; username: string; mxn: number; orders: number };

/**
 * Lo gastado por comprador (usuario en minúsculas) desde `since`: órdenes del live (sin rechazadas, canceladas ni
 * sandbox) + el historial del export de Palmstreet que no está en ellas (lo de antes del 5 dic). Pesos; el export trae
 * precio de lista. Ordenado de más a menos.
 */
export async function buyerTotals(since: Date | null): Promise<BuyerTotal[]> {
  const sinceLive = since ? Prisma.sql`AND o."createdAt" >= ${since}` : Prisma.empty;
  const sinceExport = since ? Prisma.sql`AND r."orderedAt" >= ${since}` : Prisma.empty;
  const rows = await prisma.$queryRaw<{ key: string; username: string; cents: number; orders: number }[]>`
    WITH s AS (
      SELECT lower(o.username) AS key, o.username, coalesce(o."priceCents", 0)::bigint AS cents, o.id::text AS ord
      FROM "LiveStreamOrder" o
      WHERE o.platform = ${P} AND o.status::text <> 'REJECTED' AND coalesce(o."liveId", '') <> ${LIVE_SANDBOX_LIVE_ID}
        AND coalesce(o."platformStatus", '') !~* ${VOID_SQL} AND coalesce(o."paymentStatus", '') !~* ${VOID_SQL} ${sinceLive}
      UNION ALL
      SELECT lower(r.username), r.username, (r."priceCents" * r.quantity)::bigint, 'x' || r."orderNumber"
      FROM "PlatformOrderRecord" r
      WHERE r.platform = ${P} AND r."liveOrderId" IS NULL AND coalesce(r.status, '') <> 'Canceled' ${sinceExport}
        AND NOT EXISTS (SELECT 1 FROM "LiveStreamOrder" o2 WHERE o2.platform = ${P} AND o2."orderNumber" = r."orderNumber")
    )
    SELECT key, max(username) AS username, sum(cents)::float AS cents, count(DISTINCT ord)::int AS orders
    FROM s GROUP BY key HAVING sum(cents) > 0 ORDER BY 3 DESC`;
  return rows.map((r) => ({ key: r.key, username: r.username, mxn: Number(r.cents) / 100, orders: r.orders }));
}

const PERIOD_DAYS: Record<string, number | null> = { semana: 7, mes: 30, todo: null };
const PERIOD_LABEL: Record<string, string> = { semana: "de los últimos 7 días", mes: "de los últimos 30 días", todo: "de siempre (desde que abrió la tienda)" };

/** `numeros_live` con `periodo`: rankings de varios lives juntos (semana, mes o todo). */
async function periodNumbers(periodo: string, top: number): Promise<string> {
  const days = PERIOD_DAYS[periodo] ?? null;
  const since = days ? new Date(Date.now() - days * 24 * 60 * 60 * 1000) : null;
  const sinceSql = since ? Prisma.sql`AND "createdAt" >= ${since}` : Prisma.empty;
  const [buyers, chatRows, tipRows, liveRows, recRows, hits, optOut, isVip] = await Promise.all([
    buyerTotals(since),
    prisma.$queryRaw<{ key: string; username: string; n: number; lives: number }[]>`
      SELECT coalesce("userId", 'name:' || lower(username)) AS key, max(username) AS username,
        count(*) FILTER (WHERE length(btrim(text)) >= 2 AND text !~ '^[0-9[:space:][:punct:]]+$')::int AS n,
        count(DISTINCT "liveId")::int AS lives
      FROM "LiveStreamEvent"
      WHERE platform = ${P} AND kind = 'chat' AND username IS NOT NULL AND coalesce("liveId", '') <> ${LIVE_SANDBOX_LIVE_ID}
        AND coalesce("userId", '') <> ${PALMSTREET_SELLER_ID} ${sinceSql}
      GROUP BY 1`,
    prisma.$queryRaw<{ key: string; username: string | null; n: number; amount: number | null }[]>`
      SELECT coalesce(payload->'ext'->>'user_id', "userId", 'name:' || lower(username)) AS key,
        max(coalesce(payload->'ext'->>'name', username)) AS username, count(*)::int AS n,
        sum(CASE WHEN payload->'ext'->>'amount' ~ '^[0-9]+(\\.[0-9]+)?$' THEN (payload->'ext'->>'amount')::numeric ELSE 0 END)::float AS amount
      FROM "LiveStreamEvent"
      WHERE platform = ${P} AND kind IN ('system', 'broadcast', 'raw') AND coalesce("liveId", '') <> ${LIVE_SANDBOX_LIVE_ID}
        AND payload->'body'->>'customEvent' = 'send_tip' ${sinceSql}
      GROUP BY 1`,
    prisma.liveStreamLive.findMany({
      where: { platform: P, liveId: { not: LIVE_SANDBOX_LIVE_ID }, ...(since ? { firstSeenAt: { gte: since } } : {}) },
      select: { liveId: true },
    }),
    prisma.liveStreamRecording.findMany({
      where: { platform: P, ...(since ? { startedAt: { gte: since } } : {}) },
      select: { liveId: true, startedAt: true, endedAt: true },
    }),
    prisma.mysteryDraw.findMany({
      where: {
        platform: P, tier: "hit", returnedAt: null, liveId: { not: LIVE_SANDBOX_LIVE_ID },
        revealAt: { lte: new Date(), ...(since ? { gte: since } : {}) },
      },
      orderBy: [{ valueMxn: { sort: "desc", nulls: "last" } }],
      take: 5,
      select: { username: true, cardName: true, cardCode: true, valueMxn: true },
    }),
    optOutKeys(P),
    getVipMatcher(),
  ]);
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  // Lives del periodo: los que tienen chat + los que solo tienen video (antes del 5 dic). Sin pruebas de < 5 min.
  const realRecordings = recRows.filter((r) => !r.startedAt || !r.endedAt || +r.endedAt - +r.startedAt >= 5 * 60_000);
  const liveCount = new Set([...liveRows.map((r) => r.liveId), ...realRecordings.map((r) => r.liveId)]).size;
  const out: string[] = [
    `# Números ${PERIOD_LABEL[periodo] ?? periodo}`,
    "(Contados por Ohara sobre TODOS los lives del periodo: úsalos tal cual, NO cuentes tú. Las ventas vienen desde el 18 nov; el chat y las propinas desde el 5 dic, cuando Ohara empezó a leer el live.)",
    `${plural(liveCount, "live", "lives")} en el periodo.`,
  ];

  // Lo que cuenta Palmstreet (vistas, seguidores nuevos, neto) de los lives del periodo.
  const periodIds = Array.from(new Set([...liveRows.map((r) => r.liveId), ...realRecordings.map((r) => r.liveId)]));
  const periodStats = Array.from((await liveStatsFor(periodIds, P)).values()).filter((st) => !st.isLive);
  if (periodStats.length) {
    const sum = (pick: (st: LiveStatsView) => number | null) => periodStats.reduce((acc, st) => acc + (pick(st) ?? 0), 0);
    const best = [...periodStats].sort((a, b) => (b.viewers ?? 0) - (a.viewers ?? 0))[0];
    out.push(
      "",
      "## Según Palmstreet (sus resúmenes)",
      `En ${plural(periodStats.length, "live", "lives")}: ${sum((st) => st.viewers)} vistas · ${sum((st) => st.newFollowers)} seguidores nuevos · ${sum((st) => st.likes)} likes · ${sum((st) => st.firstTimeBuyers)} compradores primerizos · te pagó ${mxn(sum((st) => st.netEarnings))} netos (comisiones ${mxn(sum((st) => st.fees))}).`,
      best?.viewers ? `Live con más vistas: ${best.viewers} (pico de ${best.maxConcurrent ?? "?"} al mismo tiempo).` : ""
    );
  }

  const total = buyers.reduce((s, b) => s + b.mxn, 0);
  out.push("", "## Ventas");
  out.push(buyers.length ? `${mxn(total)} de ${plural(buyers.length, "comprador", "compradores")} (${plural(buyers.reduce((s, b) => s + b.orders, 0), "orden", "órdenes")}). Precio de lista: puede no traer descuentos.` : "Ninguna venta en el periodo.");
  if (buyers.length) {
    out.push("", "## Quién compró más (por dinero)");
    buyers.slice(0, top).forEach((b, i) => out.push(`${i + 1}. ${at(b.username)}${isVip({ userId: null, username: b.username }) ? " 👑VIP" : ""} — ${mxn(b.mxn)} · ${plural(b.orders, "orden", "órdenes")}`));
  }

  const chatters = chatRows.filter((r) => !optOut.has(r.key) && r.n > 0);
  out.push("", "## Quién comentó más", `${chatters.reduce((s, r) => s + r.n, 0)} mensajes de ${chatters.length} personas (sin números sueltos).`);
  [...chatters].sort((a, b) => b.n - a.n).slice(0, top).forEach((r, i) => out.push(`${i + 1}. ${at(r.username)} — ${plural(r.n, "mensaje", "mensajes")} en ${plural(r.lives, "live", "lives")}`));

  const loyal = chatRows.filter((r) => !optOut.has(r.key)).sort((a, b) => b.lives - a.lives || b.n - a.n);
  if (loyal.length) {
    out.push("", "## Los que más lives vinieron (escribieron en el chat)");
    loyal.slice(0, top).forEach((r, i) => out.push(`${i + 1}. ${at(r.username)} — ${plural(r.lives, "live", "lives")}`));
  }

  const tips = tipRows.filter((r) => !optOut.has(r.key)).sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0));
  out.push("", "## Propinas (donaciones)");
  out.push(
    tips.length
      ? `${tips.slice(0, top).map((t) => `${at(t.username ?? "?")} ${mxn(t.amount ?? 0)}${t.n > 1 ? ` (${t.n} veces)` : ""}`).join(", ")} · total ${mxn(tips.reduce((s, t) => s + (t.amount ?? 0), 0))}.`
      : "Nadie dio propina en el periodo."
  );

  if (hits.length) {
    out.push("", "## Mejores hits de Mystery");
    for (const h of hits) out.push(`- ${at(h.username)}: ${h.cardName ?? "?"}${h.cardCode ? ` (${h.cardCode})` : ""}${h.valueMxn ? ` ≈ ${mxn(h.valueMxn)}` : ""}`);
  }
  return out.join("\n");
}

export async function liveNumbers(args: { cual?: string; minutos?: number; top?: number; periodo?: string }): Promise<string> {
  if (args.periodo && args.periodo !== "live" && args.periodo in PERIOD_DAYS) {
    return periodNumbers(args.periodo, Math.min(Math.max(Math.round(args.top ?? 10), 3), 30));
  }
  const live = await pickLive(args.cual);
  if (!live) return args.cual === "anterior" ? "No encontré un live anterior." : "No hay lives registrados todavía.";
  const top = Math.min(Math.max(Math.round(args.top ?? 10), 3), 30);
  const minutes = args.minutos && args.minutos > 0 ? Math.min(Math.round(args.minutos), 24 * 60) : null;
  const since = minutes ? new Date(Date.now() - minutes * 60_000) : null;
  const sinceSql = since ? Prisma.sql`AND "createdAt" >= ${since}` : Prisma.empty;
  const { liveId } = live;

  const [chatRows, chatTotal, orders, customRows, optOut, isVip] = await Promise.all([
    // Mensajes por persona: TODO el live (o la ventana), sin la tienda, sin números sueltos (votos/picks) ni basura.
    prisma.$queryRaw<{ key: string; username: string; n: number; all: number }[]>`
      SELECT coalesce("userId", 'name:' || lower(username)) AS key, max(username) AS username,
        count(*) FILTER (WHERE length(btrim(text)) >= 2 AND text !~ '^[0-9[:space:][:punct:]]+$')::int AS n,
        count(*)::int AS all
      FROM "LiveStreamEvent"
      WHERE platform = ${P} AND "liveId" = ${liveId} AND kind = 'chat' AND username IS NOT NULL
        AND coalesce("userId", '') <> ${PALMSTREET_SELLER_ID} ${sinceSql}
      GROUP BY 1 ORDER BY 3 DESC, 4 DESC LIMIT 400`,
    prisma.liveStreamEvent.count({ where: { platform: P, liveId, kind: "chat", ...(since ? { createdAt: { gte: since } } : {}) } }),
    prisma.liveStreamOrder.findMany({
      where: { platform: P, liveId, status: { not: "REJECTED" }, ...(since ? { createdAt: { gte: since } } : {}) },
      orderBy: { createdAt: "asc" },
      select: {
        id: true, username: true, userId: true, productName: true, quantity: true, priceCents: true, saleType: true,
        platformStatus: true, paymentStatus: true, status: true, createdAt: true, firstPurchase: true,
      },
    }),
    // Propinas, suscripciones, likes, compartidos, seguidores (avisos de Palmstreet en el payload).
    prisma.$queryRaw<{ ev: string; key: string; username: string | null; n: number; amount: number | null; system: boolean }[]>`
      SELECT payload->'body'->>'customEvent' AS ev,
        coalesce(payload->'ext'->>'user_id', payload->'body'->'customExts'->>'buyer_id', "userId", 'name:' || lower(username)) AS key,
        max(coalesce(payload->'ext'->>'name', payload->'body'->'customExts'->>'buyer_name', username)) AS username,
        count(*)::int AS n,
        sum(CASE WHEN payload->'ext'->>'amount' ~ '^[0-9]+(\\.[0-9]+)?$' THEN (payload->'ext'->>'amount')::numeric ELSE 0 END)::float AS amount,
        bool_or(payload->>'fromUserId' = ${SYSTEM_UID} AND payload->'body'->'customExts'->>'seller_id' = ${PALMSTREET_SELLER_ID}) AS system
      FROM "LiveStreamEvent"
      WHERE platform = ${P} AND "liveId" = ${liveId} AND kind IN ('system', 'broadcast', 'raw')
        AND payload->'body'->>'customEvent' IN ('send_tip', 'seller_subscription_created', 'live_like', 'live_share', 'live_follow') ${sinceSql}
      GROUP BY 1, 2`,
    optOutKeys(P),
    getVipMatcher(),
  ]);

  const out: string[] = [];
  const window = minutes ? ` — últimos ${minutes} min` : "";
  out.push(
    `# Números ${live.online ? "del live EN VIVO" : `del live del ${dayLabel(live.firstSeenAt)}`}${window}`,
    minutes
      ? `(Contados por Ohara en esos ${minutes} min${live.online ? "" : ", pero el live ya terminó: sin cual/minutos trae todo el live"}. Úsalos tal cual, NO cuentes mensajes tú.)`
      : "(Contados por Ohara sobre TODO el live: úsalos tal cual, NO cuentes mensajes tú.)"
  );

  // ── Ventas ──
  const valid = orders.filter((o) => !isPlatformVoided(o));
  const voided = orders.length - valid.length;
  const buyers = new Map<string, { username: string; orders: number; units: number; mxn: number; userId: string | null }>();
  for (const o of valid) {
    const key = viewerKeyOf({ userId: o.userId, username: o.username });
    const b = buyers.get(key) ?? { username: o.username, orders: 0, units: 0, mxn: 0, userId: o.userId };
    b.orders += 1;
    b.units += o.quantity || 1;
    b.mxn += (o.priceCents ?? 0) / 100;
    buyers.set(key, b);
  }
  const total = valid.reduce((s, o) => s + (o.priceCents ?? 0) / 100, 0);
  // Todo el live: el total oficial de Palmstreet (trae descuentos/ajustes que la orden suelta no).
  const official = minutes
    ? null
    : ((await prisma.liveStreamLive.findUnique({ where: { platform_liveId: { platform: P, liveId } }, select: { platformSummary: true } }))
        ?.platformSummary as { totalSales?: number } | null)?.totalSales ?? null;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const units = valid.reduce((s, o) => s + (o.quantity || 1), 0);
  out.push(
    "",
    `## Ventas`,
    valid.length
      ? `${plural(valid.length, "orden", "órdenes")} · ${plural(units, "artículo", "artículos")} · ${mxn(official ?? total)}${official ? " (total de Palmstreet)" : ""} · ${plural(buyers.size, "comprador", "compradores")}${voided ? ` · ${voided} canceladas` : ""}.`
      : "Todavía ninguna venta."
  );
  if (buyers.size) {
    out.push("", `## Quién compró más (por dinero)`);
    Array.from(buyers.values())
      .sort((a, b) => b.mxn - a.mxn || b.orders - a.orders)
      .slice(0, top)
      .forEach((b, i) =>
        out.push(
          `${i + 1}. ${at(b.username)}${isVip({ userId: b.userId, username: b.username }) ? " 👑VIP" : ""} — ${mxn(b.mxn)} · ${plural(b.orders, "orden", "órdenes")} · ${plural(b.units, "artículo", "artículos")}`
        )
      );
  }
  const biggest = [...valid].sort((a, b) => (b.priceCents ?? 0) - (a.priceCents ?? 0))[0];
  if (biggest?.priceCents) out.push(`Compra más grande: ${at(biggest.username)} ${mxn(biggest.priceCents / 100)} (${biggest.productName}).`);

  // Compradores nuevos: su primera compra con nosotros fue en este live.
  const fresh = await firstTimeBuyers(valid, live.firstSeenAt);
  if (fresh.length) out.push(`Compraron por PRIMERA vez: ${fresh.map(at).join(", ")}.`);
  const gifts = valid.filter((o) => o.saleType === "giveaway");
  if (gifts.length) out.push(`Ganaron regalos (giveaway): ${gifts.map((o) => `${at(o.username)} (${o.productName})`).join(", ")}.`);

  // ── Chat ──
  const chatters = chatRows.filter((r) => !optOut.has(r.key));
  out.push("", `## Quién comentó más`, `${chatTotal} mensajes en el chat, de ${chatters.length} personas. El conteo de cada quien no incluye números sueltos (votos/picks).`);
  chatters
    .filter((r) => r.n > 0)
    .slice(0, top)
    .forEach((r, i) => out.push(`${i + 1}. ${at(r.username)} — ${plural(r.n, "mensaje", "mensajes")}${r.all > r.n ? ` (+${r.all - r.n} votos/números)` : ""}`));
  const second = chatters.filter((r) => r.n > 0);
  if (second.length >= 2 && second[0].n === second[1].n) out.push(`Ojo: empate en el primer lugar (${second[0].n}).`);
  out.push(...(await tiktokNumbers(liveId, since, optOut, top)));

  // ── Propinas, suscripciones, likes ──
  const byEv = (ev: string) => customRows.filter((r) => r.ev === ev && !optOut.has(r.key));
  const tips = byEv("send_tip").sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0));
  out.push("", "## Propinas (donaciones)");
  out.push(
    tips.length
      ? `${tips.map((t) => `${at(t.username ?? "?")} ${mxn(t.amount ?? 0)}${t.n > 1 ? ` (${t.n} veces)` : ""}`).join(", ")} · total ${mxn(tips.reduce((s, t) => s + (t.amount ?? 0), 0))}.`
      : "Nadie ha dado propina."
  );
  const subs = byEv("seller_subscription_created").filter((r) => r.system);
  if (subs.length) out.push("", "## Se suscribieron (nuevos VIP)", subs.map((s) => at(s.username ?? "?")).join(", "));
  const likes = byEv("live_like").sort((a, b) => b.n - a.n);
  if (likes.length) {
    out.push("", "## Likes", `${likes.reduce((s, l) => s + l.n, 0)} likes. Más likes: ${likes.slice(0, 5).map((l) => `${at(l.username ?? "?")} ${l.n}`).join(", ")}.`);
  }
  const shares = byEv("live_share");
  if (shares.length) out.push(`Compartieron el live: ${shares.map((s) => at(s.username ?? "?")).join(", ")}.`);
  const follows = byEv("live_follow");
  if (follows.length) out.push(`Nuevos seguidores: ${follows.map((s) => at(s.username ?? "?")).join(", ")}.`);

  // ── Lo que cuenta Palmstreet (vistas, seguidores…): solo con el live terminado (su resumen se lee después).
  if (!minutes && !live.online) {
    const stats = (await liveStatsFor([liveId], P)).get(liveId);
    if (stats && !stats.isLive) out.push(...palmstreetLines(stats));
  }

  // ── Pendientes ──
  if (live.online && !args.cual) {
    const { rows } = await loadOrderQueue(P).catch(() => ({ rows: [] as Awaited<ReturnType<typeof loadOrderQueue>>["rows"] }));
    out.push("", "## Pendientes");
    out.push(rows.length ? `Fila de sobres: ${rows.length} por abrir. En orden: ${rows.slice(0, 12).map((r) => `${at(r.username)}${r.vip ? " 👑" : ""}`).join(", ")}${rows.length > 12 ? "…" : ""}.` : "Fila de sobres vacía.");
  } else {
    const undispatched = valid.filter((o) => o.status === "PENDING");
    if (undispatched.length) {
      out.push("", "## Pendientes", `${plural(undispatched.length, "orden", "órdenes")} de este live sin despachar: ${undispatched.slice(0, 12).map((o) => at(o.username)).join(", ")}.`);
    }
  }
  return out.join("\n");
}

/**
 * Lo de TikTok durante el live de Palmstreet (dueño 2026-12-24: Muse lee el chat de TikTok): quién comentó más y quién
 * regaló más. Aparte de Palmstreet (otra audiencia; un @ igual no es por fuerza la misma persona). Vacío si no hubo.
 */
async function tiktokNumbers(liveId: string, since: Date | null, optOut: Set<string>, top: number): Promise<string[]> {
  const scope = await liveEventsWhere(P, liveId, ["chat"]);
  const window = (scope.OR ?? []).find((w) => w.platform === "tiktok") as Prisma.LiveStreamEventWhereInput | undefined;
  const range = window?.createdAt as { gte: Date; lte: Date } | undefined;
  if (!range) return [];
  const from = since && since > range.gte ? since : range.gte;
  const streamer = DEFAULT_TIKTOK_USERNAME.toLowerCase();
  const [chat, gifts] = await Promise.all([
    prisma.$queryRaw<{ key: string; username: string; n: number }[]>`
      SELECT 'tt:' || coalesce("userId", 'name:' || lower(username)) AS key, max(username) AS username,
        count(*) FILTER (WHERE length(btrim(text)) >= 2 AND text !~ '^[0-9[:space:][:punct:]]+$')::int AS n
      FROM "LiveStreamEvent"
      WHERE platform = 'tiktok' AND kind = 'chat' AND username IS NOT NULL AND lower(username) <> ${streamer}
        AND "createdAt" >= ${from} AND "createdAt" <= ${range.lte}
      GROUP BY 1 ORDER BY 3 DESC LIMIT 200`,
    prisma.$queryRaw<{ key: string; username: string; n: number; diamonds: number }[]>`
      SELECT 'tt:' || coalesce("userId", 'name:' || lower(username)) AS key, max(username) AS username, count(*)::int AS n,
        coalesce(sum(coalesce((payload->>'diamondCount')::int, 0) * coalesce((payload->>'repeatCount')::int, 1)), 0)::int AS diamonds
      FROM "LiveStreamEvent"
      WHERE platform = 'tiktok' AND kind = 'gift' AND username IS NOT NULL
        AND "createdAt" >= ${from} AND "createdAt" <= ${range.lte}
      GROUP BY 1 ORDER BY 4 DESC, 3 DESC LIMIT 50`,
  ]);
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const chatters = chat.filter((r) => !optOut.has(r.key) && r.n > 0);
  const givers = gifts.filter((r) => !optOut.has(r.key));
  if (!chatters.length && !givers.length) return [];
  const out = ["", "## En TikTok (mismo live, otra audiencia)"];
  if (chatters.length) {
    out.push(`Quién comentó más: ${chatters.reduce((sum, r) => sum + r.n, 0)} mensajes de ${chatters.length} personas.`);
    chatters.slice(0, top).forEach((r, i) => out.push(`${i + 1}. 🎵 ${at(r.username)} — ${plural(r.n, "mensaje", "mensajes")}`));
  }
  if (givers.length) {
    out.push(`Regalos: ${givers.map((r) => `🎵 ${at(r.username)} ${r.n}${r.diamonds ? ` (💎${r.diamonds})` : ""}`).slice(0, top).join(", ")}.`);
  }
  return out;
}
