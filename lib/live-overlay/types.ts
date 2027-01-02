import { normalizeColorBreakSnapshot, type LiveOverlayColorBreak } from "./colorBreak";
import { normalizeMysterySnapshot, type LiveOverlayMystery } from "./mystery";
import { normalizeDuelSnapshot, type LiveOverlayDuel } from "./duel";
import { normalizeTorneoOnStream, type TorneoOnStream } from "@/lib/chests/torneo/vista";
import { normalizeGiveawaySnapshot, type LiveOverlayGiveaway } from "@/lib/giveaway/rules";
import { normalizeWordGameSnapshot, type LiveOverlayWordGame } from "./wordGame";

export type LiveOverlayCard = {
  id: string;
  name: string;
  code: string;
  imageUrl: string | null;
  rarity?: string | null;
  setTitle?: string | null;
  alternateArt?: string | null;
  /** El que sale en pantalla (Market o Median, lo elige el dueño: lib/live-overlay/price.ts). */
  price?: number | null;
  /** Los dos de TCGplayer, para cambiar el que sale sin volver a buscar la carta. */
  marketPrice?: number | null;
  medianPrice?: number | null;
  priceCurrency?: string | null;
  region?: string | null;
  /** ISO: el overlay la quita solo a esta hora (pedal del escáner: «unos segundos»; se manda `hideAfterMs`). Sin esto se queda hasta quitarla. */
  hideAt?: string | null;
};

// ===========================================================================
// Contadores dinámicos del overlay (CRUD desde el Live Desk)
// ===========================================================================

export type LiveOverlayCounter = {
  id: string;
  /** Nombre visible ("AA", "Packs abiertos"…). Puede ir vacío si hay ícono. */
  label: string;
  /** Emoji/ícono opcional ("💩", "🔥"…). */
  icon: string;
  value: number;
  /** false = solo se ve en el Live Desk, no en el stream. */
  visible: boolean;
};

/** 4 por columna en el overlay (dos columnas a los costados). */
export const LIVE_OVERLAY_MAX_COUNTERS = 8;
export const LIVE_OVERLAY_COUNTER_LABEL_MAX = 24;
/** En code units: un emoji compuesto (bandera, familia, tono) ocupa varios. */
export const LIVE_OVERLAY_COUNTER_ICON_MAX = 16;

/** Los 3 contadores de siempre; también se usan al migrar el formato viejo. */
export const DEFAULT_LIVE_OVERLAY_COUNTERS: LiveOverlayCounter[] = [
  { id: "aa", label: "AA", icon: "", value: 0, visible: true },
  { id: "sr", label: "SR", icon: "", value: 0, visible: true },
  { id: "poop", label: "", icon: "💩", value: 0, visible: true },
];

// Formato viejo: objeto fijo { AA: n, SR: n, "💩": n } → id del contador nuevo.
const LEGACY_KEY_BY_COUNTER_ID: Record<string, string> = {
  aa: "AA",
  sr: "SR",
  poop: "💩",
};

const toCount = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.trunc(value))
    : 0;

export const cleanCounterLabel = (value: unknown) =>
  String(value ?? "").trim().slice(0, LIVE_OVERLAY_COUNTER_LABEL_MAX);

export const cleanCounterIcon = (value: unknown) =>
  String(value ?? "").trim().slice(0, LIVE_OVERLAY_COUNTER_ICON_MAX);

/** Texto para mostrar un contador: "🔥 Packs", "AA" o "💩". */
export const counterDisplayName = (counter: Pick<LiveOverlayCounter, "label" | "icon">) =>
  [counter.icon, counter.label].filter(Boolean).join(" ");

/**
 * Normaliza contadores de cualquier origen (DB, socket, estado viejo cacheado):
 * - lista nueva → valida cada item, quita duplicados y vacíos, máx. 12.
 * - objeto viejo { AA, SR, 💩 } → los 3 contadores de siempre con sus valores.
 * - nada → los 3 contadores de siempre en 0.
 */
export const normalizeLiveOverlayCounters = (raw: unknown): LiveOverlayCounter[] => {
  if (Array.isArray(raw)) {
    const seen = new Set<string>();
    const counters: LiveOverlayCounter[] = [];
    for (const item of raw) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      const id = String(record.id ?? "").trim();
      const label = cleanCounterLabel(record.label);
      const icon = cleanCounterIcon(record.icon);
      if (!id || seen.has(id) || (!label && !icon)) continue;
      seen.add(id);
      counters.push({
        id,
        label,
        icon,
        value: toCount(record.value),
        visible: record.visible !== false,
      });
      if (counters.length >= LIVE_OVERLAY_MAX_COUNTERS) break;
    }
    return counters;
  }

  const legacy = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return DEFAULT_LIVE_OVERLAY_COUNTERS.map((counter) => ({
    ...counter,
    value: toCount(legacy[LEGACY_KEY_BY_COUNTER_ID[counter.id]]),
  }));
};

// ===========================================================================
// Motor de escenas (capas apilables del overlay)
// ---------------------------------------------------------------------------
// El overlay ya no es solo "carta + contadores": renderiza un STACK de capas
// (escenas) que se combinan (ej. confeti encima de la carta). Cada escena es
// un módulo con tipo y props. Hay dos familias:
//   - persistentes (banner): quedan hasta que se ocultan/quitan → usan `visible`.
//   - one-shot (confetti, sound): se disparan una vez → usan `triggeredAt`. El
//     overlay las reproduce una sola vez por cada valor nuevo de triggeredAt
//     (dedupe por `${id}:${triggeredAt}`), así el polling no las repite.
// ===========================================================================

export const LIVE_OVERLAY_SCENE_TYPES = [
  "confetti",
  "banner",
  "sound",
  "mode",
  "goal",
  "stamp",
  "combo",
  "video",
  "fx",
  "shine",
  "alert",
  // Pedal → el escáner (/studio/en-vivo/escaner) lee la carta (no se dibuja).
  "scan",
  // La carta que leyó el escáner, en grande con su precio (scenes/HitCard.tsx).
  "hit",
  // Ruleta (Juegos → Ruleta): props = estado de lib/live-overlay/roulette.ts, visible = en pantalla.
  "roulette",
  // Carrusel de fotos con @usuario en una esquina (Efectos; lib/live-overlay/gallery.ts).
  "gallery",
  // Chat de Palmstreet + TikTok en pantalla (Efectos; lib/live-overlay/unifiedChat.ts): props = ajustes.
  "chat",
  // Juegos de Ohara chan: la partida que se ve en OBS (lib/chests/obs.ts); props = ChestsOnAir.
  "chests",
  // «¡Les toca! @a @b…» o la invitación a jugar (lib/chests/notice.ts); props = GameNoticeOnAir.
  "gamecall",
  // La sala: quién está en la mesa que sigue y quién falta (lib/chests/notice.ts); props = SalaOnAir.
  "gameroom",
  // Cómo quedó una mesa, o todas las de ese día (lib/chests/results.ts); props = ResultsOnAir.
  "gameresults",
  // La llave de un torneo (lib/chests/torneo/stream.ts); props = BracketOnAir.
  "gamebracket",
] as const;

export type LiveOverlaySceneType = (typeof LIVE_OVERLAY_SCENE_TYPES)[number];

export type LiveOverlayScene = {
  id: string;
  type: LiveOverlaySceneType;
  z: number;
  visible: boolean;
  props: Record<string, unknown>;
  triggeredAt?: string | null;
  ttlMs?: number | null;
};

// ===========================================================================
// Bracket de torneo (vista full-screen aparte del overlay chroma)
// 4 jugadores: Ronda 1 (4 slots) → Ronda 2 (2 slots) → Campeón (1).
// ===========================================================================
export type LiveOverlayBracket = {
  active: boolean; // visible como escena a pantalla completa en el overlay
  title: string; // "BRACKET"
  subtitle: string; // "RUMBO A LA GLORIA"
  round1: [string, string, string, string];
  round2: [string, string];
  champion: string;
};

/** Campos editables del bracket (sin la bandera de visibilidad). */
export type LiveOverlayBracketData = Omit<LiveOverlayBracket, "active">;

export const createEmptyBracket = (): LiveOverlayBracket => ({
  active: false,
  title: "BRACKET",
  subtitle: "RUMBO A LA GLORIA",
  round1: ["", "", "", ""],
  round2: ["", ""],
  champion: "",
});

// ===========================================================================
// Biblioteca de clips de video (se gestiona desde el Live Desk, se guarda en DB)
// ===========================================================================
export type LiveOverlayVideoClip = {
  id: string;
  label: string;
  emoji: string;
  url: string; // media hospedada en R2 (mp4/webm o mp3/m4a/ogg/wav)
  kind?: "audio" | "video";
  startSec?: number; // recorte de reproducción
  endSec?: number;
  loop?: boolean;
  muted?: boolean;
  fit?: "cover" | "contain";
};

/** Infiere si una URL es audio por su extensión. */
export const inferClipKind = (url: string): "audio" | "video" =>
  /\.(mp3|m4a|ogg|wav|aac)(\?|#|$)/i.test(url) ? "audio" : "video";

// ===========================================================================
// Interacción en vivo de TikTok (chat + likes acumulados)
// ---------------------------------------------------------------------------
// Los gifts/follows se muestran como escenas `alert` (una por evento, en cola,
// ver triggerLiveOverlayAlert). El chat y el contador de likes son datos que no
// encajan en el modelo de escena-por-slot, así que viven como campos propios.
// ===========================================================================
export type LiveOverlayChatItem = {
  id: string;
  user: string;
  avatar: string;
  text: string;
  receivedAt: string;
  /** De dónde vino (chat unificado, dueño 2026-12-24). Los viejos no traen: eran de TikTok. */
  platform?: "palmstreet" | "tiktok";
};

export const LIVE_OVERLAY_CHAT_FEED_MAX = 20;

/**
 * Ranking de la sesión: top likers (por cantidad de likes) / top regaladores
 * (por DIAMANTES gastados, no por cantidad de regalos — un regalo caro pesa
 * más que varios baratos).
 */
export type LiveOverlayLeaderboardEntry = { user: string; count: number; avatar: string };

// El overlay solo MUESTRA el top 3, pero guardamos más (10) porque el loop de
// "batalla de gifters" (ver OverlayCanvasClient) necesita un plantel más
// grande contra el que el campeón vaya peleando.
export const LIVE_OVERLAY_LEADERBOARD_SIZE = 10;

// ===========================================================================
// Team Battle ("Side Battle"): equipos A/B, un círculo-avatar por espectador
// que se une comentando la palabra clave de su equipo. Regalos/likes disparan
// poderes contra el equipo rival. El resultado de la ronda (quién va ganando,
// quién ganó) NUNCA se guarda como flag — se deriva en cada lectura a partir
// de config + roster + hora actual (ver deriveLiveOverlayBattleOutcome más
// abajo), así no hay carrera por "quién cierra la ronda primero".
// ===========================================================================
export type LiveOverlayBattleTeam = "A" | "B";

export type LiveOverlayBattlePower =
  | { kind: "hit"; amount: number }
  | { kind: "chain"; amount: number; hops: number }
  | { kind: "freeze"; durationMs: number }
  | { kind: "burn"; dmgPerTick: number; durationMs: number }
  | { kind: "knockback" }
  | { kind: "heal"; amount: number }
  | { kind: "healAll"; amount: number }
  | { kind: "shield"; amount: number; durationMs: number }
  | { kind: "nuke"; amount: number }
  | { kind: "growMaxHp"; amount: number }
  | { kind: "rapidFire"; durationMs: number }
  | { kind: "damageBoost"; multiplier: number; durationMs: number };

export type LiveOverlayBattleWinMode =
  | "elimination"
  | "firstToKills"
  | "timed"
  | "sandbox";

export type LiveOverlayBattleConfig = {
  active: boolean;
  teamAName: string;
  teamBName: string;
  teamAKeyword: string;
  teamBKeyword: string;
  maxHp: number;
  winMode: LiveOverlayBattleWinMode;
  killTarget: number | null;
  durationMs: number | null;
  roundStartedAt: string | null;
  roundEndsAt: string | null;
  giftPowerMap: Record<string, LiveOverlayBattlePower>;
  backgroundUrl: string | null;
  // Auto-ataque real (no solo cosmético): cada equipo se pega solo cada
  // `autoFireCooldownMs` mientras el chat/regalos están tranquilos, para que
  // la ronda nunca se vea "congelada" — igual que Side Battle. Se dispara
  // desde el endpoint de polling público (ver store.ts), no desde un cron ni
  // el Worker de Cloudflare.
  autoFireEnabled: boolean;
  autoFireCooldownMs: number;
  autoFireAmount: number;
  lastAutoFireAt: string | null;
  // Log corto de las últimas acciones (regalo → poder) para que el overlay
  // pueda mostrar "quién hizo qué" — sin esto, un golpe/curación/veneno se
  // ven todos igual (solo la barra de HP cambiando), confirmado confuso al
  // probar en vivo. NO incluye disparos de auto-ataque (serían demasiado
  // seguidos) — solo acciones disparadas por un regalo real.
  recentEvents: LiveOverlayBattleEvent[];
};

export type LiveOverlayBattleEvent = {
  id: string;
  at: string;
  user: string;
  team: LiveOverlayBattleTeam;
  kind: LiveOverlayBattlePower["kind"];
  targets: string[];
};

export const LIVE_OVERLAY_BATTLE_EVENT_MAX = 6;

/** Ícono + etiqueta en español por tipo de poder — para el letrero "qué pasó" y el panel de admin. */
export const BATTLE_POWER_DISPLAY: Record<
  LiveOverlayBattlePower["kind"],
  { emoji: string; label: string }
> = {
  hit: { emoji: "⚔️", label: "Golpe" },
  nuke: { emoji: "💣", label: "Bomba" },
  chain: { emoji: "⚡", label: "Cadena" },
  freeze: { emoji: "❄️", label: "Congelar" },
  burn: { emoji: "🔥", label: "Quemar" },
  knockback: { emoji: "👊", label: "Empujón" },
  heal: { emoji: "💚", label: "Curarse" },
  healAll: { emoji: "💙", label: "Curar equipo" },
  shield: { emoji: "🛡️", label: "Escudo" },
  growMaxHp: { emoji: "⭐", label: "Power-up de HP" },
  rapidFire: { emoji: "🌀", label: "Disparo rápido" },
  damageBoost: { emoji: "💪", label: "Subir ataque" },
};

export const createDefaultBattleConfig = (): LiveOverlayBattleConfig => ({
  active: false,
  teamAName: "Equipo A",
  teamBName: "Equipo B",
  teamAKeyword: "1",
  teamBKeyword: "2",
  maxHp: 1000,
  winMode: "timed",
  killTarget: 10,
  durationMs: 3 * 60 * 1000,
  roundStartedAt: null,
  roundEndsAt: null,
  giftPowerMap: {},
  backgroundUrl: null,
  autoFireEnabled: true,
  autoFireCooldownMs: 300,
  autoFireAmount: 3,
  lastAutoFireAt: null,
  recentEvents: [],
});

export type LiveOverlayBattleFighter = {
  team: LiveOverlayBattleTeam;
  avatar: string;
  displayName: string;
  hp: number;
  maxHp: number;
  kills: number;
  shieldHp: number;
  shieldUntil: string | null;
  frozenUntil: string | null;
  burnUntil: string | null;
  burnDmgPerTick: number;
  burnLastTickAt: string | null;
  rapidFireUntil: string | null;
  damageBoostUntil: string | null;
  damageBoostMultiplier: number;
  joinedAt: string;
  /** Daño bruto infligido (poderes + auto-ataque, sin descontar escudo) — usado para elegir el MVP al cerrar la ronda. */
  damageDealt: number;
};

/** Clave = tiktok uniqueId. Igual patrón que likerTallies/gifterTallies. */
export type LiveOverlayBattleRoster = Record<string, LiveOverlayBattleFighter>;

export type LiveOverlayBattleOutcome = {
  ended: boolean;
  winner: LiveOverlayBattleTeam | null; // null = en curso, o empate/sandbox sin ganador
  teamAHp: number;
  teamBHp: number;
  teamAAlive: number;
  teamBAlive: number;
  teamAKills: number;
  teamBKills: number;
};

/**
 * Calcula si la ronda terminó y quién ganó SIN escribir nada — se deriva de
 * config + roster + hora actual en cada lectura, así no hay carrera por
 * "quién cierra la ronda primero". Es una función pura (sin acceso a DB) para
 * poder usarse tanto en el servidor (store.ts) como en el cliente
 * (BattleArena, Live Desk) sin arrastrar Prisma al bundle del navegador.
 */
export const deriveLiveOverlayBattleOutcome = (
  config: LiveOverlayBattleConfig,
  roster: LiveOverlayBattleRoster,
  now: number = Date.now()
): LiveOverlayBattleOutcome => {
  let teamAHp = 0;
  let teamBHp = 0;
  let teamAAlive = 0;
  let teamBAlive = 0;
  let teamAKills = 0;
  let teamBKills = 0;
  for (const fighter of Object.values(roster)) {
    if (fighter.team === "A") {
      teamAHp += fighter.hp;
      teamAKills += fighter.kills;
      if (fighter.hp > 0) teamAAlive += 1;
    } else {
      teamBHp += fighter.hp;
      teamBKills += fighter.kills;
      if (fighter.hp > 0) teamBAlive += 1;
    }
  }
  const rosterSize = Object.keys(roster).length;

  let ended = !config.active;
  let winner: LiveOverlayBattleTeam | null = null;

  if (config.active) {
    if (config.winMode === "timed" && config.roundEndsAt && now >= Date.parse(config.roundEndsAt)) {
      ended = true;
    } else if (config.winMode === "elimination" && rosterSize > 0) {
      if (teamAAlive === 0 && teamBAlive > 0) {
        ended = true;
        winner = "B";
      } else if (teamBAlive === 0 && teamAAlive > 0) {
        ended = true;
        winner = "A";
      }
    } else if (config.winMode === "firstToKills" && config.killTarget) {
      if (teamAKills >= config.killTarget) {
        ended = true;
        winner = "A";
      } else if (teamBKills >= config.killTarget) {
        ended = true;
        winner = "B";
      }
    }
  }

  if (ended && !winner) {
    if (teamAHp > teamBHp) winner = "A";
    else if (teamBHp > teamAHp) winner = "B";
  }

  return { ended, winner, teamAHp, teamBHp, teamAAlive, teamBAlive, teamAKills, teamBKills };
};

/** Cada cuánto se aplica un "tick" de daño sostenido (burn). */
const BATTLE_DOT_TICK_MS = 1000;

/**
 * Aplica el daño de burn PENDIENTE desde el último tick registrado hasta
 * `now` (o hasta que la duración del efecto expire, lo que pase primero). Es
 * una proyección pura — no persiste nada por sí sola. Se usa en dos lugares
 * (store.ts): de forma NO destructiva al leer el estado (para que la barra
 * de HP se vea viva entre eventos de TikTok), y para "asentar" el daño
 * pendiente antes de aplicar un evento nuevo (join/gift/like), así el daño
 * sostenido nunca se pierde ni se cuenta dos veces.
 */
export const applyPendingBattleDot = (
  roster: LiveOverlayBattleRoster,
  now: number = Date.now()
): LiveOverlayBattleRoster => {
  let changed = false;
  const next: LiveOverlayBattleRoster = {};
  for (const [user, original] of Object.entries(roster)) {
    let fighter = original;
    if (fighter.hp > 0) {
      (["burn"] as const).forEach((effect) => {
        const untilKey = `${effect}Until` as const;
        const dmgKey = `${effect}DmgPerTick` as const;
        const lastTickKey = `${effect}LastTickAt` as const;
        const until = fighter[untilKey];
        if (!until) return;
        const untilMs = Date.parse(until);
        const start = fighter[lastTickKey] ? Date.parse(fighter[lastTickKey]!) : now;
        const end = Math.min(now, untilMs);
        const ticks = Math.max(0, Math.floor((end - start) / BATTLE_DOT_TICK_MS));
        if (ticks > 0) {
          const dmg = ticks * fighter[dmgKey];
          fighter = {
            ...fighter,
            hp: Math.max(0, fighter.hp - dmg),
            [lastTickKey]: new Date(start + ticks * BATTLE_DOT_TICK_MS).toISOString(),
          };
          changed = true;
        }
        if (untilMs <= now) {
          fighter = { ...fighter, [untilKey]: null, [dmgKey]: 0, [lastTickKey]: null };
          changed = true;
        }
      });
    }
    next[user] = fighter;
  }
  return changed ? next : roster;
};

/**
 * Encuesta del chat (Palmstreet) tal como la pinta el overlay. NO vive en la
 * fila del overlay: se calcula al leer el estado a partir de LiveStreamPoll
 * (fuente de verdad) — ver lib/live-stream/polls.ts.
 */
export type LiveOverlayPollOption = {
  key: string;
  label: string;
  /** Primer emoji de la opción (para la franja). */
  emoji: string | null;
  votes: number;
  /** Porcentaje entero (0–100). */
  pct: number;
};

export type LiveOverlayPollVoter = {
  username: string;
  avatarUrl: string | null;
  optionKey: string;
  at: string;
};

export type LiveOverlayPoll = {
  id: number;
  question: string;
  status: "ACTIVE" | "CLOSED";
  options: LiveOverlayPollOption[];
  total: number;
  /** Cierre automático (ISO) — el overlay hace la cuenta regresiva. */
  endsAt: string | null;
  durationSec: number | null;
  closedAt: string | null;
  /** Ya cerrada: opción(es) con más votos (empate = varias). */
  winnerKeys: string[];
  /** Últimos votantes (más reciente primero). */
  recent: LiveOverlayPollVoter[];
  position: "top" | "bottom";
  /** El overlay se oculta solo a esta hora (revelación terminada). */
  hideAt: string | null;
  version: number;
  updatedAt: string;
};

export const LIVE_OVERLAY_POLL_MAX_RECENT = 6;

/**
 * Fila de órdenes del stream (quién sigue para abrir su sobre). Igual que la
 * encuesta, NO se guarda en el estado: se arma al leer a partir de
 * LiveStreamOrder (fuente de verdad) — ver lib/live-stream/orderQueue.ts.
 * Solo la vista (mini/lista/avatares/oculta) y el último aviso viven en la fila del overlay.
 *   list    → columna con nombres
 *   avatars → columna angosta solo con las fotos (sin nombres)
 *   carousel → franja hasta arriba: los 3 primeros fijos y el resto corriendo de derecha a izquierda (toda la fila)
 */
export const LIVE_OVERLAY_QUEUE_VIEWS = ["off", "mini", "list", "avatars", "carousel"] as const;
export type LiveOverlayQueueView = (typeof LIVE_OVERLAY_QUEUE_VIEWS)[number];
/** De qué lado va la columna (lista / avatares). */
export type LiveOverlayQueueSide = "left" | "right";
/** Dónde va la franja mini: arriba o abajo del escenario. */
export type LiveOverlayQueueStrip = "top" | "bottom";
export type LiveOverlayQueuePosition = LiveOverlayQueueSide | LiveOverlayQueueStrip;
export const LIVE_OVERLAY_QUEUE_POSITIONS = ["left", "right", "top", "bottom", "flip"] as const;

export type LiveOverlayQueueItem = {
  orderId: number;
  username: string;
  avatarUrl: string | null;
  productName: string;
  /** Cantidad comprada (informativo: la orden se despacha completa, es un turno). */
  quantity: number;
  /** `openedCount` de la orden: el teclado lo devuelve como candado anti doble clic. */
  opened: number;
  vip: boolean;
  /** Rey de los Piratas / Yonko de la semana pasada: se brincan a los VIP y van con otro color (dueño 2026-12-21). */
  rank?: "king" | "yonko" | null;
  createdAt: string;
};

/** Aviso grande de unos segundos: turno, prepárate, hit, VIP se adelantó. */
export type LiveOverlayQueueAnnounce = {
  id: string;
  kind: "turn" | "next" | "hit" | "vip";
  username: string;
  avatarUrl: string | null;
  vip: boolean;
  rank?: "king" | "yonko" | null;
  /** Ej. "3× Sobre OP18". */
  detail: string;
  at: string;
};

/**
 * Anuncio de agradecimiento (mismo estilo que los de la fila): alguien se
 * suscribió (con confeti) o dio propina. Van en cola: no pisan el aviso de
 * turno ni el tablero, esperan a que terminen.
 */
export type LiveOverlayShoutout = {
  id: string;
  /** trade = intercambio entre dos del chat (/intercambios o «!cambio»): franja chica, sin confeti.
   *  link = vinculó su Palmstreet con «!cuenta» (lib/profile/link.ts): franja chica con los Berries que ganó (`amount`). */
  kind: "sub" | "tip" | "trade" | "link";
  username: string;
  avatarUrl: string | null;
  /** Propina (en la moneda del live; Palmstreet MX = pesos). */
  amount: number | null;
  /** Suscripción: nombre del plan ("Tripulación VIP"). */
  plan: string | null;
  /** Intercambio: a quién se las dio, las primeras cartas y cuántas en total. */
  to?: string | null;
  toAvatarUrl?: string | null;
  cards?: { code: string; name: string; src: string; quantity: number }[];
  cardCount?: number;
  at: string;
};

/**
 * Momento del ranking (Studio → Ranking, lib/ranking/moments.ts): el Rey de los Piratas o un Yonko de la semana
 * compró o entró al live. Animación propia o el video del dueño; en cola, uno por uno, y espera al Mystery.
 */
export type LiveOverlayRankMoment = {
  id: string;
  seat: "king" | "yonko1" | "yonko2" | "yonko3" | "yonko4";
  trigger: "purchase" | "join";
  username: string;
  avatarUrl: string | null;
  /** Texto ya armado («¡Compró 3× Sobre OP18!»). */
  text: string;
  /** Sin video: «ohara» = tarjeta; «wanted» = cartel de SE BUSCA (recompensa en `bounty`). */
  look?: "ohara" | "wanted";
  bounty?: string;
  video: { url: string; muted: boolean } | null;
  showCard: boolean;
  /** Con video: centro de su foto y nombre, en % del lienzo. */
  cardAt?: { x: number; y: number };
  durationMs: number;
  at: string;
};

/** Solo salen los de los últimos 2 min (recargar OBS no los repite). */
export const LIVE_OVERLAY_RANK_MOMENT_WINDOW_MS = 120_000;

/** Cuánto dura cada anuncio de agradecimiento en pantalla. */
export const LIVE_OVERLAY_SHOUTOUT_MS = 5200;
/** Solo se mandan al overlay los de los últimos 2 min (los viejos no se repiten). */
export const LIVE_OVERLAY_SHOUTOUT_WINDOW_MS = 120_000;

/**
 * Tablero "fila completa": toda la fila en páginas (2 columnas × 8) para que la
 * gente vea cuándo le toca. Se muestra unos segundos y se oculta solo.
 */
export type LiveOverlayQueueBoard = {
  id: string;
  /** Cuándo se lanzó (ISO). */
  at: string;
  /** Cuánto dura en pantalla (todas las páginas). */
  durationMs: number;
  /** De qué fila es: sin esto, la de compras. */
  of?: LiveOverlayQueueOther;
};

/** Las filas que no son la de compras: la de fichas y el top de sobres. */
export type LiveOverlayQueueOther = "fichas" | "sobres";
export const LIVE_OVERLAY_QUEUE_OTHERS: LiveOverlayQueueOther[] = ["fichas", "sobres"];

/** Una fila en pantalla: la de compras, la de fichas o el top de sobres. */
export type LiveOverlayQueueLane = {
  view: LiveOverlayQueueView;
  side: LiveOverlayQueueSide;
  strip: LiveOverlayQueueStrip;
  /** A quién le estás abriendo ahora (cabeza de la fila) o null si está vacía. */
  current: LiveOverlayQueueItem | null;
  /** Los que siguen, en orden (recortado; `total` dice cuántos hay). */
  next: LiveOverlayQueueItem[];
  /** Órdenes en la fila, contando la actual. */
  total: number;
  vipCount: number;
  /** Toda la fila, en orden (mientras el tablero está activo o con la vista carrusel). */
  full: LiveOverlayQueueItem[];
};

export type LiveOverlayOrderQueue = LiveOverlayQueueLane & {
  /**
   * La fila de fichas: quién sigue para jugar (lib/chests/sala.ts). Un renglón por persona: `orderId` = su cliente y `quantity` = sus fichas.
   * `side` y `strip` son los de la fila de compras: dónde cae cada una lo decide queueLanes.ts. null = oculta.
   */
  fichas?: LiveOverlayQueueLane | null;
  /** Top de sobres: quién lleva más en este live, de mayor a menor. Un renglón por persona: `quantity` = sus sobres. null = oculto. */
  sobres?: LiveOverlayQueueLane | null;
  announce: LiveOverlayQueueAnnounce | null;
  /** Tablero de la fila completa (null = no se está mostrando). */
  board: LiveOverlayQueueBoard | null;
  /** Agradecimientos recientes (suscripción / propina), del más viejo al más nuevo. */
  shoutouts?: LiveOverlayShoutout[];
  /** Momentos del ranking (Rey / Yonko compró o entró), del más viejo al más nuevo. */
  rankMoments?: LiveOverlayRankMoment[];
};

/** Tablero: órdenes por página, tiempo por página y tope de órdenes. */
export const LIVE_OVERLAY_QUEUE_BOARD_PER_PAGE = 16;
export const LIVE_OVERLAY_QUEUE_BOARD_PAGE_MS = 6000;
export const LIVE_OVERLAY_QUEUE_BOARD_MAX = 128;

/** Duración del tablero: una pasada por todas las páginas (mín. 8 s). */
export const queueBoardDurationMs = (total: number) =>
  Math.max(
    8000,
    Math.ceil(Math.min(Math.max(total, 1), LIVE_OVERLAY_QUEUE_BOARD_MAX) / LIVE_OVERLAY_QUEUE_BOARD_PER_PAGE) *
      LIVE_OVERLAY_QUEUE_BOARD_PAGE_MS
  );

/** Cuántos "siguientes" viajan en el estado (la lista lateral muestra los que quepan). */
export const LIVE_OVERLAY_QUEUE_MAX_NEXT = 10;
/** Vida del aviso grande en pantalla. */
export const LIVE_OVERLAY_QUEUE_ANNOUNCE_MS = 3200;

const normalizeQueueLane = (lane: Partial<LiveOverlayQueueLane>): LiveOverlayQueueLane => ({
  view: LIVE_OVERLAY_QUEUE_VIEWS.includes(lane.view as LiveOverlayQueueView) ? (lane.view as LiveOverlayQueueView) : "off",
  side: lane.side === "left" ? "left" : "right",
  strip: lane.strip === "bottom" ? "bottom" : "top",
  current: lane.current ?? null,
  next: Array.isArray(lane.next) ? lane.next : [],
  total: typeof lane.total === "number" ? lane.total : 0,
  vipCount: typeof lane.vipCount === "number" ? lane.vipCount : 0,
  full: Array.isArray(lane.full) ? lane.full : [],
});

const normalizeQueueSnapshot = (raw: unknown): LiveOverlayOrderQueue | null => {
  if (!raw || typeof raw !== "object") return null;
  const queue = raw as Partial<LiveOverlayOrderQueue>;
  return {
    ...normalizeQueueLane(queue),
    fichas: queue.fichas && typeof queue.fichas === "object" ? normalizeQueueLane(queue.fichas) : null,
    sobres: queue.sobres && typeof queue.sobres === "object" ? normalizeQueueLane(queue.sobres) : null,
    board:
      queue.board && typeof queue.board === "object" && typeof queue.board.id === "string" ? queue.board : null,
    announce: queue.announce ?? null,
    shoutouts: Array.isArray(queue.shoutouts)
      ? queue.shoutouts.filter((item) => item && typeof item.id === "string" && typeof item.at === "string")
      : [],
    rankMoments: Array.isArray(queue.rankMoments)
      ? queue.rankMoments.filter((item) => item && typeof item.id === "string" && typeof item.at === "string")
      : [],
  };
};

const normalizePollSnapshot = (raw: unknown): LiveOverlayPoll | null => {
  if (!raw || typeof raw !== "object") return null;
  const poll = raw as Partial<LiveOverlayPoll>;
  if (typeof poll.id !== "number" || typeof poll.question !== "string" || !Array.isArray(poll.options)) return null;
  return {
    id: poll.id,
    question: poll.question,
    status: poll.status === "CLOSED" ? "CLOSED" : "ACTIVE",
    options: poll.options,
    total: typeof poll.total === "number" ? poll.total : 0,
    endsAt: poll.endsAt ?? null,
    durationSec: poll.durationSec ?? null,
    closedAt: poll.closedAt ?? null,
    winnerKeys: Array.isArray(poll.winnerKeys) ? poll.winnerKeys : [],
    recent: Array.isArray(poll.recent) ? poll.recent : [],
    position: poll.position === "bottom" ? "bottom" : "top",
    hideAt: poll.hideAt ?? null,
    version: typeof poll.version === "number" ? poll.version : 0,
    updatedAt: typeof poll.updatedAt === "string" ? poll.updatedAt : new Date(0).toISOString(),
  };
};

export type LiveOverlayState = {
  currentCard: LiveOverlayCard | null;
  counters: LiveOverlayCounter[];
  /** Interruptor general de contadores en el overlay (default: prendidos). */
  countersEnabled: boolean;
  scenes: LiveOverlayScene[];
  bracket: LiveOverlayBracket | null;
  videoClips: LiveOverlayVideoClip[];
  chatFeed: LiveOverlayChatItem[];
  likeCount: number;
  topLikers: LiveOverlayLeaderboardEntry[];
  topGifters: LiveOverlayLeaderboardEntry[];
  viewerCount: number;
  battle: LiveOverlayBattleConfig;
  battleRoster: LiveOverlayBattleRoster;
  /** Encuesta del chat visible en el overlay (o null). */
  poll: LiveOverlayPoll | null;
  /** Fila de órdenes del stream (o null si nunca se configuró). */
  orderQueue: LiveOverlayOrderQueue | null;
  /** Break de colores (o null si nunca se configuró). Ver colorBreak.ts. */
  colorBreak: LiveOverlayColorBreak | null;
  /** Duelo 1vs1 (o null si nunca se usó). Ver duel.ts. */
  duel: LiveOverlayDuel | null;
  /** «Adivina la palabra» (o null si nunca se usó; sin respuestas). Ver wordGame.ts. */
  wordGame: LiveOverlayWordGame | null;
  /** Mystery packs: revelaciones en fila + tablerito (o null). Ver mystery.ts. */
  mystery: LiveOverlayMystery | null;
  /** Giveaway de fichas abierto, o sus ganadores mientras se enseñan (o null). Ver lib/giveaway. */
  giveaway: LiveOverlayGiveaway | null;
  /** «Escribe !torneo» o a quién le toca en el torneo (o null). Ver lib/chests/torneo/envivo. */
  torneo: TorneoOnStream | null;
  updatedAt: string;
};

/**
 * Normaliza CUALQUIER estado entrante (socket/fetch) a la forma completa con
 * defaults. Evita crashes cuando llega un estado viejo (ej. el Durable Object
 * cacheó una versión previa que no tenía algún campo como `videoClips`).
 */
export const normalizeLiveOverlayState = (
  s: Partial<LiveOverlayState> | null | undefined
): LiveOverlayState => {
  // Un estado viejo (cacheado en el Durable Object) aún trae `rarityCounters`.
  const legacy = s as { rarityCounters?: unknown } | null | undefined;
  return {
    currentCard: s?.currentCard ?? null,
    counters: normalizeLiveOverlayCounters(s?.counters ?? legacy?.rarityCounters),
    countersEnabled: s?.countersEnabled !== false,
    scenes: Array.isArray(s?.scenes) ? s!.scenes! : [],
    bracket: s?.bracket ?? null,
    videoClips: Array.isArray(s?.videoClips) ? s!.videoClips! : [],
    chatFeed: Array.isArray(s?.chatFeed) ? s!.chatFeed! : [],
    likeCount:
      typeof s?.likeCount === "number" && Number.isFinite(s.likeCount)
        ? s.likeCount
        : 0,
    topLikers: Array.isArray(s?.topLikers) ? s!.topLikers! : [],
    topGifters: Array.isArray(s?.topGifters) ? s!.topGifters! : [],
    viewerCount:
      typeof s?.viewerCount === "number" && Number.isFinite(s.viewerCount)
        ? s.viewerCount
        : 0,
    battle:
      s?.battle && typeof s.battle === "object"
        ? { ...createDefaultBattleConfig(), ...s.battle }
        : createDefaultBattleConfig(),
    battleRoster:
      s?.battleRoster && typeof s.battleRoster === "object"
        ? (s.battleRoster as LiveOverlayBattleRoster)
        : {},
    poll: normalizePollSnapshot(s?.poll),
    orderQueue: normalizeQueueSnapshot(s?.orderQueue),
    colorBreak: normalizeColorBreakSnapshot(s?.colorBreak),
    duel: normalizeDuelSnapshot(s?.duel),
    wordGame: normalizeWordGameSnapshot(s?.wordGame),
    mystery: normalizeMysterySnapshot(s?.mystery),
    giveaway: normalizeGiveawaySnapshot(s?.giveaway),
    torneo: normalizeTorneoOnStream(s?.torneo),
    updatedAt:
      typeof s?.updatedAt === "string"
        ? s!.updatedAt!
        : new Date(0).toISOString(),
  };
};
