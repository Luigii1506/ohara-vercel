import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getOverlayPoll } from "@/lib/live-stream/polls";
import { getOverlayOrderQueue } from "@/lib/live-stream/orderQueue";
import { getOverlayColorBreak } from "@/lib/live-stream/colorBreak";
import { getOverlayMystery } from "@/lib/live-stream/mystery";
import { getOverlayDuel } from "@/lib/live-stream/duel";
import { getOverlayWordGame } from "@/lib/live-stream/wordGame";
import { getOverlayGiveaway } from "@/lib/giveaway";
import { torneoOnStream } from "@/lib/chests/torneo/envivo";
import type {
  LiveOverlayBattleConfig,
  LiveOverlayBattleEvent,
  LiveOverlayBattleFighter,
  LiveOverlayBattlePower,
  LiveOverlayBattleRoster,
  LiveOverlayBattleTeam,
  LiveOverlayBattleWinMode,
  LiveOverlayBracket,
  LiveOverlayBracketData,
  LiveOverlayCard,
  LiveOverlayChatItem,
  LiveOverlayCounter,
  LiveOverlayLeaderboardEntry,
  LiveOverlayScene,
  LiveOverlaySceneType,
  LiveOverlayState,
  LiveOverlayVideoClip,
} from "@/lib/live-overlay/types";
import {
  BATTLE_POWER_DISPLAY,
  LIVE_OVERLAY_BATTLE_EVENT_MAX,
  LIVE_OVERLAY_CHAT_FEED_MAX,
  DEFAULT_LIVE_OVERLAY_COUNTERS,
  LIVE_OVERLAY_LEADERBOARD_SIZE,
  LIVE_OVERLAY_MAX_COUNTERS,
  LIVE_OVERLAY_SCENE_TYPES,
  cleanCounterIcon,
  cleanCounterLabel,
  normalizeLiveOverlayCounters,
  applyPendingBattleDot,
  createDefaultBattleConfig,
  createEmptyBracket,
  deriveLiveOverlayBattleOutcome,
} from "@/lib/live-overlay/types";
import { findLiveOverlayCombo } from "@/lib/live-overlay/combos";

/**
 * Estado del overlay persistido en Postgres (tabla LiveOverlayState). Antes era
 * un Map en memoria, que en Vercel serverless NO se comparte entre instancias:
 * el panel (POST) y el overlay (GET) podían caer en lambdas distintas y no ver
 * el mismo estado. En DB funciona confiable entre instancias.
 */

// NOTA sobre concurrencia: se probó envolver las escrituras en una
// transacción con "SELECT ... FOR UPDATE" (bloqueo real de fila) para que
// ninguna escritura pudiera pisar a otra. Bajo carga real (ráfagas de
// eventos de TikTok) esto resultó PEOR: Prisma mata la transacción a los 5s
// si tiene que esperar la fila bloqueada, y el evento se pierde con un error
// en vez de solo tardar un poco más — cambia una pérdida silenciosa rara por
// fallas duras frecuentes. La cola en orden del worker (cloudflare-live)
// ya serializa los eventos de TikTok entre sí, que es la fuente de la
// inmensa mayoría de escrituras concurrentes; una acción de Live Desk
// coincidiendo exactamente con un evento de TikTok es rara y se
// autocorrige con el siguiente evento, así que no vale la pena el riesgo.

const createDefaultCounters = (): LiveOverlayCounter[] =>
  DEFAULT_LIVE_OVERLAY_COUNTERS.map((counter) => ({ ...counter }));

const createDefaultState = (): LiveOverlayState => ({
  currentCard: null,
  counters: createDefaultCounters(),
  countersEnabled: true,
  scenes: [],
  bracket: null,
  videoClips: [],
  chatFeed: [],
  likeCount: 0,
  topLikers: [],
  topGifters: [],
  viewerCount: 0,
  battle: createDefaultBattleConfig(),
  battleRoster: {},
  poll: null,
  orderQueue: null,
  colorBreak: null,
  duel: null,
  wordGame: null,
  mystery: null,
  giveaway: null,
  torneo: null,
  updatedAt: new Date(0).toISOString(),
});

/**
 * El ranking se deriva de un tally COMPLETO por usuario (no capado), guardado
 * en `likerTallies`/`gifterTallies`. Si guardáramos solo el top N y alguien se
 * cae de la lista, su conteo anterior se pierde — la próxima tanda de likes
 * arrancaría de 0 en vez de sumar a lo que ya había dado. Cada entrada guarda
 * también el avatar más reciente que vimos de ese usuario.
 */
type TallyEntry = { count: number; avatar: string };

const normalizeTally = (raw: unknown): Record<string, TallyEntry> => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const tally: Record<string, TallyEntry> = {};
  for (const [user, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === "number") {
      // Compat con datos guardados antes de agregar avatar (solo era un número).
      if (Number.isFinite(value) && value > 0) tally[user] = { count: value, avatar: "" };
      continue;
    }
    if (value && typeof value === "object") {
      const v = value as Record<string, unknown>;
      const count = typeof v.count === "number" && Number.isFinite(v.count) ? v.count : 0;
      const avatar = typeof v.avatar === "string" ? v.avatar : "";
      if (count > 0) tally[user] = { count, avatar };
    }
  }
  return tally;
};

const topFromTally = (tally: Record<string, TallyEntry>): LiveOverlayLeaderboardEntry[] =>
  Object.entries(tally)
    .map(([user, v]) => ({ user, count: v.count, avatar: v.avatar }))
    .sort((a, b) => b.count - a.count)
    .slice(0, LIVE_OVERLAY_LEADERBOARD_SIZE);

/** Normaliza la biblioteca de clips de video. */
const normalizeVideoClips = (raw: unknown): LiveOverlayVideoClip[] => {
  if (!Array.isArray(raw)) return [];
  const clips: LiveOverlayVideoClip[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const url = typeof r.url === "string" ? r.url : "";
    const id = typeof r.id === "string" ? r.id : "";
    if (!url || !id) continue;
    clips.push({
      id,
      label: typeof r.label === "string" ? r.label : "Clip",
      emoji: typeof r.emoji === "string" ? r.emoji : "🎬",
      url,
      kind: r.kind === "audio" ? "audio" : "video",
      startSec: typeof r.startSec === "number" ? r.startSec : undefined,
      endSec: typeof r.endSec === "number" ? r.endSec : undefined,
      loop: r.loop === true,
      muted: r.muted === true,
      fit: r.fit === "contain" ? "contain" : "cover",
    });
  }
  return clips;
};

/** Normaliza el feed de chat: descarta lo inválido y recorta al máximo. */
const normalizeChatFeed = (raw: unknown): LiveOverlayChatItem[] => {
  if (!Array.isArray(raw)) return [];
  const items: LiveOverlayChatItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const id = typeof r.id === "string" ? r.id : "";
    const user = typeof r.user === "string" ? r.user : "";
    const text = typeof r.text === "string" ? r.text : "";
    if (!id || !text) continue;
    items.push({
      id,
      user,
      avatar: typeof r.avatar === "string" ? r.avatar : "",
      text,
      receivedAt:
        typeof r.receivedAt === "string" ? r.receivedAt : new Date(0).toISOString(),
      ...(r.platform === "palmstreet" || r.platform === "tiktok" ? { platform: r.platform } : {}),
    });
  }
  return items.slice(-LIVE_OVERLAY_CHAT_FEED_MAX);
};

/** Normaliza el bracket persistido (o null). */
const normalizeBracket = (raw: unknown): LiveOverlayBracket | null => {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const arr = (v: unknown, n: number) =>
    Array.isArray(v)
      ? Array.from({ length: n }, (_, i) => str(v[i]))
      : Array.from({ length: n }, () => "");
  return {
    active: r.active === true,
    title: str(r.title) || "BRACKET",
    subtitle: str(r.subtitle),
    round1: arr(r.round1, 4) as [string, string, string, string],
    round2: arr(r.round2, 2) as [string, string],
    champion: str(r.champion),
  };
};

/** Normaliza un poder individual (regalo→efecto). Descarta formas inválidas. */
const normalizeBattlePower = (raw: unknown): LiveOverlayBattlePower | null => {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown, fallback: number) =>
    typeof v === "number" && Number.isFinite(v) ? v : fallback;
  switch (r.kind) {
    case "hit":
      return { kind: "hit", amount: num(r.amount, 50) };
    case "chain":
      return {
        kind: "chain",
        amount: num(r.amount, 40),
        hops: Math.max(1, Math.trunc(num(r.hops, 3))),
      };
    case "freeze":
      return { kind: "freeze", durationMs: Math.max(0, num(r.durationMs, 5000)) };
    case "burn":
      return {
        kind: "burn",
        dmgPerTick: num(r.dmgPerTick, 10),
        durationMs: Math.max(0, num(r.durationMs, 10000)),
      };
    case "knockback":
      return { kind: "knockback" };
    case "heal":
      return { kind: "heal", amount: num(r.amount, 50) };
    case "healAll":
      return { kind: "healAll", amount: num(r.amount, 30) };
    case "shield":
      return {
        kind: "shield",
        amount: num(r.amount, 100),
        durationMs: Math.max(0, num(r.durationMs, 8000)),
      };
    case "nuke":
      return { kind: "nuke", amount: num(r.amount, 100) };
    case "growMaxHp":
      return { kind: "growMaxHp", amount: num(r.amount, 50) };
    case "rapidFire":
      return { kind: "rapidFire", durationMs: Math.max(0, num(r.durationMs, 8000)) };
    case "damageBoost":
      return {
        kind: "damageBoost",
        multiplier: Math.max(1, num(r.multiplier, 2)),
        durationMs: Math.max(0, num(r.durationMs, 8000)),
      };
    default:
      return null;
  }
};

/** Claves guardadas en minúscula: el lookup por nombre de regalo es case-insensitive. */
const normalizeGiftPowerMap = (raw: unknown): Record<string, LiveOverlayBattlePower> => {
  if (!raw || typeof raw !== "object") return {};
  const map: Record<string, LiveOverlayBattlePower> = {};
  for (const [name, value] of Object.entries(raw as Record<string, unknown>)) {
    const power = normalizeBattlePower(value);
    const key = name.trim().toLowerCase();
    if (power && key) map[key] = power;
  }
  return map;
};

const BATTLE_POWER_KINDS = Object.keys(BATTLE_POWER_DISPLAY) as LiveOverlayBattlePower["kind"][];

/** Normaliza el log corto de eventos recientes (para el letrero "qué pasó" del overlay). */
const normalizeBattleEvents = (raw: unknown): LiveOverlayBattleEvent[] => {
  if (!Array.isArray(raw)) return [];
  const events: LiveOverlayBattleEvent[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const id = typeof r.id === "string" ? r.id : "";
    const user = typeof r.user === "string" ? r.user : "";
    const team = r.team === "A" || r.team === "B" ? r.team : null;
    const kind = BATTLE_POWER_KINDS.includes(r.kind as LiveOverlayBattlePower["kind"])
      ? (r.kind as LiveOverlayBattlePower["kind"])
      : null;
    if (!id || !user || !team || !kind) continue;
    events.push({
      id,
      at: typeof r.at === "string" ? r.at : new Date(0).toISOString(),
      user,
      team,
      kind,
      targets: Array.isArray(r.targets) ? r.targets.filter((t): t is string => typeof t === "string") : [],
    });
  }
  return events.slice(-LIVE_OVERLAY_BATTLE_EVENT_MAX);
};

/** Normaliza la config de la batalla (o defaults si no hay nada guardado). */
const normalizeBattleConfig = (raw: unknown): LiveOverlayBattleConfig => {
  const base = createDefaultBattleConfig();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown, fallback: string) =>
    typeof v === "string" && v.trim() ? v : fallback;
  const num = (v: unknown, fallback: number) =>
    typeof v === "number" && Number.isFinite(v) ? v : fallback;
  const winMode: LiveOverlayBattleWinMode =
    r.winMode === "elimination" ||
    r.winMode === "firstToKills" ||
    r.winMode === "timed" ||
    r.winMode === "sandbox"
      ? r.winMode
      : base.winMode;
  return {
    active: r.active === true,
    teamAName: str(r.teamAName, base.teamAName),
    teamBName: str(r.teamBName, base.teamBName),
    teamAKeyword: str(r.teamAKeyword, base.teamAKeyword),
    teamBKeyword: str(r.teamBKeyword, base.teamBKeyword),
    maxHp: Math.max(1, Math.trunc(num(r.maxHp, base.maxHp))),
    winMode,
    killTarget:
      typeof r.killTarget === "number" && Number.isFinite(r.killTarget)
        ? Math.max(1, Math.trunc(r.killTarget))
        : base.killTarget,
    durationMs:
      typeof r.durationMs === "number" && Number.isFinite(r.durationMs)
        ? Math.max(1000, Math.trunc(r.durationMs))
        : base.durationMs,
    roundStartedAt: typeof r.roundStartedAt === "string" ? r.roundStartedAt : null,
    roundEndsAt: typeof r.roundEndsAt === "string" ? r.roundEndsAt : null,
    giftPowerMap: normalizeGiftPowerMap(r.giftPowerMap),
    backgroundUrl: typeof r.backgroundUrl === "string" && r.backgroundUrl ? r.backgroundUrl : null,
    autoFireEnabled: r.autoFireEnabled !== false,
    autoFireCooldownMs: Math.max(100, Math.trunc(num(r.autoFireCooldownMs, base.autoFireCooldownMs))),
    autoFireAmount: Math.max(1, Math.trunc(num(r.autoFireAmount, base.autoFireAmount))),
    lastAutoFireAt: typeof r.lastAutoFireAt === "string" ? r.lastAutoFireAt : null,
    recentEvents: normalizeBattleEvents(r.recentEvents),
  };
};

const normalizeBattleFighter = (raw: unknown): LiveOverlayBattleFighter | null => {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const team: LiveOverlayBattleTeam | null = r.team === "A" || r.team === "B" ? r.team : null;
  if (!team) return null;
  const num = (v: unknown, fallback: number) =>
    typeof v === "number" && Number.isFinite(v) ? v : fallback;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const strOrNull = (v: unknown) => (typeof v === "string" ? v : null);
  return {
    team,
    avatar: str(r.avatar),
    displayName: str(r.displayName),
    hp: Math.max(0, num(r.hp, 0)),
    maxHp: Math.max(1, num(r.maxHp, 1000)),
    kills: Math.max(0, Math.trunc(num(r.kills, 0))),
    shieldHp: Math.max(0, num(r.shieldHp, 0)),
    shieldUntil: strOrNull(r.shieldUntil),
    frozenUntil: strOrNull(r.frozenUntil),
    burnUntil: strOrNull(r.burnUntil),
    burnDmgPerTick: Math.max(0, num(r.burnDmgPerTick, 0)),
    burnLastTickAt: strOrNull(r.burnLastTickAt),
    rapidFireUntil: strOrNull(r.rapidFireUntil),
    damageBoostUntil: strOrNull(r.damageBoostUntil),
    damageBoostMultiplier: Math.max(1, num(r.damageBoostMultiplier, 1)),
    joinedAt: str(r.joinedAt) || new Date(0).toISOString(),
    damageDealt: Math.max(0, num(r.damageDealt, 0)),
  };
};

/** Roster completo (clave = tiktok uniqueId) — mismo patrón que likerTallies/gifterTallies. */
const normalizeBattleRoster = (raw: unknown): LiveOverlayBattleRoster => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const roster: LiveOverlayBattleRoster = {};
  for (const [user, value] of Object.entries(raw as Record<string, unknown>)) {
    const fighter = normalizeBattleFighter(value);
    if (fighter && user) roster[user] = fighter;
  }
  return roster;
};

/** Normaliza el stack de escenas: descarta lo inválido y ordena por z. */
const normalizeScenes = (raw: unknown): LiveOverlayScene[] => {
  if (!Array.isArray(raw)) return [];
  const scenes: LiveOverlayScene[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const type = record.type as LiveOverlaySceneType;
    if (!LIVE_OVERLAY_SCENE_TYPES.includes(type)) continue;
    const id = String(record.id ?? type);
    scenes.push({
      id,
      type,
      z: typeof record.z === "number" ? record.z : 0,
      visible: record.visible !== false,
      props:
        record.props && typeof record.props === "object"
          ? (record.props as Record<string, unknown>)
          : {},
      triggeredAt:
        typeof record.triggeredAt === "string" ? record.triggeredAt : null,
      ttlMs: typeof record.ttlMs === "number" ? record.ttlMs : null,
    });
  }
  return scenes.sort((a, b) => a.z - b.z);
};

/**
 * Pega lo que se calcula al leer (no se persiste en la fila del overlay):
 *   · la encuesta del chat (si hay una en pantalla)
 *   · la fila de órdenes del stream (quién sigue para abrir su sobre)
 *   · el break de colores (su propia columna JSON)
 *   · el duelo 1vs1 (su propia columna JSON)
 *   · el giveaway de fichas (lib/giveaway)
 *   · la lista de un torneo y a quién le toca (lib/chests/torneo/envivo)
 * Todas entran en la firma del estado (`updatedAt`): un voto nuevo o una orden
 * nueva la cambian y el polling condicional del overlay lo recoge. Si algo
 * falla, el overlay sigue sin esa pieza.
 */
type PreloadedOverlayExtras = {
  orderQueue?: unknown;
  colorBreak?: unknown;
  duel?: unknown;
  wordGame?: unknown;
};

const withExtras = async (
  token: string,
  state: LiveOverlayState,
  preloaded?: PreloadedOverlayExtras
): Promise<LiveOverlayState> => {
  const [poll, queue, colorBreak, duel, mystery, wordGame, giveaway, torneo] = await Promise.all([
    getOverlayPoll().catch((error) => {
      console.error("[live-overlay] poll snapshot failed:", error);
      return null;
    }),
    getOverlayOrderQueue(token, preloaded ? preloaded.orderQueue ?? null : undefined).catch((error) => {
      console.error("[live-overlay] order queue snapshot failed:", error);
      return null;
    }),
    getOverlayColorBreak(token, preloaded ? preloaded.colorBreak ?? null : undefined).catch((error) => {
      console.error("[live-overlay] color break snapshot failed:", error);
      return null;
    }),
    getOverlayDuel(token, preloaded ? preloaded.duel ?? null : undefined).catch((error) => {
      console.error("[live-overlay] duel snapshot failed:", error);
      return null;
    }),
    getOverlayMystery(token).catch((error) => {
      console.error("[live-overlay] mystery snapshot failed:", error);
      return null;
    }),
    getOverlayWordGame(token, preloaded ? preloaded.wordGame ?? null : undefined).catch((error) => {
      console.error("[live-overlay] word game snapshot failed:", error);
      return null;
    }),
    getOverlayGiveaway().catch((error) => {
      console.error("[live-overlay] giveaway snapshot failed:", error);
      return null;
    }),
    torneoOnStream().catch((error) => {
      console.error("[live-overlay] torneo snapshot failed:", error);
      return null;
    }),
  ]);
  let updatedAt =
    poll && poll.updatedAt > state.updatedAt ? poll.updatedAt : state.updatedAt;
  // Firma distinta si la encuesta aparece/desaparece aunque su hora sea vieja.
  if (poll) updatedAt = `${updatedAt}#p${poll.id}.${poll.version}`;
  if (queue) updatedAt = `${updatedAt}#q${queue.signature}`;
  if (colorBreak) updatedAt = `${updatedAt}#b${colorBreak.signature}`;
  if (duel) updatedAt = `${updatedAt}#d${duel.signature}`;
  if (mystery) updatedAt = `${updatedAt}#m${mystery.signature}`;
  if (wordGame) updatedAt = `${updatedAt}#w${wordGame.signature}`;
  if (giveaway) updatedAt = `${updatedAt}#g${giveaway.signature}`;
  if (torneo) updatedAt = `${updatedAt}#t${createHash("sha1").update(JSON.stringify(torneo)).digest("base64url").slice(0, 10)}`;
  return {
    ...state,
    poll,
    orderQueue: queue?.queue ?? null,
    colorBreak: colorBreak?.colorBreak ?? null,
    duel: duel?.duel ?? null,
    wordGame: wordGame?.wordGame ?? null,
    mystery: mystery?.mystery ?? null,
    giveaway: giveaway?.giveaway ?? null,
    torneo,
    updatedAt,
  };
};

export const getLiveOverlayState = async (
  token: string
): Promise<LiveOverlayState> => {
  const { state, extras } = await readLiveOverlayRow(token);
  return withExtras(token, state, extras);
};

const readLiveOverlayRow = async (
  token: string
): Promise<{ state: LiveOverlayState; extras: PreloadedOverlayExtras }> => {
  const row = await prisma.liveOverlayState.findUnique({ where: { token } });
  if (!row) return { state: createDefaultState(), extras: { orderQueue: null, colorBreak: null, duel: null, wordGame: null } };
  const rec = row as Record<string, unknown>;
  return {
    extras: {
      orderQueue: rec.orderQueue ?? null,
      colorBreak: rec.colorBreak ?? null,
      duel: rec.duel ?? null,
      wordGame: rec.wordGame ?? null,
    },
    state: {
      currentCard: (row.currentCard as LiveOverlayCard | null) ?? null,
      counters: normalizeLiveOverlayCounters(row.counters),
      countersEnabled: row.countersEnabled !== false,
      scenes: normalizeScenes(rec.scenes),
      bracket: normalizeBracket(rec.bracket),
      videoClips: normalizeVideoClips(rec.videoClips),
      chatFeed: normalizeChatFeed(rec.chatFeed),
      likeCount: typeof rec.likeCount === "number" ? Math.max(0, rec.likeCount) : 0,
      topLikers: topFromTally(normalizeTally(rec.likerTallies)),
      topGifters: topFromTally(normalizeTally(rec.gifterTallies)),
      viewerCount: typeof rec.viewerCount === "number" ? Math.max(0, rec.viewerCount) : 0,
      battle: normalizeBattleConfig(rec.battle),
      // Proyección de solo-lectura: aplica el daño de burn pendiente para que
      // la barra de HP se vea viva entre eventos, sin escribir nada.
      battleRoster: applyPendingBattleDot(normalizeBattleRoster(rec.battleRoster)),
      poll: null,
      orderQueue: null,
      colorBreak: null,
      duel: null,
      wordGame: null,
      mystery: null,
      giveaway: null,
      torneo: null,
      updatedAt: row.updatedAt.toISOString(),
    },
  };
};

const readLiveOverlayState = async (
  token: string
): Promise<LiveOverlayState> => (await readLiveOverlayRow(token)).state;

type PersistPayload = {
  currentCard: LiveOverlayCard | null;
  counters: LiveOverlayCounter[];
  countersEnabled: boolean;
  scenes: LiveOverlayScene[];
  bracket: LiveOverlayBracket | null;
  videoClips: LiveOverlayVideoClip[];
  /** undefined = no se toca la columna (el chat se agrega aparte, atómico: appendLiveOverlayChatItems). */
  chatFeed?: LiveOverlayChatItem[];
  likeCount: number;
  viewerCount: number;
  battle: LiveOverlayBattleConfig;
};

const persist = async (
  token: string,
  next: PersistPayload
): Promise<LiveOverlayState> => {
  const currentCardJson =
    next.currentCard === null
      ? Prisma.JsonNull
      : (next.currentCard as unknown as Prisma.InputJsonValue);
  const countersJson = next.counters as unknown as Prisma.InputJsonValue;
  const scenesJson = next.scenes as unknown as Prisma.InputJsonValue;
  const bracketJson =
    next.bracket === null
      ? Prisma.JsonNull
      : (next.bracket as unknown as Prisma.InputJsonValue);
  const videoClipsJson = next.videoClips as unknown as Prisma.InputJsonValue;
  const chatFeedJson = (next.chatFeed ?? []) as unknown as Prisma.InputJsonValue;
  const battleJson = next.battle as unknown as Prisma.InputJsonValue;
  const likeCount = Math.max(0, Math.trunc(next.likeCount));
  const viewerCount = Math.max(0, Math.trunc(next.viewerCount));

  const saved = await prisma.liveOverlayState.upsert({
    where: { token },
    create: {
      token,
      currentCard: currentCardJson,
      counters: countersJson,
      countersEnabled: next.countersEnabled,
      scenes: scenesJson,
      bracket: bracketJson,
      videoClips: videoClipsJson,
      chatFeed: chatFeedJson,
      likeCount,
      viewerCount,
      battle: battleJson,
    },
    update: {
      currentCard: currentCardJson,
      counters: countersJson,
      countersEnabled: next.countersEnabled,
      scenes: scenesJson,
      bracket: bracketJson,
      videoClips: videoClipsJson,
      ...(next.chatFeed !== undefined ? { chatFeed: chatFeedJson } : {}),
      likeCount,
      viewerCount,
      battle: battleJson,
    },
  });
  const savedRec = saved as Record<string, unknown>;
  return withExtras(
    token,
    {
      currentCard: (saved.currentCard as LiveOverlayCard | null) ?? null,
      counters: normalizeLiveOverlayCounters(saved.counters),
      countersEnabled: saved.countersEnabled !== false,
      scenes: normalizeScenes(savedRec.scenes),
      bracket: normalizeBracket(savedRec.bracket),
      videoClips: normalizeVideoClips(savedRec.videoClips),
      chatFeed: normalizeChatFeed(savedRec.chatFeed),
      likeCount: Math.max(0, (savedRec.likeCount as number) ?? 0),
      topLikers: topFromTally(normalizeTally(savedRec.likerTallies)),
      topGifters: topFromTally(normalizeTally(savedRec.gifterTallies)),
      viewerCount: Math.max(0, (savedRec.viewerCount as number) ?? 0),
      battle: normalizeBattleConfig(savedRec.battle),
      battleRoster: applyPendingBattleDot(normalizeBattleRoster(savedRec.battleRoster)),
      poll: null,
      orderQueue: null,
      colorBreak: null,
      duel: null,
      wordGame: null,
      mystery: null,
      giveaway: null,
      torneo: null,
      updatedAt: saved.updatedAt.toISOString(),
    },
    {
      orderQueue: savedRec.orderQueue ?? null,
      colorBreak: savedRec.colorBreak ?? null,
      duel: savedRec.duel ?? null,
      wordGame: savedRec.wordGame ?? null,
    }
  );
};

// El updater devuelve un PARCIAL; lo mezclamos con el estado actual, así los
// updaters existentes (que no tocan bracket) lo preservan automáticamente.
// TODO el ciclo leer→mezclar→guardar corre bajo el lock de fila (withRowLock):
// una acción de Live Desk y un evento de TikTok que lleguen casi juntos ya no
// pueden pisarse — el segundo espera a que el primero termine y parte del
// estado ya actualizado, no de uno viejo.
const updateState = async (
  token: string,
  updater: (state: LiveOverlayState) => Partial<PersistPayload>
): Promise<LiveOverlayState> => {
  // Lectura sin encuesta ni fila (no se persisten); persist() las pega al final.
  const current = await readLiveOverlayState(token);
  const patch = updater(current);
  return persist(token, {
    currentCard:
      patch.currentCard !== undefined ? patch.currentCard : current.currentCard,
    counters: patch.counters ?? current.counters,
    countersEnabled: patch.countersEnabled ?? current.countersEnabled,
    scenes: patch.scenes ?? current.scenes,
    bracket: patch.bracket !== undefined ? patch.bracket : current.bracket,
    videoClips: patch.videoClips ?? current.videoClips,
    // Solo si el cambio lo toca: reescribirlo con lo leído borraría un mensaje que llegó en medio.
    chatFeed: patch.chatFeed,
    likeCount: patch.likeCount ?? current.likeCount,
    viewerCount: patch.viewerCount ?? current.viewerCount,
    battle: patch.battle ?? current.battle,
  });
};

// ---------------------------------------------------------------------------
// Carta en vivo
// ---------------------------------------------------------------------------

export const setLiveOverlayCard = (token: string, card: LiveOverlayCard) =>
  updateState(token, (state) => ({
    currentCard: card,
    counters: state.counters,
    scenes: state.scenes,
  }));

export const clearLiveOverlayCard = (token: string) =>
  updateState(token, (state) => ({
    currentCard: null,
    counters: state.counters,
    scenes: state.scenes,
  }));

// ---------------------------------------------------------------------------
// Contadores dinámicos (CRUD)
// ---------------------------------------------------------------------------

/** Error de validación de contadores → la API responde 400 con el mensaje. */
export class LiveOverlayCounterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LiveOverlayCounterError";
    // Sin esto `instanceof` falla cuando TS compila a ES5.
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

const newCounterId = () => randomUUID().slice(0, 8);

const requireCounter = (counters: LiveOverlayCounter[], id: string) => {
  const counter = counters.find((c) => c.id === id);
  if (!counter) throw new LiveOverlayCounterError("Contador no encontrado");
  return counter;
};

const withCounter = (
  counters: LiveOverlayCounter[],
  id: string,
  change: (counter: LiveOverlayCounter) => LiveOverlayCounter
) => {
  requireCounter(counters, id);
  return counters.map((c) => (c.id === id ? change(c) : c));
};

export type LiveOverlayCounterInput = {
  label?: unknown;
  icon?: unknown;
  visible?: unknown;
};

export const createLiveOverlayCounter = (
  token: string,
  input: LiveOverlayCounterInput
) =>
  updateState(token, (state) => {
    if (state.counters.length >= LIVE_OVERLAY_MAX_COUNTERS) {
      throw new LiveOverlayCounterError(
        `Máximo ${LIVE_OVERLAY_MAX_COUNTERS} contadores`
      );
    }
    const label = cleanCounterLabel(input.label);
    const icon = cleanCounterIcon(input.icon);
    if (!label && !icon) {
      throw new LiveOverlayCounterError("Ponle un nombre o un ícono");
    }
    return {
      counters: [
        ...state.counters,
        { id: newCounterId(), label, icon, value: 0, visible: input.visible !== false },
      ],
    };
  });

export const updateLiveOverlayCounter = (
  token: string,
  id: string,
  input: LiveOverlayCounterInput
) =>
  updateState(token, (state) => ({
    counters: withCounter(state.counters, id, (counter) => {
      const label =
        input.label !== undefined ? cleanCounterLabel(input.label) : counter.label;
      const icon =
        input.icon !== undefined ? cleanCounterIcon(input.icon) : counter.icon;
      if (!label && !icon) {
        throw new LiveOverlayCounterError("Ponle un nombre o un ícono");
      }
      return {
        ...counter,
        label,
        icon,
        visible:
          typeof input.visible === "boolean" ? input.visible : counter.visible,
      };
    }),
  }));

export const deleteLiveOverlayCounter = (token: string, id: string) =>
  updateState(token, (state) => {
    requireCounter(state.counters, id);
    return { counters: state.counters.filter((c) => c.id !== id) };
  });

/** Nuevo orden por ids; los ids que falten se quedan al final en su orden. */
export const reorderLiveOverlayCounters = (token: string, ids: string[]) =>
  updateState(token, (state) => {
    const byId = new Map(state.counters.map((c) => [c.id, c]));
    const ordered = ids
      .map((id) => byId.get(id))
      .filter((c): c is LiveOverlayCounter => Boolean(c));
    const rest = state.counters.filter((c) => !ids.includes(c.id));
    return { counters: [...ordered, ...rest] };
  });

export const setLiveOverlayCounterValue = (
  token: string,
  id: string,
  value: number
) =>
  updateState(token, (state) => ({
    counters: withCounter(state.counters, id, (counter) => ({
      ...counter,
      value: Math.max(0, Math.trunc(value)),
    })),
  }));

export const incrementLiveOverlayCounter = (
  token: string,
  id: string,
  amount: number
) =>
  updateState(token, (state) => ({
    counters: withCounter(state.counters, id, (counter) => ({
      ...counter,
      value: Math.max(0, counter.value + Math.trunc(amount)),
    })),
  }));

/** Prende/apaga TODOS los contadores en el overlay (no toca su visibilidad individual). */
export const setLiveOverlayCountersEnabled = (token: string, enabled: boolean) =>
  updateState(token, () => ({ countersEnabled: enabled }));

/** Pone todos los valores en 0 (conserva los contadores). */
export const resetLiveOverlayCounters = (token: string) =>
  updateState(token, (state) => ({
    counters: state.counters.map((counter) => ({ ...counter, value: 0 })),
  }));

// ---------------------------------------------------------------------------
// Escenas (stack de capas)
// ---------------------------------------------------------------------------

/** Upsert de una escena en el stack por id (los singletons usan id = type). */
const upsertScene = (
  scenes: LiveOverlayScene[],
  scene: LiveOverlayScene
): LiveOverlayScene[] => {
  const rest = scenes.filter((s) => s.id !== scene.id);
  return [...rest, scene].sort((a, b) => a.z - b.z);
};

/**
 * Dispara una escena one-shot (confetti / sound): marca triggeredAt = ahora, así
 * el overlay la reproduce una sola vez por cada disparo. El id es el type
 * (singleton), de modo que dispararla de nuevo solo actualiza triggeredAt.
 */
export const triggerLiveOverlayScene = (
  token: string,
  type: LiveOverlaySceneType,
  props: Record<string, unknown> = {},
  options: { z?: number; ttlMs?: number | null } = {}
) =>
  updateState(token, (state) => ({
    currentCard: state.currentCard,
    counters: state.counters,
    scenes: upsertScene(state.scenes, {
      id: type,
      type,
      z: options.z ?? 50,
      visible: true,
      props,
      triggeredAt: new Date().toISOString(),
      ttlMs: options.ttlMs ?? null,
    }),
  }));

/** Crea/actualiza una escena persistente (banner). */
export const setLiveOverlayScene = (
  token: string,
  scene: {
    id: string;
    type: LiveOverlaySceneType;
    z?: number;
    visible?: boolean;
    props?: Record<string, unknown>;
  }
) =>
  updateState(token, (state) => {
    const existing = state.scenes.find((s) => s.id === scene.id);
    return {
      currentCard: state.currentCard,
      counters: state.counters,
      scenes: upsertScene(state.scenes, {
        id: scene.id,
        type: scene.type,
        z: scene.z ?? existing?.z ?? 10,
        visible: scene.visible ?? true,
        props: scene.props ?? existing?.props ?? {},
        triggeredAt: existing?.triggeredAt ?? null,
        ttlMs: existing?.ttlMs ?? null,
      }),
    };
  });

/** Oculta una escena persistente sin quitarla del stack. */
export const hideLiveOverlayScene = (token: string, id: string) =>
  updateState(token, (state) => ({
    currentCard: state.currentCard,
    counters: state.counters,
    scenes: state.scenes.map((s) =>
      s.id === id ? { ...s, visible: false } : s
    ),
  }));

/** Quita una escena del stack. */
export const removeLiveOverlayScene = (token: string, id: string) =>
  updateState(token, (state) => ({
    currentCard: state.currentCard,
    counters: state.counters,
    scenes: state.scenes.filter((s) => s.id !== id),
  }));

/** Limpia todo el stack de escenas (la ruleta y el carrusel solo se ocultan: sus opciones y fotos se quedan). */
export const clearLiveOverlayScenes = (token: string) =>
  updateState(token, (state) => ({
    currentCard: state.currentCard,
    counters: state.counters,
    scenes: state.scenes.filter((s) => ["roulette", "gallery", "chat", "chests", "gamecall"].includes(s.type)).map((s) => ({ ...s, visible: false })),
  }));

/**
 * Cambia UNA escena por id leyendo la actual (la ruleta: lib/live-overlay/rouletteServer.ts). `build` recibe la escena
 * que hay (o undefined) y regresa la nueva; puede lanzar un error para no guardar nada.
 */
export const updateLiveOverlayScene = (
  token: string,
  id: string,
  build: (existing: LiveOverlayScene | undefined) => LiveOverlayScene
) =>
  updateState(token, (state) => ({
    currentCard: state.currentCard,
    counters: state.counters,
    scenes: upsertScene(state.scenes, build(state.scenes.find((s) => s.id === id))),
  }));

/** Dispara el sello one-shot (ej. "¡VENDIDO!"). */
export const triggerLiveOverlayStamp = (
  token: string,
  text: string,
  subtitle = "",
  ttlMs = 2800
) =>
  updateState(token, (state) => ({
    currentCard: state.currentCard,
    counters: state.counters,
    scenes: upsertScene(state.scenes, {
      id: "stamp",
      type: "stamp",
      z: 55,
      visible: true,
      props: { text, subtitle },
      triggeredAt: new Date().toISOString(),
      ttlMs,
    }),
  }));

/**
 * Aplica un combo (confeti + sonido + sello) de forma ATÓMICA: un solo
 * updateState → un solo broadcast, así llega todo junto y sincronizado.
 */
export const LIVE_OVERLAY_COMBO_TTL_MS = 3000;

/**
 * Aplica un combo como UNA sola escena `combo` (confeti + sonido + sello en un
 * solo bloque, vida de 3s). "1 combo a la vez": reemplaza cualquier combo previo
 * y limpia one-shots sueltos, así NUNCA se apilan.
 */
export const applyLiveOverlayCombo = (token: string, comboId: string) =>
  updateState(token, (state) => {
    const combo = findLiveOverlayCombo(comboId);
    if (!combo) {
      return {
        currentCard: state.currentCard,
        counters: state.counters,
        scenes: state.scenes,
      };
    }
    const now = new Date().toISOString();
    const scenes = upsertScene(
      state.scenes.filter(
        (s) =>
          s.id !== "combo" &&
          s.id !== "confetti" &&
          s.id !== "sound" &&
          s.id !== "stamp"
      ),
      {
        id: "combo",
        type: "combo",
        z: 55,
        visible: true,
        props: {
          comboId: combo.id,
          confetti: !!combo.confetti,
          sfx: combo.sfx ?? "",
          emoji: combo.emoji ?? "",
          label: combo.label ?? "",
          stampText: combo.stamp?.text ?? "",
          stampSubtitle: combo.stamp?.subtitle ?? "",
        },
        triggeredAt: now,
        ttlMs: LIVE_OVERLAY_COMBO_TTL_MS,
      }
    );
    return {
      currentCard: state.currentCard,
      counters: state.counters,
      scenes,
    };
  });

// ---------------------------------------------------------------------------
// Interacción en vivo de TikTok (alertas de gift/follow en cola, chat, likes)
// ---------------------------------------------------------------------------

const LIVE_OVERLAY_ALERT_TTL_MS_DEFAULT = 4000;

/**
 * Dispara una alerta (gift/follow) como escena `alert` con id ÚNICO por
 * evento (a diferencia de las demás escenas one-shot, que son singletons por
 * `id = type`). Así varias alertas seguidas se muestran en cola en vez de
 * pisarse. Al mismo tiempo purga del stack las alertas ya vencidas, para que
 * el array no crezca sin límite.
 */
export const triggerLiveOverlayAlert = (
  token: string,
  alert: { emoji?: string; text: string; subtitle?: string; accent?: string; avatar?: string },
  ttlMs: number = LIVE_OVERLAY_ALERT_TTL_MS_DEFAULT
) =>
  updateState(token, (state) => {
    const now = Date.now();
    const alive = state.scenes.filter((s) => {
      if (s.type !== "alert") return true;
      if (!s.triggeredAt || !s.ttlMs) return false;
      return now - Date.parse(s.triggeredAt) < s.ttlMs;
    });
    const id = `alert-${now}-${Math.random().toString(36).slice(2, 8)}`;
    return {
      currentCard: state.currentCard,
      counters: state.counters,
      scenes: [
        ...alive,
        {
          id,
          type: "alert" as LiveOverlaySceneType,
          z: 60,
          visible: true,
          props: {
            emoji: alert.emoji ?? "",
            text: alert.text,
            subtitle: alert.subtitle ?? "",
            accent: alert.accent ?? "",
            avatar: alert.avatar ?? "",
          },
          triggeredAt: new Date(now).toISOString(),
          ttlMs,
        },
      ].sort((a, b) => a.z - b.z),
    };
  });

/**
 * Agrega mensajes al feed de chat del overlay (chat unificado: lib/live-overlay/unifiedChatServer.ts). ATÓMICO: un
 * solo UPDATE que toca SOLO la columna chatFeed y se queda con los últimos LIVE_OVERLAY_CHAT_FEED_MAX; así llegan
 * Palmstreet y TikTok a la vez sin pisarse ni pisar escenas/contadores (updateState reescribe la fila completa).
 */
export const appendLiveOverlayChatItems = async (
  token: string,
  items: Omit<LiveOverlayChatItem, "id" | "receivedAt">[]
): Promise<number> => {
  if (!items.length) return 0;
  const now = Date.now();
  const rows: LiveOverlayChatItem[] = items.map((item, i) => ({
    id: `chat-${now}-${i}-${Math.random().toString(36).slice(2, 8)}`,
    user: item.user.slice(0, 60),
    avatar: item.avatar ?? "",
    text: item.text.slice(0, 300),
    receivedAt: new Date(now).toISOString(),
    ...(item.platform ? { platform: item.platform } : {}),
  }));
  const json = JSON.stringify(rows);
  const updated = await prisma.$executeRaw`
    UPDATE "LiveOverlayState"
    SET "chatFeed" = (
      SELECT COALESCE(jsonb_agg(elem ORDER BY ord), '[]'::jsonb)
      FROM (
        SELECT elem, ord
        FROM jsonb_array_elements(
          (CASE WHEN jsonb_typeof("chatFeed"::jsonb) = 'array' THEN "chatFeed"::jsonb ELSE '[]'::jsonb END)
            || ${json}::jsonb
        ) WITH ORDINALITY AS t(elem, ord)
        ORDER BY ord DESC
        LIMIT ${LIVE_OVERLAY_CHAT_FEED_MAX}
      ) last
    ),
    "updatedAt" = NOW()
    WHERE token = ${token}`;
  return updated ? rows.length : 0;
};

/** Fija el contador de likes al total acumulado que reporta TikTok. */
export const setLiveOverlayLikeCount = (token: string, total: number) =>
  updateState(token, () => ({
    likeCount: Math.max(0, Math.trunc(total)),
  }));

export const resetLiveOverlayLikeCount = (token: string) =>
  updateState(token, () => ({ likeCount: 0 }));

/** Fija el conteo de viewers en vivo. */
export const setLiveOverlayViewerCount = (token: string, count: number) =>
  updateState(token, () => ({
    viewerCount: Math.max(0, Math.trunc(count)),
  }));

/**
 * Suma `amount` al tally COMPLETO del usuario (no solo al top N mostrado) y
 * persiste directo en la columna correspondiente — bypasea updateState/
 * PersistPayload porque estos tallies son un detalle interno, no parte del
 * estado "editable a mano" desde Live Desk.
 */
const bumpTikTokTally = async (
  token: string,
  column: "likerTallies" | "gifterTallies",
  user: string,
  amount: number,
  avatar: string
): Promise<LiveOverlayState> => {
  const row = await prisma.liveOverlayState.findUnique({ where: { token } });
  const tally = normalizeTally(row ? (row as Record<string, unknown>)[column] : null);
  const prev = tally[user];
  tally[user] = {
    count: (prev?.count ?? 0) + amount,
    avatar: avatar || prev?.avatar || "",
  };
  const tallyJson = tally as unknown as Prisma.InputJsonValue;

  if (!row) {
    await prisma.liveOverlayState.create({
      data: {
        token,
        counters: createDefaultCounters() as unknown as Prisma.InputJsonValue,
        [column]: tallyJson,
      },
    });
  } else {
    await prisma.liveOverlayState.update({
      where: { token },
      data: { [column]: tallyJson },
    });
  }

  return getLiveOverlayState(token);
};

export const bumpLiveOverlayTopLikers = (token: string, user: string, amount: number, avatar = "") =>
  bumpTikTokTally(token, "likerTallies", user, amount, avatar);

export const bumpLiveOverlayTopGifters = (token: string, user: string, amount: number, avatar = "") =>
  bumpTikTokTally(token, "gifterTallies", user, amount, avatar);

/**
 * Conteo de UN usuario específico (esté o no en el top N mostrado) — para
 * verificar en vivo si sus eventos están llegando bien, sin depender de que
 * aparezca en el ranking.
 */
export const getLiveOverlayUserTally = async (
  token: string,
  user: string
): Promise<{ likes: number; gifts: number }> => {
  const row = await prisma.liveOverlayState.findUnique({ where: { token } });
  const likerTally = normalizeTally(row ? (row as Record<string, unknown>).likerTallies : null);
  const gifterTally = normalizeTally(row ? (row as Record<string, unknown>).gifterTallies : null);
  return { likes: likerTally[user]?.count ?? 0, gifts: gifterTally[user]?.count ?? 0 };
};

/** Limpia ambos rankings (tally completo) — se llama al conectar a un nuevo live. */
export const resetLiveOverlayLeaderboards = async (token: string): Promise<LiveOverlayState> => {
  await prisma.liveOverlayState.upsert({
    where: { token },
    create: {
      token,
      counters: createDefaultCounters() as unknown as Prisma.InputJsonValue,
      likerTallies: {},
      gifterTallies: {},
    },
    update: { likerTallies: {}, gifterTallies: {} },
  });
  return getLiveOverlayState(token);
};

/**
 * Limpia TODO lo relacionado a la interacción de TikTok del overlay (chat,
 * alertas de gift/follow, contador de likes, rankings) — se llama al
 * desconectar, así el overlay no se queda mostrando datos de un live que ya
 * terminó.
 */
export const clearLiveOverlayTikTokInteraction = async (
  token: string
): Promise<LiveOverlayState> => {
  await updateState(token, (state) => ({
    // Solo se van los de TikTok: los de Palmstreet siguen en el chat unificado.
    chatFeed: state.chatFeed.filter((item) => item.platform && item.platform !== "tiktok"),
    likeCount: 0,
    viewerCount: 0,
    scenes: state.scenes.filter((s) => s.type !== "alert"),
  }));
  return resetLiveOverlayLeaderboards(token);
};

/** Guarda/actualiza los NOMBRES del bracket (preserva la visibilidad `active`). */
export const setLiveOverlayBracket = (
  token: string,
  data: LiveOverlayBracketData
) =>
  updateState(token, (state) => ({
    bracket: {
      ...(state.bracket ?? createEmptyBracket()),
      ...data,
    },
  }));

/** Muestra/oculta el bracket como escena a pantalla completa (preserva nombres). */
export const setLiveOverlayBracketActive = (token: string, active: boolean) =>
  updateState(token, (state) => ({
    bracket: { ...(state.bracket ?? createEmptyBracket()), active },
  }));

/** Quita el bracket por completo. */
export const clearLiveOverlayBracket = (token: string) =>
  updateState(token, () => ({ bracket: null }));

/** Agrega o reemplaza (por id) un clip de video en la biblioteca. */
export const addLiveOverlayVideoClip = (
  token: string,
  clip: LiveOverlayVideoClip
) =>
  updateState(token, (state) => ({
    videoClips: [
      ...state.videoClips.filter((c) => c.id !== clip.id),
      clip,
    ],
  }));

/** Quita un clip de la biblioteca. */
export const removeLiveOverlayVideoClip = (token: string, id: string) =>
  updateState(token, (state) => ({
    videoClips: state.videoClips.filter((c) => c.id !== id),
  }));

/** Suma/resta al valor actual de la barra de meta (clamp ≥ 0). */
export const adjustLiveOverlayGoal = (token: string, amount: number) =>
  updateState(token, (state) => ({
    currentCard: state.currentCard,
    counters: state.counters,
    scenes: state.scenes.map((s) => {
      if (s.id !== "goal") return s;
      const current = Math.max(
        0,
        Math.trunc(Number(s.props.current ?? 0) + amount)
      );
      return { ...s, props: { ...s.props, current } };
    }),
  }));

// ---------------------------------------------------------------------------
// Team Battle ("Side Battle"): equipos A/B, un círculo por espectador.
// `battle` (config) va por el camino normal de updateState/PersistPayload,
// igual que `bracket` — se edita ocasionalmente desde Live Desk. `battleRoster`
// va por un camino propio (como likerTallies/gifterTallies): se muta en cada
// gift/like/comment durante una ronda activa, así que no tiene sentido
// arrastrarlo por el ciclo genérico de PersistPayload.
// ---------------------------------------------------------------------------

/** Config editable desde Live Desk (nombres, keywords, HP, modo, mapeo de poderes, fondo). */
export const setLiveOverlayBattleConfig = (
  token: string,
  patch: Partial<
    Omit<LiveOverlayBattleConfig, "active" | "roundStartedAt" | "roundEndsAt">
  >
) =>
  updateState(token, (state) => ({
    battle: { ...state.battle, ...patch },
  }));

/**
 * Lee config+roster frescos, deja que el mutator devuelva un parche de
 * cualquiera de los dos (o `null` para no-op), y persiste ambos en un solo
 * `update`. La mayoría de los eventos (join/gift/like) solo tocan el roster;
 * el auto-ataque (`applyLiveOverlayBattleAutoFire`) necesita tocar también
 * `battle.lastAutoFireAt`, por eso el mutator puede devolver ambos.
 *
 * CONCURRENCIA: a diferencia de likerTallies/gifterTallies (que aceptan
 * perder una actualización rara porque solo afecta un ranking cosmético),
 * acá SÍ importa — confirmado en vivo: con el auto-ataque escribiendo el
 * roster cada 1.5-2s desde CUALQUIER pestaña con el overlay abierto, un join
 * real llegó a perderse por completo (dos escrituras leyeron el mismo roster
 * viejo y la segunda pisó a la primera). La solución NO es volver a
 * transacciones con SELECT...FOR UPDATE (eso ya se probó y falló por el
 * timeout de 5s de Prisma bajo ráfagas, ver nota arriba) — es optimistic
 * concurrency reusando la columna `updatedAt` que ya existe: el UPDATE solo
 * aplica si nadie escribió desde que leímos, y si alguien sí escribió,
 * reintenta desde una lectura fresca. Es una sola sentencia rápida por
 * intento, sin fila bloqueada ni riesgo de timeout.
 */
const withBattleState = async (
  token: string,
  mutator: (
    config: LiveOverlayBattleConfig,
    roster: LiveOverlayBattleRoster
  ) => { config?: Partial<LiveOverlayBattleConfig>; roster?: LiveOverlayBattleRoster } | null,
  attempt = 0
): Promise<LiveOverlayState> => {
  const row = await prisma.liveOverlayState.findUnique({ where: { token } });
  const config = normalizeBattleConfig(row ? (row as Record<string, unknown>).battle : null);
  const rawRoster = normalizeBattleRoster(
    row ? (row as Record<string, unknown>).battleRoster : null
  );
  // Asienta el daño de burn pendiente ANTES del evento nuevo, así nunca se
  // pierde ni se cuenta dos veces (ver applyPendingBattleDot).
  const settledRoster = applyPendingBattleDot(rawRoster);
  const result = mutator(config, settledRoster);
  const rosterSettledOnly = settledRoster !== rawRoster;
  // Si el mutator no hizo nada (ronda inactiva, evento duplicado, etc.) pero
  // SÍ hubo daño sostenido que asentar, igual persistimos eso — si no, no
  // escribimos nada (mismo comportamiento de antes para los no-ops reales).
  if (result === null && !rosterSettledOnly) return getLiveOverlayState(token);

  const nextConfig = result?.config ? { ...config, ...result.config } : config;
  const nextRoster = result?.roster ?? settledRoster;
  const battleJson = nextConfig as unknown as Prisma.InputJsonValue;
  const rosterJson = nextRoster as unknown as Prisma.InputJsonValue;
  if (!row) {
    await prisma.liveOverlayState.create({
      data: {
        token,
        counters: createDefaultCounters() as unknown as Prisma.InputJsonValue,
        battle: battleJson,
        battleRoster: rosterJson,
      },
    });
    return getLiveOverlayState(token);
  }

  // CAS con un contador entero (`battleVersion`), NO con `updatedAt`: dos
  // escrituras concurrentes reales pueden recibir el MISMO timestamp
  // (resolución de milisegundos), lo que dejaba pasar una escritura vieja
  // como si nada hubiera cambiado — confirmado en vivo (una unión real se
  // perdió con 6 requests en paralelo aun con el chequeo por updatedAt). Un
  // entero que solo avanza en updates exitosos no tiene ese problema.
  const written = await prisma.liveOverlayState.updateMany({
    where: { token, battleVersion: row.battleVersion },
    data: { battle: battleJson, battleRoster: rosterJson, battleVersion: { increment: 1 } },
  });
  if (written.count === 0) {
    // Alguien más escribió la fila justo entre nuestra lectura y este
    // UPDATE (ej. un auto-ataque). Reintenta desde una lectura fresca en vez
    // de perder este evento. En producción real esto casi no debería competir
    // más que de a 2 (un evento de TikTok vs. un tick de auto-ataque), porque
    // el Worker ya serializa los eventos de TikTok entre sí — el tope alto es
    // solo colchón ante una ráfaga rara, con un pequeño jitter para que los
    // reintentos no vuelvan a chocar todos en el mismo instante.
    if (attempt >= 20) {
      console.error("[battle] withBattleState: se agotaron los reintentos por contención", { token });
      return getLiveOverlayState(token);
    }
    await new Promise((resolve) => setTimeout(resolve, 10 + Math.random() * 40));
    return withBattleState(token, mutator, attempt + 1);
  }
  return getLiveOverlayState(token);
};

/** Wrapper para mutators que solo tocan el roster (join/gift/like). */
const withBattleRoster = (
  token: string,
  mutator: (
    config: LiveOverlayBattleConfig,
    roster: LiveOverlayBattleRoster
  ) => LiveOverlayBattleRoster | null
): Promise<LiveOverlayState> =>
  withBattleState(token, (config, roster) => {
    const nextRoster = mutator(config, roster);
    return nextRoster === null ? null : { roster: nextRoster };
  });

const createFighter = (
  team: LiveOverlayBattleTeam,
  avatar: string,
  displayName: string,
  maxHp: number
): LiveOverlayBattleFighter => ({
  team,
  avatar,
  displayName,
  hp: maxHp,
  maxHp,
  kills: 0,
  shieldHp: 0,
  shieldUntil: null,
  frozenUntil: null,
  burnUntil: null,
  burnDmgPerTick: 0,
  burnLastTickAt: null,
  rapidFireUntil: null,
  damageBoostUntil: null,
  damageBoostMultiplier: 1,
  joinedAt: new Date().toISOString(),
  damageDealt: 0,
});

/** Inicia una ronda nueva: vacía el roster y arma los tiempos según el modo. */
export const startLiveOverlayBattleRound = async (token: string): Promise<LiveOverlayState> => {
  await prisma.liveOverlayState.upsert({
    where: { token },
    create: {
      token,
      counters: createDefaultCounters() as unknown as Prisma.InputJsonValue,
      battleRoster: {} as unknown as Prisma.InputJsonValue,
    },
    update: { battleRoster: {} as unknown as Prisma.InputJsonValue },
  });
  return updateState(token, (state) => {
    const now = Date.now();
    const config = state.battle;
    return {
      battle: {
        ...config,
        active: true,
        roundStartedAt: new Date(now).toISOString(),
        roundEndsAt:
          config.winMode === "timed" && config.durationMs
            ? new Date(now + config.durationMs).toISOString()
            : null,
        recentEvents: [],
        // Si no se resetea acá, un round que arranca mucho después del
        // anterior heredaría un `lastAutoFireAt` viejo y el catch-up de ticks
        // de `applyLiveOverlayBattleAutoFire` dispararía una ráfaga gigante
        // en el primer poll.
        lastAutoFireAt: new Date(now).toISOString(),
      },
    };
  });
};

/** Termina la ronda manualmente — el resultado se sigue derivando del HP/kills final. */
export const endLiveOverlayBattleRound = (token: string) =>
  updateState(token, (state) => ({
    battle: { ...state.battle, active: false },
  }));

/**
 * Detecta si un comentario matchea la palabra clave de unión de algún equipo.
 * Compara solo el primer "token" alfanumérico del comentario (trim + minúsculas)
 * contra la keyword configurada, para no matchear de más (ej. keyword "1" no
 * debe activarse con un comentario "100%").
 */
export const matchLiveOverlayBattleJoinKeyword = (
  config: LiveOverlayBattleConfig,
  text: string
): LiveOverlayBattleTeam | null => {
  const firstWord = text.trim().split(/\s+/)[0] ?? "";
  const token = firstWord.replace(/[^a-zA-Z0-9]+$/, "").toLowerCase();
  if (!token) return null;
  const a = config.teamAKeyword.trim().toLowerCase();
  const b = config.teamBKeyword.trim().toLowerCase();
  if (a && token === a) return "A";
  if (b && token === b) return "B";
  return null;
};

/** Une a un espectador a un equipo (no-op si la ronda no está activa/ya terminó, o si ya está en el roster). */
export const joinLiveOverlayBattleTeam = (
  token: string,
  user: string,
  avatar: string,
  team: LiveOverlayBattleTeam
) =>
  withBattleRoster(token, (config, roster) => {
    if (!user || roster[user]) return null;
    const outcome = deriveLiveOverlayBattleOutcome(config, roster);
    if (outcome.ended) return null;
    return { ...roster, [user]: createFighter(team, avatar, user, config.maxHp) };
  });

/** Sin mapeo explícito → null (el regalo no dispara ningún poder). */
const resolveGiftPower = (
  config: LiveOverlayBattleConfig,
  giftName: string
): LiveOverlayBattlePower | null => {
  const key = giftName.trim().toLowerCase();
  return (key ? config.giftPowerMap[key] : undefined) ?? null;
};

const livingMembers = (
  roster: LiveOverlayBattleRoster,
  team: LiveOverlayBattleTeam
): string[] =>
  Object.entries(roster)
    .filter(([, f]) => f.team === team && f.hp > 0)
    .map(([user]) => user);

const pickRandom = <T,>(arr: T[], n: number): T[] => {
  const copy = [...arr];
  const picked: T[] = [];
  while (copy.length > 0 && picked.length < n) {
    const idx = Math.floor(Math.random() * copy.length);
    picked.push(copy.splice(idx, 1)[0]);
  }
  return picked;
};

const opposingTeam = (team: LiveOverlayBattleTeam): LiveOverlayBattleTeam =>
  team === "A" ? "B" : "A";

/** Cuánto daño nominal lleva un "empuje" — es sobre todo un efecto visual. */
const BATTLE_KNOCKBACK_DAMAGE = 15;
/** Caída de daño por salto de un poder "chain" (cada salto pega menos). */
const BATTLE_CHAIN_DECAY = 0.7;

/** Multiplicador de daño activo de un fighter (poder "damageBoost"), o 1 si no tiene. */
const damageBoostMultiplierOf = (fighter: LiveOverlayBattleFighter, now: number): number =>
  fighter.damageBoostUntil && Date.parse(fighter.damageBoostUntil) > now
    ? fighter.damageBoostMultiplier
    : 1;

/** True si el fighter tiene "rapidFire" activo (dispara el doble en auto-ataque). */
const hasRapidFire = (fighter: LiveOverlayBattleFighter, now: number): boolean =>
  !!fighter.rapidFireUntil && Date.parse(fighter.rapidFireUntil) > now;

/** Aplica daño respetando el escudo activo (si lo hay). Devuelve si el golpe mató. */
const applyDamage = (
  fighter: LiveOverlayBattleFighter,
  amount: number,
  now: number
): { fighter: LiveOverlayBattleFighter; killed: boolean } => {
  let remaining = amount;
  let shieldHp = fighter.shieldHp;
  if (shieldHp > 0 && fighter.shieldUntil && Date.parse(fighter.shieldUntil) > now) {
    const absorbed = Math.min(shieldHp, remaining);
    shieldHp -= absorbed;
    remaining -= absorbed;
  } else {
    shieldHp = 0;
  }
  const hp = Math.max(0, fighter.hp - remaining);
  const killed = fighter.hp > 0 && hp === 0;
  return { fighter: { ...fighter, hp, shieldHp }, killed };
};

/**
 * Aplica un poder YA RESUELTO al roster (mutando `next` in-place) y devuelve
 * a quién afectó — el mismo código que dispara un regalo real y el botón de
 * "modo prueba" del panel de admin, así probar un poder a mano ejercita
 * exactamente el mismo camino (targeting, muertes, animación) que vería un
 * espectador real, no un atajo aparte que se puede desincronizar.
 */
const applyResolvedBattlePower = (
  next: LiveOverlayBattleRoster,
  attackerUser: string,
  power: LiveOverlayBattlePower,
  now: number
): string[] => {
  const attacker = next[attackerUser];
  const enemyTeam = opposingTeam(attacker.team);
  // Para el letrero "qué pasó" del overlay — a quién afectó esta acción.
  const affectedTargets: string[] = [];

  const dealHit = (targetUser: string, amount: number) => {
    const target = next[targetUser];
    if (!target) return;
    const boosted = amount * damageBoostMultiplierOf(next[attackerUser], now);
    const { fighter, killed } = applyDamage(target, boosted, now);
    next[targetUser] = fighter;
    next[attackerUser] = {
      ...next[attackerUser],
      damageDealt: next[attackerUser].damageDealt + boosted,
      ...(killed ? { kills: next[attackerUser].kills + 1 } : null),
    };
    affectedTargets.push(targetUser);
  };

  switch (power.kind) {
      case "hit": {
        const [targetUser] = pickRandom(livingMembers(next, enemyTeam), 1);
        if (targetUser) dealHit(targetUser, power.amount);
        break;
      }
      case "nuke": {
        for (const targetUser of livingMembers(next, enemyTeam)) dealHit(targetUser, power.amount);
        break;
      }
      case "heal": {
        const current = next[attackerUser];
        next[attackerUser] = { ...current, hp: Math.min(current.maxHp, current.hp + power.amount) };
        affectedTargets.push(attackerUser);
        break;
      }
      case "healAll": {
        for (const [u, f] of Object.entries(next)) {
          if (f.team === attacker.team) {
            next[u] = { ...f, hp: Math.min(f.maxHp, f.hp + power.amount) };
            affectedTargets.push(u);
          }
        }
        break;
      }
      case "shield": {
        const current = next[attackerUser];
        next[attackerUser] = {
          ...current,
          shieldHp: power.amount,
          shieldUntil: new Date(now + power.durationMs).toISOString(),
        };
        affectedTargets.push(attackerUser);
        break;
      }
      case "freeze": {
        const [targetUser] = pickRandom(livingMembers(next, enemyTeam), 1);
        if (targetUser) {
          next[targetUser] = {
            ...next[targetUser],
            frozenUntil: new Date(now + power.durationMs).toISOString(),
          };
          affectedTargets.push(targetUser);
        }
        break;
      }
      case "chain": {
        pickRandom(livingMembers(next, enemyTeam), power.hops).forEach((targetUser, i) => {
          dealHit(targetUser, Math.round(power.amount * Math.pow(BATTLE_CHAIN_DECAY, i)));
        });
        break;
      }
      case "burn": {
        const [targetUser] = pickRandom(livingMembers(next, enemyTeam), 1);
        if (targetUser) {
          next[targetUser] = {
            ...next[targetUser],
            burnUntil: new Date(now + power.durationMs).toISOString(),
            burnDmgPerTick: power.dmgPerTick,
            burnLastTickAt: new Date(now).toISOString(),
          };
          affectedTargets.push(targetUser);
        }
        break;
      }
      case "knockback": {
        const [targetUser] = pickRandom(livingMembers(next, enemyTeam), 1);
        if (targetUser) dealHit(targetUser, BATTLE_KNOCKBACK_DAMAGE);
        break;
      }
      case "growMaxHp": {
        const current = next[attackerUser];
        const maxHp = current.maxHp + power.amount;
        next[attackerUser] = { ...current, maxHp, hp: Math.min(maxHp, current.hp + power.amount) };
        affectedTargets.push(attackerUser);
        break;
      }
      case "rapidFire": {
        const current = next[attackerUser];
        next[attackerUser] = {
          ...current,
          rapidFireUntil: new Date(now + power.durationMs).toISOString(),
        };
        affectedTargets.push(attackerUser);
        break;
      }
      case "damageBoost": {
        const current = next[attackerUser];
        next[attackerUser] = {
          ...current,
          damageBoostUntil: new Date(now + power.durationMs).toISOString(),
          damageBoostMultiplier: power.multiplier,
        };
        affectedTargets.push(attackerUser);
        break;
      }
    }

  return affectedTargets;
};

const buildBattleEvent = (
  attackerUser: string,
  team: LiveOverlayBattleTeam,
  power: LiveOverlayBattlePower,
  affectedTargets: string[],
  now: number
): LiveOverlayBattleEvent => ({
  id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
  at: new Date(now).toISOString(),
  user: attackerUser,
  team,
  kind: power.kind,
  targets: affectedTargets,
});

/**
 * Aplica el poder de un regalo al roster. Si el gifter no está en el roster
 * todavía, se auto-asigna al equipo con menos miembros (ningún regalo se
 * pierde por no haberse "anotado" antes). No-op si la ronda no está activa,
 * o si el regalo no tiene un poder mapeado a mano (sin fallback por
 * diamantes: un regalo sin mapear no hace nada, a propósito).
 */
export const applyLiveOverlayBattleGiftPower = (
  token: string,
  input: {
    user: string;
    avatar: string;
    giftName: string;
  }
) =>
  withBattleState(token, (config, roster) => {
    if (!input.user) return null;
    const outcome = deriveLiveOverlayBattleOutcome(config, roster);
    if (outcome.ended) return null;

    const power = resolveGiftPower(config, input.giftName);
    if (!power) return null;

    const next: LiveOverlayBattleRoster = { ...roster };
    let attacker = next[input.user];
    if (!attacker) {
      const teamACount = Object.values(next).filter((f) => f.team === "A").length;
      const teamBCount = Object.values(next).filter((f) => f.team === "B").length;
      const team: LiveOverlayBattleTeam = teamACount <= teamBCount ? "A" : "B";
      attacker = createFighter(team, input.avatar, input.user, config.maxHp);
      next[input.user] = attacker;
    } else if (input.avatar && input.avatar !== attacker.avatar) {
      attacker = { ...attacker, avatar: input.avatar };
      next[input.user] = attacker;
    }

    const now = Date.now();
    const affectedTargets = applyResolvedBattlePower(next, input.user, power, now);
    const event = buildBattleEvent(input.user, attacker.team, power, affectedTargets, now);
    return {
      config: { recentEvents: [...config.recentEvents, event].slice(-LIVE_OVERLAY_BATTLE_EVENT_MAX) },
      roster: next,
    };
  });

/**
 * Modo prueba (panel de admin): aplica un poder elegido a mano a un
 * fighter YA en el roster — mismo camino que un regalo real (targeting,
 * evento en el log, animación), sin pasar por el mapeo de nombre de regalo.
 * A diferencia de un regalo real, es no-op si el usuario no existe todavía
 * (en modo prueba el operador decide explícitamente quién entra al roster
 * con "unirme"/"agregar bot", no queremos auto-crearlo aquí también).
 */
export const applyLiveOverlayBattleTestPower = (
  token: string,
  input: { user: string; power: LiveOverlayBattlePower }
) =>
  withBattleState(token, (config, roster) => {
    if (!input.user || !roster[input.user]) return null;
    const outcome = deriveLiveOverlayBattleOutcome(config, roster);
    if (outcome.ended) return null;

    const next: LiveOverlayBattleRoster = { ...roster };
    const now = Date.now();
    const affectedTargets = applyResolvedBattlePower(next, input.user, input.power, now);
    const event = buildBattleEvent(input.user, next[input.user].team, input.power, affectedTargets, now);
    return {
      config: { recentEvents: [...config.recentEvents, event].slice(-LIVE_OVERLAY_BATTLE_EVENT_MAX) },
      roster: next,
    };
  });

/**
 * Curación menor por likes — deliberadamente pequeña y tope-ada: la atribución
 * de likes por usuario está confirmadamente incompleta bajo carga (no es bug
 * nuestro, es TikTok), así que no debe ser el mecanismo decisivo del juego.
 */
export const applyLiveOverlayBattleLikeHeal = (token: string, user: string, count: number) =>
  withBattleRoster(token, (config, roster) => {
    if (!user || !roster[user] || count <= 0) return null;
    const outcome = deriveLiveOverlayBattleOutcome(config, roster);
    if (outcome.ended) return null;
    const fighter = roster[user];
    if (fighter.hp <= 0) return null;
    return {
      ...roster,
      [user]: { ...fighter, hp: Math.min(fighter.maxHp, fighter.hp + Math.min(count, 20)) },
    };
  });

/**
 * Tope de volleys que se procesan en una sola llamada. Sin esto, si nadie
 * pollea por un rato (pestaña en background, overlay cerrado) el próximo
 * poll calcularía cientos de ticks pendientes y los volcaría todos de
 * golpe — un one-shot kill de la nada en vez de "metralleta continua".
 */
const AUTO_FIRE_MAX_TICKS_PER_CALL = 12;

/**
 * Auto-ataque real (no cosmético): mientras la ronda está activa y no
 * terminó, cada equipo dispara un golpe chico a un enemigo vivo al azar cada
 * `autoFireCooldownMs`, así el juego nunca se ve "congelado" entre regalos —
 * igual que Side Battle. Se llama desde el endpoint de polling público
 * (`/api/live-overlay/state`), NO desde un cron ni el Worker de Cloudflare:
 * ese endpoint ya se pide seguido desde cualquier overlay abierto durante
 * una ronda activa, así que reusarlo da un tick real sin infraestructura
 * nueva.
 *
 * En vez de "como mucho un volley por llamada" (lo que antes ataba el ritmo
 * real de disparo al intervalo de polling, no a `autoFireCooldownMs`), acá
 * se recupera CUÁNTOS ticks pasaron desde el último disparo y se procesan
 * todos de una — así con un cooldown chico (metralleta) el daño real no
 * queda pisado por el polling, aunque una llamada tarde en llegar.
 * `lastAutoFireAt` avanza en pasos exactos de `autoFireCooldownMs` (no a
 * `now`) para no perder el resto fraccionario entre llamadas.
 */
export const applyLiveOverlayBattleAutoFire = (token: string) =>
  withBattleState(token, (config, roster) => {
    if (!config.active || !config.autoFireEnabled) return null;
    const outcome = deriveLiveOverlayBattleOutcome(config, roster);
    if (outcome.ended) return null;

    const now = Date.now();
    const last = config.lastAutoFireAt ? Date.parse(config.lastAutoFireAt) : now;
    const ticksElapsed = Math.floor((now - last) / config.autoFireCooldownMs);
    if (ticksElapsed < 1) return null;
    const ticks = Math.min(ticksElapsed, AUTO_FIRE_MAX_TICKS_PER_CALL);

    const next: LiveOverlayBattleRoster = { ...roster };
    let changed = false;
    const fireOneShot = (attackerUser: string, enemyTeam: LiveOverlayBattleTeam) => {
      const [targetUser] = pickRandom(livingMembers(next, enemyTeam), 1);
      if (!targetUser) return;
      const amount = config.autoFireAmount * damageBoostMultiplierOf(next[attackerUser], now);
      const { fighter, killed } = applyDamage(next[targetUser], amount, now);
      next[targetUser] = fighter;
      next[attackerUser] = {
        ...next[attackerUser],
        damageDealt: next[attackerUser].damageDealt + amount,
        ...(killed ? { kills: next[attackerUser].kills + 1 } : null),
      };
      changed = true;
    };

    for (let tick = 0; tick < ticks; tick++) {
      // Se recalcula quién sigue vivo EN CADA volley (no solo al inicio de
      // la llamada), para que morir a mitad de la ráfaga le quite el turno.
      const attackersThisTick = Object.entries(next)
        .filter(([, f]) => f.hp > 0)
        .map(([user, f]) => ({ user, team: f.team }));
      for (const attacker of attackersThisTick) {
        if (next[attacker.user].hp <= 0) continue; // ya lo mataron en este mismo volley
        const enemyTeam = opposingTeam(attacker.team);
        fireOneShot(attacker.user, enemyTeam);
        // "rapidFire": dispara una segunda vez en el mismo volley.
        if (next[attacker.user].hp > 0 && hasRapidFire(next[attacker.user], now)) {
          fireOneShot(attacker.user, enemyTeam);
        }
      }
      if (deriveLiveOverlayBattleOutcome(config, next).ended) break; // ya hay ganador, no seguir de más
    }

    if (!changed) return null;
    return {
      config: { lastAutoFireAt: new Date(last + ticks * config.autoFireCooldownMs).toISOString() },
      roster: next,
    };
  });
