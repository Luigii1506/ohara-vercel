import type { LiveViewer } from "@prisma/client";
import prisma from "@/lib/prisma";
import { siblingKeys, viewerKeyOfIdentity } from "@/lib/customers";
import { loadOrderQueue } from "@/lib/live-stream/orderQueue";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { isPlatformVoided } from "@/lib/live-stream/types";
import { PALMSTREET_SELLER_ID, getVipMatcher } from "@/lib/live-stream/vips";
import { ago, at, dayLabel } from "./chat";
import { buyerTotals, firstTimeBuyers } from "./rankings";
import { currentLive } from "./run";
import { ASSISTANT_NAME, ASSISTANT_PLATFORM, ASSISTANT_VOICE_USERNAME } from "./types";

/**
 * Lo que Ohara sabe de UNA persona fuera de su perfil del chat (dueño 2026-12-17: «que sus respuestas tengan más
 * sentido en contexto de la gente»): todo lo que ha comprado (live + historial de Palmstreet, todas sus cuentas unidas
 * en Clientes), su lugar entre los compradores, sus Mystery, si tiene algo en la fila o por enviar, lo que Ohara le ha
 * dicho en voz y lo que ha hecho hoy. Y para `live_ahora`, ideas de a quién saludar o agradecer.
 *
 * Nunca sale de aquí: dirección, teléfono, correo, guía, pagos (Mercado Pago) ni notas privadas del cliente. De envíos
 * solo su lugar en la fila y la fecha del último envío registrado.
 */

const P = ASSISTANT_PLATFORM;
const DAY = 24 * 60 * 60 * 1000;
const mxn = (n: number) => `$${Math.round(n).toLocaleString("es-MX")}`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const squash = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

type Who = { userIds: string[]; names: string[]; viewerKeys: string[] };

/** Todas las cuentas de Palmstreet de la persona (las unidas a mano en Clientes incluidas). */
async function whoOf(viewer: LiveViewer): Promise<Who> {
  const self = `ps:${viewer.viewerKey}`;
  const siblings = (await siblingKeys([self]).catch(() => new Map<string, string[]>())).get(self) ?? [self];
  const viewerKeys = Array.from(new Set([viewer.viewerKey, ...siblings.map(viewerKeyOfIdentity).filter((k): k is string => Boolean(k))]));
  const others = viewerKeys.filter((k) => k !== viewer.viewerKey);
  const otherViewers = others.length
    ? await prisma.liveViewer.findMany({ where: { platform: P, viewerKey: { in: others } }, select: { username: true, aliases: true, userId: true } })
    : [];
  const userIds = new Set<string>();
  const names = new Set<string>();
  for (const v of [viewer, ...otherViewers]) {
    if (v.userId) userIds.add(v.userId);
    for (const n of [v.username, ...v.aliases]) if (n) names.add(n.replace(/^@+/, "").toLowerCase());
  }
  for (const k of viewerKeys) {
    if (k.startsWith("name:")) names.add(k.slice(5));
    else userIds.add(k);
  }
  return { userIds: Array.from(userIds), names: Array.from(names), viewerKeys };
}

/** Filtro «es esta persona» (sirve para órdenes y eventos: los dos tienen userId + username). */
const personFilter = (who: Who) => [
  ...(who.userIds.length ? [{ userId: { in: who.userIds } }] : []),
  ...(who.names.length ? [{ username: { in: who.names, mode: "insensitive" as const } }] : []),
];

/** Reduce «Sobre OP13 (3 Sobres) - Live» a algo que se pueda decir en voz. */
const productLabel = (name: string) => name.replace(/\s+/g, " ").trim().slice(0, 60);

/** Las líneas extra de `quien_es`. */
export async function personDossier(viewer: LiveViewer, now = new Date()): Promise<string[]> {
  const who = await whoOf(viewer);
  const or = personFilter(who);
  if (!or.length) return [];
  const live = await currentLive(P);
  const liveOnline = Boolean(live?.online);

  // Como lo transcribe la voz: «el_primo» también como «el primo».
  const nameMentions = Array.from(new Set(who.names.flatMap((n) => [n, n.replace(/[_.]+/g, " ").trim()]))).filter((n) => n.length >= 3);
  const [liveOrders, exportRows, draws, vipRow, ranking, speech, tonightChat, tonightTips, queue] = await Promise.all([
    prisma.liveStreamOrder.findMany({
      where: { platform: P, status: { not: "REJECTED" }, liveId: { not: LIVE_SANDBOX_LIVE_ID }, OR: or },
      orderBy: { createdAt: "asc" },
      select: {
        id: true, liveId: true, productName: true, quantity: true, priceCents: true, saleType: true, status: true,
        orderNumber: true, platformStatus: true, paymentStatus: true, createdAt: true,
      },
    }),
    prisma.platformOrderRecord.findMany({
      where: {
        platform: P,
        liveOrderId: null,
        OR: [
          ...(who.viewerKeys.length ? [{ buyerKey: { in: who.viewerKeys } }] : []),
          ...(who.names.length ? [{ username: { in: who.names, mode: "insensitive" as const } }] : []),
        ],
      },
      select: { orderNumber: true, itemTitle: true, quantity: true, priceCents: true, orderedAt: true, status: true },
    }),
    prisma.mysteryDraw.findMany({
      where: {
        platform: P, returnedAt: null, cardName: { not: null }, revealAt: { lte: now }, liveId: { not: LIVE_SANDBOX_LIVE_ID },
        OR: [
          ...(who.userIds.length ? [{ userId: { in: who.userIds } }] : []),
          ...(who.names.length ? [{ username: { in: who.names, mode: "insensitive" as const } }] : []),
        ],
      },
      orderBy: { revealAt: "desc" },
      select: { cardName: true, cardCode: true, valueMxn: true, tier: true, revealAt: true },
    }),
    prisma.liveStreamVip.findFirst({
      where: { platform: P, OR: [...(who.userIds.length ? [{ userId: { in: who.userIds } }] : []), { username: { in: who.names, mode: "insensitive" } }] },
      select: { createdAt: true, until: true },
    }),
    buyerTotals(null).catch(() => []),
    // Lo que Ohara (o tú, leído por Ohara) ha dicho en voz mencionándola, en cualquier live.
    nameMentions.length
      ? prisma.liveStreamEvent.findMany({
          where: { platform: P, kind: "speech", OR: nameMentions.map((n) => ({ text: { contains: n, mode: "insensitive" as const } })) },
          orderBy: { createdAt: "desc" },
          take: 6,
          select: { text: true, username: true, createdAt: true, liveId: true },
        })
      : Promise.resolve([]),
    liveOnline && live
      ? prisma.liveStreamEvent.count({
          where: { platform: P, liveId: live.liveId, kind: "chat", OR: or },
        })
      : Promise.resolve(0),
    liveOnline && live
      ? prisma.$queryRaw<{ n: number; amount: number | null }[]>`
          SELECT count(*)::int AS n,
            sum(CASE WHEN payload->'ext'->>'amount' ~ '^[0-9]+(\\.[0-9]+)?$' THEN (payload->'ext'->>'amount')::numeric ELSE 0 END)::float AS amount
          FROM "LiveStreamEvent"
          WHERE platform = ${P} AND "liveId" = ${live.liveId} AND payload->'body'->>'customEvent' = 'send_tip'
            AND (coalesce(payload->'ext'->>'user_id', "userId", '') = ANY(${who.userIds})
              OR lower(coalesce(payload->'ext'->>'name', username, '')) = ANY(${who.names}))`
      : Promise.resolve([]),
    liveOnline ? loadOrderQueue(P).catch(() => ({ rows: [] as Awaited<ReturnType<typeof loadOrderQueue>>["rows"] })) : Promise.resolve({ rows: [] }),
  ]);

  const out: string[] = [];

  // ── Compras (todas sus cuentas; el export cubre desde el 18 nov) ──
  const valid = liveOrders.filter((o) => !isPlatformVoided(o));
  const liveNumbers = new Set(valid.map((o) => o.orderNumber).filter(Boolean));
  const exported = exportRows.filter((r) => r.status !== "Canceled" && !liveNumbers.has(r.orderNumber));
  const items = [
    ...valid.map((o) => ({ at: o.createdAt, name: o.productName, units: o.quantity || 1, mxn: (o.priceCents ?? 0) / 100, order: `o${o.id}`, gift: o.saleType === "giveaway" })),
    ...exported.map((r) => ({ at: r.orderedAt, name: r.itemTitle, units: r.quantity || 1, mxn: (r.priceCents * (r.quantity || 1)) / 100, order: `x${r.orderNumber}`, gift: false })),
  ].sort((a, b) => +a.at - +b.at);
  if (items.length) {
    const total = items.reduce((s, i) => s + i.mxn, 0);
    const orders = new Set(items.map((i) => i.order)).size;
    const units = items.reduce((s, i) => s + i.units, 0);
    const others = ranking.filter((r) => !who.names.includes(r.key));
    const place = others.filter((r) => r.mxn > total).length + 1;
    const totalBuyers = others.length + 1;
    const top = new Map<string, number>();
    for (const i of items) top.set(productLabel(i.name), (top.get(productLabel(i.name)) ?? 0) + i.units);
    const favorites = Array.from(top.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3);
    out.push(
      "",
      "## Sus compras (contadas por Ohara: úsalas tal cual)",
      `${mxn(total)} en ${plural(orders, "orden", "órdenes")} (${plural(units, "artículo", "artículos")}) desde ${dayLabel(items[0].at)}; la última ${ago(items[items.length - 1].at, now)}.`,
      total > 0 ? `Lugar #${place} de ${totalBuyers} compradores de siempre por lo gastado${place <= 10 ? " (top 10)" : ""}.` : "Solo ha ganado regalos, no ha comprado.",
      `Lo que más compra: ${favorites.map(([name, n]) => `${name} (${n})`).join("; ")}.`
    );
    const gifts = items.filter((i) => i.gift);
    if (gifts.length) out.push(`Ganó regalos: ${gifts.slice(-3).map((g) => productLabel(g.name)).join("; ")}.`);
    const firstPaid = items.find((i) => !i.gift);
    if (liveOnline && live && firstPaid && firstPaid.at >= live.firstSeenAt) out.push("Hoy fue su PRIMERA compra con nosotros: dale la bienvenida.");
  } else out.push("", "## Sus compras", "Nunca ha comprado (ni en el live ni en el historial de Palmstreet).");

  // ── Mystery ──
  if (draws.length) {
    const hits = draws.filter((d) => d.tier === "hit");
    const best = [...draws].sort((a, b) => (b.valueMxn ?? 0) - (a.valueMxn ?? 0))[0];
    out.push(
      "",
      "## Mystery packs",
      `${plural(draws.length, "sobre", "sobres")}${hits.length ? `, ${plural(hits.length, "hit", "hits")}` : ", sin hits todavía"}. Su mejor carta: ${best.cardName}${best.cardCode ? ` (${best.cardCode})` : ""}${best.valueMxn ? ` ≈ ${mxn(best.valueMxn)}` : ""}. La última: ${draws[0].cardName} (${ago(draws[0].revealAt, now)}).`
    );
  }

  // ── Pendiente ahora ──
  const pending: string[] = [];
  const pos = queue.rows.findIndex((r) => (r.userId && who.userIds.includes(r.userId)) || who.names.includes(r.username.toLowerCase()));
  if (pos >= 0) pending.push(`Está en la fila de sobres: lugar ${pos + 1} de ${queue.rows.length} (compró ${ago(queue.rows[pos].createdAt, now)}).`);
  // Envíos: solo lo seguro. Casi todo se manda por fuera de Ohara, así que «sin marcar» NO significa «sin enviar».
  if (valid.length) {
    const keys = valid.flatMap((o) => [`stream:${o.id}`, `mystery:${o.id}`]);
    const last = await prisma.saleFulfillment.findFirst({
      where: { saleKey: { in: keys }, shippedAt: { not: null } },
      orderBy: { shippedAt: "desc" },
      select: { shippedAt: true },
    });
    if (last?.shippedAt) pending.push(`Su último paquete registrado se envió el ${dayLabel(last.shippedAt)}.`);
  }
  out.push(
    "",
    "## Fila y paquete",
    ...pending,
    ...(liveOnline && pos < 0 ? ["No está en la fila de sobres ahorita."] : []),
    "(Si pregunta por su paquete y aquí no hay fecha, dile que Ohara lo revisa: no afirmes que no se ha enviado. Nunca digas dirección, teléfono ni guía.)"
  );

  // ── VIP ──
  if (vipRow) out.push("", `VIP (suscriptor) desde ${dayLabel(vipRow.createdAt)}${vipRow.until ? `; canceló, tiene acceso hasta ${dayLabel(vipRow.until)}` : ""}.`);

  // ── Hoy ──
  if (liveOnline && live) {
    const today = valid.filter((o) => o.liveId === live.liveId);
    const tips = tonightTips[0];
    const bits = [
      tonightChat ? plural(tonightChat, "mensaje", "mensajes") : "no ha escrito",
      today.length ? `${plural(today.length, "compra", "compras")} (${mxn(today.reduce((s, o) => s + (o.priceCents ?? 0) / 100, 0))})` : "sin compras",
      tips?.n ? `propina ${mxn(tips.amount ?? 0)}` : null,
    ].filter(Boolean);
    out.push("", `## En este live: ${bits.join(" · ")}.`);
    const lastBefore = await prisma.liveStreamEvent.findFirst({
      where: { platform: P, kind: "chat", liveId: { notIn: [live.liveId, LIVE_SANDBOX_LIVE_ID] }, OR: or },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    if (lastBefore && live.firstSeenAt.getTime() - lastBefore.createdAt.getTime() > 7 * DAY) {
      out.push(`Regresó después de ${Math.round((live.firstSeenAt.getTime() - lastBefore.createdAt.getTime()) / DAY)} días sin escribir (última vez ${dayLabel(lastBefore.createdAt)}).`);
    }
  }

  // ── Lo que se le ha dicho en voz ──
  if (speech.length) {
    out.push("", "## Lo que Ohara (o tú) le ha dicho en voz — no te repitas");
    for (const s of speech) {
      const whoSaid = s.username === ASSISTANT_VOICE_USERNAME ? `🤖 tú (${ASSISTANT_NAME})` : "🎙️ Ohara";
      out.push(`- ${ago(s.createdAt, now)} · ${whoSaid}: "${(s.text ?? "").replace(/\s+/g, " ").slice(0, 220)}"`);
    }
  }
  return out;
}

// ─── Ideas para live_ahora ────────────────────────────────────────────────

const LIVE_MILESTONES = new Set([5, 10, 15, 20, 25, 30, 40, 50, 75, 100]);

/**
 * «Ideas para ti» en `live_ahora` (solo con el live al aire): quién regresó después de mucho, quién escribe por primera
 * vez, quién cumple N lives, VIPs en el chat, compradores nuevos, el que más lleva esperando en la fila y conocidos que
 * entraron callados. Cada lista quita a quien Ohara o tú ya mencionaron en voz en este live.
 */
export async function liveIdeas(live: { liveId: string; firstSeenAt: Date }, optOut: Set<string>, now = new Date()): Promise<string[]> {
  const { liveId, firstSeenAt } = live;
  const [here, orders, speech, queue, joins, isVip] = await Promise.all([
    prisma.$queryRaw<{ key: string; username: string; userId: string | null; n: number; firstHere: Date; lastHere: Date }[]>`
      SELECT coalesce("userId", 'name:' || lower(username)) AS key, max(username) AS username, max("userId") AS "userId",
        count(*)::int AS n, min("createdAt") AS "firstHere", max("createdAt") AS "lastHere"
      FROM "LiveStreamEvent"
      WHERE platform = ${P} AND "liveId" = ${liveId} AND kind = 'chat' AND username IS NOT NULL
        AND coalesce("userId", '') <> ${PALMSTREET_SELLER_ID}
      GROUP BY 1`,
    prisma.liveStreamOrder.findMany({
      where: { platform: P, liveId, status: { not: "REJECTED" } },
      select: { userId: true, username: true, saleType: true, platformStatus: true, paymentStatus: true },
    }),
    prisma.liveStreamEvent.findMany({ where: { platform: P, liveId, kind: "speech" }, select: { text: true } }),
    loadOrderQueue(P).catch(() => ({ rows: [] as Awaited<ReturnType<typeof loadOrderQueue>>["rows"] })),
    prisma.$queryRaw<{ key: string; username: string }[]>`
      SELECT DISTINCT ON (coalesce("userId", 'name:' || lower(username))) coalesce("userId", 'name:' || lower(username)) AS key, username
      FROM "LiveStreamEvent"
      WHERE platform = ${P} AND "liveId" = ${liveId} AND kind = 'join' AND username IS NOT NULL
        AND "createdAt" >= ${new Date(now.getTime() - 20 * 60_000)}`,
    getVipMatcher(),
  ]);
  // Solo quien anda en el chat AHORITA (escribió en los últimos 45 min): las ideas son para este momento.
  const recentFrom = now.getTime() - 45 * 60_000;
  const people = here.filter((h) => !optOut.has(h.key) && h.lastHere.getTime() >= recentFrom && h.lastHere <= now);
  // «Ya lo mencionaron en voz»: comparando sin espacios ni signos («el primo» = @el_primo).
  const spoken = squash(speech.map((s) => s.text ?? "").join(" "));
  const mentioned = (name: string) => {
    const n = squash(name);
    return n.length >= 4 && spoken.includes(n);
  };
  const fresh = (list: string[]) => list.filter((n) => !mentioned(n));

  // Su historia antes de este live (chat de otros lives).
  const keys = Array.from(new Set([...people.map((p) => p.key), ...joins.map((j) => j.key)]));
  const history = keys.length
    ? await prisma.$queryRaw<{ key: string; prevAt: Date | null; lives: number }[]>`
        SELECT coalesce("userId", 'name:' || lower(username)) AS key,
          max("createdAt") FILTER (WHERE "liveId" <> ${liveId}) AS "prevAt",
          count(DISTINCT "liveId")::int AS lives
        FROM "LiveStreamEvent"
        WHERE platform = ${P} AND kind = 'chat' AND coalesce("liveId", '') <> ${LIVE_SANDBOX_LIVE_ID}
          AND coalesce("userId", 'name:' || lower(username)) = ANY(${keys})
        GROUP BY 1`
    : [];
  const histOf = new Map(history.map((h) => [h.key, h]));
  const out: string[] = [];

  const back = people
    .map((p) => ({ p, prev: histOf.get(p.key)?.prevAt ?? null }))
    .filter(({ prev }) => prev && firstSeenAt.getTime() - prev.getTime() > 7 * DAY)
    .sort((a, b) => +a.prev! - +b.prev!);
  const backNames = fresh(back.map(({ p }) => p.username));
  if (backNames.length) {
    out.push(`- 👋 Regresaron después de mucho: ${back.filter(({ p }) => backNames.includes(p.username)).slice(0, 6).map(({ p, prev }) => `${at(p.username)} (no escribía desde el ${dayLabel(prev!)})`).join(", ")}.`);
  }

  const newcomers = fresh(people.filter((p) => !histOf.get(p.key)?.prevAt).sort((a, b) => +b.lastHere - +a.lastHere).map((p) => p.username));
  if (newcomers.length) out.push(`- 🆕 Primera vez en el chat: ${newcomers.slice(0, 8).map(at).join(", ")}${newcomers.length > 8 ? ` y ${newcomers.length - 8} más` : ""}.`);

  const milestones = people.filter((p) => LIVE_MILESTONES.has(histOf.get(p.key)?.lives ?? 0) && !mentioned(p.username));
  if (milestones.length) out.push(`- 🎉 Hoy cumplen lives con nosotros: ${milestones.slice(0, 6).map((p) => `${at(p.username)} (${histOf.get(p.key)!.lives}° live)`).join(", ")}.`);

  const vips = fresh(people.filter((p) => isVip({ userId: p.userId, username: p.username })).map((p) => p.username));
  if (vips.length) out.push(`- 👑 VIPs en el chat que nadie ha mencionado en voz: ${vips.slice(0, 8).map(at).join(", ")}.`);

  const firstBuyers = fresh(await firstTimeBuyers(orders.filter((o) => !isPlatformVoided(o)), firstSeenAt).catch(() => []));
  if (firstBuyers.length) out.push(`- 🛍️ Compraron por PRIMERA vez hoy (agradéceles): ${firstBuyers.slice(0, 8).map(at).join(", ")}.`);

  const waiting = [...queue.rows].sort((a, b) => +a.createdAt - +b.createdAt)[0];
  if (waiting && now.getTime() - waiting.createdAt.getTime() > 20 * 60_000) {
    out.push(`- ⏳ El que más lleva esperando en la fila: ${at(waiting.username)} (compró ${ago(waiting.createdAt, now)}).`);
  }

  const talking = new Set(people.map((p) => p.key));
  const lurkers = joins.filter((j) => !talking.has(j.key) && !optOut.has(j.key) && (histOf.get(j.key)?.lives ?? 0) >= 2 && !mentioned(j.username));
  if (lurkers.length) out.push(`- 👀 Conocidos que entraron hace poco y no han escrito: ${lurkers.slice(0, 6).map((j) => at(j.username)).join(", ")}.`);

  return out.length
    ? ["", `## Ideas para ti (${ASSISTANT_NAME}) — gente a la que saludar o agradecer; úsalas cuando venga al caso, no todas de golpe`, ...out, "(Para saber más de alguien: quien_es.)"]
    : [];
}
