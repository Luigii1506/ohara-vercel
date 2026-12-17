import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { loadOrderQueue } from "@/lib/live-stream/orderQueue";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { isPlatformVoided } from "@/lib/live-stream/types";
import { PALMSTREET_SELLER_ID, getVipMatcher } from "@/lib/live-stream/vips";
import { at, dayLabel, optOutKeys, viewerKeyOf } from "./chat";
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

export async function liveNumbers(args: { cual?: string; minutos?: number; top?: number }): Promise<string> {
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
  if (buyers.size) {
    const firstAt = live.firstSeenAt;
    const keys = Array.from(buyers.keys());
    const names = Array.from(buyers.values()).map((b) => b.username.toLowerCase());
    const [olderLive, olderExport] = await Promise.all([
      prisma.liveStreamOrder.findMany({
        where: { platform: P, createdAt: { lt: firstAt }, OR: [{ userId: { in: keys } }, { username: { in: names, mode: "insensitive" } }] },
        select: { userId: true, username: true },
        distinct: ["username"],
      }),
      prisma.platformOrderRecord.findMany({
        where: { platform: P, orderedAt: { lt: firstAt }, OR: [{ buyerKey: { in: keys } }, { username: { in: names, mode: "insensitive" } }] },
        select: { buyerKey: true, username: true },
        distinct: ["username"],
      }),
    ]);
    const seen = new Set<string>([
      ...olderLive.flatMap((o) => [o.userId ?? "", o.username.toLowerCase()]),
      ...olderExport.flatMap((o) => [o.buyerKey, o.username.toLowerCase()]),
    ]);
    // Solo compras de verdad (quien solo ganó un regalo no «compró»).
    const paidKeys = new Set(valid.filter((o) => o.saleType !== "giveaway").map((o) => viewerKeyOf({ userId: o.userId, username: o.username })));
    const fresh = Array.from(buyers.entries()).filter(([key, b]) => paidKeys.has(key) && !seen.has(key) && !seen.has(b.username.toLowerCase()));
    if (fresh.length) out.push(`Compraron por PRIMERA vez: ${fresh.map(([, b]) => at(b.username)).join(", ")}.`);
  }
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
