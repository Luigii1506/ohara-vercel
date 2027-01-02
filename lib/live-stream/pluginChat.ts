import prisma from "@/lib/prisma";
import { TIKTOK } from "@/lib/tiktok/liveLog";
import { readGift } from "@/lib/tiktok/people";
import { GIVEAWAY_SPIN_MS } from "@/lib/giveaway/rules";
import { isRelayEcho } from "@/lib/tiktok/relay";
import { getVipMatcher, parseSellerSubscription, parseTip } from "./vips";

/**
 * El chat junto (Palmstreet + TikTok) que el plugin de Chrome pone dentro de la página del live de Palmstreet
 * (integrations/chrome-extension/ps-chat.js; dueño 2027-01-02). Lo mismo que el chat de Studio: los comentarios de ese live y
 * los de TikTok desde que empezó, sin el eco de los que la tienda pasó de TikTok a Palmstreet.
 */
export type PluginChatItem = { id: number; p: "palmstreet" | "tiktok"; user: string; avatar: string | null; text: string; at: string; vip: boolean };

/**
 * Pestaña «Eventos» del plugin (dueño 2027-01-01: «donaciones, regalos que nos mandan de TikTok, suscriptores nuevos de la palmera»
 * y «compras o giveaways ganados, tanto de la palmera como de los nuestros que hacemos»).
 * Van aparte de `items` para que un plugin viejo no los pinte como comentarios.
 */
export type PluginChatEvent = Omit<PluginChatItem, "text"> &
  (
    | { ev: "propina"; amount: number }
    | { ev: "suscriptor"; plan: string | null }
    | { ev: "regalo"; gift: string; count: number; coins: number }
    | { ev: "compra"; product: string; quantity: number; total: number | null; first: boolean }
    /** `product` null = el giveaway de fichas de Ohara («!ficha»). Su `id` es negativo: no es un evento del live. */
    | { ev: "giveaway"; product: string | null }
  );

const PALMSTREET = "palmstreet";
const FIRST = 80;
const PAGE = 200;
const FIRST_EVENTS = 200;
/** Cada cuánto para atrás se vuelven a mandar los ganadores de nuestro giveaway (el plugin quita los repetidos). */
const WINNERS_MS = 2 * 3600_000;
const AROUND_MS = 10 * 60_000;
const SELECT = { id: true, platform: true, username: true, userId: true, avatarUrl: true, text: true, createdAt: true } as const;
const EVENT_SELECT = { ...SELECT, kind: true, payload: true } as const;

const cleanUser = (name: string | null) => (name ?? "").replace(/^@+/, "") || "alguien";
const httpsOnly = (url: string | null) => (url && /^https:\/\//.test(url) ? url : null);

/** `after` = el id más alto que ya tiene el plugin (0 = lo último). En orden, del más viejo al más nuevo. */
export async function readPluginChat(liveId: string, after: number): Promise<{ items: PluginChatItem[]; events: PluginChatEvent[] }> {
  const live = await prisma.liveStreamLive.findUnique({
    where: { platform_liveId: { platform: PALMSTREET, liveId } },
    select: { firstSeenAt: true, endedAt: true },
  });
  const from = new Date((live?.firstSeenAt.getTime() ?? Date.now()) - AROUND_MS);
  const until = live?.endedAt ? new Date(live.endedAt.getTime() + AROUND_MS) : null;
  const eventPaging = { orderBy: { id: after > 0 ? ("asc" as const) : ("desc" as const) }, take: after > 0 ? PAGE : FIRST_EVENTS, select: EVENT_SELECT };
  const paging = { orderBy: { id: after > 0 ? ("asc" as const) : ("desc" as const) }, take: after > 0 ? PAGE : FIRST };
  const page = { ...paging, select: SELECT };
  const during = { createdAt: { gte: from, ...(until ? { lte: until } : {}) } };
  const newer = { id: { gt: after } };
  const [palmstreet, tiktok, notices, sales, gifts, winners, isVip] = await Promise.all([
    prisma.liveStreamEvent.findMany({ where: { platform: PALMSTREET, liveId, kind: "chat", ...newer }, ...page }),
    prisma.liveStreamEvent.findMany({
      where: { platform: TIKTOK, kind: "chat", ...during, ...newer },
      ...page,
    }),
    // Propinas y suscripciones: avisos "system" de Palmstreet (ahí mismo vienen miles de likes, por eso se filtra por su nombre).
    prisma.liveStreamEvent.findMany({
      where: {
        platform: PALMSTREET,
        liveId,
        kind: "system",
        OR: ["send_tip", "seller_subscription_created"].map((name) => ({ payload: { path: ["body", "customEvent"], equals: name } })),
        ...newer,
      },
      ...eventPaging,
    }),
    // Compras y giveaways ganados: SOLO los avisos oficiales del cuarto (`order:` = trae su orden), nunca un texto del chat.
    prisma.liveStreamEvent.findMany({
      where: {
        platform: PALMSTREET,
        liveId,
        OR: [
          { kind: "purchase", externalId: { startsWith: "ws:order:" } },
          { kind: "broadcast", text: GIVEAWAY_WON },
        ],
        ...newer,
      },
      ...eventPaging,
    }),
    prisma.liveStreamEvent.findMany({ where: { platform: TIKTOK, kind: "gift", ...during, ...newer }, ...eventPaging }),
    ourWinners(after > 0 ? new Date(Math.max(from.getTime(), Date.now() - WINNERS_MS)) : from, until),
    getVipMatcher(),
  ]);
  const rows = [...palmstreet, ...tiktok].sort((a, b) => a.id - b.id);
  // Lo primero: los últimos de las dos. Después: si una viene llena, no pasar de ahí, para no brincarse los de la otra.
  const upTo = after > 0 ? Math.min(...[palmstreet, tiktok, notices, sales, gifts].filter((list) => list.length === PAGE).map((list) => list[list.length - 1].id)) : Infinity;
  const shown = after > 0 ? rows.filter((row) => row.id <= upTo) : rows.slice(-FIRST);
  const items = shown.flatMap((row) => {
    const text = row.text?.trim();
    if (!text || (row.platform === PALMSTREET && isRelayEcho(row.userId, text))) return [];
    return [
      {
        id: row.id,
        p: row.platform === TIKTOK ? ("tiktok" as const) : ("palmstreet" as const),
        user: cleanUser(row.username),
        avatar: httpsOnly(row.avatarUrl),
        text: text.slice(0, 1000),
        at: row.createdAt.toISOString(),
        vip: row.platform === PALMSTREET && isVip({ userId: row.userId, username: row.username }),
      },
    ];
  });
  const happened = [...notices, ...sales, ...gifts].filter((row) => row.id <= upTo).sort((a, b) => a.id - b.id);
  const events = [...happened.flatMap((row) => eventOf(row, isVip)), ...winners].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return { items, events: after > 0 ? events : events.slice(-FIRST_EVENTS) };
}

const GIVEAWAY_WON = "giveaway_order_created";

/** Los que ganaron nuestro giveaway de fichas, ya que su nombre salió en el stream (antes se sabría quién va a ganar). */
async function ourWinners(from: Date, until: Date | null): Promise<PluginChatEvent[]> {
  const shown = new Date(Math.min(Date.now() - GIVEAWAY_SPIN_MS, until?.getTime() ?? Infinity));
  const rows = await prisma.fichaGiveawayEntry.findMany({
    where: { place: { not: null }, giveaway: { status: "DONE", shownAt: { gte: from, lte: shown } } },
    select: { id: true, identityKey: true, username: true, avatarUrl: true, giveaway: { select: { shownAt: true } } },
    orderBy: [{ giveawayId: "asc" }, { place: "asc" }],
  });
  return rows.map((row) => ({
    id: -row.id,
    p: row.identityKey.startsWith("tt:") ? "tiktok" : "palmstreet",
    user: cleanUser(row.username),
    avatar: httpsOnly(row.avatarUrl),
    at: new Date(row.giveaway.shownAt!.getTime() + GIVEAWAY_SPIN_MS).toISOString(),
    vip: false,
    ev: "giveaway",
    product: null,
  }));
}

type EventRow = { id: number; platform: string; kind: string; username: string | null; userId: string | null; avatarUrl: string | null; payload: unknown; createdAt: Date };

/** Las mismas reglas que el anuncio del overlay: la propina es de quien la mandó y la suscripción, solo el aviso oficial de nuestra tienda. */
function eventOf(row: EventRow, isVip: Awaited<ReturnType<typeof getVipMatcher>>): PluginChatEvent[] {
  const base = { id: row.id, at: row.createdAt.toISOString() };
  if (row.platform === TIKTOK) {
    return [{ ...base, p: "tiktok", user: cleanUser(row.username), avatar: httpsOnly(row.avatarUrl), vip: false, ev: "regalo", ...readGift(row.payload) }];
  }
  if (row.kind === "purchase" || row.kind === "broadcast") {
    const order = ((row.payload as { payload?: unknown } | null)?.payload ?? {}) as {
      product_title?: string;
      quantity?: number;
      order_price_amount?: number;
      first_purchase?: boolean;
      customer?: { name?: string; user_id?: string; photoURL?: string };
    };
    const username = order.customer?.name ?? row.username;
    const who = { ...base, p: "palmstreet" as const, user: cleanUser(username), avatar: httpsOnly(order.customer?.photoURL ?? row.avatarUrl), vip: isVip({ userId: order.customer?.user_id ?? row.userId, username }) };
    const product = order.product_title?.trim() || "(producto)";
    if (row.kind === "broadcast") return [{ ...who, ev: "giveaway", product }];
    const cents = Number(order.order_price_amount);
    return [{ ...who, ev: "compra", product, quantity: Math.max(1, Math.floor(Number(order.quantity) || 1)), total: Number.isFinite(cents) ? cents / 100 : null, first: order.first_purchase === true }];
  }
  const tip = parseTip(row.payload);
  if (tip) return [{ ...base, p: "palmstreet", user: tip.username, avatar: httpsOnly(tip.avatarUrl), vip: isVip(tip), ev: "propina", amount: tip.amount }];
  const sub = parseSellerSubscription(row.payload);
  if (sub) return [{ ...base, p: "palmstreet", user: sub.username, avatar: httpsOnly(sub.avatarUrl), vip: false, ev: "suscriptor", plan: sub.plan }];
  return [];
}
