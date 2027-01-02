import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { parsePrivacyCommand, setViewerOptOut } from "@/lib/live-assistant/viewers";
import { confirmFromChat, parseShippingCode } from "@/lib/shipping/links";
import { confirmLinkFromChat, parseAccountCode } from "@/lib/profile/link";
import { LINK_BONUS } from "@/lib/berries/rules";
import { parsePalmstreetFrame, parsePurchaseText } from "./palmstreet";
import { sanitizeOrdersSnapshot, syncPlatformOrders } from "./platformOrders";
import { bumpPolls } from "./polls";
import { activePolls, recordVote } from "./pollVotes";
import { pushOverlayState } from "./overlayPush";
import { announceShoutout, announceVipJumps } from "./orderQueue";
import { fireRankMoments, type RankCandidate } from "@/lib/ranking/momentsServer";
import { PALMSTREET_SELLER_ID, parseSellerSubscription, parseTip, recordVipSubscription } from "./vips";
import { claimColorBreakSeatsFromOrders } from "./colorBreak";
import { drawMysteryForOrders, returnVoidedMysteryDraws } from "./mystery";
import { voidCancelledPlays } from "@/lib/chests/fichas";
import { showResults } from "@/lib/chests/results";
import { closeSala, queueChanged } from "@/lib/chests/sala";
import { claimDoorFromChat, parseDoorNumber } from "@/lib/chests/door";
import { gamesOnline } from "@/lib/chests/onair";
import { endLiveRoom, pushLiveChat } from "@/lib/chests/room";
import { applyDuelChatTargets, fillDuelSeats, type DuelChatMessage } from "./duel";
import { applyWordGuesses, type WordGuessMessage } from "./wordGame";
import { parseTransferCommand } from "@/lib/transfers/command";
import { createChatTransfer } from "@/lib/transfers";
import { parseDebtCommand } from "@/lib/debts/command";
import { saveDebtFromChat } from "@/lib/debts";
import { isGiveawayCommand } from "@/lib/giveaway/rules";
import { enterGiveaway } from "@/lib/giveaway";
import { checkIn } from "@/lib/chests/torneo";
import { isTorneoCommand } from "@/lib/chests/torneo/bracket";
import { viewerKeyOf } from "@/lib/live-assistant/chat";
import { saveBirthdaysFromChat, type BirthdayMessage } from "@/lib/customers/birthdays";
import { registerPalmstreetPeople, type SeenPerson } from "@/lib/customers/palmstreetNames";
import { BIRTHDAY_HINT_RE } from "@/lib/customers/birthday";
import { parseDuelTarget } from "@/lib/live-overlay/duel";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import { hintTikTokLive } from "@/lib/live-overlay/tiktokControl";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { appendChatMessages, type IncomingChat } from "@/lib/live-overlay/unifiedChatServer";
import { isRelayEcho } from "@/lib/tiktok/relay";
import {
  matchPollOption,
  normalizeVoter,
  type IngestBody,
  type NormalizedLiveEvent,
  type PlatformOrdersSnapshot,
} from "./types";

/**
 * Ingesta de frames que manda la extensión de Chrome.
 *
 *   frames → parser de la plataforma → eventos normalizados
 *     → filtro por cuarto (solo el live; nada del inbox del vendedor)
 *     → LiveStreamEvent (dedupe por externalId)
 *     → procesadores: cola de compras, votos de encuesta activa, VIP
 *       automático al suscribirse (aviso oficial seller_subscription_created)
 *       + anuncio con confeti, anuncio de propina (send_tip)
 *     → lista de órdenes de la plataforma: crea las que faltan (backfill) y
 *       actualiza número/estado (cancelaciones, reembolsos)
 *     → break de colores: las órdenes "Break Rojo"… toman su lugar
 *     → duelo 1vs1: el número que escribe cada peleador en el chat; las
 *       compras nuevas llenan lugares vacíos del lobby
 *     → LiveStreamLive (latido, espectadores, pestañas, resumen de ventas)
 *
 * Idempotente: reenviar el mismo lote (reintentos, dos pestañas, dos
 * computadoras) no duplica nada. Los eventos con id de la plataforma se
 * deduplican por ese id; los que no traen id, por hash del frame + ventana de
 * 10 s. Los procesadores solo corren para eventos NUEVOS.
 */

const MAX_FRAMES_PER_BATCH = 500;
/** Avisar al worker de TikTok durante los primeros minutos del live de Palmstreet. */
const TIKTOK_HINT_AFTER_START_MS = 10 * 60_000;
const MAX_FRAME_LENGTH = 64_000;
const MAX_TEXT = 2_000;
/** Ventana para tratar dos frames idénticos sin id como el mismo evento. */
const NO_ID_DEDUPE_BUCKET_MS = 10_000;
/** Ventana para descartar una pista "dom" repetida. */
const DOM_DEDUPE_WINDOW_MS = 3 * 60_000;

export type IngestResult = {
  received: number;
  stored: number;
  duplicates: number;
  otherRoom: number;
  orders: number;
  votes: number;
  raw: number;
  /** Suscripciones nuevas → VIP. */
  vips?: number;
  /** Lugares del break de colores tomados por órdenes nuevas. */
  colorBreakSeats?: number;
  /** Cartas que salieron de mystery packs en este lote. */
  mysteryDraws?: number;
  /** Cartas de mystery que regresaron al pool (orden cancelada/reembolsada). */
  mysteryReturned?: number;
  /** Intercambios creados con «!cambio». */
  transfers?: number;
  /** Deudas guardadas con «!debo». */
  debts?: number;
  /** Entraron al giveaway con «!ficha». */
  giveaway?: number;
  /** Confirmaron que están para el torneo con «!torneo». */
  torneo?: number;
  /** Momentos del ranking (Rey / Yonko compró o entró) que salieron en el overlay. */
  rankMoments?: number;
  /** Lista de órdenes de la plataforma: leídas / creadas / actualizadas. */
  platformOrders?: { seen: number; backfilled: number; updated: number; voided: number };
};

const clip = (value: string | null | undefined, max = MAX_TEXT) =>
  value ? value.slice(0, max) : null;

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

const shortHash = (value: string) => createHash("sha1").update(value).digest("hex").slice(0, 20);

type ParsedFrames = {
  events: NormalizedLiveEvent[];
  otherRoom: number;
  sawSocketFrame: boolean;
  summary: { data: Record<string, unknown>; at: number } | null;
  orders: { snapshot: PlatformOrdersSnapshot; at: number } | null;
};

function parseFrames(body: IngestBody, liveId: string | null): ParsedFrames {
  const frames = (body.frames ?? []).slice(0, MAX_FRAMES_PER_BATCH);
  const out: ParsedFrames = { events: [], otherRoom: 0, sawSocketFrame: false, summary: null, orders: null };

  for (const frame of frames) {
    if (!frame || typeof frame !== "object") continue;

    if (frame.type === "ws" && typeof frame.data === "string") {
      if (frame.data.length > MAX_FRAME_LENGTH || body.platform !== "palmstreet") continue;
      out.sawSocketFrame = true;
      const all = parsePalmstreetFrame(frame.data);
      const mine = parsePalmstreetFrame(frame.data, liveId);
      out.otherRoom += all.length - mine.length;
      const t = Number(frame.t) || Date.now();
      const frameHash = shortHash(frame.data);
      mine.forEach((event, index) => {
        out.events.push({
          ...event,
          at: event.at ?? t,
          // Sin id de la plataforma: id sintético para no duplicar si el mismo
          // frame llega desde dos pestañas o en un reintento.
          externalId:
            event.externalId ?? `h:${frameHash}:${index}:${Math.floor(t / NO_ID_DEDUPE_BUCKET_MS)}`,
        });
      });
    } else if (frame.type === "summary" && frame.data && typeof frame.data === "object") {
      const at = Number(frame.t) || Date.now();
      if (!out.summary || at >= out.summary.at) out.summary = { data: frame.data, at };
    } else if (frame.type === "orders" && frame.data && typeof frame.data === "object") {
      const at = Number(frame.t) || Date.now();
      const snapshot = sanitizeOrdersSnapshot(frame.data);
      if (snapshot && (!out.orders || at >= out.orders.at)) out.orders = { snapshot, at };
    } else if (frame.type === "dom" && typeof frame.text === "string") {
      // v0.1: la pantalla es solo texto (no verificable). Pista, nunca orden.
      const purchase = parsePurchaseText(frame.text);
      out.events.push({
        kind: "purchase_hint",
        source: "dom",
        username: purchase?.username ?? frame.username ?? null,
        text: frame.text,
        at: frame.t,
      });
    }
  }
  return out;
}

/** Campos útiles del resumen de ventas de Palmstreet (ledger summary). */
function pickSummary(data: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (
      /^(currency|region|totalSales|netOrderAmount|unpaidTotalSales|unpaidNetOrderAmount|liveSalesAmount|preLiveSalesAmount|incomeAmount|tipsAmount)$/.test(key) ||
      /order.?count|orders?$|buyer.?count/i.test(key)
    ) {
      if (typeof value === "number" || typeof value === "string") out[key] = value;
    }
  }
  return out;
}

async function isDomDuplicate(platform: string, event: NormalizedLiveEvent) {
  if (!event.text) return true;
  const existing = await prisma.liveStreamEvent.findFirst({
    where: {
      platform,
      text: clip(event.text),
      username: event.username ?? undefined,
      createdAt: { gte: new Date(Date.now() - DOM_DEDUPE_WINDOW_MS) },
    },
    select: { id: true },
  });
  return Boolean(existing);
}

/** Un comentario más viejo que esto (reconexión, reintento) ya no sale en el chat de pantalla. */
const SCREEN_CHAT_MAX_AGE_MS = 2 * 60_000;

export async function ingestLiveStreamBatch(body: IngestBody): Promise<IngestResult> {
  const platform = body.platform;
  const liveId = body.liveId ? String(body.liveId).slice(0, 120) : null;
  const parsed = parseFrames(body, liveId);
  const result: IngestResult = {
    received: parsed.events.length,
    stored: 0,
    duplicates: 0,
    otherRoom: parsed.otherRoom,
    orders: 0,
    votes: 0,
    raw: 0,
  };

  let viewerCount: number | null = null;
  let polls: Awaited<ReturnType<typeof activePolls>> | null = null;
  const votedPolls = new Set<number>();
  const newOrderIds: number[] = [];
  const duelNumbers: DuelChatMessage[] = [];
  const wordGuesses: WordGuessMessage[] = [];
  const birthdays: BirthdayMessage[] = [];
  // Chat unificado en pantalla (lib/live-overlay/unifiedChat.ts): los comentarios nuevos de Palmstreet también salen
  // en el overlay, junto a los de TikTok.
  const screenChat: IncomingChat[] = [];
  let newVips = 0;
  let overlayTrades = false;
  const shoutouts: Parameters<typeof announceShoutout>[1][] = [];
  // Rey de los Piratas / Yonko que compran o entran → momento en el overlay (lib/ranking/momentsServer.ts).
  const rankCandidates: RankCandidate[] = [];

  // Quién escribió, compró o entró → Clientes al momento, con su nombre de hoy (lib/customers/palmstreetNames.ts).
  const people: SeenPerson[] = [];

  let liveEnd: { liveId: string; at: Date } | null = null;

  for (const event of parsed.events) {
    if (typeof event.viewerCount === "number") viewerCount = event.viewerCount;
    // Palmstreet avisa el fin del live (broadcast "live_end" con su live_id).
    if (event.kind === "broadcast" && event.text === "live_end") {
      const inner = (event.payload ?? {}) as { payload?: { live_id?: unknown } };
      const endedId = typeof inner.payload?.live_id === "string" ? inner.payload.live_id : liveId;
      if (endedId) liveEnd = { liveId: endedId.slice(0, 120), at: new Date(Math.min(event.at ?? Date.now(), Date.now())) };
    }
    if (event.ephemeral) continue;
    if (event.source === "dom" && (await isDomDuplicate(platform, event))) {
      result.duplicates += 1;
      continue;
    }

    let stored;
    try {
      stored = await prisma.liveStreamEvent.create({
        data: {
          platform,
          liveId,
          source: event.source,
          kind: event.kind,
          externalId: event.externalId ? `${event.source}:${event.externalId}`.slice(0, 200) : null,
          username: clip(event.username, 120),
          userId: clip(event.userId, 120),
          avatarUrl: clip(event.avatarUrl, 1000),
          text: clip(event.text),
          payload: event.payload === undefined ? Prisma.JsonNull : (event.payload as Prisma.InputJsonValue),
          createdAt: event.at ? new Date(Math.min(event.at, Date.now())) : undefined,
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        result.duplicates += 1; // ya procesado (reintento / otra pestaña)
        continue;
      }
      throw error;
    }
    result.stored += 1;
    if (event.kind === "raw") result.raw += 1;
    if (event.source === "ws" && (event.kind === "chat" || event.kind === "purchase" || event.kind === "join")) {
      people.push({
        userId: clip(event.userId, 120),
        username: event.username,
        avatarUrl: clip(event.avatarUrl, 1000),
        at: new Date(Math.min(event.at ?? Date.now(), Date.now())),
        create: event.kind !== "join",
      });
    }

    // ── Procesador: cola de compras (solo avisos oficiales) ─────────────────
    if (event.kind === "purchase" && event.purchase) {
      try {
        const order = await prisma.liveStreamOrder.create({
          data: {
            platform,
            liveId,
            eventId: stored.id,
            username: clip(event.username, 120) ?? "(desconocido)",
            userId: clip(event.userId, 120),
            avatarUrl: clip(event.avatarUrl, 1000),
            productName: clip(event.purchase.productName, 300) ?? "(producto)",
            quantity: event.purchase.quantity,
            externalOrderId: clip(event.purchase.orderId, 120),
            productId: clip(event.purchase.productId, 120),
            priceCents: event.purchase.priceCents ?? null,
            currency: clip(event.purchase.currency, 10),
            firstPurchase: event.purchase.firstPurchase ?? null,
          },
          select: { id: true },
        });
        newOrderIds.push(order.id);
        result.orders += 1;
        const quantity = event.purchase.quantity;
        rankCandidates.push({
          trigger: "purchase",
          userId: event.userId ?? null,
          username: event.username ?? null,
          avatarUrl: event.avatarUrl ?? null,
          product: `${quantity > 1 ? `${quantity}× ` : ""}${event.purchase.productName ?? ""}`.trim() || null,
        });
      } catch (error) {
        if (!isUniqueViolation(error)) throw error; // misma order_id ya registrada
      }
    }

    // ── Procesador: suscripción a la tienda → VIP + anuncio (aviso oficial) ─
    // ── Procesador: propina → anuncio en pantalla ─────────────────────────
    if (event.kind !== "chat") {
      const subscription = parseSellerSubscription(event.payload);
      if (subscription) {
        try {
          await recordVipSubscription(subscription);
          newVips += 1;
        } catch (error) {
          console.error("[live-stream] VIP subscription failed:", error);
        }
        shoutouts.push({
          kind: "sub",
          username: subscription.username,
          avatarUrl: subscription.avatarUrl,
          plan: subscription.plan,
        });
      }
      const tip = parseTip(event.payload);
      if (tip) shoutouts.push({ kind: "tip", username: tip.username, avatarUrl: tip.avatarUrl, amount: tip.amount });
    }

    // ── Procesador: alguien del ranking entra al live ───────────────────────
    if (event.kind === "join" && (event.userId || event.username)) {
      rankCandidates.push({ trigger: "join", userId: event.userId ?? null, username: event.username ?? null, avatarUrl: event.avatarUrl ?? null });
    }

    // ── Procesador: votos de encuestas activas ──────────────────────────────
    let votedNow = false;
    if (event.kind === "chat" && event.text && event.username) {
      polls ??= await activePolls(platform);
      for (const poll of polls) {
        const option = matchPollOption(poll.options, event.text);
        if (!option) continue;
        votedNow = true;
        await recordVote(poll, normalizeVoter(event.username), {
          username: event.username,
          userId: event.userId ?? null,
          avatarUrl: clip(event.avatarUrl, 1000),
          optionKey: option.key,
          text: clip(event.text, 300),
          eventId: stored.id,
        });
        result.votes += 1;
        votedPolls.add(poll.id);
      }
    }

    // ── Procesador: privacidad del asistente ("!olvidame" / "!recuerdame") ──
    if (event.kind === "chat" && event.username) {
      const optOut = parsePrivacyCommand(event.text);
      if (optOut !== null) {
        await setViewerOptOut(platform, { userId: event.userId ?? null, username: event.username }, optOut).catch((error) => {
          console.error("[live-stream] privacy command failed:", error);
        });
      }
    }

    // ── Procesador: "!envio 1234" confirma la dirección del formulario abierto ─
    // (/envio). La cuenta que lo escribe queda dueña de esa dirección.
    if (event.kind === "chat" && event.username) {
      const shippingCode = parseShippingCode(event.text);
      if (shippingCode) {
        await confirmFromChat(platform, { userId: event.userId ?? null, username: event.username }, shippingCode).catch((error) => {
          console.error("[live-stream] shipping code failed:", error);
        });
      }
    }

    // ── Procesador: «!cuenta 123456» vincula su cuenta de Ohara (/perfil) ───
    // Solo si el código lo pidió ESTA cuenta de Palmstreet (lib/profile/link.ts).
    if (event.kind === "chat" && event.username) {
      const accountCode = parseAccountCode(event.text);
      if (accountCode) {
        try {
          const linked = await confirmLinkFromChat(
            { userId: event.userId ?? null, username: event.username, avatarUrl: clip(event.avatarUrl, 1000) },
            accountCode
          );
          // Sale en el overlay: «@x vinculó su cuenta · +200 Berries» (así el chat se entera de los Berries).
          const token = linked ? getLiveOverlayToken() : null;
          if (linked && token) {
            await announceShoutout(token, { kind: "link", username: linked.username, avatarUrl: linked.avatarUrl, amount: LINK_BONUS });
            overlayTrades = true;
          }
        } catch (error) {
          console.error("[live-stream] account link failed:", error);
        }
      }
    }

    // ── Procesador: «!jugar 4821» = el teléfono que enseña ese número es de quien lo escribió (lib/chests/door.ts) ──
    if (event.kind === "chat" && event.username) {
      const number = parseDoorNumber(event.text);
      if (number) {
        await claimDoorFromChat({ userId: event.userId ?? null, username: event.username }, number, new Date(event.at ?? Date.now())).catch((error) => {
          console.error("[live-stream] game door failed:", error);
        });
      }
    }

    // ── Procesador: «!cambio OP12-004 @usuario» = intercambio (lib/transfers) ─
    // Lo da quien lo escribe; solo a alguien que ya conocemos. Sale en el overlay.
    if (event.kind === "chat" && event.username) {
      const command = parseTransferCommand(event.text);
      if (command) {
        try {
          const created = await createChatTransfer(
            { userId: event.userId ?? null, username: event.username, avatarUrl: clip(event.avatarUrl, 1000) },
            command,
            { eventId: stored.id, liveId, text: clip(event.text, 300) ?? "", token: getLiveOverlayToken() }
          );
          if (created) {
            result.transfers = (result.transfers ?? 0) + 1;
            overlayTrades = true;
          }
        } catch (error) {
          console.error("[live-stream] transfer command failed:", error);
        }
      }
    }

    // ── Procesador: «!debo una caja» = queda como deuda de quien lo escribió (lib/debts) ─
    // El precio se lo pone el dueño en Studio → Pedidos → Deudas. No sale en el overlay.
    if (event.kind === "chat" && event.username && event.userId !== PALMSTREET_SELLER_ID && liveId !== LIVE_SANDBOX_LIVE_ID) {
      const debt = parseDebtCommand(event.text);
      if (debt) {
        try {
          const saved = await saveDebtFromChat(
            {
              identityKey: `ps:${viewerKeyOf({ userId: event.userId ?? null, username: event.username })}`,
              username: event.username,
              avatarUrl: clip(event.avatarUrl, 1000),
            },
            debt,
            { eventId: stored.id, liveId }
          );
          if (saved) result.debts = (result.debts ?? 0) + 1;
        } catch (error) {
          console.error("[live-stream] debt command failed:", error);
        }
      }
    }

    // ── Procesador: «!ficha» = entra al giveaway de fichas, si hay uno abierto (lib/giveaway) ─
    if (event.kind === "chat" && event.username && event.userId !== PALMSTREET_SELLER_ID && liveId !== LIVE_SANDBOX_LIVE_ID && isGiveawayCommand(event.text)) {
      try {
        const entered = await enterGiveaway(
          {
            identityKey: `ps:${viewerKeyOf({ userId: event.userId ?? null, username: event.username })}`,
            username: event.username,
            avatarUrl: clip(event.avatarUrl, 1000),
          },
          new Date(Math.min(event.at ?? Date.now(), Date.now()))
        );
        if (entered) {
          result.giveaway = (result.giveaway ?? 0) + 1;
          overlayTrades = true;
        }
      } catch (error) {
        console.error("[live-stream] giveaway command failed:", error);
      }
    }

    // ── Procesador: «!torneo» = está para el torneo, si se está pasando lista (lib/chests/torneo) ─
    if (event.kind === "chat" && event.username && event.userId !== PALMSTREET_SELLER_ID && liveId !== LIVE_SANDBOX_LIVE_ID && isTorneoCommand(event.text)) {
      try {
        const identityKey = `ps:${viewerKeyOf({ userId: event.userId ?? null, username: event.username })}`;
        if (await checkIn({ identityKey, username: event.username, avatarUrl: clip(event.avatarUrl, 1000) }, new Date(Math.min(event.at ?? Date.now(), Date.now())))) {
          result.torneo = (result.torneo ?? 0) + 1;
          overlayTrades = true;
        }
      } catch (error) {
        console.error("[live-stream] torneo command failed:", error);
      }
    }

    // ── Procesador: número del duelo (mensaje que es SOLO un número) ────────
    // Si ese mismo mensaje fue un voto ("1", "2"…) de una encuesta activa, no
    // cuenta como número del duelo.
    if (!votedNow && event.kind === "chat" && event.username && parseDuelTarget(event.text) !== null) {
      duelNumbers.push({ userId: event.userId ?? null, username: event.username, text: event.text ?? "" });
    }

    // ── Procesador: chat unificado en pantalla (solo lo reciente: una reconexión no repite lo viejo) ──
    if (
      event.kind === "chat" &&
      event.username &&
      event.text &&
      liveId !== LIVE_SANDBOX_LIVE_ID &&
      !isRelayEcho(event.userId, event.text) && // nuestro mensaje de TikTok de regreso: el original ya salió
      (!event.at || Date.now() - event.at < SCREEN_CHAT_MAX_AGE_MS)
    ) {
      screenChat.push({ user: event.username, avatar: event.avatarUrl ?? null, text: event.text });
    }

    // ── Procesador: «Adivina la palabra» (el primero que la escribe gana) ───
    if (event.kind === "chat" && event.username && event.text) {
      wordGuesses.push({ userId: event.userId ?? null, username: event.username, avatarUrl: event.avatarUrl ?? null, text: event.text });
    }

    // ── Procesador: cumpleaños («mi cumpleaños es el 18 de diciembre», «hoy es mi cumple») → ficha del cliente ──
    if (event.kind === "chat" && event.username && event.text && BIRTHDAY_HINT_RE.test(event.text)) {
      birthdays.push({
        userId: event.userId ?? null,
        username: event.username,
        avatarUrl: event.avatarUrl ?? null,
        text: event.text,
        at: new Date(Math.min(event.at ?? Date.now(), Date.now())),
        liveId,
      });
    }
  }

  if (people.length && platform === "palmstreet" && liveId !== LIVE_SANDBOX_LIVE_ID) {
    await registerPalmstreetPeople(people).catch((error) => console.error("[live-stream] people failed:", error));
  }

  if (birthdays.length) {
    await saveBirthdaysFromChat(birthdays).catch((error) => console.error("[live-stream] birthdays failed:", error));
  }

  // Votos nuevos → el overlay los ve al instante (WebSocket del worker).
  let overlayDirty = overlayTrades;
  if (votedPolls.size) {
    await bumpPolls(Array.from(votedPolls));
    overlayDirty = true;
  }

  // Compras nuevas → entran a la fila del overlay; si una VIP se saltó a
  // alguien, aviso "👑 VIP se adelanta".
  if (newOrderIds.length) {
    overlayDirty = true;
    const token = getLiveOverlayToken();
    if (token) {
      try {
        await announceVipJumps(token, newOrderIds);
      } catch (error) {
        console.error("[live-stream] VIP announce failed:", error);
      }
    }
  }

  // ── Lista de órdenes de la plataforma (backfill + estados) ───────────────
  // Después de los eventos: si el aviso en vivo llegó en el mismo lote, la
  // orden ya existe y solo se completa.
  if (liveId && parsed.orders) {
    result.platformOrders = await syncPlatformOrders(
      platform,
      liveId,
      parsed.orders.snapshot,
      new Date(Math.min(parsed.orders.at, Date.now()))
    );
    // Recuperadas o canceladas: la fila cambió.
    if (result.platformOrders.backfilled || result.platformOrders.voided) overlayDirty = true;
    // Mystery: la carta de una orden cancelada/reembolsada regresa sola al pool.
    try {
      const returned = await returnVoidedMysteryDraws();
      if (returned) {
        result.mysteryReturned = returned;
        overlayDirty = true;
      }
    } catch (error) {
      console.error("[live-stream] mystery return failed:", error);
    }
  }

  // Nuevo VIP → sus órdenes pendientes se adelantan en la fila.
  if (newVips) {
    result.vips = newVips;
    overlayDirty = true;
  }

  // Rey de los Piratas / Yonko compró o entró → su momento en el overlay (en cola).
  if (rankCandidates.length) {
    try {
      const fired = await fireRankMoments(rankCandidates, liveId);
      if (fired) {
        result.rankMoments = fired;
        overlayDirty = true;
      }
    } catch (error) {
      console.error("[live-stream] rank moments failed:", error);
    }
  }

  // Suscripciones y propinas → anuncio en el overlay (en cola).
  if (shoutouts.length) {
    const token = getLiveOverlayToken();
    if (token) {
      for (const shoutout of shoutouts) {
        try {
          await announceShoutout(token, shoutout);
          overlayDirty = true;
        } catch (error) {
          console.error("[live-stream] shoutout failed:", error);
        }
      }
    }
  }

  // Break de colores: una orden "Break <color>" nueva (en vivo o recuperada)
  // toma su lugar en el juego.
  if (newOrderIds.length || result.platformOrders?.backfilled) {
    const token = getLiveOverlayToken();
    if (token) {
      try {
        const seats = await claimColorBreakSeatsFromOrders(token, platform, liveId);
        if (seats) {
          result.colorBreakSeats = seats;
          overlayDirty = true;
        }
      } catch (error) {
        console.error("[live-stream] color break seats failed:", error);
      }
    }
  }

  // Duelo 1vs1: números del chat de los peleadores + lugares vacíos del lobby.
  if (duelNumbers.length || newOrderIds.length || result.platformOrders?.backfilled) {
    const token = getLiveOverlayToken();
    if (token) {
      try {
        if (duelNumbers.length && (await applyDuelChatTargets(token, duelNumbers))) overlayDirty = true;
        if ((newOrderIds.length || result.platformOrders?.backfilled) && (await fillDuelSeats(token))) overlayDirty = true;
      } catch (error) {
        console.error("[live-stream] duel failed:", error);
      }
    }
  }

  // «Adivina la palabra»: revisa el chat nuevo (y saca la siguiente palabra si ya pasó el festejo).
  if (wordGuesses.length) {
    const token = getLiveOverlayToken();
    if (token) {
      try {
        if (await applyWordGuesses(token, wordGuesses)) overlayDirty = true;
      } catch (error) {
        console.error("[live-stream] word game failed:", error);
      }
    }
  }

  // Mystery packs: cada sobre de una orden del pool activo saca su carta y el
  // overlay la revela (en fila). Ver lib/live-stream/mystery.ts. También con
  // cada lista de órdenes (~2 min): reintenta un sorteo que haya fallado.
  if (newOrderIds.length || result.platformOrders?.backfilled || parsed.orders) {
    try {
      const draws = await drawMysteryForOrders({ sandbox: false });
      if (draws) {
        result.mysteryDraws = draws;
        overlayDirty = true;
      }
    } catch (error) {
      console.error("[live-stream] mystery draw failed:", error);
    }
  }

  // Juegos de Ohara chan: cada sobre comprado da su ficha y la sala se acomoda (lib/chests/sala.ts).
  if (newOrderIds.length || result.platformOrders?.backfilled || parsed.orders) {
    try {
      if (parsed.orders) await voidCancelledPlays();
      await queueChanged();
    } catch (error) {
      console.error("[live-stream] chest plays failed:", error);
    }
  }

  if (screenChat.length) {
    const token = getLiveOverlayToken();
    // Al chat en pantalla y al de los juegos (cloudflare-juegos/src/vivo.ts).
    const [shown] = await Promise.all([token ? appendChatMessages(token, "palmstreet", screenChat) : 0, pushLiveChat("palmstreet", screenChat)]);
    if (shown) overlayDirty = true;
  }

  if (overlayDirty) await pushOverlayState();

  // ── Salud del live (latido) ───────────────────────────────────────────────
  if (liveId) {
    const now = new Date();
    const ordersSnap = parsed.orders?.snapshot.complete ? parsed.orders : null;
    const tabs = body.tabs;
    const fields = {
      lastSeenAt: now,
      ...(parsed.sawSocketFrame ? { lastFrameAt: now } : {}),
      ...(viewerCount !== null ? { viewerCount } : {}),
      ...(tabs ? { tabCount: Math.max(0, Math.floor(tabs.count)), tabsDiscarded: Math.max(0, Math.floor(tabs.discarded)) } : {}),
      ...(body.extVersion ? { extVersion: body.extVersion.slice(0, 40) } : {}),
      ...(body.stats ? { stats: body.stats as Prisma.InputJsonValue } : {}),
      ...(parsed.summary
        ? {
            platformSummary: pickSummary(parsed.summary.data) as Prisma.InputJsonValue,
            platformSummaryAt: new Date(Math.min(parsed.summary.at, now.getTime())),
          }
        : {}),
      ...(ordersSnap
        ? {
            platformOrderCount: ordersSnap.snapshot.total ?? ordersSnap.snapshot.orders.length,
            platformGmvCents: ordersSnap.snapshot.gmvCents ?? null,
            platformOrdersAt: new Date(Math.min(ordersSnap.at, now.getTime())),
          }
        : {}),
    };
    const live = await prisma.liveStreamLive.upsert({
      where: { platform_liveId: { platform, liveId } },
      create: { platform, liveId, ...fields },
      update: fields,
      select: { firstSeenAt: true, endedAt: true },
    });
    // Multistream: al empezar el live de Palmstreet, el de TikTok casi siempre empieza también → que el worker
    // revise YA en vez de esperar su vuelta de 20 min (plan gratis). Solo los primeros minutos del live.
    if (
      platform === "palmstreet" &&
      liveId !== LIVE_SANDBOX_LIVE_ID &&
      !live.endedAt &&
      now.getTime() - live.firstSeenAt.getTime() < TIKTOK_HINT_AFTER_START_MS
    ) {
      // await: en Vercel lo que queda suelto tras responder se puede cortar (máx. 5 s, una vez cada 2 min).
      await hintTikTokLive(getLiveOverlayToken());
    }
  }

  // Fin del live: deja de contar como al aire aunque la pestaña siga abierta
  // (el asistente hace su pasada final, la voz deja de guardar).
  if (liveEnd) {
    await prisma.liveStreamLive.updateMany({
      where: { platform, liveId: liveEnd.liveId, endedAt: null },
      data: { endedAt: liveEnd.at },
    });
    // Se cierra la sala de juegos y ya no se oye al dueño ni queda el chat (si sigue en TikTok, sí).
    if (!(await gamesOnline())) {
      await closeSala().catch((error) => console.error("[live-stream] close game room failed:", error));
      // Lo de hoy no se queda puesto para el próximo live.
      await showResults(null).catch(() => null);
      await endLiveRoom();
    }
  }

  return result;
}
