"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CardWithCollectionData } from "@/types";
import {
  counterDisplayName,
  createDefaultBattleConfig,
  createEmptyBracket,
  deriveLiveOverlayBattleOutcome,
  inferClipKind,
  normalizeLiveOverlayState,
  type LiveOverlayBattleConfig,
  type LiveOverlayBattlePower,
  type LiveOverlayBracket,
  type LiveOverlayCard,
  type LiveOverlayState,
  type LiveOverlayVideoClip,
} from "@/lib/live-overlay/types";
import { useRegion } from "@/components/region/RegionProvider";
import { getOptimizedImageUrl } from "@/lib/imageOptimization";
import { useOverlaySocket } from "@/lib/live-overlay/useOverlaySocket";
import { LIVE_OVERLAY_SFX } from "@/lib/live-overlay/sfx";
import { LIVE_OVERLAY_COMBOS } from "@/lib/live-overlay/combos";
import VideoTrimmer from "@/components/live-overlay/VideoTrimmer";
import {
  StudioBadge,
  StudioButton,
  StudioIconButton,
  StudioSegmented,
  StudioSelect,
  studioControlClass,
} from "@/components/studio/ui";
import { CHESTS_SCENE_ID, GAME_NOTICE_SCENE_ID, RESULTS_SCENE_ID, SALA_SCENE_ID, readOnAir, readSalaOnAir } from "@/lib/chests/rules";
import { BRACKET_SCENE_ID } from "@/lib/chests/torneo/vista";
import ObsLayersPopover from "@/components/studio/ObsLayersPopover";
import { useOverlayPriceSource, withOverlayPrice, type OverlayPriceSource } from "@/lib/live-overlay/price";
import LiveOrdersPanel, { type Act as StreamAct, type QueueInfo } from "@/components/live-stream/OrdersPanel";
import type { Poll } from "@/components/live-stream/PollsPanel";
import { useSetsQuery } from "@/hooks/queries/useSetsQuery";
import ColorBreakPanel from "@/components/live-overlay/ColorBreakPanel";
import DuelPanel from "@/components/live-overlay/DuelPanel";
import WordGamePanel from "@/components/live-overlay/WordGamePanel";
import RoulettePanel from "@/components/live-overlay/RoulettePanel";
import ChatOverlayPanel from "@/components/live-overlay/ChatOverlayPanel";
import GalleryPanel from "@/components/live-overlay/GalleryPanel";
import SandboxPanel from "@/components/live-overlay/SandboxPanel";
import LiveCountersManager, {
  CountersMasterToggle,
  EditableCount,
  type CounterActionResult,
} from "@/components/live-overlay/LiveCountersManager";
import {
  Clapperboard,
  Copy,
  ExternalLink,
  Gamepad2,
  Hash,
  Layers,
  Loader2,
  MessagesSquare,
  Minus,
  Package,
  Plus,
  Radio,
  Search,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Vote,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  colorOptions,
  rarityOptions,
  categoryOptions,
  altArtOptions,
} from "@/helpers/constants";
import DropdownSearch from "@/components/DropdownSearch";
import { usePaginatedCards } from "@/hooks/useCards";
import { useSearchSet } from "@/hooks/useSearchSet";
import { cardMatchesActiveFilters } from "@/lib/cardFilters";
import { releaseRankOfSet } from "@/lib/cards/releaseOrder";
import { clientSearchOf } from "@/lib/cards/setQuery";
import type { CardsFilters } from "@/lib/cards/types";
import TcgplayerLogo from "@/components/Icons/TcgplayerLogo";

type LiveDeskClientProps = {
  overlayToken: string | null;
  tokenEnvKey: string;
  /** Sandbox local (LIVE_SANDBOX=1): muestra la fila de prueba. */
  sandbox?: boolean;
  /** Dentro de Ohara Studio → En vivo: la fila de compras va al lado, sin pestaña «Órdenes». */
  embedded?: boolean;
  /** Panel de encuestas (vive como pestaña principal de la mesa en /studio/en-vivo). */
  pollsPanel?: React.ReactNode;
  /** Votos de la encuesta activa (si hay una en vivo, pinta punto y contador en la pestaña). */
  activePollVotes?: number | null;
  /** Acción extra a la derecha de la barra superior (ej. botón «Fila» cuando el riel está oculto). */
  headerExtra?: React.ReactNode;
  /** Datos de la fila y encuestas para controlar todo lo de OBS desde el menú único «En OBS». */
  streamQueue?: QueueInfo | null;
  streamAct?: StreamAct;
  streamBusy?: string | null;
  focusPoll?: Poll | null;
};

type FlattenedCardResult = LiveOverlayCard & {
  baseId: string;
  itemType: "card";
  /** Link a TCGplayer (solo para el botón del desk; no va al overlay). */
  tcgUrl?: string | null;
};

type LiveDeskProductResult = LiveOverlayCard & {
  baseId: string;
  itemType: "product";
  tcgUrl?: string | null;
  productType: string | null;
  description: string | null;
};

type LiveDeskSearchResult = FlattenedCardResult | LiveDeskProductResult;

type ProductApiItem = {
  id: number;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  thumbnailUrl?: string | null;
  productType?: string | null;
  marketPrice?: number | string | null;
  priceCurrency?: string | null;
  tcgUrl?: string | null;
  set?: {
    id: number;
    title: string;
  } | null;
};

const EMPTY_STATE: LiveOverlayState = {
  currentCard: null,
  counters: [],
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
};

type BattlePowerKind =
  | "hit"
  | "nuke"
  | "heal"
  | "healAll"
  | "shield"
  | "freeze"
  | "chain"
  | "burn"
  | "knockback"
  | "growMaxHp"
  | "rapidFire"
  | "damageBoost";
type BattlePowerRow = {
  kind: BattlePowerKind;
  amount: string;
  durationSec: string;
  hops: string;
  dmgPerTick: string;
  multiplier: string;
};
type BattleGiftRow = BattlePowerRow & { giftName: string };

const BATTLE_POWER_KIND_LABEL: Record<BattlePowerKind, string> = {
  hit: "Golpe",
  nuke: "Nuke (a todos)",
  chain: "Cadena (rebota N veces)",
  freeze: "Congelar",
  burn: "Quemar (daño sostenido)",
  knockback: "Empujar",
  heal: "Curarse",
  healAll: "Curar equipo",
  shield: "Escudo",
  growMaxHp: "Power-up de HP (agranda el círculo)",
  rapidFire: "Disparo rápido (dispara doble)",
  damageBoost: "Subir ataque (multiplica daño)",
};

const DEFAULT_BATTLE_POWER_ROW: BattlePowerRow = {
  kind: "hit",
  amount: "50",
  durationSec: "5",
  hops: "3",
  dmgPerTick: "10",
  multiplier: "2",
};

/** Convierte un poder guardado (LiveOverlayBattlePower) a fila editable del form. */
const powerToBattleRow = (power: LiveOverlayBattlePower): BattlePowerRow => {
  const base = DEFAULT_BATTLE_POWER_ROW;
  switch (power.kind) {
    case "hit":
    case "nuke":
    case "heal":
    case "healAll":
    case "growMaxHp":
      return { ...base, kind: power.kind, amount: String(power.amount) };
    case "shield":
      return {
        ...base,
        kind: "shield",
        amount: String(power.amount),
        durationSec: String(Math.round(power.durationMs / 1000)),
      };
    case "freeze":
      return { ...base, kind: "freeze", durationSec: String(Math.round(power.durationMs / 1000)) };
    case "chain":
      return { ...base, kind: "chain", amount: String(power.amount), hops: String(power.hops) };
    case "burn":
      return {
        ...base,
        kind: power.kind,
        dmgPerTick: String(power.dmgPerTick),
        durationSec: String(Math.round(power.durationMs / 1000)),
      };
    case "knockback":
      return { ...base, kind: "knockback" };
    case "rapidFire":
      return { ...base, kind: "rapidFire", durationSec: String(Math.round(power.durationMs / 1000)) };
    case "damageBoost":
      return {
        ...base,
        kind: "damageBoost",
        multiplier: String(power.multiplier),
        durationSec: String(Math.round(power.durationMs / 1000)),
      };
  }
};

/** Convierte una fila del form a un poder válido (LiveOverlayBattlePower). */
const battleRowToPower = (row: BattlePowerRow): LiveOverlayBattlePower => {
  const amount = Math.max(1, Number(row.amount) || 1);
  const durationMs = Math.max(1000, (Number(row.durationSec) || 5) * 1000);
  const dmgPerTick = Math.max(1, Number(row.dmgPerTick) || 1);
  const hops = Math.max(1, Math.trunc(Number(row.hops) || 1));
  const multiplier = Math.max(1, Number(row.multiplier) || 1);
  switch (row.kind) {
    case "hit":
      return { kind: "hit", amount };
    case "nuke":
      return { kind: "nuke", amount };
    case "heal":
      return { kind: "heal", amount };
    case "healAll":
      return { kind: "healAll", amount };
    case "shield":
      return { kind: "shield", amount, durationMs };
    case "freeze":
      return { kind: "freeze", durationMs };
    case "chain":
      return { kind: "chain", amount, hops };
    case "burn":
      return { kind: "burn", dmgPerTick, durationMs };
    case "knockback":
      return { kind: "knockback" };
    case "growMaxHp":
      return { kind: "growMaxHp", amount };
    case "rapidFire":
      return { kind: "rapidFire", durationMs };
    case "damageBoost":
      return { kind: "damageBoost", multiplier, durationMs };
  }
};

const getSetTitleForCard = (card: CardWithCollectionData) => {
  if (!card.sets?.length) return null;
  return card.sets[0]?.set?.title ?? null;
};

/** "hace 12s" / "hace 3m" — para mostrar salud de la conexión de TikTok sin adivinar. */
const formatAgo = (ms: number | null): string => {
  if (!ms) return "—";
  const diffSec = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (diffSec < 60) return `hace ${diffSec}s`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `hace ${diffMin}m`;
  return `hace ${Math.round(diffMin / 60)}h`;
};

const normalizePrice = (value?: number | string | null) => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

/** URL de TCGplayer de una carta: tcgUrl guardado o el productId vinculado. */
const getCardTcgUrl = (card: CardWithCollectionData): string | null => {
  if (card.tcgUrl && card.tcgUrl.trim() !== "") return card.tcgUrl;
  if (card.tcgplayerProductId) {
    return `https://www.tcgplayer.com/product/${card.tcgplayerProductId}`;
  }
  return null;
};

const toOverlayCard = (card: CardWithCollectionData): LiveOverlayCard => ({
  id: String(card.id),
  name: card.name,
  code: card.code,
  // El overlay muestra UNA carta a la vez → usa la variante de mayor
  // resolución en R2 (-large 800×1120) para que se vea nítida en el stream.
  imageUrl: card.src ? getOptimizedImageUrl(card.src, "large") : null,
  rarity: card.rarity ?? null,
  setTitle: getSetTitleForCard(card),
  alternateArt: card.alternateArt ?? null,
  // Los dos precios; el que sale en el stream lo elige el dueño en «En OBS» (withOverlayPrice al mandarla).
  price: normalizePrice((card as any).midPrice ?? card.marketPrice),
  marketPrice: normalizePrice(card.marketPrice),
  medianPrice: normalizePrice((card as any).midPrice),
  priceCurrency: card.priceCurrency ?? null,
  region: card.region ?? null,
});

const toOverlayProduct = (product: ProductApiItem): LiveDeskProductResult => ({
  id: `product-${product.id}`,
  baseId: `product-${product.id}`,
  itemType: "product",
  name: product.name,
  code: product.productType
    ? product.productType.replace(/_/g, " ")
    : "PRODUCT",
  imageUrl: product.imageUrl ?? product.thumbnailUrl ?? null,
  rarity: null,
  setTitle: product.set?.title ?? null,
  alternateArt: null,
  price: normalizePrice(product.marketPrice),
  priceCurrency: product.priceCurrency ?? "USD",
  region: null,
  productType: product.productType ?? null,
  description: product.description ?? null,
  tcgUrl: product.tcgUrl && product.tcgUrl.trim() !== "" ? product.tcgUrl : null,
});

// Modalidades prearmadas (letreros del overlay). Acentos chroma-safe (sin verdes).
const MODE_PRESETS: { label: string; emoji: string; accent: string }[] = [
  { label: "Subasta", emoji: "🔨", accent: "#f5b301" },
  { label: "Batallas", emoji: "⚔️", accent: "#ff2d6f" },
  { label: "Packs", emoji: "🎴", accent: "#3b82f6" },
  { label: "Breaks", emoji: "📦", accent: "#a855f7" },
  { label: "Giveaway", emoji: "🎁", accent: "#ff7a1a" },
  { label: "Ranking", emoji: "🏆", accent: "#f59e0b" },
];

// ─── Navegación del Live Desk ─────────────────────────────────────────────
// Una sola definición de las secciones para desktop (pestañas arriba), móvil
// (barra inferior) y los encabezados de cada sección.

type DeskTab = "cards" | "polls" | "counters" | "games" | "scenes" | "chat" | "orders";
type GameTab = "duel" | "color_break" | "word" | "roulette";

const DESK_TABS: {
  key: DeskTab;
  label: string;
  short: string;
  icon: LucideIcon;
  description: string;
}[] = [
  {
    key: "cards",
    label: "Cartas",
    short: "Cartas",
    icon: Layers,
    description: "Explora y pon cualquier carta o producto en vivo en OBS.",
  },
  {
    key: "polls",
    label: "Encuestas",
    short: "Encuestas",
    icon: Vote,
    description: "Crea y lanza encuestas rápidas al chat.",
  },
  {
    key: "counters",
    label: "Contadores",
    short: "Contar",
    icon: Hash,
    description: "Crea, ordena y ajusta los contadores del stream.",
  },
  {
    key: "games",
    label: "Juegos",
    short: "Juegos",
    icon: Gamepad2,
    description: "Duelo 1vs1 y Break de colores en el overlay.",
  },
  {
    key: "scenes",
    label: "Efectos",
    short: "Efectos",
    icon: Sparkles,
    description: "Confeti, efectos en pantalla y clips de audio/video.",
  },
  {
    key: "chat",
    label: "Chat en pantalla",
    short: "Chat",
    icon: MessagesSquare,
    description: "Los comentarios de Palmstreet y TikTok en el overlay: posición, letra y cuáles salen.",
  },
  {
    key: "orders",
    label: "Órdenes",
    short: "Órdenes",
    icon: Package,
    description: "Fila de sobres del live.",
  },
];

type MobileTab = DeskTab;

const deskTab = (key: DeskTab) => DESK_TABS.find((tab) => tab.key === key)!;

const MOBILE_TABS: { key: MobileTab; tab: (typeof DESK_TABS)[number] }[] = [
  { key: "cards", tab: deskTab("cards") },
  { key: "polls", tab: deskTab("polls") },
  { key: "counters", tab: deskTab("counters") },
  { key: "games", tab: deskTab("games") },
  { key: "scenes", tab: deskTab("scenes") },
  { key: "chat", tab: deskTab("chat") },
  { key: "orders", tab: deskTab("orders") },
];

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-st-focus/15";

function DeskSectionHeader({
  icon: Icon,
  title,
  description,
  actions,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-st-primary text-st-on-primary shadow-sm">
          <Icon className="h-5 w-5" />
        </span>
        <div className="flex min-w-0 flex-col">
          <h2 className="text-lg font-bold leading-tight text-st-ink">{title}</h2>
          <p className="truncate text-sm text-st-subtle">{description}</p>
        </div>
      </div>
      {actions}
    </div>
  );
}

export default function LiveDeskClient({
  overlayToken,
  tokenEnvKey,
  sandbox = false,
  embedded = false,
  pollsPanel,
  activePollVotes = null,
  headerExtra,
  streamQueue = null,
  streamAct,
  streamBusy = null,
  focusPoll = null,
}: LiveDeskClientProps) {
  const { data: setsList } = useSetsQuery();
  // Un renglón por set (cada región trae el suyo), del más nuevo al más viejo; los que no tienen código, al final.
  const setChoices = useMemo(() => {
    const byValue = new Map<string, { value: string; label: string; rank: number }>();
    for (const set of setsList ?? []) {
      const value = set.code || set.title;
      if (!value) continue;
      // El mismo set viene una vez por región: se queda el nombre en inglés (ni chino, japonés, coreano ni el francés con <br>).
      const shown = byValue.get(value);
      const readable = (title: string) => !/[<\u3040-\u9fff\uac00-\ud7af]/.test(title);
      if (shown && (readable(shown.label) || !readable(set.title))) continue;
      byValue.set(value, {
        value,
        label: set.code ? `${set.code} · ${set.title}` : set.title,
        rank: releaseRankOfSet(set.code ?? ""),
      });
    }
    return Array.from(byValue.values()).sort((a, b) => b.rank - a.rank);
  }, [setsList]);
  const deskTabs = DESK_TABS.filter((tab) => {
    if (embedded && tab.key === "orders") return false;
    if (!pollsPanel && tab.key === "polls") return false;
    return true;
  });
  const mobileTabs = MOBILE_TABS.filter((item) => {
    if (embedded && item.key === "orders") return false;
    if (!pollsPanel && item.key === "polls") return false;
    return true;
  });
  const { region } = useRegion();
  const [origin, setOrigin] = useState("");
  const [search, setSearch] = useState("");
  const { searchSetId, onSearchInputChange, onSuggestionSelect } = useSearchSet();
  const [searchMode, setSearchMode] = useState<"cards" | "products">("cards");
  const [productResults, setProductResults] = useState<LiveDeskProductResult[]>([]);
  const [productLoading, setProductLoading] = useState(false);
  // Filtros del buscador (como /card-list).
  const [fSetCode, setFSetCode] = useState("");
  const [fColors, setFColors] = useState<string[]>([]);
  const [fRarities, setFRarities] = useState<string[]>([]);
  const [fCategories, setFCategories] = useState<string[]>([]);
  const [fAltArts, setFAltArts] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [productPage, setProductPage] = useState(1);
  const [productTotalCount, setProductTotalCount] = useState<number | null>(null);
  const anyFilter =
    Boolean(fSetCode) ||
    fColors.length + fRarities.length + fCategories.length + fAltArts.length > 0;
  const [state, setState] = useState<LiveOverlayState>(EMPTY_STATE);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied">("idle");
  // Mobile: pestaña del controlador ("counters" = mando de rarezas, "cards" =
  // buscar/seleccionar carta en vivo, "effects" = escenas/efectos).
  const [mobileTab, setMobileTab] = useState<MobileTab>("cards");
  // Mobile → Contadores: "play" = steppers grandes, "manage" = CRUD.
  const [mobileCountersMode, setMobileCountersMode] = useState<"play" | "manage" | "break" | "duel">(
    "play"
  );
  const [desktopTab, setDesktopTab] = useState<DeskTab>("cards");
  const [gameTab, setGameTab] = useState<GameTab>("duel");
  const rouletteOn = state.scenes.some((s) => s.id === "roulette" && s.visible);
  const [bannerText, setBannerText] = useState("");
  const [bannerSubtitle, setBannerSubtitle] = useState("");
  // TikTok LIVE: usuario a escuchar + estado de la conexión (worker ↔ Eulerstream).
  const [tiktokUsername, setTiktokUsername] = useState("");
  const [tiktokConnected, setTiktokConnected] = useState(false);
  const [tiktokConnectedUser, setTiktokConnectedUser] = useState<string | null>(null);
  // Salud de la conexión: para diagnosticar huecos de silencio sin adivinar.
  const [tiktokHealth, setTiktokHealth] = useState<{
    connectedSince: number | null;
    lastMessageAt: number | null;
    reconnectCount: number;
  } | null>(null);
  // Forzamos un re-render cada segundo mientras el panel está montado, así
  // "hace Xs" se actualiza solo (los timestamps son absolutos, no cambian).
  const [, forceTick] = useState(0);
  const [tiktokLoading, setTiktokLoading] = useState(false);
  const [tiktokError, setTiktokError] = useState<string | null>(null);
  // Debug: seguir en vivo el conteo de likes/gifts de UN usuario específico,
  // esté o no en el top del ranking — para confirmar que sus eventos llegan.
  const [watchUsername, setWatchUsername] = useState("");
  const [watchCounts, setWatchCounts] = useState<{ likes: number; gifts: number } | null>(null);
  const [goalLabel, setGoalLabel] = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalUnit, setGoalUnit] = useState("");
  // Tablet (Stream Deck): drawer inferior para buscar carta, banner, escenas o
  // bracket.
  const [tabletDrawer, setTabletDrawer] = useState<
    null | "search" | "banner" | "scenes" | "chat" | "orders" | "bracket" | "battle"
  >(null);
  // Formulario del bracket de torneo.
  const [bracketForm, setBracketForm] = useState<LiveOverlayBracket>(
    createEmptyBracket()
  );
  const bracketInit = useRef(false);
  // Formulario de configuración de la batalla por equipos ("Side Battle").
  // Los poderes se editan como filas planas (kind + amount + durationSec) y
  // se arman al guardar — así el formulario no necesita un editor distinto
  // por cada tipo de poder (ver BattlePowerKind/powerToBattleRow/
  // battleRowToPower arriba del componente).
  const [battleForm, setBattleForm] = useState<{
    teamAName: string;
    teamBName: string;
    teamAKeyword: string;
    teamBKeyword: string;
    maxHp: string;
    winMode: "elimination" | "firstToKills" | "timed" | "sandbox";
    killTarget: string;
    durationMin: string;
    backgroundUrl: string;
    autoFireEnabled: boolean;
    autoFireCooldownMs: string;
    autoFireAmount: string;
    giftPowerMap: BattleGiftRow[];
  }>(() => {
    const d = createDefaultBattleConfig();
    return {
      teamAName: d.teamAName,
      teamBName: d.teamBName,
      teamAKeyword: d.teamAKeyword,
      teamBKeyword: d.teamBKeyword,
      maxHp: String(d.maxHp),
      winMode: d.winMode,
      killTarget: String(d.killTarget ?? 10),
      durationMin: String(Math.round((d.durationMs ?? 180000) / 60000)),
      backgroundUrl: d.backgroundUrl ?? "",
      autoFireEnabled: d.autoFireEnabled,
      autoFireCooldownMs: String(d.autoFireCooldownMs),
      autoFireAmount: String(d.autoFireAmount),
      giftPowerMap: [],
    };
  });
  const battleInit = useRef(false);
  const [battleBgUploading, setBattleBgUploading] = useState(false);
  const [battleBgError, setBattleBgError] = useState<string | null>(null);
  // Cooldown/daño del auto-ataque casi nunca hace falta tocarlos (ya vienen
  // con un default afinado) — colapsados por defecto para no ensuciar la
  // vista con inputs que casi nadie necesita.
  const [showAutoFireAdvanced, setShowAutoFireAdvanced] = useState(false);
  const [giftCatalog, setGiftCatalog] = useState<
    { id: number; name: string; diamondCount: number }[]
  >([]);
  // Editor de clips de video.
  const [showVideoEditor, setShowVideoEditor] = useState(false);
  const [vUrl, setVUrl] = useState("");
  const [vLabel, setVLabel] = useState("");
  const [vEmoji, setVEmoji] = useState("🎬");
  const [vStart, setVStart] = useState(0);
  const [vEnd, setVEnd] = useState(0);
  const [vLoop, setVLoop] = useState(false);
  const [vMuted, setVMuted] = useState(false);
  const [vFit, setVFit] = useState<"cover" | "contain">("cover");
  const [vUploading, setVUploading] = useState(false);
  const [vUploadError, setVUploadError] = useState<string | null>(null);

  const overlayUrl = useMemo(() => {
    if (!overlayToken || !origin) return null;
    return `${origin}/overlay/${overlayToken}`;
  }, [origin, overlayToken]);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  // Catálogo real de regalos de TikTok: solo se pide si el usuario abre el cajón legacy de Batalla.
  useEffect(() => {
    if (tabletDrawer !== "battle" || giftCatalog.length > 0) return;
    let cancelled = false;
    fetch("/api/admin/live-overlay/gift-catalog")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data?.ok) setGiftCatalog(data.gifts ?? []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [tabletDrawer, giftCatalog.length]);

  const loadState = useCallback(async () => {
    if (!overlayToken) return;

    const response = await fetch(
      `/api/admin/live-overlay?token=${encodeURIComponent(overlayToken)}`,
      { cache: "no-store" }
    );

    if (!response.ok) {
      throw new Error("Failed to load overlay state");
    }

    const data = await response.json();
    setState(normalizeLiveOverlayState(data.state));
  }, [overlayToken]);

  useEffect(() => {
    if (!overlayToken) return;
    loadState().catch((error) => {
      console.error("[live-desk] failed to load state:", error);
    });
  }, [loadState, overlayToken]);

  // Sincroniza en vivo entre dispositivos (teléfono + iPad + desktop) por
  // WebSocket. Si no hay worker configurado, cada panel usa su propio estado
  // optimista tras cada comando (como antes).
  const { connected: socketConnected } = useOverlaySocket({
    token: overlayToken,
    onState: (s) => setState(normalizeLiveOverlayState(s)),
  });

  // Pre-llena el formulario del bracket UNA vez con lo que ya haya en el overlay
  // (después el formulario es del operador, no lo pisamos con cada update).
  useEffect(() => {
    if (!bracketInit.current && state.bracket) {
      setBracketForm(state.bracket);
      bracketInit.current = true;
    }
  }, [state.bracket]);

  // Pre-llena el formulario de batalla UNA vez con lo que ya haya guardado.
  useEffect(() => {
    if (!battleInit.current && state.battle) {
      const b = state.battle;
      setBattleForm({
        teamAName: b.teamAName,
        teamBName: b.teamBName,
        teamAKeyword: b.teamAKeyword,
        teamBKeyword: b.teamBKeyword,
        maxHp: String(b.maxHp),
        winMode: b.winMode,
        killTarget: String(b.killTarget ?? 10),
        durationMin: String(Math.round((b.durationMs ?? 180000) / 60000)),
        backgroundUrl: b.backgroundUrl ?? "",
        autoFireEnabled: b.autoFireEnabled,
        autoFireCooldownMs: String(b.autoFireCooldownMs),
        autoFireAmount: String(b.autoFireAmount),
        giftPowerMap: Object.entries(b.giftPowerMap).map(([giftName, power]) => ({
          giftName,
          ...powerToBattleRow(power),
        })),
      });
      battleInit.current = true;
    }
  }, [state.battle]);

  // Las cartas salen de lo mismo que /card-list: mismo buscador, misma consulta y mismo orden (las más nuevas primero).
  const cardFilters = useMemo<CardsFilters>(
    () => ({
      search: search.trim() || undefined,
      searchSetId: searchSetId ?? undefined,
      sets: fSetCode ? [fSetCode] : undefined,
      colors: fColors.length ? fColors : undefined,
      rarities: fRarities.length ? fRarities : undefined,
      categories: fCategories.length ? fCategories : undefined,
      altArts: fAltArts.length ? fAltArts : undefined,
      region: region || "US",
      sortBy: "newest",
    }),
    [search, searchSetId, fSetCode, fColors, fRarities, fCategories, fAltArts, region]
  );
  const cardsQuery = usePaginatedCards(cardFilters, {
    enabled: Boolean(overlayToken) && searchMode === "cards",
    keepPrevious: true,
  });
  const foundCards = cardsQuery.cards;
  const results = useMemo<FlattenedCardResult[]>(() => {
    const active = {
      search: searchSetId ? "" : clientSearchOf(search, fAltArts.length > 0),
      selectedSets: fSetCode ? [fSetCode] : [],
      selectedAltArts: fAltArts,
    };
    return foundCards.flatMap((card) =>
      [card, ...(card.alternates ?? [])]
        .filter((version) => cardsQuery.isPlaceholderData || cardMatchesActiveFilters(version, active))
        .map((version) => ({
          ...toOverlayCard(version),
          baseId: String(card.id),
          itemType: "card" as const,
          tcgUrl: getCardTcgUrl(version),
        }))
    );
  }, [foundCards, cardsQuery.isPlaceholderData, search, searchSetId, fSetCode, fAltArts]);

  useEffect(() => {
    setProductPage(1);
  }, [search]);

  useEffect(() => {
    if (!overlayToken) return;

    if (searchMode !== "products") {
      setProductResults([]);
      setProductTotalCount(null);
      setProductLoading(false);
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setProductLoading(true);
      try {
        const params = new URLSearchParams();
        if (search.trim()) params.set("search", search.trim());
        params.set("page", String(productPage));
        params.set("limit", "60");
        params.set("archived", "false");
        params.set("sort", search.trim() ? "name" : "recent");

        const response = await fetch(`/api/products?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Failed to search products");
        const data = await response.json();
        const items = Array.isArray(data?.items) ? data.items : [];
        const mapped: LiveDeskProductResult[] = items.map(
          (item: ProductApiItem) => toOverlayProduct(item)
        );

        setProductResults((prev) =>
          productPage === 1
            ? mapped
            : [
                ...prev,
                ...mapped.filter(
                  (item) => !prev.some((existing) => existing.id === item.id)
                ),
              ]
        );
        setProductTotalCount(
          typeof data?.total === "number" ? data.total : mapped.length
        );
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("[live-desk] product search failed:", error);
        if (productPage === 1) setProductResults([]);
      } finally {
        if (!controller.signal.aborted) setProductLoading(false);
      }
    }, 220);

    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [overlayToken, productPage, search, searchMode]);

  const runAction = useCallback(
    async (
      payload: Record<string, unknown>,
      loadingKey: string
    ): Promise<CounterActionResult> => {
      if (!overlayToken) return { ok: false, error: "Sin token del overlay" };

      setActionLoading(loadingKey);
      try {
        const response = await fetch("/api/admin/live-overlay", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            token: overlayToken,
            ...payload,
          }),
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          // Los errores de validación (ej. contadores) traen un mensaje útil.
          return { ok: false, error: data?.error ?? "Overlay action failed" };
        }
        setState(data.state ?? EMPTY_STATE);
        return { ok: true };
      } catch (error) {
        console.error("[live-desk] action failed:", error);
        return { ok: false, error: "Error de conexión" };
      } finally {
        setActionLoading(null);
      }
    },
    [overlayToken]
  );

  // TikTok LIVE fue retirado de la UI de /studio/en-vivo: no hacer polling en segundo plano.

  const connectTikTokLive = useCallback(async () => {
    if (!overlayToken || !tiktokUsername.trim()) return;
    setTiktokLoading(true);
    setTiktokError(null);
    try {
      const response = await fetch("/api/admin/live-overlay/tiktok-control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: overlayToken,
          action: "connect",
          username: tiktokUsername.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || "No se pudo conectar");
      setTiktokConnected(true);
      setTiktokConnectedUser(data.username ?? tiktokUsername.trim());
    } catch (error) {
      setTiktokError(error instanceof Error ? error.message : "Error al conectar");
    } finally {
      setTiktokLoading(false);
    }
  }, [overlayToken, tiktokUsername]);

  const disconnectTikTokLive = useCallback(async () => {
    if (!overlayToken) return;
    setTiktokLoading(true);
    setTiktokError(null);
    try {
      const response = await fetch("/api/admin/live-overlay/tiktok-control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: overlayToken, action: "disconnect" }),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data?.error || "No se pudo desconectar");
      }
      setTiktokConnected(false);
      setTiktokConnectedUser(null);
    } catch (error) {
      setTiktokError(error instanceof Error ? error.message : "Error al desconectar");
    } finally {
      setTiktokLoading(false);
    }
  }, [overlayToken]);

  const handleCopyOverlayUrl = useCallback(async () => {
    if (!overlayUrl) return;

    try {
      await navigator.clipboard.writeText(overlayUrl);
      setCopyStatus("copied");
      window.setTimeout(() => setCopyStatus("idle"), 1800);
    } catch (error) {
      console.error("[live-desk] failed to copy overlay URL:", error);
    }
  }, [overlayUrl]);

  const liveCardId = state.currentCard?.id ?? null;
  const [priceSource, setPriceSource] = useOverlayPriceSource();

  /** Market o Median: la carta que ya está en pantalla cambia al momento (las del pedal, que se van solas, no). */
  const choosePriceSource = useCallback(
    (next: OverlayPriceSource) => {
      setPriceSource(next);
      const current = state.currentCard;
      if (!current || current.hideAt || (current.marketPrice === undefined && current.medianPrice === undefined)) return;
      const priced = withOverlayPrice(current, next);
      if (priced.price !== current.price) void runAction({ action: "show_card", card: priced }, `show-${current.id}`);
    },
    [setPriceSource, state.currentCard, runAction]
  );

  // Click en una carta = toggle: si ya está en el overlay la quita, si no la pone.
  const toggleCard = useCallback(
    (item: LiveDeskSearchResult) => {
      if (liveCardId === item.id) {
        runAction({ action: "clear_card" }, `clear-${item.id}`);
      } else {
        runAction({ action: "show_card", card: withOverlayPrice(item, priceSource) }, `show-${item.id}`);
      }
    },
    [liveCardId, runAction, priceSource]
  );

  // ---- Escenas / efectos ----
  const bannerActive = state.scenes.some(
    (s) => s.type === "banner" && s.visible
  );
  const modeScene = state.scenes.find((s) => s.type === "mode" && s.visible);
  const goalScene = state.scenes.find((s) => s.type === "goal" && s.visible);
  const goalActive = Boolean(goalScene);

  const triggerConfetti = useCallback(
    () => runAction({ action: "trigger_scene", type: "confetti" }, "confetti"),
    [runAction]
  );

  const triggerFx = useCallback(
    (variant: "coins" | "fireworks" | "bubbles") =>
      runAction(
        { action: "trigger_scene", type: "fx", props: { variant } },
        `fx-${variant}`
      ),
    [runAction]
  );
  const triggerShine = useCallback(
    () => runAction({ action: "trigger_scene", type: "shine" }, "shine"),
    [runAction]
  );

  const triggerCombo = useCallback(
    (combo: string) =>
      runAction({ action: "trigger_combo", combo }, `combo-${combo}`),
    [runAction]
  );

  const videoActive = state.scenes.some((s) => s.type === "video");
  const videoStopTimer = useRef<number | undefined>(undefined);
  const triggerVideo = useCallback(
    (clip: LiveOverlayVideoClip) => {
      if (videoStopTimer.current) window.clearTimeout(videoStopTimer.current);
      runAction(
        {
          action: "trigger_scene",
          type: "video",
          props: {
            clipId: clip.id,
            url: clip.url,
            kind: clip.kind ?? inferClipKind(clip.url),
            loop: clip.loop === true,
            muted: clip.muted === true,
            fit: clip.fit ?? "cover",
            ...(clip.startSec != null ? { startSec: clip.startSec } : {}),
            ...(clip.endSec != null ? { endSec: clip.endSec } : {}),
          },
        },
        `video-${clip.id}`
      );
      // Auto-quitar la escena cuando termina el segmento (salvo loop), para que
      // "Detener" no quede prendido y el overlay no lo reproduzca al refrescar.
      if (!clip.loop) {
        const durMs =
          ((clip.endSec ?? 0) - (clip.startSec ?? 0)) * 1000;
        if (durMs > 0) {
          videoStopTimer.current = window.setTimeout(() => {
            runAction({ action: "remove_scene", id: "video" }, "video-autostop");
          }, durMs + 500);
        }
      }
    },
    [runAction]
  );
  const stopVideo = useCallback(() => {
    if (videoStopTimer.current) window.clearTimeout(videoStopTimer.current);
    runAction({ action: "remove_scene", id: "video" }, "video-stop");
  }, [runAction]);
  useEffect(
    () => () => {
      if (videoStopTimer.current) window.clearTimeout(videoStopTimer.current);
    },
    []
  );

  const resetVideoEditor = useCallback(() => {
    setShowVideoEditor(false);
    setVUrl("");
    setVLabel("");
    setVEmoji("🎬");
    setVStart(0);
    setVEnd(0);
    setVLoop(false);
    setVMuted(false);
    setVFit("cover");
  }, []);

  const saveVideoClip = useCallback(() => {
    const url = vUrl.trim();
    if (!url) return;
    const id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `clip_${Date.now()}`;
    const kind = inferClipKind(url);
    runAction(
      {
        action: "add_video_clip",
        clip: {
          id,
          label: vLabel.trim() || (kind === "audio" ? "Sonido" : "Video"),
          emoji: vEmoji.trim() || (kind === "audio" ? "🔊" : "🎬"),
          url,
          kind,
          startSec: vStart,
          endSec: vEnd,
          loop: vLoop,
          muted: vMuted,
          fit: vFit,
        },
      },
      "video-save"
    );
    resetVideoEditor();
  }, [vUrl, vLabel, vEmoji, vStart, vEnd, vLoop, vMuted, vFit, runAction, resetVideoEditor]);

  const removeVideoClip = useCallback(
    (id: string) =>
      runAction({ action: "remove_video_clip", id }, `video-del-${id}`),
    [runAction]
  );

  const uploadVideoFile = useCallback(
    async (file: File) => {
      setVUploadError(null);
      setVUploading(true);
      try {
        const contentType = file.type || "application/octet-stream";
        const res = await fetch("/api/admin/live-overlay/upload-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename: file.name, contentType }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error ?? "No se pudo firmar la subida");
        let put: Response;
        try {
          put = await fetch(data.uploadUrl, {
            method: "PUT",
            headers: { "Content-Type": data.contentType },
            body: file,
          });
        } catch {
          throw new Error(
            "No se pudo conectar a R2 (CORS). Configura el CORS del bucket R2 para permitir PUT desde oharatcg.com."
          );
        }
        if (!put.ok) {
          throw new Error(`R2 rechazó la subida (HTTP ${put.status}).`);
        }
        setVUrl(data.publicUrl);
        if (!vLabel.trim()) {
          setVLabel(file.name.replace(/\.[^.]+$/, "").slice(0, 40));
        }
      } catch (e) {
        setVUploadError((e as Error).message);
      } finally {
        setVUploading(false);
      }
    },
    [vLabel]
  );

  const triggerSound = useCallback(
    (sfx: string) =>
      // El sonido sale SOLO por el overlay (lo que capta OBS). El dispositivo de
      // control (celular/iPad) es un remoto, no reproduce audio.
      runAction(
        { action: "trigger_scene", type: "sound", props: { sfx } },
        `sfx-${sfx}`
      ),
    [runAction]
  );

  const showBanner = useCallback(() => {
    const text = bannerText.trim();
    if (!text) return;
    runAction(
      {
        action: "set_banner",
        text,
        subtitle: bannerSubtitle.trim(),
        visible: true,
      },
      "banner"
    );
  }, [bannerText, bannerSubtitle, runAction]);

  const hideBanner = useCallback(
    () => runAction({ action: "hide_scene", id: "banner" }, "banner-hide"),
    [runAction]
  );

  const setMode = useCallback(
    (label: string, emoji: string, accent: string) =>
      runAction({ action: "set_mode", label, emoji, accent }, "mode"),
    [runAction]
  );
  const hideMode = useCallback(
    () => runAction({ action: "hide_scene", id: "mode" }, "mode-hide"),
    [runAction]
  );

  const setGoal = useCallback(() => {
    const target = Number(goalTarget);
    if (!Number.isFinite(target) || target < 1) return;
    runAction(
      {
        action: "set_goal",
        label: goalLabel.trim() || "Meta",
        target: Math.trunc(target),
        current: 0,
        unit: goalUnit.trim(),
      },
      "goal"
    );
  }, [goalLabel, goalTarget, goalUnit, runAction]);

  const adjustGoal = useCallback(
    (amount: number) =>
      runAction({ action: "adjust_goal", amount }, "goal-adj"),
    [runAction]
  );
  const hideGoal = useCallback(
    () => runAction({ action: "hide_scene", id: "goal" }, "goal-hide"),
    [runAction]
  );

  // Panel de escenas/efectos reutilizable (desktop sidebar + tab móvil + drawer
  // de la tablet).
  const bracketInput = studioControlClass;

  const scenesPanel = (
    <div className="grid w-full grid-cols-[repeat(auto-fit,minmax(min(100%,380px),1fr))] gap-4">
      {/* Columna izquierda: Efectos visuales + Sonidos rápidos */}
      <div className="flex min-w-0 flex-col gap-4">
        <section className="rounded-xl border border-st-border bg-st-surface p-4 shadow-st-xs">
          <div className="mb-3 flex flex-col">
            <h2 className="text-sm font-semibold text-st-ink">Efectos en pantalla</h2>
            <span className="text-xs text-st-subtle">Se disparan al instante sobre el overlay de OBS.</span>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(76px,1fr))] gap-2">
            {[
              { key: "confetti", emoji: "🎊", label: "Confeti", onClick: triggerConfetti },
              { key: "coins", emoji: "🪙", label: "Monedas", onClick: () => triggerFx("coins") },
              { key: "fireworks", emoji: "🎆", label: "Fuegos", onClick: () => triggerFx("fireworks") },
              { key: "bubbles", emoji: "🫧", label: "Burbujas", onClick: () => triggerFx("bubbles") },
              { key: "shine", emoji: "✨", label: "Brillo", onClick: triggerShine },
            ].map((fx) => (
              <button
                key={fx.key}
                type="button"
                onClick={fx.onClick}
                className="flex flex-col items-center gap-1 rounded-lg border border-st-border bg-st-hover/70 py-3 text-st-text transition-colors hover:border-st-subtle/40 hover:bg-st-muted active:scale-[0.98]"
              >
                <span className="text-xl leading-none">{fx.emoji}</span>
                <span className="text-xs font-medium">{fx.label}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-st-border bg-st-surface p-4 shadow-st-xs">
          <div className="mb-3 flex flex-col">
            <h2 className="text-sm font-semibold text-st-ink">Sonidos rápidos</h2>
            <span className="text-xs text-st-subtle">Suenan en OBS al hacer clic.</span>
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(94px,1fr))] gap-2">
            {LIVE_OVERLAY_SFX.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => triggerSound(s.id)}
                className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-st-border bg-st-hover/70 px-2.5 text-xs font-medium text-st-text transition-colors hover:border-st-subtle/40 hover:bg-st-muted active:scale-[0.98]"
              >
                <span className="text-base leading-none">{s.emoji}</span>
                <span className="truncate">{s.label}</span>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Columna derecha: Clips propios (audio / video) */}
      <section className="flex min-w-0 flex-col rounded-xl border border-st-border bg-st-surface p-4 shadow-st-xs">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col">
            <h2 className="text-sm font-semibold text-st-ink">Clips de audio y video</h2>
            <span className="text-xs text-st-subtle">Sube tus propios sonidos (.mp3) o videos (.mp4) y dispáralos en 1 clic.</span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {videoActive ? (
              <StudioButton variant="danger" size="xs" onClick={stopVideo}>
                Detener
              </StudioButton>
            ) : null}
            <StudioButton
              variant={showVideoEditor ? "secondary" : "primary"}
              size="xs"
              onClick={() =>
                showVideoEditor ? resetVideoEditor() : setShowVideoEditor(true)
              }
            >
              {showVideoEditor ? "Cancelar" : "+ Agregar clip"}
            </StudioButton>
          </div>
        </div>

        {/* Clips guardados */}
        {state.videoClips.length ? (
          <div className="grid grid-cols-2 gap-2">
            {state.videoClips.map((clip) => (
              <div key={clip.id} className="relative">
                <button
                  type="button"
                  onClick={() => triggerVideo(clip)}
                  disabled={actionLoading === `video-${clip.id}`}
                  className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-st-border bg-st-hover/70 px-2.5 text-xs font-medium text-st-text transition-colors hover:border-st-subtle/40 hover:bg-st-muted active:scale-[0.98] disabled:opacity-50"
                >
                  <span>{clip.emoji}</span>
                  <span className="truncate">{clip.label}</span>
                </button>
                <button
                  type="button"
                  onClick={() => removeVideoClip(clip.id)}
                  aria-label="Eliminar clip"
                  className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-st-live-dot text-xs font-semibold text-st-on-strong shadow hover:bg-st-live-strong"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        ) : !showVideoEditor ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-st-border bg-st-hover/50 px-4 py-10 text-center">
            <p className="text-xs text-st-subtle">
              Aún no tienes clips guardados. Pulsa “+ Agregar clip” para subir un audio o video.
            </p>
          </div>
        ) : null}

        {/* Editor / trimmer */}
        {showVideoEditor ? (
          <div className="mt-3 space-y-2.5 border-t border-st-border-soft pt-3">
            <div className="flex gap-2">
              <input
                value={vUrl}
                onChange={(e) => setVUrl(e.target.value)}
                placeholder="URL directa (.mp4/.webm/.mp3) o sube uno →"
                className={bracketInput}
              />
              <label
                className={`inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-st-border bg-st-surface px-3 text-xs font-medium text-st-text transition-colors hover:bg-st-hover ${
                  vUploading ? "pointer-events-none opacity-60" : ""
                }`}
              >
                {vUploading ? "Subiendo…" : "Subir"}
                <input
                  type="file"
                  accept="video/mp4,video/webm,audio/mpeg,audio/mp4,audio/ogg,audio/wav"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadVideoFile(f);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            {vUploadError ? (
              <p className="text-xs font-medium text-st-live-ink">{vUploadError}</p>
            ) : null}
            {!vUrl.trim() ? (
              <p className="text-[11px] text-st-subtle">
                Sube un video o audio (mp3), o pega una URL directa (.mp4/.webm/.mp3) para recortarlo.
              </p>
            ) : /youtube\.com|youtu\.be/i.test(vUrl) ? (
              <p className="rounded-lg border border-st-live-line bg-st-live-soft p-2 text-xs leading-snug text-st-live-ink">
                Los enlaces de YouTube no son archivos de video. Descarga el clip y súbelo con “Subir”, o pega una URL directa .mp4/.webm.
              </p>
            ) : (
              <VideoTrimmer
                url={vUrl.trim()}
                start={vStart}
                end={vEnd}
                onChange={(s, e) => {
                  setVStart(s);
                  setVEnd(e);
                }}
              />
            )}
            <div className="grid grid-cols-[1fr_3.5rem] gap-2">
              <input
                value={vLabel}
                onChange={(e) => setVLabel(e.target.value)}
                placeholder="Nombre del botón"
                className={bracketInput}
              />
              <input
                value={vEmoji}
                onChange={(e) => setVEmoji(e.target.value)}
                placeholder="🎬"
                maxLength={4}
                className={`${bracketInput} px-1 text-center text-base`}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-st-subtle">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  className="accent-st-ink"
                  checked={vLoop}
                  onChange={(e) => setVLoop(e.target.checked)}
                />
                Loop
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  className="accent-st-ink"
                  checked={vMuted}
                  onChange={(e) => setVMuted(e.target.checked)}
                />
                Silencio
              </label>
              <label className="flex items-center gap-1.5">
                Ajuste
                <select
                  value={vFit}
                  onChange={(e) =>
                    setVFit(e.target.value === "contain" ? "contain" : "cover")
                  }
                  className="h-7 rounded-md border border-st-border bg-st-surface px-1.5 text-xs text-st-text"
                >
                  <option value="cover">Llenar</option>
                  <option value="contain">Contener</option>
                </select>
              </label>
            </div>
            <StudioButton
              variant="primary"
              size="md"
              onClick={saveVideoClip}
              disabled={!vUrl.trim() || actionLoading === "video-save"}
              className="w-full"
            >
              Guardar clip
            </StudioButton>
          </div>
        ) : null}
      </section>
      {/* Carrusel de fotos con @usuario en una esquina (todo el ancho) */}
      <div className="col-span-full min-w-0">
        <GalleryPanel scenes={state.scenes} runAction={runAction} actionLoading={actionLoading} />
      </div>
    </div>
  );

  // Chat de Palmstreet + TikTok en pantalla: su propia pestaña (dueño 2026-12-30: no lo encontraba dentro de Efectos).
  const chatPanel = <ChatOverlayPanel scenes={state.scenes} feed={state.chatFeed} runAction={runAction} actionLoading={actionLoading} />;
  const openChatPanel = () => {
    setDesktopTab("chat");
    setMobileTab("chat");
    // Solo en tablet (md a xl) las secciones son cajones.
    if (window.matchMedia("(min-width: 768px) and (max-width: 1279.98px)").matches) setTabletDrawer("chat");
  };

  // ---- Bracket de torneo ----
  const setR1 = (i: number, v: string) =>
    setBracketForm((f) => ({
      ...f,
      round1: f.round1.map((x, idx) => (idx === i ? v : x)) as [
        string,
        string,
        string,
        string
      ],
    }));
  const setR2 = (i: number, v: string) =>
    setBracketForm((f) => ({
      ...f,
      round2: f.round2.map((x, idx) => (idx === i ? v : x)) as [string, string],
    }));

  const bracketActive = state.bracket?.active === true;
  const updateBracket = useCallback(
    () => runAction({ action: "set_bracket", bracket: bracketForm }, "bracket"),
    [bracketForm, runAction]
  );
  const toggleBracket = useCallback(
    () =>
      runAction(
        { action: "set_bracket_active", active: !bracketActive },
        "bracket-active"
      ),
    [bracketActive, runAction]
  );
  const clearBracket = useCallback(() => {
    setBracketForm(createEmptyBracket());
    runAction({ action: "clear_bracket" }, "bracket-clear");
  }, [runAction]);

  const bracketPanel = (
    <section className="w-full overflow-hidden rounded-xl border border-st-border bg-st-surface shadow-st-xs">
      {/* Encabezado estándar de juego */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-st-border-soft px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-st-primary text-st-on-primary">
            <Trophy className="h-4 w-4" />
          </span>
          <div className="flex min-w-0 flex-col">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-st-ink">Torneo (Bracket)</h2>
              <StudioBadge tone={bracketActive ? "success" : "neutral"} dot>
                {bracketActive ? "En pantalla" : "Oculto"}
              </StudioBadge>
            </div>
            <span className="truncate text-xs text-st-subtle">
              Llave de 4 jugadores (Semifinales → Final → Campeón)
            </span>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={bracketActive}
          disabled={actionLoading === "bracket-active"}
          onClick={toggleBracket}
          className={`flex items-center gap-3 rounded-lg border px-3 py-1.5 text-left transition-colors disabled:opacity-50 ${
            bracketActive ? "border-st-ok-line bg-st-ok-soft/70" : "border-st-border bg-st-hover hover:border-st-subtle/40"
          }`}
        >
          <span className="text-xs font-medium text-st-text">
            {bracketActive ? "Visible en OBS" : "Mostrar en OBS"}
          </span>
          <span
            aria-hidden
            className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
              bracketActive ? "bg-st-ok-strong" : "bg-st-faint/50"
            }`}
          >
            <span
              className={`absolute top-0.5 h-4 w-4 rounded-full bg-st-surface shadow-sm transition-all ${
                bracketActive ? "left-[18px]" : "left-0.5"
              }`}
            />
          </span>
        </button>
      </div>

      {/* Guía rápida paso a paso */}
      <div className="border-b border-st-border-soft bg-st-hover/80 px-4 py-2 text-xs text-st-subtle">
        <b className="font-medium text-st-text">Cómo funciona:</b> 1) Captura los 4 jugadores de Ronda 1 y el título · 2) Pulsa <b className="font-medium text-st-text">Actualizar bracket</b> para enviar los cambios a OBS · 3) Enciende «Mostrar en OBS» (cubre las cartas mientras está activo).
      </div>

      {/* Cuerpo a ancho completo: árbol de llaves + configuración */}
      <div className="grid gap-4 p-4 lg:grid-cols-[1fr_280px]">
        <div className="grid gap-3 md:grid-cols-3">
          {/* Ronda 1 (Semifinales) */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-st-border/80 bg-st-hover/50 p-3">
            <span className="text-xs font-semibold text-st-text">1. Semifinales</span>
            <div className="flex flex-col gap-1.5 rounded-lg border border-st-border bg-st-surface p-2">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-st-subtle">Cruce A</span>
              {[0, 1].map((i) => (
                <input
                  key={i}
                  value={bracketForm.round1[i]}
                  onChange={(e) => setR1(i, e.target.value)}
                  placeholder={`Jugador ${i + 1}`}
                  className={bracketInput}
                />
              ))}
            </div>
            <div className="flex flex-col gap-1.5 rounded-lg border border-st-border bg-st-surface p-2">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-st-subtle">Cruce B</span>
              {[2, 3].map((i) => (
                <input
                  key={i}
                  value={bracketForm.round1[i]}
                  onChange={(e) => setR1(i, e.target.value)}
                  placeholder={`Jugador ${i + 1}`}
                  className={bracketInput}
                />
              ))}
            </div>
          </div>

          {/* Final */}
          <div className="flex flex-col justify-center gap-2.5 rounded-xl border border-st-border/80 bg-st-hover/50 p-3">
            <span className="text-xs font-semibold text-st-text">2. Gran Final</span>
            <div className="flex flex-col gap-2 rounded-lg border border-st-border bg-st-surface p-2.5">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-st-subtle">Ganador A vs Ganador B</span>
              {[0, 1].map((i) => (
                <input
                  key={i}
                  value={bracketForm.round2[i]}
                  onChange={(e) => setR2(i, e.target.value)}
                  placeholder={`Finalista ${i + 1}`}
                  className={bracketInput}
                />
              ))}
            </div>
          </div>

          {/* Campeón */}
          <div className="flex flex-col justify-center gap-2.5 rounded-xl border border-st-border/80 bg-st-hover/50 p-3">
            <span className="text-xs font-semibold text-st-text">3. Campeón</span>
            <div className="flex flex-col gap-1.5 rounded-lg border border-st-border bg-st-surface p-2.5">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-st-subtle">Ganador del torneo</span>
              <input
                value={bracketForm.champion}
                onChange={(e) =>
                  setBracketForm((f) => ({ ...f, champion: e.target.value }))
                }
                placeholder="Nombre del campeón"
                className={bracketInput}
              />
            </div>
          </div>
        </div>

        {/* Columna derecha: título + guardar/limpiar */}
        <div className="flex flex-col gap-3 rounded-xl border border-st-border/80 bg-st-hover/50 p-3.5">
          <span className="text-xs font-semibold text-st-text">Encabezado del overlay</span>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-st-subtle">Título</span>
            <input
              value={bracketForm.title}
              onChange={(e) =>
                setBracketForm((f) => ({ ...f, title: e.target.value }))
              }
              placeholder="Ej. Torneo OP-13"
              className={bracketInput}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-st-subtle">Subtítulo</span>
            <input
              value={bracketForm.subtitle}
              onChange={(e) =>
                setBracketForm((f) => ({ ...f, subtitle: e.target.value }))
              }
              placeholder="Ej. Top 4 · Premio caja"
              className={bracketInput}
            />
          </label>
          <div className="mt-auto flex flex-col gap-2 pt-2">
            <StudioButton
              variant="primary"
              size="md"
              onClick={updateBracket}
              disabled={actionLoading === "bracket"}
              className="w-full"
            >
              Actualizar bracket
            </StudioButton>
            <StudioButton
              variant="secondary"
              size="md"
              onClick={clearBracket}
              className="w-full"
            >
              Limpiar todo
            </StudioButton>
          </div>
        </div>
      </div>
    </section>
  );

  // ---------------------------------------------------------------------
  // Team Battle ("Side Battle")
  // ---------------------------------------------------------------------
  const battleActive = state.battle.active;
  const battleOutcome = useMemo(
    () => deriveLiveOverlayBattleOutcome(state.battle, state.battleRoster),
    [state.battle, state.battleRoster]
  );

  const saveBattleConfig = useCallback(() => {
    const giftPowerMap: Record<string, unknown> = {};
    for (const row of battleForm.giftPowerMap) {
      if (!row.giftName.trim()) continue;
      giftPowerMap[row.giftName.trim()] = battleRowToPower(row);
    }
    return runAction(
      {
        action: "set_battle_config",
        config: {
          teamAName: battleForm.teamAName,
          teamBName: battleForm.teamBName,
          teamAKeyword: battleForm.teamAKeyword,
          teamBKeyword: battleForm.teamBKeyword,
          maxHp: Math.max(1, Number(battleForm.maxHp) || 1000),
          winMode: battleForm.winMode,
          killTarget: Math.max(1, Number(battleForm.killTarget) || 10),
          durationMs: Math.max(1, Number(battleForm.durationMin) || 3) * 60000,
          backgroundUrl: battleForm.backgroundUrl.trim() || null,
          autoFireEnabled: battleForm.autoFireEnabled,
          autoFireCooldownMs: Math.max(100, Number(battleForm.autoFireCooldownMs) || 300),
          autoFireAmount: Math.max(1, Number(battleForm.autoFireAmount) || 3),
          giftPowerMap,
        },
      },
      "battle-config"
    );
  }, [battleForm, runAction]);

  // "Iniciar ronda" SIEMPRE guarda primero el formulario actual — si no, un
  // cambio de modo/nombre/keyword que el operador olvidó "Guardar" antes de
  // arrancar quedaría descartado y la ronda arrancaría con lo viejo (bug real
  // reportado: seleccionaron "Sandbox" pero la ronda arrancó en "timed"
  // porque nunca se guardó la config antes de darle a Iniciar).
  const startBattle = useCallback(async () => {
    await saveBattleConfig();
    await runAction({ action: "start_battle_round" }, "battle-start");
  }, [saveBattleConfig, runAction]);
  const endBattle = useCallback(
    () => runAction({ action: "end_battle_round" }, "battle-end"),
    [runAction]
  );

  // Modo prueba: unir gente de mentira (o al propio operador) a un equipo y
  // disparar cada poder a mano contra el roster real, sin depender de un
  // regalo/comentario de TikTok — mismo camino de código que un regalo real
  // (ver applyLiveOverlayBattleTestPower), así lo que se ve acá es
  // exactamente lo que vería un espectador.
  const [testJoinName, setTestJoinName] = useState("");
  const [testActor, setTestActor] = useState("");
  const rosterEntries = useMemo(
    () => Object.entries(state.battleRoster),
    [state.battleRoster]
  );
  useEffect(() => {
    if (testActor && state.battleRoster[testActor]) return;
    const firstUser = rosterEntries[0]?.[0] ?? "";
    setTestActor(firstUser);
  }, [rosterEntries, testActor, state.battleRoster]);

  const joinTestFighter = useCallback(
    (team: "A" | "B") => {
      const name = testJoinName.trim() || `bot${Math.floor(Math.random() * 9000 + 1000)}`;
      runAction({ action: "test_join_battle", user: name, team }, "battle-test-join");
      setTestJoinName("");
    },
    [testJoinName, runAction]
  );

  const fireTestPower = useCallback(
    (kind: BattlePowerKind) => {
      if (!testActor) return;
      runAction(
        { action: "test_battle_power", user: testActor, power: { kind } },
        "battle-test-power"
      );
    },
    [testActor, runAction]
  );

  const uploadBattleBackground = useCallback(async (file: File) => {
    setBattleBgError(null);
    setBattleBgUploading(true);
    try {
      const contentType = file.type || "application/octet-stream";
      const res = await fetch("/api/admin/live-overlay/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, contentType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? "No se pudo firmar la subida");
      let put: Response;
      try {
        put = await fetch(data.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": data.contentType },
          body: file,
        });
      } catch {
        throw new Error(
          "No se pudo conectar a R2 (CORS). Configura el CORS del bucket R2 para permitir PUT desde oharatcg.com."
        );
      }
      if (!put.ok) throw new Error(`R2 rechazó la subida (HTTP ${put.status}).`);
      setBattleForm((f) => ({ ...f, backgroundUrl: data.publicUrl }));
    } catch (e) {
      setBattleBgError((e as Error).message);
    } finally {
      setBattleBgUploading(false);
    }
  }, []);

  const battleInput = bracketInput;

  const BATTLE_KINDS_WITH_AMOUNT: BattlePowerKind[] = [
    "hit",
    "nuke",
    "chain",
    "heal",
    "healAll",
    "shield",
    "growMaxHp",
  ];
  const BATTLE_KINDS_WITH_DURATION: BattlePowerKind[] = [
    "shield",
    "freeze",
    "burn",
    "rapidFire",
    "damageBoost",
  ];
  // La "Cant." significa algo distinto según el poder — sin esto quedaba un
  // número suelto sin decir qué es (daño, curación, HP de escudo…).
  const BATTLE_AMOUNT_LABEL: Partial<Record<BattlePowerKind, string>> = {
    hit: "Daño",
    nuke: "Daño (a todos)",
    chain: "Daño inicial",
    heal: "Curación",
    healAll: "Curación (equipo)",
    shield: "HP del escudo",
    growMaxHp: "+HP máximo",
  };

  // Cada campo lleva su etiqueta arriba (en vez de solo un placeholder que
  // desaparece al tipear) — sin esto no quedaba claro qué representaba cada
  // número (daño vs. curación vs. HP de escudo vs. segundos, etc.).
  const battleField = (label: string, input: React.ReactNode) => (
    <div className="flex w-24 shrink-0 flex-col gap-1">
      <span className="text-[11px] font-medium leading-tight text-st-subtle">{label}</span>
      {input}
    </div>
  );

  const battlePowerRowFields = (
    row: BattlePowerRow,
    onChange: (next: BattlePowerRow) => void,
    onRemove: () => void
  ) => (
    <>
      <div className="flex w-40 shrink-0 flex-col gap-1">
        <span className="text-[11px] font-medium leading-tight text-st-subtle">Poder</span>
        <select
          value={row.kind}
          onChange={(e) => onChange({ ...row, kind: e.target.value as BattlePowerKind })}
          className={battleInput}
        >
          {(Object.keys(BATTLE_POWER_KIND_LABEL) as BattlePowerKind[]).map((k) => (
            <option key={k} value={k}>
              {BATTLE_POWER_KIND_LABEL[k]}
            </option>
          ))}
        </select>
      </div>
      {BATTLE_KINDS_WITH_AMOUNT.includes(row.kind) &&
        battleField(
          BATTLE_AMOUNT_LABEL[row.kind] ?? "Cantidad",
          <input
            type="number"
            value={row.amount}
            onChange={(e) => onChange({ ...row, amount: e.target.value })}
            className={battleInput}
          />
        )}
      {row.kind === "burn" &&
        battleField(
          "Daño/seg",
          <input
            type="number"
            value={row.dmgPerTick}
            onChange={(e) => onChange({ ...row, dmgPerTick: e.target.value })}
            className={battleInput}
          />
        )}
      {row.kind === "chain" &&
        battleField(
          "Saltos",
          <input
            type="number"
            value={row.hops}
            onChange={(e) => onChange({ ...row, hops: e.target.value })}
            className={battleInput}
          />
        )}
      {row.kind === "damageBoost" &&
        battleField(
          "Multiplicador",
          <input
            type="number"
            value={row.multiplier}
            onChange={(e) => onChange({ ...row, multiplier: e.target.value })}
            placeholder="x2, x3…"
            className={battleInput}
          />
        )}
      {BATTLE_KINDS_WITH_DURATION.includes(row.kind) &&
        battleField(
          "Duración (seg)",
          <input
            type="number"
            value={row.durationSec}
            onChange={(e) => onChange({ ...row, durationSec: e.target.value })}
            className={battleInput}
          />
        )}
      <button
        type="button"
        onClick={onRemove}
        aria-label="Quitar"
        className="flex h-9 w-9 shrink-0 items-center justify-center self-end rounded-lg text-st-subtle transition-colors hover:bg-st-muted hover:text-st-live-ink"
      >
        <X className="h-4 w-4" />
      </button>
    </>
  );

  const battlePanel = (
    <section className="w-full overflow-hidden rounded-xl border border-st-border bg-st-surface shadow-st-xs">
      {/* Encabezado estándar de juego */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-st-border-soft px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-st-primary text-st-on-primary">
            <Swords className="h-4 w-4" />
          </span>
          <div className="flex min-w-0 flex-col">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-st-ink">Batalla por equipos</h2>
              <StudioBadge tone={battleActive ? "live" : "neutral"} dot>
                {battleActive ? "Ronda en curso" : "Detenida"}
              </StudioBadge>
            </div>
            <span className="truncate text-xs text-st-subtle">
              Dinámica interactiva por equipos con comentarios y regalos de TikTok LIVE
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <StudioButton
            variant="secondary"
            size="md"
            onClick={saveBattleConfig}
            disabled={actionLoading === "battle-config"}
          >
            Guardar ajustes
          </StudioButton>
          <StudioButton
            variant={battleActive ? "danger" : "primary"}
            size="md"
            onClick={battleActive ? endBattle : startBattle}
            disabled={actionLoading === "battle-start" || actionLoading === "battle-end"}
          >
            {battleActive ? "Terminar ronda" : "Iniciar ronda"}
          </StudioButton>
        </div>
      </div>

      {/* Guía rápida paso a paso */}
      <div className="border-b border-st-border-soft bg-st-hover/80 px-4 py-2 text-xs text-st-subtle">
        <b className="font-medium text-st-text">Cómo funciona:</b> 1) Define los 2 equipos, sus palabras clave y los poderes por regalo · 2) Pulsa <b className="font-medium text-st-text">Iniciar ronda</b> (guarda tu configuración y arranca el combate) · 3) Los espectadores se unen escribiendo la palabra clave en el chat.
      </div>

      {/* Cuerpo a ancho completo en 2 columnas */}
      <div className="grid gap-4 p-4 lg:grid-cols-2">
        {/* Columna izquierda: marcador + prueba + equipos y reglas */}
        <div className="flex flex-col gap-4">
          {state.battle.roundStartedAt ? (
            <div className="rounded-xl border border-st-border bg-st-hover/70 p-3.5">
              <span className="mb-2 block text-xs font-semibold text-st-text">Marcador actual</span>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-0.5 rounded-lg border border-st-border bg-st-surface p-2.5 text-xs text-st-subtle">
                  <span className="text-sm font-semibold text-st-ink">{state.battle.teamAName}</span>
                  <span className="tabular-nums">❤️ {battleOutcome.teamAHp} HP</span>
                  <span className="tabular-nums">{battleOutcome.teamAAlive} vivos · {battleOutcome.teamAKills} kills</span>
                </div>
                <div className="flex flex-col gap-0.5 rounded-lg border border-st-border bg-st-surface p-2.5 text-xs text-st-subtle">
                  <span className="text-sm font-semibold text-st-ink">{state.battle.teamBName}</span>
                  <span className="tabular-nums">❤️ {battleOutcome.teamBHp} HP</span>
                  <span className="tabular-nums">{battleOutcome.teamBAlive} vivos · {battleOutcome.teamBKills} kills</span>
                </div>
              </div>
              {battleOutcome.ended ? (
                <p className="mt-2 text-xs font-semibold text-st-ok-ink">
                  {battleOutcome.winner
                    ? `Ganó ${battleOutcome.winner === "A" ? state.battle.teamAName : state.battle.teamBName}`
                    : "Empate"}
                </p>
              ) : null}
            </div>
          ) : null}

          {battleActive ? (
            <div className="flex flex-col gap-3 rounded-xl border border-dashed border-st-subtle/40 bg-st-hover/70 p-3.5">
              <div>
                <span className="text-xs font-semibold text-st-ink">Simulador en vivo</span>
                <p className="mt-0.5 text-[11px] leading-snug text-st-subtle">
                  Agrega bots a cada equipo y dispara cualquier poder con un clic para probar animaciones sin esperar regalos reales.
                </p>
              </div>
              <div className="flex gap-2">
                <input
                  value={testJoinName}
                  onChange={(e) => setTestJoinName(e.target.value)}
                  placeholder="Nombre o vacío = bot al azar"
                  className={`${battleInput} flex-1`}
                />
                <StudioButton
                  variant="secondary"
                  size="md"
                  onClick={() => joinTestFighter("A")}
                  disabled={actionLoading === "battle-test-join"}
                >
                  + {state.battle.teamAName}
                </StudioButton>
                <StudioButton
                  variant="secondary"
                  size="md"
                  onClick={() => joinTestFighter("B")}
                  disabled={actionLoading === "battle-test-join"}
                >
                  + {state.battle.teamBName}
                </StudioButton>
              </div>
              {rosterEntries.length > 0 ? (
                <>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-medium text-st-subtle">Actuar como</span>
                    <select
                      value={testActor}
                      onChange={(e) => setTestActor(e.target.value)}
                      className={battleInput}
                    >
                      {rosterEntries.map(([user, f]) => (
                        <option key={user} value={user}>
                          {f.team === "A" ? "[A]" : "[B]"} {f.displayName} · {f.hp}/{f.maxHp} HP
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(Object.keys(BATTLE_POWER_KIND_LABEL) as BattlePowerKind[]).map((kind) => (
                      <StudioButton
                        key={kind}
                        variant="secondary"
                        size="xs"
                        onClick={() => fireTestPower(kind)}
                        disabled={!testActor || actionLoading === "battle-test-power"}
                        className="h-8 justify-center text-[11px]"
                      >
                        {BATTLE_POWER_KIND_LABEL[kind]}
                      </StudioButton>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-xs text-st-subtle">
                  Agrega al menos un jugador a un equipo para probar los poderes.
                </p>
              )}
            </div>
          ) : null}

          {/* Equipos y reglas */}
          <div className="flex flex-col gap-3 rounded-xl border border-st-border/80 bg-st-hover/40 p-3.5">
            <span className="text-xs font-semibold text-st-text">Equipos y reglas</span>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-st-subtle">Equipo A</span>
                <input
                  value={battleForm.teamAName}
                  onChange={(e) => setBattleForm((f) => ({ ...f, teamAName: e.target.value }))}
                  placeholder="Nombre equipo A"
                  className={battleInput}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-st-subtle">Equipo B</span>
                <input
                  value={battleForm.teamBName}
                  onChange={(e) => setBattleForm((f) => ({ ...f, teamBName: e.target.value }))}
                  placeholder="Nombre equipo B"
                  className={battleInput}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-st-subtle">Palabra clave A</span>
                <input
                  value={battleForm.teamAKeyword}
                  onChange={(e) => setBattleForm((f) => ({ ...f, teamAKeyword: e.target.value }))}
                  placeholder="Ej. 1"
                  className={battleInput}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-st-subtle">Palabra clave B</span>
                <input
                  value={battleForm.teamBKeyword}
                  onChange={(e) => setBattleForm((f) => ({ ...f, teamBKeyword: e.target.value }))}
                  placeholder="Ej. 2"
                  className={battleInput}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-st-subtle">HP inicial</span>
                <input
                  type="number"
                  min={1}
                  value={battleForm.maxHp}
                  onChange={(e) => setBattleForm((f) => ({ ...f, maxHp: e.target.value }))}
                  className={battleInput}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-st-subtle">Modo de victoria</span>
                <select
                  value={battleForm.winMode}
                  onChange={(e) =>
                    setBattleForm((f) => ({
                      ...f,
                      winMode: e.target.value as typeof f.winMode,
                    }))
                  }
                  className={battleInput}
                >
                  <option value="timed">Por tiempo</option>
                  <option value="elimination">Eliminación</option>
                  <option value="firstToKills">Primero a N kills</option>
                  <option value="sandbox">Sandbox (manual)</option>
                </select>
              </label>
            </div>

            {battleForm.winMode === "timed" ? (
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-st-subtle">Duración (minutos)</span>
                <input
                  type="number"
                  min={1}
                  value={battleForm.durationMin}
                  onChange={(e) => setBattleForm((f) => ({ ...f, durationMin: e.target.value }))}
                  className={battleInput}
                />
              </label>
            ) : null}
            {battleForm.winMode === "firstToKills" ? (
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-st-subtle">Kills para ganar</span>
                <input
                  type="number"
                  min={1}
                  value={battleForm.killTarget}
                  onChange={(e) => setBattleForm((f) => ({ ...f, killTarget: e.target.value }))}
                  className={battleInput}
                />
              </label>
            ) : null}

            <div className="border-t border-st-border/80 pt-2.5">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-st-text">
                <input
                  type="checkbox"
                  checked={battleForm.autoFireEnabled}
                  onChange={(e) => setBattleForm((f) => ({ ...f, autoFireEnabled: e.target.checked }))}
                  className="h-4 w-4 accent-st-ink"
                />
                Auto-ataque continuo (evita que la arena quede congelada sin regalos)
              </label>
              {battleForm.autoFireEnabled ? (
                <div className="mt-1.5">
                  <button
                    type="button"
                    onClick={() => setShowAutoFireAdvanced((v) => !v)}
                    className="text-xs font-medium text-st-subtle hover:text-st-ink"
                  >
                    {showAutoFireAdvanced ? "▾" : "▸"} Ajustes avanzados (cooldown / daño)
                  </button>
                  {showAutoFireAdvanced ? (
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-st-subtle">Cooldown (ms)</span>
                        <input
                          type="number"
                          min={100}
                          step={50}
                          value={battleForm.autoFireCooldownMs}
                          onChange={(e) => setBattleForm((f) => ({ ...f, autoFireCooldownMs: e.target.value }))}
                          className={battleInput}
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-st-subtle">Daño por disparo</span>
                        <input
                          type="number"
                          min={1}
                          value={battleForm.autoFireAmount}
                          onChange={(e) => setBattleForm((f) => ({ ...f, autoFireAmount: e.target.value }))}
                          className={battleInput}
                        />
                      </label>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* Columna derecha: poderes por regalo + fondo */}
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 rounded-xl border border-st-border/80 bg-st-hover/40 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-st-text">Regalos → Poderes</span>
              <StudioButton
                variant="secondary"
                size="xs"
                onClick={() =>
                  setBattleForm((f) => ({
                    ...f,
                    giftPowerMap: [...f.giftPowerMap, { ...DEFAULT_BATTLE_POWER_ROW, giftName: "" }],
                  }))
                }
              >
                <Plus className="h-3.5 w-3.5" /> Agregar regalo
              </StudioButton>
            </div>
            {giftCatalog.length > 0 && (
              <datalist id="tiktok-gift-names">
                {giftCatalog.map((g) => (
                  <option key={g.id} value={g.name} />
                ))}
              </datalist>
            )}
            <div className="space-y-2.5">
              {battleForm.giftPowerMap.map((row, i) => {
                const typed = row.giftName.trim().toLowerCase();
                const matchedGift = typed
                  ? giftCatalog.find((g) => g.name.trim().toLowerCase() === typed)
                  : undefined;
                const catalogReady = giftCatalog.length > 0;
                const setGiftName = (value: string) =>
                  setBattleForm((f) => ({
                    ...f,
                    giftPowerMap: f.giftPowerMap.map((r, idx) =>
                      idx === i ? { ...r, giftName: value } : r
                    ),
                  }));
                return (
                  <div key={i} className="flex flex-col gap-2 rounded-lg border border-st-border bg-st-surface p-2.5">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      {catalogReady ? (
                        <select
                          value={row.giftName}
                          onChange={(e) => setGiftName(e.target.value)}
                          className={battleInput}
                        >
                          <option value="">— Elige un regalo —</option>
                          {giftCatalog.map((g) => (
                            <option key={g.id} value={g.name}>
                              {g.name} ({g.diamondCount}💎)
                            </option>
                          ))}
                          {row.giftName && !matchedGift && (
                            <option value={row.giftName}>{row.giftName} (guardado, fuera de catálogo)</option>
                          )}
                        </select>
                      ) : (
                        <>
                          <input
                            value={row.giftName}
                            onChange={(e) => setGiftName(e.target.value)}
                            list="tiktok-gift-names"
                            placeholder="Nombre exacto del regalo"
                            className={battleInput}
                          />
                          <span className="text-[11px] text-st-subtle">
                            Catálogo no disponible — escribe el nombre exacto del regalo
                          </span>
                        </>
                      )}
                    </div>
                    <div className="flex flex-wrap items-end gap-2">
                      {battlePowerRowFields(
                        row,
                        (next) =>
                          setBattleForm((f) => ({
                            ...f,
                            giftPowerMap: f.giftPowerMap.map((r, idx) => (idx === i ? { ...r, ...next } : r)),
                          })),
                        () =>
                          setBattleForm((f) => ({
                            ...f,
                            giftPowerMap: f.giftPowerMap.filter((_, idx) => idx !== i),
                          }))
                      )}
                    </div>
                  </div>
                );
              })}
              {battleForm.giftPowerMap.length === 0 ? (
                <p className="rounded-lg border border-dashed border-st-border bg-st-surface px-3 py-4 text-center text-xs text-st-subtle">
                  Sin regalos asignados todavía. Pulsa “Agregar regalo” para vincular un regalo a un poder.
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-2 rounded-xl border border-st-border/80 bg-st-hover/40 p-3.5">
            <span className="text-xs font-semibold text-st-text">Fondo dedicado</span>
            <span className="text-[11px] text-st-subtle">
              Solo aplica en la ruta dedicada <code className="rounded bg-st-muted px-1 py-0.5">/overlay/{overlayToken}/battle</code>
            </span>
            <div className="flex gap-2">
              <input
                value={battleForm.backgroundUrl}
                onChange={(e) => setBattleForm((f) => ({ ...f, backgroundUrl: e.target.value }))}
                placeholder="https://…"
                className={battleInput}
              />
              <label
                className={`inline-flex h-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-st-border bg-st-surface px-3 text-xs font-medium text-st-text transition-colors hover:bg-st-hover ${
                  battleBgUploading ? "pointer-events-none opacity-60" : ""
                }`}
              >
                {battleBgUploading ? "Subiendo…" : "Subir"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadBattleBackground(f);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            {battleBgError ? <p className="text-xs text-st-live-ink">{battleBgError}</p> : null}
          </div>
        </div>
      </div>
    </section>
  );

  const renderedResults =
    searchMode === "cards" ? results : productResults;
  const isResultsLoading = searchMode === "cards" ? cardsQuery.isFetching : productLoading;
  const visibleCount =
    searchMode === "cards" ? results.length : productResults.length;

  // v2.1: la carta ES la tarjeta (sin caja alrededor). Precio sobre la imagen; abajo nombre y «código · versión».
  const fmtPrice = (value: number, currency?: string | null) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: currency || "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  const resultsGrid = (
    <div
      className={`grid grid-cols-3 gap-x-3 gap-y-4 transition-opacity sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-[repeat(auto-fill,minmax(max(100px,15%),1fr))] ${
        searchMode === "cards" && cardsQuery.isPlaceholderData ? "opacity-50" : ""
      }`}
    >
      {renderedResults.map((item) => {
        const isLive = liveCardId === item.id;
        const busy =
          actionLoading === `show-${item.id}` ||
          actionLoading === `clear-${item.id}`;
        const version = item.alternateArt || item.setTitle;
        const shownPrice = withOverlayPrice(item, priceSource).price;
        return (
          <div key={`${item.baseId}-${item.id}`} className="group relative min-w-0">
            <button
              type="button"
              onClick={() => toggleCard(item)}
              aria-pressed={isLive}
              title={isLive ? "Quitar del stream" : "Mostrar en el stream"}
              className="flex w-full min-w-0 flex-col gap-1.5 rounded-st text-left focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-st-focus/35"
            >
              <div
                className={`relative aspect-[2.5/3.5] w-full overflow-hidden rounded-[10px] bg-st-muted transition ${
                  isLive
                    ? "ring-[3px] ring-st-live-dot ring-offset-2 ring-offset-st-canvas"
                    : "shadow-st-xs group-hover:-translate-y-0.5 group-hover:shadow-st-card"
                }`}
              >
                {item.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.imageUrl} alt={item.name} className="h-full w-full object-cover" loading="lazy" />
                ) : (
                  <div className="flex h-full items-center justify-center text-[10px] uppercase tracking-wide text-st-subtle">
                    Sin imagen
                  </div>
                )}
                {isLive ? (
                  <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-md bg-st-live-strong px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-st-on-strong">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-st-on-strong" />
                    En vivo
                  </span>
                ) : null}
                {shownPrice != null ? (
                  <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/75 px-1.5 py-0.5 font-st-mono text-[11px] font-medium tabular-nums text-white">
                    {fmtPrice(shownPrice, item.priceCurrency)}
                  </span>
                ) : null}
                {busy ? (
                  <div className="absolute inset-0 grid place-items-center bg-black/30">
                    <Loader2 className="h-5 w-5 animate-spin text-white" />
                  </div>
                ) : null}
              </div>
              <span className="flex min-w-0 flex-col px-0.5">
                <span className="truncate text-[12.5px] font-semibold text-st-ink">{item.name}</span>
                <span className="truncate text-[11.5px] text-st-subtle">
                  <span className="font-st-mono">{item.code}</span>
                  {version ? ` · ${version}` : ""}
                </span>
              </span>
            </button>
            {/* TCGplayer: abre en otra pestaña SIN mostrar la carta en el stream (hermano del botón, no hijo).
                Discreto: en escritorio aparece al pasar el mouse. */}
            {item.tcgUrl ? (
              <a
                href={item.tcgUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Abrir en TCGplayer"
                aria-label={`Abrir ${item.name} en TCGplayer`}
                className="absolute right-1.5 top-1.5 z-10 inline-flex h-7 items-center gap-1 rounded-md bg-white/95 px-1.5 shadow-sm transition hover:bg-white focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
              >
                <TcgplayerLogo className="h-3.5 w-auto" />
                <ExternalLink className="h-3 w-3 text-neutral-700" />
              </a>
            ) : null}
          </div>
        );
      })}
    </div>
  );

  const clearSearch = () => {
    setSearch("");
    onSearchInputChange("");
    setFSetCode("");
    setFColors([]);
    setFRarities([]);
    setFCategories([]);
    setFAltArts([]);
  };

  const searchInput = (
    <DropdownSearch
      look="studio"
      search={search}
      setSearch={setSearch}
      placeholder={
        searchMode === "cards"
          ? "Busca por nombre, código o set…"
          : "Busca productos por nombre…"
      }
      suggestionsEndpoint={searchMode === "cards" ? "/api/cards/search-suggestions" : undefined}
      onSuggestionSelect={onSuggestionSelect}
      onSearchInputChange={onSearchInputChange}
    />
  );

  const filterGroup = (
    title: string,
    options: { value: string; label: string }[],
    selected: string[],
    setSelected: (v: string[]) => void
  ) => (
    <div>
      <div className="mb-1.5 text-[11px] font-medium text-st-subtle">
        {title}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => {
          const on = selected.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              onClick={() =>
                setSelected(
                  on
                    ? selected.filter((v) => v !== o.value)
                    : [...selected, o.value]
                )
              }
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                on
                  ? "border-st-primary bg-st-primary text-st-on-primary"
                  : "border-st-border bg-st-surface text-st-subtle hover:border-st-subtle/40 hover:bg-st-hover"
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );

  const searchFilters = (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <StudioSegmented
          value={searchMode}
          onChange={setSearchMode}
          options={[
            { value: "cards", label: "Cartas" },
            { value: "products", label: "Productos" },
          ]}
        />
        <StudioButton
          variant={anyFilter ? "gold" : "secondary"}
          size="sm"
          onClick={() => setShowFilters((v) => !v)}
          disabled={searchMode !== "cards"}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Filtros
          {anyFilter ? (
            <span className="rounded bg-st-on-primary/20 px-1.5 text-[11px] font-semibold tabular-nums">
              {fColors.length + fRarities.length + fCategories.length + fAltArts.length}
            </span>
          ) : null}
        </StudioButton>
        {anyFilter || search ? (
          <StudioButton variant="ghost" size="sm" onClick={clearSearch}>
            <X className="h-3.5 w-3.5" /> Limpiar
          </StudioButton>
        ) : null}
      </div>
      {showFilters ? (
        <div className="mt-2.5 space-y-3 rounded-xl border border-st-border bg-st-surface p-3.5">
          {filterGroup("Color", colorOptions, fColors, setFColors)}
          {filterGroup("Rareza", rarityOptions, fRarities, setFRarities)}
          {filterGroup("Categoría", categoryOptions, fCategories, setFCategories)}
          {filterGroup(
            "Arte alterno",
            altArtOptions.slice(0, 12),
            fAltArts,
            setFAltArts
          )}
        </div>
      ) : null}
      {searchMode === "products" ? (
        <div className="mt-2.5 rounded-lg border border-st-border bg-st-surface px-3 py-2 text-xs text-st-subtle">
          Productos usa el mismo overlay que cartas. Puedes mostrar sellados y
          otros productos con imagen, set y market price.
        </div>
      ) : null}
    </div>
  );

  const resultsFooter =
    renderedResults.length > 0 ? (
      <div className="mt-3 flex items-center justify-center gap-3 pb-2">
        <span className="text-xs font-medium tabular-nums text-st-subtle">
          {visibleCount}{" "}
          {searchMode === "cards"
            ? `carta${visibleCount === 1 ? "" : "s"}`
            : `producto${visibleCount === 1 ? "" : "s"}`}
        </span>
        {searchMode === "cards" ? (
          cardsQuery.hasNextPage ? (
            <StudioButton
              variant="primary"
              size="sm"
              onClick={() => void cardsQuery.fetchNextPage()}
              disabled={cardsQuery.isFetching}
            >
              {cardsQuery.isFetching ? "Cargando…" : "Mostrar más"}
            </StudioButton>
          ) : null
        ) : productTotalCount != null && productResults.length < productTotalCount ? (
          <StudioButton
            variant="primary"
            size="sm"
            onClick={() => setProductPage((page) => page + 1)}
            disabled={productLoading}
          >
            {productLoading ? "Cargando…" : "Mostrar más"}
          </StudioButton>
        ) : null}
      </div>
    ) : null;

  const emptyOrLoading = isResultsLoading ? (
    <div className="flex items-center justify-center gap-2 py-12 text-xs text-st-subtle">
      <Loader2 className="h-4 w-4 animate-spin" /> Cargando cartas…
    </div>
  ) : (
    <div className="rounded-xl border border-dashed border-st-border bg-st-surface px-4 py-12 text-center text-sm text-st-subtle">
      {searchMode === "cards"
        ? cardsQuery.isError
          ? "No se pudieron cargar las cartas. Intenta de nuevo."
          : "No encontramos cartas con esos filtros."
        : "No encontramos productos con esos criterios."}
    </div>
  );

  // Bloque completo de búsqueda (filtros + resultados + mostrar más).
  const searchBody = (
    <>
      <div className="mb-3">{searchFilters}</div>
      {renderedResults.length > 0 ? (
        <>
          {resultsGrid}
          {resultsFooter}
        </>
      ) : (
        emptyOrLoading
      )}
    </>
  );

  const liveCard = state.currentCard;
  const activeDeskTab = DESK_TABS.find((tab) => tab.key === desktopTab) ?? DESK_TABS[0];

  const drawerHeader = (title: string) => (
    <div className="flex shrink-0 items-center justify-between gap-3">
      <span className="text-base font-bold text-st-ink">{title}</span>
      <button
        type="button"
        onClick={() => setTabletDrawer(null)}
        aria-label="Cerrar"
        className={`grid h-10 w-10 place-items-center rounded-xl border border-st-border bg-st-surface text-st-subtle transition hover:bg-st-muted ${FOCUS_RING}`}
      >
        <X className="h-5 w-5" />
      </button>
    </div>
  );

  // Carta/producto en vivo: solo aparece cuando SÍ hay algo en OBS (cero espacio muerto).
  const liveCardChip = liveCard ? (
    <div className="flex h-8 max-w-[260px] min-w-0 items-center gap-2 rounded-lg bg-st-primary pl-2.5 pr-1 text-st-on-primary">
      <span className="relative flex h-2 w-2 shrink-0">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-st-live-dot opacity-60" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-st-live-dot" />
      </span>
      <span className="min-w-0 truncate text-xs font-medium">
        <span className="font-semibold tabular-nums">{liveCard.code}</span>
        <span className="text-st-on-primary/40"> · </span>
        {liveCard.name}
      </span>
      <button
        type="button"
        onClick={() => runAction({ action: "clear_card" }, "clear")}
        aria-label="Quitar carta del overlay"
        className={`ml-auto inline-flex h-6 shrink-0 items-center gap-1 rounded-md bg-st-on-primary/10 px-1.5 text-[11px] font-medium transition-colors hover:bg-st-live-strong hover:text-st-on-strong ${FOCUS_RING}`}
      >
        <X className="h-3 w-3" />
        <span className="hidden 2xl:inline">Quitar</span>
      </button>
    </div>
  ) : null;

  const chatOnScreen = state.scenes.some((s) => s.id === "chat" && s.type === "chat" && s.visible);
  const chestsScene = state.scenes.find((s) => s.id === CHESTS_SCENE_ID);
  const chestsOnAir = readOnAir(chestsScene?.props);
  const gameNotice = state.scenes.some((s) => s.id === GAME_NOTICE_SCENE_ID && s.visible);
  const gameRoom = readSalaOnAir(state.scenes.find((s) => s.id === SALA_SCENE_ID)?.props).pinned;
  const gameBracket = state.scenes.some((s) => s.id === BRACKET_SCENE_ID && s.visible);
  const gameResults = state.scenes.some((s) => s.id === RESULTS_SCENE_ID && s.visible);
  const chestsOn = Boolean(chestsScene?.visible) && !chestsOnAir.hold;
  const obsLayersControl = (
    <ObsLayersPopover
      liveCard={liveCard}
      onClearCard={() => void runAction({ action: "clear_card" }, "clear")}
      priceSource={priceSource}
      onPriceSource={choosePriceSource}
      countersEnabled={state.countersEnabled}
      countersCount={state.counters.length}
      onToggleCounters={() =>
        void runAction({ action: "set_counters_enabled", enabled: !state.countersEnabled }, "counters-enabled")
      }
      duelActive={Boolean(state.duel?.active)}
      onToggleDuel={() =>
        void runAction({ action: "duel_active", active: !state.duel?.active }, "duel-active")
      }
      colorBreakActive={Boolean(state.colorBreak?.active)}
      onToggleColorBreak={() =>
        void runAction({ action: "color_break_active", active: !state.colorBreak?.active }, "cb-active")
      }
      wordGameActive={Boolean(state.wordGame?.active)}
      onToggleWordGame={() => void runAction({ action: "word_active", active: !state.wordGame?.active }, "word-active")}
      chatOnScreen={chatOnScreen}
      onToggleChat={() => void runAction({ action: "chat_visible", visible: !chatOnScreen }, "chat-visible")}
      onChatSettings={openChatPanel}
      chests={{ follow: chestsOnAir.follow, on: chestsOn }}
      onToggleChests={() => void runAction({ action: "chests_auto", auto: !(chestsOnAir.follow || chestsOn) }, "chests-auto")}
      gameNotice={gameNotice}
      onToggleGameNotice={() => void runAction({ action: "game_notice", show: !gameNotice }, "game-notice")}
      gameRoom={gameRoom}
      onToggleGameRoom={() => void runAction({ action: "game_room", show: !gameRoom }, "game-room")}
      gameResults={gameResults}
      onToggleGameResults={() => void runAction({ action: "game_results", show: !gameResults }, "game-results")}
      gameBracket={gameBracket}
      onToggleGameBracket={() => void runAction({ action: "game_bracket", show: !gameBracket }, "game-bracket")}
      giveaway={state.giveaway?.status === "ACTIVE" ? state.giveaway : null}
      onToggleGiveaway={() => void runAction({ action: "giveaway_show", show: !state.giveaway?.shown }, "giveaway")}
      queue={streamQueue}
      streamAct={streamAct}
      streamBusy={streamBusy}
      focusPoll={focusPoll}
      overlayUrl={overlayUrl}
      actionLoading={actionLoading}
    />
  );

  return (
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden bg-st-hover text-st-ink">
      {/* Header móvil/tablet (o standalone): en desktop embedded se fusiona con la barra de pestañas */}
      <header className={`z-30 shrink-0 border-b border-st-border bg-st-surface ${embedded ? "xl:hidden" : ""}`}>
        <div className="flex h-11 items-center gap-2 px-3 sm:px-4">
          {liveCardChip ? <div className="min-w-0 flex-1">{liveCardChip}</div> : <div className="flex-1" />}
          <div className="flex shrink-0 items-center gap-1.5">
            {obsLayersControl}
            {overlayUrl ? (
              <a
                href={overlayUrl}
                target="_blank"
                rel="noreferrer"
                title="Abrir vista previa del overlay"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-st-border bg-st-surface px-2.5 text-xs font-medium text-st-text transition-colors hover:bg-st-hover hover:text-st-ink"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Ver overlay</span>
              </a>
            ) : null}
          </div>
        </div>
      </header>

      {!overlayToken ? (
        <div className="shrink-0 border-b border-st-live-line bg-st-live-soft px-4 py-2 text-xs text-st-live-ink">
          Falta configurar <code className="font-semibold">{tokenEnvKey}</code> para habilitar el overlay.
        </div>
      ) : null}

      {/* ===================== DESKTOP (≥ xl) — barra única 44px + contenido ======== */}
      <div className="hidden min-h-0 flex-1 flex-col xl:flex">
        <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-st-border bg-st-surface px-4">
          <nav role="tablist" aria-label="Secciones del overlay" className="flex h-full min-w-0 flex-1 items-center gap-0.5 overflow-x-auto [container-type:inline-size]">
            {deskTabs.map((tab) => {
              const Icon = tab.icon;
              const active = desktopTab === tab.key;
              const anyGameLive =
                Boolean(state.duel?.active) ||
                Boolean(state.colorBreak?.active) ||
                Boolean(state.wordGame?.active);
              const countersLive = state.countersEnabled && state.counters.length > 0;
              const showPollLive = tab.key === "polls" && activePollVotes !== null;
              const showGameLive = tab.key === "games" && anyGameLive;
              const showCountersLive = tab.key === "counters" && countersLive;
              const showChatLive = tab.key === "chat" && chatOnScreen;

              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={tab.label}
                  title={tab.label}
                  onClick={() => setDesktopTab(tab.key)}
                  className={`relative inline-flex h-full shrink-0 items-center gap-1 px-1.5 text-[13px] font-medium transition-colors [@container(min-width:260px)]:gap-1.5 [@container(min-width:260px)]:px-2 [@container(min-width:480px)]:px-2.5 ${FOCUS_RING} ${
                    active ? "font-semibold text-st-ink" : "text-st-subtle hover:text-st-ink"
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 [@container(min-width:480px)]:h-3.5 [@container(min-width:480px)]:w-3.5 ${active ? "text-st-ink" : "text-st-subtle"}`} />
                  {/* Con la barra angosta (Despacho y Sala abiertas) solo la elegida lleva su nombre: así caben todas. */}
                  <span className={active ? undefined : "hidden [@container(min-width:480px)]:inline"}>{tab.label}</span>
                  {showPollLive ? (
                    <span className="inline-flex items-center gap-1 rounded bg-st-info-soft px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-st-info-ink">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-st-info-dot" />
                      {activePollVotes}
                    </span>
                  ) : null}
                  {showGameLive ? (
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-st-ok-dot" title="Juego activo en OBS" />
                  ) : null}
                  {showCountersLive ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-st-ok-dot" title="Contadores visibles en OBS" />
                  ) : null}
                  {showChatLive ? <span className="h-1.5 w-1.5 rounded-full bg-st-ok-dot" title="Chat visible en OBS" /> : null}
                  <span
                    className={`absolute inset-x-2 bottom-0 h-0.5 rounded-full transition-colors ${
                      active ? "bg-st-primary" : "bg-transparent"
                    }`}
                  />
                </button>
              );
            })}
          </nav>

          {/* Barra limpia: carta activa (solo si hay) + En OBS + Ver overlay + Fila */}
          <div className="flex min-w-0 shrink-0 items-center gap-1.5">
            {liveCardChip}
            {obsLayersControl}
            {overlayUrl ? (
              <a
                href={overlayUrl}
                target="_blank"
                rel="noreferrer"
                title="Abrir vista previa del overlay en otra pestaña"
                className="hidden h-8 min-[1400px]:inline-flex items-center gap-1.5 rounded-lg border border-st-border bg-st-surface px-2.5 text-xs font-medium text-st-text transition-colors hover:bg-st-hover hover:text-st-ink"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span className="hidden 2xl:inline">Ver overlay</span>
              </a>
            ) : null}
            {headerExtra}
          </div>
        </div>

        {/* Solo esta zona hace scroll — ancho completo y padding uniforme */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]">
          <div className="w-full px-4 py-4 sm:px-5">
            {desktopTab === "cards" ? (
              <>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <div className="min-w-[200px] flex-1">{searchInput}</div>
                  {searchMode === "cards" ? (
                    <StudioSelect
                      aria-label="Filtrar por set"
                      value={fSetCode}
                      onChange={(e) => setFSetCode(e.target.value)}
                      className="w-auto max-w-[200px] text-xs"
                    >
                      <option value="">Todos los sets</option>
                      {setChoices.map((set) => (
                        <option key={set.value} value={set.value}>
                          {set.label}
                        </option>
                      ))}
                    </StudioSelect>
                  ) : null}
                  <StudioSegmented
                    value={searchMode}
                    onChange={setSearchMode}
                    options={[
                      { value: "cards", label: "Cartas" },
                      { value: "products", label: "Productos" },
                    ]}
                  />
                  <StudioButton
                    variant={fColors.length + fRarities.length + fCategories.length + fAltArts.length > 0 ? "gold" : "secondary"}
                    size="md"
                    onClick={() => setShowFilters((v) => !v)}
                    disabled={searchMode !== "cards"}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Filtros
                    {fColors.length + fRarities.length + fCategories.length + fAltArts.length > 0 ? (
                      <span className="rounded bg-st-on-primary/20 px-1.5 text-[11px] font-semibold tabular-nums">
                        {fColors.length + fRarities.length + fCategories.length + fAltArts.length}
                      </span>
                    ) : null}
                  </StudioButton>
                  {anyFilter || search ? (
                    <StudioButton variant="ghost" size="md" onClick={clearSearch}>
                      <X className="h-3.5 w-3.5" /> Limpiar
                    </StudioButton>
                  ) : null}
                </div>
                {showFilters ? (
                  <div className="mb-3 space-y-3 rounded-xl border border-st-border bg-st-surface p-3.5">
                    {filterGroup("Color", colorOptions, fColors, setFColors)}
                    {filterGroup("Rareza", rarityOptions, fRarities, setFRarities)}
                    {filterGroup("Categoría", categoryOptions, fCategories, setFCategories)}
                    {filterGroup("Arte alterno", altArtOptions.slice(0, 12), fAltArts, setFAltArts)}
                  </div>
                ) : null}
                {searchMode === "products" ? (
                  <div className="mb-3 rounded-lg border border-st-border bg-st-surface px-3 py-2 text-xs text-st-subtle">
                    Productos usa el mismo overlay que cartas. Puedes mostrar sellados y otros productos con imagen, set y market price.
                  </div>
                ) : null}
                {renderedResults.length > 0 ? (
                  <>
                    {resultsGrid}
                    {resultsFooter}
                  </>
                ) : (
                  emptyOrLoading
                )}
              </>
            ) : desktopTab === "polls" ? (
              <div className="w-full">{pollsPanel}</div>
            ) : desktopTab === "counters" ? (
              <LiveCountersManager
                variant="desktop"
                counters={state.counters}
                enabled={state.countersEnabled}
                runAction={runAction}
                actionLoading={actionLoading}
              />
            ) : desktopTab === "games" ? (
              <div className="flex w-full flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StudioSegmented
                    className="flex-wrap"
                    value={gameTab}
                    onChange={setGameTab}
                    options={[
                      {
                        value: "duel",
                        label: "Duelo 1vs1",
                        dot: state.duel?.active ? "bg-st-ok-dot animate-pulse" : undefined,
                      },
                      {
                        value: "color_break",
                        label: "Break de colores",
                        dot: state.colorBreak?.active ? "bg-st-ok-dot animate-pulse" : undefined,
                      },
                      {
                        value: "word",
                        label: "Adivina la palabra",
                        dot: state.wordGame?.active ? "bg-st-ok-dot animate-pulse" : undefined,
                      },
                      {
                        value: "roulette",
                        label: "Ruleta",
                        dot: rouletteOn ? "bg-st-ok-dot animate-pulse" : undefined,
                      },
                    ]}
                  />
                  <span className="text-xs text-st-subtle">
                    Controla visibilidad desde «En OBS» o con el interruptor de cada juego
                  </span>
                </div>

                {gameTab === "duel" ? (
                  <div className="flex w-full flex-col gap-4">
                    {sandbox ? <SandboxPanel overlayToken={overlayToken} onChanged={() => loadState().catch(() => {})} /> : null}
                    <DuelPanel
                      variant="desktop"
                      duel={state.duel}
                      queue={state.orderQueue}
                      runAction={runAction}
                      actionLoading={actionLoading}
                    />
                  </div>
                ) : gameTab === "roulette" ? (
                  <RoulettePanel variant="desktop" scenes={state.scenes} runAction={runAction} actionLoading={actionLoading} />
                ) : gameTab === "word" ? (
                  <WordGamePanel
                    variant="desktop"
                    overlayToken={overlayToken}
                    live={state.wordGame}
                    runAction={runAction}
                    actionLoading={actionLoading}
                  />
                ) : (
                  <ColorBreakPanel
                    variant="desktop"
                    colorBreak={state.colorBreak}
                    runAction={runAction}
                    actionLoading={actionLoading}
                  />
                )}
              </div>
            ) : desktopTab === "scenes" ? (
              scenesPanel
            ) : desktopTab === "chat" ? (
              chatPanel
            ) : (
              <div className="flex flex-col gap-4">
                {sandbox ? <SandboxPanel overlayToken={overlayToken} onChanged={() => loadState().catch(() => {})} /> : null}
                <LiveOrdersPanel />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ===================== TABLET / iPad (md → xl) — Stream Deck ========= */}
      {/* La carta en vivo va en el header. Contadores arriba, deck de botones abajo. */}
      <div className="relative hidden min-h-0 flex-1 flex-col overflow-hidden md:flex xl:hidden">
        <div className="flex min-h-0 flex-1 flex-col gap-4 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] lg:gap-5 lg:p-5">
          {/* Contadores: steppers grandes (scroll si hay más de 3). */}
          {/* Vertical (iPad parado): rejilla de 3. Horizontal (lg): una fila con
              scroll lateral y snap, para que ningún contador quede cortado. */}
          <div className="grid min-h-0 flex-[0.42] auto-rows-[minmax(10rem,1fr)] grid-cols-3 gap-4 overflow-y-auto overscroll-contain lg:auto-cols-[minmax(13rem,1fr)] lg:grid-flow-col lg:grid-cols-none lg:grid-rows-1 lg:overflow-x-auto lg:overflow-y-hidden lg:snap-x lg:snap-mandatory">
            {state.counters.length === 0 ? (
              <div className="col-span-full grid place-items-center rounded-st-lg border border-dashed border-st-subtle/40 bg-st-surface/60 text-sm text-st-subtle">
                Sin contadores — créalos en la pestaña Contadores (desktop o móvil)
              </div>
            ) : null}
            {state.counters.map((counter) => {
              const name = counterDisplayName(counter);
              return (
                <div
                  key={counter.id}
                  className="flex min-h-0 snap-start flex-col overflow-hidden rounded-st-lg border border-st-border bg-st-surface shadow-sm"
                >
                  <div className="flex flex-1 flex-col items-center justify-center px-2">
                    <span className="max-w-full truncate text-base font-black uppercase tracking-wide text-st-subtle lg:text-lg">
                      {name}
                    </span>
                    <EditableCount
                      value={counter.value}
                      ariaLabel={`Valor de ${name}`}
                      onCommit={(value) =>
                        runAction(
                          { action: "set_counter", counterId: counter.id, value },
                          `tset-${counter.id}`
                        )
                      }
                      className="text-6xl font-black leading-none tabular-nums text-st-ink lg:text-7xl"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-px bg-st-border">
                    <button
                      type="button"
                      aria-label={`Restar ${name}`}
                      disabled={counter.value <= 0}
                      onClick={() =>
                        runAction(
                          { action: "decrement_counter", counterId: counter.id, amount: 1 },
                          `tminus-${counter.id}`
                        )
                      }
                      className="flex h-16 items-center justify-center bg-st-surface text-st-text active:bg-st-muted disabled:opacity-25"
                    >
                      <Minus className="h-7 w-7" strokeWidth={2.5} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Sumar ${name}`}
                      onClick={() =>
                        runAction(
                          { action: "increment_counter", counterId: counter.id, amount: 1 },
                          `tplus-${counter.id}`
                        )
                      }
                      className="flex h-16 items-center justify-center bg-st-warn-dot text-st-ink active:bg-st-warn-line"
                    >
                      <Plus className="h-8 w-8" strokeWidth={2.5} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Deck de acciones: rejilla de botones grandes (Stream Deck) */}
          <div className="grid min-h-0 flex-[0.58] auto-rows-fr grid-cols-3 gap-4 lg:grid-cols-4">
            {[
              {
                key: "sold",
                emoji: "💰",
                label: "Vendido",
                onClick: () => triggerCombo("sold"),
                disabled: actionLoading === "combo-sold",
                tone: "fuchsia" as const,
              },
              {
                key: "confetti",
                emoji: "🎊",
                label: "Confeti",
                onClick: triggerConfetti,
                disabled: actionLoading === "confetti",
                tone: "fuchsia" as const,
              },
              {
                key: "scenes",
                emoji: "🎬",
                label: "Escenas",
                onClick: () => setTabletDrawer("scenes"),
                disabled: false,
                tone: "slate" as const,
              },
              {
                key: "chat",
                emoji: "💬",
                label: "Chat en pantalla",
                onClick: () => setTabletDrawer("chat"),
                disabled: false,
                tone: "slate" as const,
              },
              {
                key: "bracket",
                emoji: "🏆",
                label: "Torneo",
                onClick: () => setTabletDrawer("bracket"),
                disabled: false,
                tone: "slate" as const,
              },
              {
                key: "battle",
                emoji: "🎮",
                label: "Batalla",
                onClick: () => setTabletDrawer("battle"),
                disabled: false,
                tone: "slate" as const,
              },
              {
                key: "orders",
                emoji: "📦",
                label: "Órdenes",
                onClick: () => setTabletDrawer("orders"),
                disabled: false,
                tone: "slate" as const,
              },
              {
                key: "card",
                emoji: "🃏",
                label: "Buscar carta",
                onClick: () => setTabletDrawer("search"),
                disabled: false,
                tone: "slate" as const,
              },
              {
                key: "clearcard",
                emoji: "❌",
                label: "Quitar carta",
                onClick: () => runAction({ action: "clear_card" }, "clear"),
                disabled: !liveCard,
                tone: "slate" as const,
              },
              {
                key: "clearscenes",
                emoji: "🧹",
                label: "Limpiar escenas",
                onClick: () =>
                  runAction({ action: "clear_scenes" }, "clear-scenes"),
                disabled: state.scenes.length === 0,
                tone: "slate" as const,
              },
              {
                key: "counters-toggle",
                emoji: state.countersEnabled ? "🙈" : "👁️",
                label: state.countersEnabled ? "Ocultar contadores" : "Mostrar contadores",
                onClick: () =>
                  runAction(
                    { action: "set_counters_enabled", enabled: !state.countersEnabled },
                    "counters-enabled"
                  ),
                disabled: actionLoading === "counters-enabled",
                tone: "slate" as const,
              },
              {
                key: "reset",
                emoji: "🔄",
                label: "Reset contadores",
                onClick: () =>
                  runAction({ action: "reset_counters" }, "reset-all"),
                disabled: false,
                tone: "slate" as const,
              },
            ].map((a) => (
              <button
                key={a.key}
                type="button"
                onClick={a.onClick}
                disabled={a.disabled}
                className={`flex min-h-0 flex-col items-center justify-center gap-2 rounded-st-lg border px-2 text-center shadow-st-xs transition active:scale-[0.98] disabled:opacity-40 ${FOCUS_RING} ${
                  a.tone === "fuchsia"
                    ? "border-transparent bg-st-gold text-st-on-gold"
                    : "border-st-border bg-st-surface text-st-text hover:bg-st-hover"
                }`}
              >
                <span className="text-4xl leading-none lg:text-5xl">{a.emoji}</span>
                <span className="text-sm font-bold leading-tight lg:text-base">{a.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Drawer inferior: buscar carta o editar banner */}
        {tabletDrawer ? (
          <div
            className="absolute inset-0 z-30 flex flex-col justify-end bg-black/40 backdrop-blur-[2px]"
            onClick={() => setTabletDrawer(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              className="flex max-h-[90%] min-h-0 flex-col rounded-t-3xl bg-st-hover p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto mb-3 h-1.5 w-12 shrink-0 rounded-full bg-st-faint/50" />
              {tabletDrawer === "search" ? (
                <div className="flex min-h-0 flex-1 flex-col gap-3">
                  <div className="flex items-center gap-2">
                    <div className="flex-1">{searchInput}</div>
                    <button
                      type="button"
                      onClick={() => setTabletDrawer(null)}
                      aria-label="Cerrar"
                      className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-st-border bg-st-surface text-st-subtle ${FOCUS_RING}`}
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                    {searchBody}
                  </div>
                </div>
              ) : tabletDrawer === "scenes" ? (
                <div className="flex min-h-0 flex-1 flex-col gap-3">
                  {drawerHeader("Escenas y efectos")}
                  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                    {scenesPanel}
                  </div>
                </div>
              ) : tabletDrawer === "chat" ? (
                <div className="flex min-h-0 flex-1 flex-col gap-3">
                  {drawerHeader("Chat en pantalla")}
                  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{chatPanel}</div>
                </div>
              ) : tabletDrawer === "bracket" ? (
                <div className="flex min-h-0 flex-1 flex-col gap-3">
                  {drawerHeader("Torneo (bracket)")}
                  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                    {bracketPanel}
                  </div>
                </div>
              ) : tabletDrawer === "orders" ? (
                <div className="flex min-h-0 flex-1 flex-col gap-3">
                  {drawerHeader("Órdenes y fila")}
                  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                    <LiveOrdersPanel />
                  </div>
                </div>
              ) : tabletDrawer === "battle" ? (
                <div className="flex min-h-0 flex-1 flex-col gap-3">
                  {drawerHeader("Batalla por equipos")}
                  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                    {battlePanel}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {drawerHeader("Banner")}
                  <input
                    value={bannerText}
                    onChange={(e) => setBannerText(e.target.value)}
                    placeholder="Texto principal…"
                    className="h-12 w-full rounded-2xl border border-st-border bg-st-surface px-4 text-base outline-none focus:border-st-warn-dot focus:ring-2 focus:ring-st-warn-line"
                  />
                  <input
                    value={bannerSubtitle}
                    onChange={(e) => setBannerSubtitle(e.target.value)}
                    placeholder="Subtítulo (opcional)"
                    className="h-11 w-full rounded-2xl border border-st-border bg-st-surface px-4 text-base outline-none focus:border-st-warn-dot focus:ring-2 focus:ring-st-warn-line"
                  />
                  <button
                    type="button"
                    disabled={!bannerText.trim() || actionLoading === "banner"}
                    onClick={() => {
                      showBanner();
                      setTabletDrawer(null);
                    }}
                    className="h-12 rounded-2xl bg-st-primary text-base font-bold text-st-on-primary active:bg-st-primary-hover disabled:opacity-40"
                  >
                    Mostrar banner
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>

      {/* ===================== MOBILE (< md, teléfono) ===================== */}
      {/* Llena el espacio bajo el header; cada sección hace su propio scroll y
          las pestañas van abajo (al alcance del pulgar, con safe-area). */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:hidden">
        {liveCard ? (
          <div className="shrink-0 border-b border-st-border bg-st-surface px-3 py-2">{liveCardChip}</div>
        ) : null}

        {mobileTab === "counters" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-2.5 p-3">
            {/* Interruptor general: prende/apaga todos en el overlay. */}
            <div className="shrink-0">
              <CountersMasterToggle
                enabled={state.countersEnabled}
                runAction={runAction}
                actionLoading={actionLoading}
              />
            </div>
            {/* Jugar (steppers) ↔ Gestionar (crear/editar/borrar). */}
            <div className="grid shrink-0 grid-cols-4 gap-1 rounded-2xl bg-st-muted p-1">
              {(
                [
                  ["play", "Contar"],
                  ["manage", "Gestionar"],
                  ["duel", "⚔️ Duelo"],
                  ["break", "🎨 Break"],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setMobileCountersMode(mode)}
                  className={`h-9 rounded-xl text-sm font-bold transition ${
                    mobileCountersMode === mode
                      ? "bg-st-surface text-st-ink shadow-sm"
                      : "text-st-subtle"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {mobileCountersMode === "duel" ? (
              <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
                {sandbox ? <SandboxPanel overlayToken={overlayToken} onChanged={() => loadState().catch(() => {})} /> : null}
                <DuelPanel
                  variant="mobile"
                  duel={state.duel}
                  queue={state.orderQueue}
                  runAction={runAction}
                  actionLoading={actionLoading}
                />
              </div>
            ) : mobileCountersMode === "break" ? (
              <div className="min-h-0 flex-1 overflow-y-auto">
                <ColorBreakPanel
                  variant="mobile"
                  colorBreak={state.colorBreak}
                  runAction={runAction}
                  actionLoading={actionLoading}
                />
              </div>
            ) : mobileCountersMode === "manage" ? (
              <div className="min-h-0 flex-1 overflow-y-auto">
                <LiveCountersManager
                  variant="mobile"
                  hideMasterToggle
                  counters={state.counters}
                  enabled={state.countersEnabled}
                  runAction={runAction}
                  actionLoading={actionLoading}
                />
              </div>
            ) : (
              <>
                {/* Mando: steppers horizontales grandes (pulgar-friendly),
                    repartidos parejo; con muchos contadores, hace scroll.
                    − restar · número · + sumar (acción primaria). */}
                <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto">
                  {state.counters.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => setMobileCountersMode("manage")}
                      className="flex flex-1 items-center justify-center rounded-st-lg border border-dashed border-st-subtle/40 text-sm font-semibold text-st-subtle"
                    >
                      Sin contadores — toca para crear uno
                    </button>
                  ) : null}
                  {state.counters.map((counter) => {
                    const name = counterDisplayName(counter);
                    const busy =
                      actionLoading === `mplus-${counter.id}` ||
                      actionLoading === `mminus-${counter.id}`;
                    return (
                      <div
                        key={counter.id}
                        className="flex min-h-[96px] flex-1 items-center gap-3 rounded-st-lg border border-st-border bg-st-surface px-3 shadow-sm"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              { action: "decrement_counter", counterId: counter.id, amount: 1 },
                              `mminus-${counter.id}`
                            )
                          }
                          disabled={counter.value <= 0 || busy}
                          aria-label={`Restar ${name}`}
                          className="grid h-[68px] w-[68px] shrink-0 place-items-center rounded-2xl bg-st-muted text-st-text transition active:scale-95 active:bg-st-border disabled:opacity-25"
                        >
                          <Minus className="h-8 w-8" strokeWidth={2.5} />
                        </button>

                        <div className="flex min-w-0 flex-1 flex-col items-center justify-center">
                          <span className="max-w-full truncate text-lg font-black uppercase leading-none tracking-wide text-st-subtle">
                            {name}
                          </span>
                          <EditableCount
                            value={counter.value}
                            ariaLabel={`Valor de ${name}`}
                            onCommit={(value) =>
                              runAction(
                                { action: "set_counter", counterId: counter.id, value },
                                `mset-${counter.id}`
                              )
                            }
                            className="mt-1 text-6xl font-black leading-none tabular-nums text-st-ink"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              { action: "increment_counter", counterId: counter.id, amount: 1 },
                              `mplus-${counter.id}`
                            )
                          }
                          disabled={busy}
                          aria-label={`Sumar ${name}`}
                          className="grid h-[76px] w-[88px] shrink-0 place-items-center rounded-2xl bg-st-warn-dot text-st-ink shadow-sm transition active:scale-95 active:bg-st-warn-line disabled:opacity-50"
                        >
                          <Plus className="h-10 w-10" strokeWidth={2.5} />
                        </button>
                      </div>
                    );
                  })}
                </div>
                {state.counters.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => runAction({ action: "reset_counters" }, "reset-all")}
                    className="h-12 shrink-0 rounded-2xl border border-st-border bg-st-surface text-sm font-bold text-st-subtle active:bg-st-hover"
                  >
                    Reiniciar contadores
                  </button>
                ) : null}
              </>
            )}
          </div>
        ) : mobileTab === "polls" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3">
            {pollsPanel}
          </div>
        ) : mobileTab === "games" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3">
            <StudioSegmented
              fullWidth
              value={gameTab}
              onChange={setGameTab}
              options={[
                { value: "duel", label: "Duelo 1vs1", dot: state.duel?.active ? "bg-st-ok-dot" : undefined },
                { value: "color_break", label: "Break", dot: state.colorBreak?.active ? "bg-st-ok-dot" : undefined },
                { value: "word", label: "Adivina", dot: state.wordGame?.active ? "bg-st-ok-dot" : undefined },
                { value: "roulette", label: "Ruleta", dot: rouletteOn ? "bg-st-ok-dot" : undefined },
              ]}
            />
            {gameTab === "duel" ? (
              <DuelPanel
                variant="mobile"
                duel={state.duel}
                queue={state.orderQueue}
                runAction={runAction}
                actionLoading={actionLoading}
              />
            ) : gameTab === "roulette" ? (
              <RoulettePanel variant="mobile" scenes={state.scenes} runAction={runAction} actionLoading={actionLoading} />
            ) : gameTab === "word" ? (
              <WordGamePanel
                variant="mobile"
                overlayToken={overlayToken}
                live={state.wordGame}
                runAction={runAction}
                actionLoading={actionLoading}
              />
            ) : (
              <ColorBreakPanel
                variant="mobile"
                colorBreak={state.colorBreak}
                runAction={runAction}
                actionLoading={actionLoading}
              />
            )}
          </div>
        ) : mobileTab === "scenes" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3">
            {scenesPanel}
            {state.scenes.length > 0 ? (
              <StudioButton
                variant="secondary"
                size="md"
                onClick={() => runAction({ action: "clear_scenes" }, "clear-scenes")}
                className="w-full"
              >
                Limpiar escenas
              </StudioButton>
            ) : null}
          </div>
        ) : mobileTab === "chat" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3">{chatPanel}</div>
        ) : mobileTab === "orders" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3">
            <LiveOrdersPanel />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3">
            <div className="sticky top-0 z-10 -mx-3 -mt-3 bg-st-hover px-3 pb-2 pt-3">
              {searchInput}
            </div>
            {searchBody}
          </div>
        )}

        {/* Pestañas (abajo) */}
        <nav
          role="tablist"
          aria-label="Secciones del Live Desk"
          className="grid shrink-0 border-t border-st-border bg-st-surface px-1 pb-[env(safe-area-inset-bottom)]"
          style={{ gridTemplateColumns: `repeat(${mobileTabs.length}, minmax(0, 1fr))` }}
        >
          {mobileTabs.map(({ key, tab }) => {
            const Icon = tab.icon;
            const active = mobileTab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMobileTab(key)}
                className={`flex h-14 min-w-0 flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors ${FOCUS_RING} ${
                  active ? "font-semibold text-st-ink" : "text-st-subtle active:text-st-subtle"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="max-w-full truncate px-0.5">{tab.short}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
