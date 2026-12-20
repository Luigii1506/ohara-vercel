import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { getRankingRace, getRankingSeats, type RankSeatInternal } from "@/lib/tienda/ranking";
import { announceRankMoment, getCurrentLiveId } from "@/lib/live-stream/orderQueue";
import { pushOverlayState } from "@/lib/live-stream/overlayPush";
import { getLiveOverlayPreviewToken, getLiveOverlayToken } from "@/lib/live-overlay/token";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { LIVE_STREAM_ONLINE_MS } from "@/lib/live-stream/types";
import {
  RANK_SEAT_KEYS,
  SEAT_LABEL,
  canFireAgain,
  momentDurationMs,
  momentText,
  normalizeRankMomentConfig,
  WANTED_BOUNTY,
  videoFor,
  seatKeyOfIndex,
  type RankMomentConfig,
  type RankSeatKey,
  type RankTrigger,
} from "./moments";

/**
 * Momentos del ranking en el stream (servidor). Ver lib/ranking/moments.ts y AGENTS.md → Ranking.
 * - El ranking que manda es el de /tienda (la última semana completa: el Rey y los Yonko de toda la semana).
 * - `ingest.ts` llama a `fireRankMoments` con las compras nuevas y los que entran al live.
 * - Cada momento se encola en el control de la fila del overlay (`announceRankMoment`), como los agradecimientos.
 */

export class RankMomentError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

type LastFired = { at: string; liveId: string | null };
export type RankMomentLogEntry = {
  id: string;
  at: string;
  seat: RankSeatKey;
  trigger: RankTrigger;
  username: string;
  text: string;
  video: boolean;
  /** Prueba desde el panel (no cuenta para no repetir). */
  test?: "preview" | "obs";
};
type History = { last: Record<string, LastFired>; log: RankMomentLogEntry[] };

const LOG_MAX = 40;

const normalizeHistory = (raw: unknown): History => {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const last = r.last && typeof r.last === "object" && !Array.isArray(r.last) ? (r.last as Record<string, LastFired>) : {};
  const log = Array.isArray(r.log) ? (r.log as RankMomentLogEntry[]).filter((x) => x && typeof x.id === "string") : [];
  // Lo de hace más de 2 días ya no sirve para «no repetir».
  const cutoff = Date.now() - 2 * 24 * 60 * 60 * 1000;
  return {
    last: Object.fromEntries(Object.entries(last).filter(([, v]) => v && typeof v.at === "string" && Date.parse(v.at) > cutoff)),
    log: log.slice(0, LOG_MAX),
  };
};

export async function getRankMomentSettings(): Promise<{ config: RankMomentConfig; history: History }> {
  const row = await prisma.rankingMomentSettings.findUnique({ where: { id: 1 } });
  return { config: normalizeRankMomentConfig(row?.config), history: normalizeHistory(row?.history) };
}

export async function saveRankMomentConfig(raw: unknown): Promise<RankMomentConfig> {
  const config = normalizeRankMomentConfig(raw);
  const json = config as unknown as Prisma.InputJsonValue;
  await prisma.rankingMomentSettings.upsert({ where: { id: 1 }, create: { id: 1, config: json }, update: { config: json } });
  return config;
}

async function saveHistory(history: History) {
  const json = { last: history.last, log: history.log.slice(0, LOG_MAX) } as unknown as Prisma.InputJsonValue;
  await prisma.rankingMomentSettings.upsert({
    where: { id: 1 },
    create: { id: 1, config: {} as Prisma.InputJsonValue, history: json },
    update: { history: json },
  });
}

/** Cuentas de Palmstreet con las que puede llegar alguien del chat (mismo formato que `viewerKeyOf`). */
const keysOf = (who: { userId: string | null; username: string | null }) => {
  const keys: string[] = [];
  if (who.userId) keys.push(who.userId);
  const name = (who.username ?? "").trim().replace(/^@+/, "").toLowerCase();
  if (name) keys.push(`name:${name}`);
  return keys;
};

/** Qué lugar del ranking ocupa esta persona del chat (o null). */
export function seatOfViewer(seats: RankSeatInternal[], who: { userId: string | null; username: string | null }) {
  const keys = keysOf(who);
  if (!keys.length) return null;
  const index = seats.findIndex((seat) => seat.viewerKeys.some((key) => keys.includes(key)));
  const seatKey = index >= 0 ? seatKeyOfIndex(index) : null;
  return seatKey ? { seatKey, seat: seats[index] } : null;
}

export type RankCandidate = {
  trigger: RankTrigger;
  userId: string | null;
  username: string | null;
  avatarUrl: string | null;
  /** Compra: «3× Sobre OP18». */
  product?: string | null;
};

/**
 * Compras nuevas y entradas al live → momentos en el overlay. Una por persona y momento en cada lote (tres órdenes
 * del Rey en el mismo segundo = un solo festejo). Devuelve cuántos salieron.
 */
export async function fireRankMoments(candidates: RankCandidate[], liveId: string | null): Promise<number> {
  if (!candidates.length) return 0;
  const token = getLiveOverlayToken();
  if (!token) return 0;
  // Sin la tabla todavía (o la base no responde): nunca rompe el ingest.
  const settings = await getRankMomentSettings().catch(() => null);
  if (!settings?.config.enabled) return 0;
  const { config, history } = settings;
  const { seats } = await getRankingSeats();
  if (!seats.length) return 0;

  const now = Date.now();
  const done = new Set<string>();
  let fired = 0;
  for (const candidate of candidates) {
    const found = seatOfViewer(seats, candidate);
    if (!found) continue;
    const { seatKey, seat } = found;
    const rule = config.seats[seatKey][candidate.trigger];
    if (!rule.enabled) continue;
    const lastKey = `${candidate.trigger}:${seat.customerKey}`;
    // Compra con «Cada compra»: una por orden (no se juntan). Lo demás: una por persona en el lote.
    const perOrder = candidate.trigger === "purchase" && rule.repeat === "always";
    if (!perOrder && done.has(lastKey)) continue;
    done.add(lastKey);
    if (!canFireAgain(candidate.trigger, rule, history.last[lastKey], now, liveId)) continue;
    const video = videoFor(rule, seat.username);

    const text = momentText(config.texts[candidate.trigger], { username: seat.username, product: candidate.product });
    const moment = await announceRankMoment(token, {
      seat: seatKey,
      trigger: candidate.trigger,
      username: seat.username,
      avatarUrl: seat.avatarUrl ?? candidate.avatarUrl ?? null,
      text,
      look: rule.look,
      bounty: WANTED_BOUNTY[seatKey],
      video: video ? { url: video.url, muted: video.muted === true } : null,
      showCard: video ? rule.showCard : true,
      cardPosition: rule.cardPosition,
      durationMs: momentDurationMs(seatKey, video, rule.look),
    });
    history.last[lastKey] = { at: moment.at, liveId };
    history.log.unshift({ id: moment.id, at: moment.at, seat: seatKey, trigger: candidate.trigger, username: seat.username, text, video: Boolean(video) });
    fired += 1;
  }
  if (fired) await saveHistory(history);
  return fired;
}

// ─── Panel (Studio → Ranking) ─────────────────────────────────────────────

async function onAir(): Promise<boolean> {
  const count = await prisma.liveStreamLive.count({
    where: { endedAt: null, lastSeenAt: { gte: new Date(Date.now() - LIVE_STREAM_ONLINE_MS) }, liveId: { not: LIVE_SANDBOX_LIVE_ID } },
  });
  return count > 0;
}

/** Prueba de un momento: en la vista previa (siempre) o en OBS (solo si NO estás al aire). Usa a quien ocupa el lugar. */
export async function testRankMoment(input: { seat: unknown; trigger: unknown; target: unknown; config?: unknown }) {
  const seatKey = RANK_SEAT_KEYS.includes(input.seat as RankSeatKey) ? (input.seat as RankSeatKey) : null;
  const trigger = input.trigger === "purchase" || input.trigger === "join" ? input.trigger : null;
  if (!seatKey || !trigger) throw new RankMomentError("Lugar o momento inválido");
  const target = input.target === "obs" ? "obs" : "preview";
  const token = target === "obs" ? getLiveOverlayToken() : getLiveOverlayPreviewToken();
  if (!token) throw new RankMomentError("Falta LIVE_OVERLAY_TOKEN", 500);
  if (target === "obs" && (await onAir())) {
    throw new RankMomentError("Estás al aire: prueba solo en la vista previa (en OBS parecería que compró de verdad)", 409);
  }

  // Lo que está en pantalla del panel (aunque todavía no termine de guardarse) o lo guardado.
  const { config, history } = await getRankMomentSettings();
  const shown = input.config ? normalizeRankMomentConfig(input.config) : config;
  const rule = shown.seats[seatKey][trigger];
  const { seats } = await getRankingSeats();
  const holder = seats[RANK_SEAT_KEYS.indexOf(seatKey)] ?? null;
  const username = holder?.username ?? "ohara.tcg";
  const text = momentText(shown.texts[trigger], { username, product: "3× Sobre OP18" });
  const video = videoFor(rule, username);
  const moment = await announceRankMoment(token, {
    seat: seatKey,
    trigger,
    username,
    avatarUrl: holder?.avatarUrl ?? null,
    text,
    look: rule.look,
    bounty: WANTED_BOUNTY[seatKey],
    video: video ? { url: video.url, muted: video.muted === true } : null,
    showCard: video ? rule.showCard : true,
    cardPosition: rule.cardPosition,
    durationMs: momentDurationMs(seatKey, video, rule.look),
  });
  await pushOverlayState(token).catch(() => undefined);
  history.log.unshift({ id: moment.id, at: moment.at, seat: seatKey, trigger, username, text, video: Boolean(video), test: target });
  await saveHistory(history);
  return moment;
}

export type RankSeatView = {
  seat: RankSeatKey;
  label: string;
  username: string | null;
  avatarUrl: string | null;
  spentMxn: number | null;
  /** En el live de ahora: «here» (entró o escribió y no se ha ido), «left» (se fue), null (no ha venido). */
  presence: "here" | "left" | null;
  presenceAt: string | null;
};

export type RankRaceRow = { username: string; avatarUrl: string | null; spentMxn: number; holder: RankSeatKey | null };

/** Quién ocupa cada lugar esta semana y si está en el live ahora. */
async function seatViews(seats: RankSeatInternal[], liveId: string | null): Promise<RankSeatView[]> {
  const userIds = seats.flatMap((s) => s.viewerKeys.filter((k) => !k.startsWith("name:")));
  const names = seats.flatMap((s) => [s.username, ...s.viewerKeys.filter((k) => k.startsWith("name:")).map((k) => k.slice(5))]);
  const events =
    liveId && seats.length
      ? await prisma.liveStreamEvent.findMany({
          where: {
            liveId,
            kind: { in: ["join", "leave", "chat", "purchase"] },
            OR: [{ userId: { in: userIds } }, { username: { in: Array.from(new Set(names)), mode: "insensitive" } }],
          },
          orderBy: { createdAt: "desc" },
          take: 400,
          select: { userId: true, username: true, kind: true, createdAt: true },
        })
      : [];
  return RANK_SEAT_KEYS.map((seatKey, index) => {
    const seat = seats[index];
    if (!seat) return { seat: seatKey, label: SEAT_LABEL[seatKey], username: null, avatarUrl: null, spentMxn: null, presence: null, presenceAt: null };
    const latest = events.find((e) => seat.viewerKeys.some((key) => keysOf(e).includes(key)));
    return {
      seat: seatKey,
      label: SEAT_LABEL[seatKey],
      username: seat.username,
      avatarUrl: seat.avatarUrl,
      spentMxn: seat.spentMxn,
      presence: latest ? (latest.kind === "leave" ? "left" : "here") : null,
      presenceAt: latest ? latest.createdAt.toISOString() : null,
    };
  });
}

export async function getRankMomentsPanel() {
  const [{ config, history }, shown, race, liveId, live] = await Promise.all([
    getRankMomentSettings(),
    getRankingSeats(),
    getRankingRace(),
    getCurrentLiveId(),
    onAir(),
  ]);
  const holderOf = (customerKey: string) => {
    const index = shown.seats.findIndex((s) => s.customerKey === customerKey);
    return index >= 0 ? seatKeyOfIndex(index) : null;
  };
  return {
    config,
    log: history.log,
    weekStart: shown.weekStart,
    weekEnd: shown.weekEnd,
    seats: await seatViews(shown.seats, live ? liveId : null),
    race: {
      weekStart: race.weekStart,
      weekEnd: race.weekEnd,
      rows: race.seats.map<RankRaceRow>((s) => ({ username: s.username, avatarUrl: s.avatarUrl, spentMxn: s.spentMxn, holder: holderOf(s.customerKey) })),
    },
    onAir: live,
    previewToken: getLiveOverlayPreviewToken(),
  };
}

export type RankMomentsPanel = Awaited<ReturnType<typeof getRankMomentsPanel>>;
