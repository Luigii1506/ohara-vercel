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
import LiveOrdersPanel from "@/components/live-stream/OrdersPanel";
import ColorBreakPanel from "@/components/live-overlay/ColorBreakPanel";
import DuelPanel from "@/components/live-overlay/DuelPanel";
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
  Hash,
  Crosshair,
  Layers,
  Loader2,
  Minus,
  Package,
  Plus,
  Radio,
  Search,
  SlidersHorizontal,
  Swords,
  Trash2,
  Trophy,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  colorOptions,
  rarityOptions,
  categoryOptions,
  altArtOptions,
} from "@/helpers/constants";
import { sortCards } from "@/lib/cards/sort";
import TcgplayerLogo from "@/components/Icons/TcgplayerLogo";

type LiveDeskClientProps = {
  overlayToken: string | null;
  tokenEnvKey: string;
  /** Sandbox local (LIVE_SANDBOX=1): muestra la fila de prueba. */
  sandbox?: boolean;
  /** Dentro de Ohara Studio → En vivo: la fila de compras va al lado, sin pestaña «Órdenes». */
  embedded?: boolean;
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
  mystery: null,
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
  // El overlay muestra el Listed Median (mid price), no el market.
  price: normalizePrice((card as any).midPrice ?? card.marketPrice),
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

type DeskTab = "cards" | "counters" | "duel" | "scenes" | "orders" | "bracket" | "battle";

const DESK_TABS: {
  key: DeskTab;
  label: string;
  short: string;
  icon: LucideIcon;
  description: string;
  /** Ancho máximo del contenido en desktop. */
  width: string;
}[] = [
  {
    key: "cards",
    label: "Cartas",
    short: "Cartas",
    icon: Layers,
    description: "Busca una carta o producto y ponlo en vivo en el overlay.",
    width: "max-w-[1600px]",
  },
  {
    key: "counters",
    label: "Contadores",
    short: "Contar",
    icon: Hash,
    description: "Crea, ordena y ajusta los contadores que se ven en el stream.",
    width: "max-w-6xl",
  },
  {
    key: "duel",
    label: "Duelo 1vs1",
    short: "Duelo",
    icon: Crosshair,
    description: "Rojo vs Azul con la fila: números del chat, puntos por carta, ganador y siguiente duelo.",
    width: "max-w-5xl",
  },
  {
    key: "scenes",
    label: "Escenas y efectos",
    short: "Efectos",
    icon: Clapperboard,
    description: "Banners, metas, sonidos, videos y efectos para el stream.",
    width: "max-w-6xl",
  },
  {
    key: "orders",
    label: "Órdenes",
    short: "Órdenes",
    icon: Package,
    description: "Fila de sobres del live: abre, rechaza y cambia la vista del overlay.",
    width: "max-w-5xl",
  },
  {
    key: "bracket",
    label: "Torneo",
    short: "Torneo",
    icon: Trophy,
    description: "Bracket del torneo en el overlay.",
    width: "max-w-4xl",
  },
  {
    key: "battle",
    label: "Batalla",
    short: "Batalla",
    icon: Swords,
    description: "Side Battle por equipos: poder, regalos y marcador.",
    width: "max-w-4xl",
  },
];

type MobileTab = "counters" | "cards" | "effects" | "orders" | "bracket" | "battle";

const deskTab = (key: DeskTab) => DESK_TABS.find((tab) => tab.key === key)!;

/** Móvil: contadores primero (lo que más se toca en vivo); "effects" = escenas. */
const MOBILE_TABS: { key: MobileTab; tab: (typeof DESK_TABS)[number] }[] = [
  { key: "counters", tab: deskTab("counters") },
  { key: "cards", tab: deskTab("cards") },
  { key: "effects", tab: deskTab("scenes") },
  { key: "orders", tab: deskTab("orders") },
  { key: "bracket", tab: deskTab("bracket") },
  { key: "battle", tab: deskTab("battle") },
];

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 focus-visible:ring-offset-2";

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
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-900 text-white shadow-sm">
          <Icon className="h-5 w-5" />
        </span>
        <div className="flex min-w-0 flex-col">
          <h2 className="text-lg font-bold leading-tight text-slate-900">{title}</h2>
          <p className="truncate text-sm text-slate-500">{description}</p>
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
}: LiveDeskClientProps) {
  const deskTabs = embedded ? DESK_TABS.filter((tab) => tab.key !== "orders") : DESK_TABS;
  const mobileTabs = embedded ? MOBILE_TABS.filter((item) => item.key !== "orders") : MOBILE_TABS;
  const { region } = useRegion();
  const [origin, setOrigin] = useState("");
  const [search, setSearch] = useState("");
  const [searchMode, setSearchMode] = useState<"cards" | "products">("cards");
  const [results, setResults] = useState<FlattenedCardResult[]>([]);
  const [productResults, setProductResults] = useState<LiveDeskProductResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [productLoading, setProductLoading] = useState(false);
  // Filtros del buscador (como /card-list).
  const [fColors, setFColors] = useState<string[]>([]);
  const [fRarities, setFRarities] = useState<string[]>([]);
  const [fCategories, setFCategories] = useState<string[]>([]);
  const [fAltArts, setFAltArts] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [searchLimit, setSearchLimit] = useState(60);
  const [resultBaseCount, setResultBaseCount] = useState(0);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [productPage, setProductPage] = useState(1);
  const [productTotalCount, setProductTotalCount] = useState<number | null>(null);
  const filtersKey = useMemo(
    () =>
      [
        fColors.join(","),
        fRarities.join(","),
        fCategories.join(","),
        fAltArts.join(","),
      ].join("|"),
    [fColors, fRarities, fCategories, fAltArts]
  );
  const anyFilter =
    fColors.length + fRarities.length + fCategories.length + fAltArts.length > 0;
  const [state, setState] = useState<LiveOverlayState>(EMPTY_STATE);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied">("idle");
  // Mobile: pestaña del controlador ("counters" = mando de rarezas, "cards" =
  // buscar/seleccionar carta en vivo, "effects" = escenas/efectos).
  const [mobileTab, setMobileTab] = useState<MobileTab>("counters");
  // Mobile → Contadores: "play" = steppers grandes, "manage" = CRUD.
  const [mobileCountersMode, setMobileCountersMode] = useState<"play" | "manage" | "break" | "duel">(
    "play"
  );
  const [desktopTab, setDesktopTab] = useState<DeskTab>("cards");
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
    null | "search" | "banner" | "scenes" | "orders" | "bracket" | "battle"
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

  // Catálogo real de regalos de TikTok, para autocompletar el mapeo de
  // regalo→poder de la Batalla en vez de tipear el nombre exacto a ciegas.
  // Si todavía no está configurada EULERSTREAM_API_KEY en el servidor, esto
  // falla en silencio y el input de abajo sigue funcionando como texto libre.
  useEffect(() => {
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
  }, []);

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

  useEffect(() => {
    if (!overlayToken) return;

    if (searchMode !== "cards") {
      setResults([]);
      setResultBaseCount(0);
      setTotalCount(null);
      setSearchLoading(false);
      return;
    }

    const q = search.trim();
    const active = q.length >= 2 || anyFilter;
    if (!active) {
      setResults([]);
      setResultBaseCount(0);
      setTotalCount(null);
      setSearchLoading(false);
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setSearchLoading(true);
      try {
        const params = new URLSearchParams();
        if (q) params.set("search", q);
        if (fColors.length) params.set("colors", fColors.join(","));
        if (fRarities.length) params.set("rarities", fRarities.join(","));
        if (fCategories.length) params.set("categories", fCategories.join(","));
        if (fAltArts.length) params.set("altArts", fAltArts.join(","));
        params.set("region", region || "US");
        params.set("includeRelations", "true");
        params.set("includeAlternates", "true");
        params.set("limit", String(searchLimit));

        const response = await fetch(`/api/cards/full?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Failed to search cards");
        const data = await response.json();
        const rawItems = Array.isArray(data?.items) ? data.items : [];
        // Mismo orden que /card-list (por collectionOrder / prefijo+código).
        const items = sortCards(rawItems as CardWithCollectionData[]);

        const flattened: FlattenedCardResult[] = items.flatMap(
          (card: CardWithCollectionData) => {
            const base: FlattenedCardResult = {
              ...toOverlayCard(card),
              baseId: String(card.id),
              itemType: "card",
              tcgUrl: getCardTcgUrl(card),
            };
            const alternates: FlattenedCardResult[] = (
              card.alternates ?? []
            ).map((alternate) => ({
              ...toOverlayCard(alternate),
              baseId: String(card.id),
              itemType: "card",
              tcgUrl: getCardTcgUrl(alternate),
            }));
          return [base, ...alternates];
          }
        );

        setResults(flattened);
        setResultBaseCount(items.length);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("[live-desk] search failed:", error);
        setResults([]);
      } finally {
        if (!controller.signal.aborted) setSearchLoading(false);
      }
    }, 220);

    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [
    overlayToken,
    searchMode,
    region,
    search,
    filtersKey,
    searchLimit,
    anyFilter,
    fColors,
    fRarities,
    fCategories,
    fAltArts,
  ]);

  // Reinicia el límite al cambiar búsqueda o filtros.
  useEffect(() => {
    setSearchLimit(60);
  }, [search, filtersKey]);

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

  // TikTok LIVE: consulta el estado de la conexión (y su salud) cada 5s.
  useEffect(() => {
    if (!overlayToken) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const response = await fetch(
          `/api/admin/live-overlay/tiktok-control?token=${encodeURIComponent(overlayToken)}`
        );
        const data = await response.json();
        if (cancelled) return;
        setTiktokConnected(!!data.connected);
        setTiktokConnectedUser(data.username ?? null);
        setTiktokHealth(
          data.connected
            ? {
                connectedSince: data.connectedSince ?? null,
                lastMessageAt: data.lastMessageAt ?? null,
                reconnectCount: data.reconnectCount ?? 0,
              }
            : null
        );
      } catch {
        // silencioso: el panel simplemente muestra "desconectado"
      }
    };
    poll();
    const interval = window.setInterval(poll, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [overlayToken]);

  // Repinta cada 1s mientras hay conexión, para que "hace Xs" se vea en vivo.
  useEffect(() => {
    if (!tiktokConnected) return;
    const interval = window.setInterval(() => forceTick((t) => t + 1), 1000);
    return () => window.clearInterval(interval);
  }, [tiktokConnected]);

  // Debug: mientras haya un usuario a seguir, reconsulta su conteo cada 1.5s.
  useEffect(() => {
    const user = watchUsername.trim().replace(/^@/, "");
    if (!overlayToken || !user) {
      setWatchCounts(null);
      return;
    }
    let cancelled = false;
    const poll = async () => {
      try {
        const response = await fetch(
          `/api/admin/live-overlay/tiktok-control?token=${encodeURIComponent(
            overlayToken
          )}&watchUser=${encodeURIComponent(user)}`
        );
        const data = await response.json();
        if (!cancelled && data.watch) setWatchCounts(data.watch);
      } catch {
        // silencioso: reintenta en el próximo tick
      }
    };
    poll();
    const interval = window.setInterval(poll, 1500);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [overlayToken, watchUsername]);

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

  // Click en una carta = toggle: si ya está en el overlay la quita, si no la pone.
  const toggleCard = useCallback(
    (item: LiveDeskSearchResult) => {
      if (liveCardId === item.id) {
        runAction({ action: "clear_card" }, `clear-${item.id}`);
      } else {
        runAction({ action: "show_card", card: item }, `show-${item.id}`);
      }
    },
    [liveCardId, runAction]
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
  const scenesPanel = (
    <div className="space-y-3 xl:columns-2 xl:gap-4 xl:space-y-0 2xl:columns-3 xl:[&>*]:mb-4 xl:[&>*]:break-inside-avoid">
      {/* Combos: un toque = varias escenas juntas */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3">
        <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500">
          Combos
        </span>
        <div className="grid grid-cols-2 gap-2">
          {LIVE_OVERLAY_COMBOS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => triggerCombo(c.id)}
              disabled={actionLoading === `combo-${c.id}`}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-br from-fuchsia-500 to-amber-400 py-3 text-sm font-black text-white shadow-sm active:scale-95 disabled:opacity-60"
            >
              <span className="text-lg leading-none">{c.emoji}</span> {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Efectos rápidos */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3">
        <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500">
          Efectos
        </span>
        <div className="grid grid-cols-3 gap-2">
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
              className="flex flex-col items-center gap-0.5 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-slate-800 active:scale-95 active:bg-slate-100"
            >
              <span className="text-xl leading-none">{fx.emoji}</span>
              <span className="text-[11px] font-bold">{fx.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Videos */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Videos y sonidos
          </span>
          <div className="flex items-center gap-2">
            {videoActive ? (
              <button
                type="button"
                onClick={stopVideo}
                className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-rose-700 active:bg-rose-200"
              >
                ■ Detener
              </button>
            ) : null}
            <button
              type="button"
              onClick={() =>
                showVideoEditor ? resetVideoEditor() : setShowVideoEditor(true)
              }
              className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white active:bg-slate-800"
            >
              {showVideoEditor ? "Cancelar" : "➕ Agregar"}
            </button>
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
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-sm font-bold text-slate-800 active:scale-95 active:bg-slate-100 disabled:opacity-50"
                >
                  <span>{clip.emoji}</span>
                  <span className="truncate">{clip.label}</span>
                </button>
                <button
                  type="button"
                  onClick={() => removeVideoClip(clip.id)}
                  aria-label="Eliminar clip"
                  className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-rose-500 text-xs font-black text-white shadow active:bg-rose-600"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        ) : !showVideoEditor ? (
          <p className="text-[11px] leading-snug text-slate-400">
            Sin clips. Toca “➕ Agregar” para subir un video o audio (mp3) y
            recortarlo.
          </p>
        ) : null}

        {/* Editor / trimmer */}
        {showVideoEditor ? (
          <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
            <div className="flex gap-2">
              <input
                value={vUrl}
                onChange={(e) => setVUrl(e.target.value)}
                placeholder="URL directa (.mp4/.webm/.mp3) o sube uno →"
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-200"
              />
              <label
                className={`inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-bold text-slate-700 active:bg-slate-100 ${
                  vUploading ? "pointer-events-none opacity-60" : ""
                }`}
              >
                {vUploading ? "Subiendo…" : "⬆ Subir"}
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
              <p className="text-[11px] font-semibold text-rose-600">
                {vUploadError}
              </p>
            ) : null}
            {!vUrl.trim() ? (
              <p className="text-[11px] text-slate-400">
                Sube un video o audio (mp3) con ⬆, o pega una URL directa
                (.mp4/.webm/.mp3) para recortarlo.
              </p>
            ) : /youtube\.com|youtu\.be/i.test(vUrl) ? (
              <p className="rounded-lg bg-rose-50 p-2 text-[11px] font-semibold leading-snug text-rose-700">
                Los enlaces de YouTube NO son archivos de video (son una página).
                Descarga el clip (yt-dlp, si tienes derechos) y súbelo con “⬆
                Subir”, o pega una URL directa que termine en .mp4/.webm.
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
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-200"
              />
              <input
                value={vEmoji}
                onChange={(e) => setVEmoji(e.target.value)}
                placeholder="🎬"
                maxLength={4}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white text-center text-lg outline-none focus:border-amber-400"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={vLoop}
                  onChange={(e) => setVLoop(e.target.checked)}
                />
                Loop
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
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
                  className="rounded border border-slate-200 bg-white px-1 py-0.5"
                >
                  <option value="cover">Llenar</option>
                  <option value="contain">Contener</option>
                </select>
              </label>
            </div>
            <button
              type="button"
              onClick={saveVideoClip}
              disabled={!vUrl.trim() || actionLoading === "video-save"}
              className="h-11 w-full rounded-xl bg-slate-900 text-sm font-bold text-white active:bg-slate-800 disabled:opacity-40"
            >
              Guardar clip
            </button>
          </div>
        ) : null}
      </div>

      {/* Sonidos SFX */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3">
        <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500">
          Sonidos
        </span>
        <div className="grid grid-cols-3 gap-2">
          {LIVE_OVERLAY_SFX.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => triggerSound(s.id)}
              className="flex flex-col items-center gap-0.5 rounded-xl border border-slate-200 bg-slate-50 py-2 text-slate-700 active:scale-95 active:bg-slate-100"
            >
              <span className="text-xl leading-none">{s.emoji}</span>
              <span className="text-[11px] font-bold">{s.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Modalidad */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Modalidad
          </span>
          {modeScene ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
              {String(modeScene.props.emoji || "")}{" "}
              {String(modeScene.props.label)}
            </span>
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {MODE_PRESETS.map((m) => (
            <button
              key={m.label}
              type="button"
              onClick={() => setMode(m.label, m.emoji, m.accent)}
              disabled={actionLoading === "mode"}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-sm font-bold text-slate-800 active:scale-95 active:bg-slate-100 disabled:opacity-50"
            >
              <span>{m.emoji}</span> {m.label}
            </button>
          ))}
        </div>
        {modeScene ? (
          <button
            type="button"
            onClick={hideMode}
            className="mt-2 h-10 w-full rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-500 active:bg-slate-50"
          >
            Quitar modalidad
          </button>
        ) : null}
      </div>

      {/* Meta */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Meta
          </span>
          {goalScene ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
              {Number(goalScene.props.current ?? 0)} /{" "}
              {Number(goalScene.props.target ?? 0)}
            </span>
          ) : null}
        </div>
        {goalActive ? (
          <div className="grid grid-cols-4 gap-2">
            {[-1, 1, 5, 10].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => adjustGoal(n)}
                className={`h-10 rounded-xl text-sm font-black active:scale-95 ${
                  n < 0
                    ? "bg-slate-100 text-slate-700"
                    : "bg-amber-400 text-slate-900"
                }`}
              >
                {n > 0 ? `+${n}` : n}
              </button>
            ))}
            <button
              type="button"
              onClick={hideGoal}
              className="col-span-4 mt-1 h-10 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-500 active:bg-slate-50"
            >
              Quitar meta
            </button>
          </div>
        ) : (
          <>
            <input
              value={goalLabel}
              onChange={(e) => setGoalLabel(e.target.value)}
              placeholder="Etiqueta (ej. Likes, Ventas)"
              className="mb-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-200"
            />
            <div className="flex gap-2">
              <input
                value={goalTarget}
                onChange={(e) => setGoalTarget(e.target.value)}
                inputMode="numeric"
                placeholder="Meta (nº)"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-200"
              />
              <input
                value={goalUnit}
                onChange={(e) => setGoalUnit(e.target.value)}
                placeholder="Unidad"
                className="h-11 w-24 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-200"
              />
            </div>
            <button
              type="button"
              onClick={setGoal}
              disabled={!goalTarget.trim() || actionLoading === "goal"}
              className="mt-2 h-11 w-full rounded-xl bg-slate-900 text-sm font-bold text-white active:bg-slate-800 disabled:opacity-40"
            >
              Poner meta
            </button>
          </>
        )}
      </div>

      {/* Banner */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Banner
          </span>
          {bannerActive ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> En vivo
            </span>
          ) : null}
        </div>
        <input
          value={bannerText}
          onChange={(e) => setBannerText(e.target.value)}
          placeholder="Texto principal…"
          className="mb-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-200"
        />
        <input
          value={bannerSubtitle}
          onChange={(e) => setBannerSubtitle(e.target.value)}
          placeholder="Subtítulo (opcional)"
          className="mb-2 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-200"
        />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={showBanner}
            disabled={!bannerText.trim() || actionLoading === "banner"}
            className="h-11 flex-1 rounded-xl bg-slate-900 text-sm font-bold text-white active:bg-slate-800 disabled:opacity-40"
          >
            Mostrar
          </button>
          <button
            type="button"
            onClick={hideBanner}
            disabled={!bannerActive || actionLoading === "banner-hide"}
            className="h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-600 active:bg-slate-50 disabled:opacity-40"
          >
            Ocultar
          </button>
        </div>
      </div>

      {/* TikTok LIVE */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            TikTok LIVE
          </span>
          {tiktokConnected ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> @
              {tiktokConnectedUser}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-500">
              Desconectado
            </span>
          )}
        </div>
        {tiktokConnected && tiktokHealth ? (
          <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-semibold text-slate-500">
            <span>Conectado {formatAgo(tiktokHealth.connectedSince)}</span>
            <span
              className={
                tiktokHealth.lastMessageAt &&
                Date.now() - tiktokHealth.lastMessageAt > 45000
                  ? "font-bold text-rose-600"
                  : ""
              }
            >
              Último evento {formatAgo(tiktokHealth.lastMessageAt)}
            </span>
            {tiktokHealth.reconnectCount > 0 ? (
              <span>🔁 {tiktokHealth.reconnectCount}</span>
            ) : null}
          </div>
        ) : null}
        {!tiktokConnected ? (
          <>
            <input
              value={tiktokUsername}
              onChange={(e) => setTiktokUsername(e.target.value)}
              placeholder="@usuario de TikTok"
              className="mb-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-200"
            />
            <button
              type="button"
              onClick={connectTikTokLive}
              disabled={!tiktokUsername.trim() || tiktokLoading}
              className="h-11 w-full rounded-xl bg-slate-900 text-sm font-bold text-white active:bg-slate-800 disabled:opacity-40"
            >
              {tiktokLoading ? "Conectando…" : "Conectar"}
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={disconnectTikTokLive}
            disabled={tiktokLoading}
            className="h-11 w-full rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-600 active:bg-slate-50 disabled:opacity-40"
          >
            {tiktokLoading ? "Desconectando…" : "Desconectar"}
          </button>
        )}
        {tiktokError ? (
          <p className="mt-2 text-xs font-semibold text-rose-600">{tiktokError}</p>
        ) : null}
        <p className="mt-2 text-[11px] leading-snug text-slate-400">
          Chat, likes, gifts y follows del live aparecen solos en el overlay.
        </p>

        <div className="mt-3 border-t border-slate-100 pt-3">
          <span className="mb-2 block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Debug: seguir a un usuario en vivo
          </span>
          <input
            value={watchUsername}
            onChange={(e) => setWatchUsername(e.target.value)}
            placeholder="@usuario a seguir"
            className="mb-2 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-200"
          />
          {watchUsername.trim() ? (
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm font-bold text-slate-800">
              <span>❤️ likes: {watchCounts?.likes ?? "…"}</span>
              <span>🎁 gifts: {watchCounts?.gifts ?? "…"}</span>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );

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

  const bracketInput =
    "h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-200";

  const bracketPanel = (
    <div className="space-y-3">
      <button
        type="button"
        onClick={toggleBracket}
        disabled={actionLoading === "bracket-active"}
        className={`flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-base font-black shadow-sm transition active:scale-[0.98] disabled:opacity-60 ${
          bracketActive
            ? "bg-emerald-500 text-white"
            : "bg-slate-900 text-white"
        }`}
      >
        {bracketActive ? "● Bracket EN VIVO — Ocultar" : "▶ Mostrar bracket en overlay"}
      </button>

      <div className="grid grid-cols-2 gap-2">
        <input
          value={bracketForm.title}
          onChange={(e) =>
            setBracketForm((f) => ({ ...f, title: e.target.value }))
          }
          placeholder="Título (BRACKET)"
          className={bracketInput}
        />
        <input
          value={bracketForm.subtitle}
          onChange={(e) =>
            setBracketForm((f) => ({ ...f, subtitle: e.target.value }))
          }
          placeholder="Subtítulo"
          className={bracketInput}
        />
      </div>

      <div>
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
          Ronda 1
        </span>
        <div className="grid grid-cols-2 gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-1.5">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-900 text-xs font-black text-white">
                {i + 1}
              </span>
              <input
                value={bracketForm.round1[i]}
                onChange={(e) => setR1(i, e.target.value)}
                placeholder={`Jugador ${i + 1}`}
                className={bracketInput}
              />
            </div>
          ))}
        </div>
      </div>

      <div>
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
          Final
        </span>
        <div className="grid grid-cols-2 gap-2">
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

      <div>
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
          Campeón
        </span>
        <input
          value={bracketForm.champion}
          onChange={(e) =>
            setBracketForm((f) => ({ ...f, champion: e.target.value }))
          }
          placeholder="Campeón 👑"
          className={bracketInput}
        />
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={updateBracket}
          disabled={actionLoading === "bracket"}
          className="h-11 flex-1 rounded-xl bg-slate-900 text-sm font-bold text-white active:bg-slate-800 disabled:opacity-40"
        >
          Actualizar bracket
        </button>
        <button
          type="button"
          onClick={clearBracket}
          className="h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-600 active:bg-slate-50"
        >
          Limpiar
        </button>
      </div>

      <p className="text-[11px] leading-snug text-slate-400">
        Usa la MISMA Browser Source del overlay. Al activar, el bracket cubre la
        pantalla; al ocultar, vuelve la vista de cartas.
      </p>
    </div>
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
      <span className="text-[10px] font-semibold leading-tight text-slate-400">{label}</span>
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
        <span className="text-[10px] font-semibold leading-tight text-slate-400">Poder</span>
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
        className="flex h-9 w-9 shrink-0 items-center justify-center self-end rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
      >
        ✕
      </button>
    </>
  );

  const battlePanel = (
    <div className="space-y-4">
      <button
        type="button"
        onClick={battleActive ? endBattle : startBattle}
        disabled={actionLoading === "battle-start" || actionLoading === "battle-end"}
        className={`flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-base font-black shadow-sm transition active:scale-[0.98] disabled:opacity-60 ${
          battleActive ? "bg-rose-600 text-white" : "bg-emerald-500 text-white"
        }`}
      >
        {battleActive ? "■ Terminar ronda" : "▶ Iniciar ronda"}
      </button>

      {state.battle.roundStartedAt && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-slate-700">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-black text-slate-900">{state.battle.teamAName}</span>
              <span>❤️ {battleOutcome.teamAHp} HP</span>
              <span>{battleOutcome.teamAAlive} vivos</span>
              <span>{battleOutcome.teamAKills} kills</span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-black text-slate-900">{state.battle.teamBName}</span>
              <span>❤️ {battleOutcome.teamBHp} HP</span>
              <span>{battleOutcome.teamBAlive} vivos</span>
              <span>{battleOutcome.teamBKills} kills</span>
            </div>
          </div>
          {battleOutcome.ended && (
            <p className="mt-2 font-black text-emerald-600">
              {battleOutcome.winner
                ? `Ganó ${battleOutcome.winner === "A" ? state.battle.teamAName : state.battle.teamBName}`
                : "Empate"}
            </p>
          )}
        </div>
      )}

      {battleActive && (
        <div className="space-y-3 rounded-2xl border-2 border-dashed border-indigo-300 bg-indigo-50 p-3">
          <div>
            <p className="text-xs font-black uppercase tracking-wide text-indigo-700">🧪 Modo prueba</p>
            <p className="text-[11px] leading-snug text-indigo-600">
              Únete tú mismo o agrega bots a cada equipo, elige quién actúa y dispara
              cualquier poder con un clic para ver la animación — sin esperar un regalo real.
            </p>
          </div>

          <div className="flex gap-2">
            <input
              value={testJoinName}
              onChange={(e) => setTestJoinName(e.target.value)}
              placeholder="tu nombre o el de un bot (vacío = bot al azar)"
              className={`${battleInput} flex-1`}
            />
            <button
              type="button"
              onClick={() => joinTestFighter("A")}
              disabled={actionLoading === "battle-test-join"}
              className="shrink-0 rounded-lg bg-rose-500 px-3 text-xs font-bold text-white disabled:opacity-50"
            >
              + {state.battle.teamAName}
            </button>
            <button
              type="button"
              onClick={() => joinTestFighter("B")}
              disabled={actionLoading === "battle-test-join"}
              className="shrink-0 rounded-lg bg-indigo-500 px-3 text-xs font-bold text-white disabled:opacity-50"
            >
              + {state.battle.teamBName}
            </button>
          </div>

          {rosterEntries.length > 0 ? (
            <>
              <div>
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-indigo-600">
                  Actuar como
                </span>
                <select
                  value={testActor}
                  onChange={(e) => setTestActor(e.target.value)}
                  className={battleInput}
                >
                  {rosterEntries.map(([user, f]) => (
                    <option key={user} value={user}>
                      {f.team === "A" ? "🅰️" : "🅱️"} {f.displayName} · {f.hp}/{f.maxHp} HP
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(Object.keys(BATTLE_POWER_KIND_LABEL) as BattlePowerKind[]).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => fireTestPower(kind)}
                    disabled={!testActor || actionLoading === "battle-test-power"}
                    className="rounded-lg border border-indigo-200 bg-white px-2 py-2 text-[11px] font-bold leading-snug text-indigo-700 active:scale-[0.97] disabled:opacity-40"
                  >
                    {BATTLE_POWER_KIND_LABEL[kind]}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p className="text-[11px] font-semibold text-indigo-500">
              Agrega a alguien a un equipo primero para poder disparar poderes.
            </p>
          )}
        </div>
      )}

      <div>
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
          Equipos
        </span>
        <div className="grid grid-cols-2 gap-2">
          <input
            value={battleForm.teamAName}
            onChange={(e) => setBattleForm((f) => ({ ...f, teamAName: e.target.value }))}
            placeholder="Nombre equipo A"
            className={battleInput}
          />
          <input
            value={battleForm.teamBName}
            onChange={(e) => setBattleForm((f) => ({ ...f, teamBName: e.target.value }))}
            placeholder="Nombre equipo B"
            className={battleInput}
          />
          <input
            value={battleForm.teamAKeyword}
            onChange={(e) => setBattleForm((f) => ({ ...f, teamAKeyword: e.target.value }))}
            placeholder="Palabra clave A (ej. 1)"
            className={battleInput}
          />
          <input
            value={battleForm.teamBKeyword}
            onChange={(e) => setBattleForm((f) => ({ ...f, teamBKeyword: e.target.value }))}
            placeholder="Palabra clave B (ej. 2)"
            className={battleInput}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
            HP inicial
          </span>
          <input
            type="number"
            min={1}
            value={battleForm.maxHp}
            onChange={(e) => setBattleForm((f) => ({ ...f, maxHp: e.target.value }))}
            className={battleInput}
          />
        </div>
        <div>
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Modo de victoria
          </span>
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
        </div>
      </div>

      {battleForm.winMode === "timed" && (
        <div>
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Duración (minutos)
          </span>
          <input
            type="number"
            min={1}
            value={battleForm.durationMin}
            onChange={(e) => setBattleForm((f) => ({ ...f, durationMin: e.target.value }))}
            className={battleInput}
          />
        </div>
      )}
      {battleForm.winMode === "firstToKills" && (
        <div>
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Kills para ganar
          </span>
          <input
            type="number"
            min={1}
            value={battleForm.killTarget}
            onChange={(e) => setBattleForm((f) => ({ ...f, killTarget: e.target.value }))}
            className={battleInput}
          />
        </div>
      )}

      <div>
        <label className="mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <input
            type="checkbox"
            checked={battleForm.autoFireEnabled}
            onChange={(e) => setBattleForm((f) => ({ ...f, autoFireEnabled: e.target.checked }))}
            className="h-4 w-4"
          />
          Auto-ataque (para que nunca se vea congelado sin regalos)
        </label>
        {battleForm.autoFireEnabled && (
          <>
            <button
              type="button"
              onClick={() => setShowAutoFireAdvanced((v) => !v)}
              className="text-xs font-semibold text-slate-400 hover:text-slate-600"
            >
              {showAutoFireAdvanced ? "▾" : "▸"} Ajustes avanzados (cooldown/daño)
            </button>
            {showAutoFireAdvanced && (
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={100}
                  step={50}
                  value={battleForm.autoFireCooldownMs}
                  onChange={(e) => setBattleForm((f) => ({ ...f, autoFireCooldownMs: e.target.value }))}
                  placeholder="Cooldown en ms (300 = metralleta)"
                  className={battleInput}
                />
                <input
                  type="number"
                  min={1}
                  value={battleForm.autoFireAmount}
                  onChange={(e) => setBattleForm((f) => ({ ...f, autoFireAmount: e.target.value }))}
                  placeholder="Daño por auto-ataque"
                  className={battleInput}
                />
              </div>
            )}
          </>
        )}
      </div>

      <div>
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
          Fondo (solo vista dedicada — /overlay/{overlayToken}/battle)
        </span>
        <div className="flex gap-2">
          <input
            value={battleForm.backgroundUrl}
            onChange={(e) => setBattleForm((f) => ({ ...f, backgroundUrl: e.target.value }))}
            placeholder="https://…"
            className={battleInput}
          />
          <label
            className={`flex h-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-600 ${
              battleBgUploading ? "pointer-events-none opacity-60" : ""
            }`}
          >
            {battleBgUploading ? "Subiendo…" : "⬆ Subir"}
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
        {battleBgError && <p className="mt-1 text-xs text-rose-600">{battleBgError}</p>}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Regalo → poder
          </span>
          <button
            type="button"
            onClick={() =>
              setBattleForm((f) => ({
                ...f,
                giftPowerMap: [...f.giftPowerMap, { ...DEFAULT_BATTLE_POWER_ROW, giftName: "" }],
              }))
            }
            className="text-xs font-bold text-amber-600"
          >
            + agregar
          </button>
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
            <div key={i} className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <div className="flex min-w-0 flex-col gap-0.5">
                {catalogReady ? (
                  <select
                    value={row.giftName}
                    onChange={(e) => setGiftName(e.target.value)}
                    className={battleInput}
                  >
                    <option value="">— Elegí un regalo —</option>
                    {giftCatalog.map((g) => (
                      <option key={g.id} value={g.name}>
                        {g.name} ({g.diamondCount}💎)
                      </option>
                    ))}
                    {row.giftName && !matchedGift && (
                      <option value={row.giftName}>{row.giftName} (guardado, no está en el catálogo)</option>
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
                    <span className="text-[10px] font-semibold text-slate-400">
                      Catálogo no disponible — escribí el nombre exacto del regalo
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
          {battleForm.giftPowerMap.length === 0 && (
            <p className="text-xs text-slate-400">
              Sin regalos mapeados — ningún regalo va a disparar un poder todavía.
            </p>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={saveBattleConfig}
        disabled={actionLoading === "battle-config"}
        className="h-11 w-full rounded-xl bg-slate-900 text-sm font-bold text-white active:bg-slate-800 disabled:opacity-40"
      >
        Guardar configuración
      </button>

      <p className="text-[11px] leading-snug text-slate-400">
        Los espectadores se unen comentando la palabra clave de su equipo. "Iniciar
        ronda" vacía el roster y arranca de nuevo — cambia la configuración ANTES
        de iniciar.
      </p>
    </div>
  );

  const renderedResults =
    searchMode === "cards" ? results : productResults;
  const isResultsLoading = searchMode === "cards" ? searchLoading : productLoading;
  const visibleCount =
    searchMode === "cards" ? resultBaseCount : productResults.length;
  const visibleTotalCount =
    searchMode === "cards" ? totalCount : productTotalCount;

  const resultsGrid = (
    <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6">
      {renderedResults.map((item) => {
        const isLive = liveCardId === item.id;
        const busy =
          actionLoading === `show-${item.id}` ||
          actionLoading === `clear-${item.id}`;
        return (
          <div key={`${item.baseId}-${item.id}`} className="relative">
          <button
            type="button"
            onClick={() => toggleCard(item)}
            className={`group relative w-full overflow-hidden rounded-xl border bg-white text-left shadow-sm transition ${
              isLive
                ? "border-rose-500 ring-2 ring-rose-500"
                : "border-slate-200 hover:-translate-y-0.5 hover:shadow-md"
            }`}
          >
            <div className="relative aspect-[2.5/3.5] bg-slate-100">
              {item.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.imageUrl}
                  alt={item.name}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-[10px] uppercase tracking-wide text-slate-400">
                  Sin imagen
                </div>
              )}
              {isLive ? (
                <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shadow">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                  En vivo
                </span>
              ) : null}
              {busy ? (
                <div className="absolute inset-0 grid place-items-center bg-black/30">
                  <Loader2 className="h-5 w-5 animate-spin text-white" />
                </div>
              ) : null}
            </div>
            <div className="p-1.5">
              <div className="truncate text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                {item.code}
              </div>
              <div className="truncate text-[11px] font-medium text-slate-800">
                {item.name}
              </div>
              {item.alternateArt ? (
                <div className="truncate text-[10px] text-slate-400">
                  {item.alternateArt}
                </div>
              ) : item.setTitle ? (
                <div className="truncate text-[10px] text-slate-400">
                  {item.setTitle}
                </div>
              ) : null}
              {item.price != null ? (
                <div className="mt-0.5 truncate text-[10px] font-semibold text-emerald-700">
                  {new Intl.NumberFormat("en-US", {
                    style: "currency",
                    currency: item.priceCurrency || "USD",
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  }).format(item.price)}
                </div>
              ) : null}
            </div>
          </button>
          {/* TCGplayer: abre en otra pestaña SIN mostrar la carta en el stream
              (es hermano del botón, no hijo, así que su clic no lo activa). */}
          {item.tcgUrl ? (
            <a
              href={item.tcgUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Abrir en TCGplayer"
              aria-label={`Abrir ${item.name} en TCGplayer`}
              className="absolute right-1.5 top-1.5 z-10 inline-flex h-7 items-center gap-1 rounded-lg border border-orange-200 bg-white/95 px-1.5 shadow-sm transition hover:bg-orange-50"
            >
              <TcgplayerLogo className="h-3.5 w-auto" />
              <ExternalLink className="h-3 w-3 text-orange-600" />
            </a>
          ) : null}
          </div>
        );
      })}
    </div>
  );

  const clearSearch = () => {
    setSearch("");
    setFColors([]);
    setFRarities([]);
    setFCategories([]);
    setFAltArts([]);
  };

  const searchInput = (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
      <input
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={
          searchMode === "cards"
            ? "Busca por nombre o código…"
            : "Busca productos por nombre…"
        }
        className="h-12 w-full rounded-2xl border border-slate-200 bg-white pl-11 pr-12 text-base text-slate-900 outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-200"
      />
      {search ? (
        <button
          type="button"
          onClick={() => setSearch("")}
          aria-label="Borrar búsqueda"
          className="absolute right-2.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );

  const filterGroup = (
    title: string,
    options: { value: string; label: string }[],
    selected: string[],
    setSelected: (v: string[]) => void
  ) => (
    <div>
      <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">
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
              className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                on
                  ? "border-amber-400 bg-amber-100 text-amber-800"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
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
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          {(
            [
              ["cards", "Cartas"],
              ["products", "Productos"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSearchMode(key)}
              className={`rounded-lg px-3 py-1.5 text-sm font-bold transition ${
                searchMode === key
                  ? "bg-slate-900 text-white"
                  : "text-slate-500 hover:bg-slate-100"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          disabled={searchMode !== "cards"}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-bold transition ${
            anyFilter
              ? "border-amber-400 bg-amber-50 text-amber-800"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          } ${searchMode !== "cards" ? "cursor-not-allowed opacity-40" : ""}`}
        >
          <SlidersHorizontal className="h-4 w-4" />
          Filtros
          {anyFilter ? (
            <span className="rounded-full bg-amber-400 px-1.5 text-[11px] font-black text-slate-900">
              {fColors.length + fRarities.length + fCategories.length + fAltArts.length}
            </span>
          ) : null}
        </button>
        {anyFilter || search ? (
          <button
            type="button"
            onClick={clearSearch}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800"
          >
            <X className="h-3.5 w-3.5" /> Limpiar
          </button>
        ) : null}
      </div>
      {showFilters ? (
        <div className="mt-2 space-y-3 rounded-2xl border border-slate-200 bg-white p-3">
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
        <div className="mt-2 rounded-2xl border border-slate-200 bg-white p-3 text-xs text-slate-500">
          Productos usa el mismo overlay que cartas. Puedes mostrar sellados y
          otros productos con imagen, set y market price.
        </div>
      ) : null}
    </div>
  );

  const resultsFooter =
    renderedResults.length > 0 ? (
      <div className="mt-3 flex items-center justify-center gap-3 pb-2">
        <span className="text-xs font-semibold text-slate-500">
          {visibleCount}{" "}
          {searchMode === "cards"
            ? `carta${visibleCount === 1 ? "" : "s"}`
            : `producto${visibleCount === 1 ? "" : "s"}`}
        </span>
        {searchMode === "cards" ? (
          resultBaseCount >= searchLimit ? (
            <button
              type="button"
              onClick={() => setSearchLimit((l) => l + 60)}
              disabled={searchLoading}
              className="rounded-xl bg-slate-900 px-4 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {searchLoading ? "Cargando…" : "Mostrar más"}
            </button>
          ) : null
        ) : visibleTotalCount != null && productResults.length < visibleTotalCount ? (
          <button
            type="button"
            onClick={() => setProductPage((page) => page + 1)}
            disabled={productLoading}
            className="rounded-xl bg-slate-900 px-4 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {productLoading ? "Cargando…" : "Mostrar más"}
          </button>
        ) : null}
      </div>
    ) : null;

  const emptyOrLoading = isResultsLoading ? (
    <div className="flex items-center gap-2 py-10 text-sm text-slate-500">
      <Loader2 className="h-4 w-4 animate-spin" /> Buscando…
    </div>
  ) : (
    <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-4 py-12 text-center text-sm text-slate-500">
      {searchMode === "cards" && search.trim().length < 2 && !anyFilter
        ? "Escribe al menos 2 caracteres o usa un filtro para buscar."
        : searchMode === "cards"
          ? "No encontramos cartas con esos criterios."
          : "No encontramos productos con esos criterios."}
    </div>
  );

  // Bloque completo de búsqueda (filtros + resultados + mostrar más).
  const searchBody = (
    <>
      <div className="mb-3">{searchFilters}</div>
      {results.length > 0 ? (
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
      <span className="text-base font-bold text-slate-900">{title}</span>
      <button
        type="button"
        onClick={() => setTabletDrawer(null)}
        aria-label="Cerrar"
        className={`grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-100 ${FOCUS_RING}`}
      >
        <X className="h-5 w-5" />
      </button>
    </div>
  );

  // Carta/producto en vivo: ficha compacta (header en tablet/desktop, fila en móvil).
  const liveCardChip = liveCard ? (
    <div className="flex min-w-0 items-center gap-2.5 rounded-xl bg-slate-900 py-1.5 pl-3 pr-1.5 text-white shadow-sm">
      <span className="relative flex h-2.5 w-2.5 shrink-0">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-60" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-rose-500" />
      </span>
      <span className="hidden shrink-0 text-[10px] font-bold uppercase tracking-wider text-rose-300 sm:inline">
        En vivo
      </span>
      <span className="min-w-0 truncate text-sm font-semibold">
        <span className="tabular-nums">{liveCard.code}</span>
        <span className="text-white/40"> · </span>
        {liveCard.name}
      </span>
      {liveCard.setTitle ? (
        <span className="hidden min-w-0 shrink truncate text-xs text-white/45 2xl:inline">{liveCard.setTitle}</span>
      ) : null}
      <button
        type="button"
        onClick={() => runAction({ action: "clear_card" }, "clear")}
        aria-label="Quitar carta del overlay"
        className={`ml-auto inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-white/10 px-2 text-xs font-bold transition hover:bg-rose-600 ${FOCUS_RING}`}
      >
        <X className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Quitar</span>
      </button>
    </div>
  ) : (
    <div className="flex min-w-0 items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3 py-1.5 text-sm text-slate-400">
      <span className="h-2 w-2 shrink-0 rounded-full bg-slate-300" />
      <span className="truncate">Sin carta ni producto en vivo</span>
    </div>
  );

  return (
    // Llena exactamente el área bajo la barra del sitio (ClientLayout) y maneja
    // su propio scroll: así el fondo, el header y las pestañas no se mueven.
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden bg-slate-50 text-slate-900">
      {/* Header: marca + estado · carta en vivo · overlay */}
      <header className="z-30 shrink-0 border-b border-slate-200 bg-white">
        <div className="flex h-14 items-center gap-3 px-3 sm:px-4 xl:px-6">
          <div className="flex shrink-0 items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-900 text-white">
              <Radio className="h-4 w-4" />
            </span>
            <span className="text-[15px] font-bold tracking-tight text-slate-900">{embedded ? "Overlay" : "Live Desk"}</span>
            <span
              title={socketConnected ? "En vivo por socket" : "Modo polling"}
              className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                socketConnected
                  ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                  : "bg-slate-100 text-slate-500 ring-1 ring-slate-200"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  socketConnected ? "animate-pulse bg-emerald-500" : "bg-slate-400"
                }`}
              />
              {socketConnected ? "Socket" : "Polling"}
            </span>
            <span className="hidden rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500 ring-1 ring-slate-200 sm:inline">
              {region || "US"}
            </span>
          </div>

          <div className="hidden min-w-0 flex-1 justify-center md:flex">
            <div className="w-full max-w-xl min-w-0">{liveCardChip}</div>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-1.5 md:ml-0">
            {overlayUrl ? (
              <>
                <button
                  type="button"
                  onClick={handleCopyOverlayUrl}
                  title="Copiar URL del overlay"
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:px-3 ${FOCUS_RING}`}
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">
                    {copyStatus === "copied" ? "¡Copiada!" : "Overlay URL"}
                  </span>
                </button>
                <a
                  href={overlayUrl}
                  target="_blank"
                  rel="noreferrer"
                  title="Abrir overlay"
                  aria-label="Abrir overlay en otra pestaña"
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 ${FOCUS_RING}`}
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </>
            ) : null}
          </div>
        </div>
      </header>

      {!overlayToken ? (
        <div className="shrink-0 border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-900">
          Falta configurar <code className="font-semibold">{tokenEnvKey}</code> para habilitar el overlay.
        </div>
      ) : null}

      {/* ===================== DESKTOP (≥ xl) — pestañas + contenido ======== */}
      <div className="hidden min-h-0 flex-1 flex-col xl:flex">
        <nav
          role="tablist"
          aria-label="Secciones del Live Desk"
          className="flex shrink-0 gap-1 border-b border-slate-200 bg-white px-4 xl:px-6"
        >
          {deskTabs.map((tab) => {
            const Icon = tab.icon;
            const active = desktopTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setDesktopTab(tab.key)}
                className={`relative inline-flex h-12 items-center gap-2 rounded-t-lg px-3.5 text-sm font-semibold transition ${FOCUS_RING} ${
                  active ? "text-slate-900" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? "text-slate-900" : "text-slate-400"}`} />
                {tab.label}
                <span
                  className={`absolute inset-x-2 -bottom-px h-0.5 rounded-full transition ${
                    active ? "bg-slate-900" : "bg-transparent"
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Solo esta zona hace scroll. */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]">
          <div className={`mx-auto w-full px-6 py-6 2xl:px-8 ${activeDeskTab.width}`}>
            <DeskSectionHeader
              icon={activeDeskTab.icon}
              title={activeDeskTab.key === "orders" ? "Órdenes y fila" : activeDeskTab.label}
              description={activeDeskTab.description}
              actions={
                desktopTab === "scenes" && state.scenes.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => runAction({ action: "clear_scenes" }, "clear-scenes")}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 ${FOCUS_RING}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Limpiar escenas
                  </button>
                ) : null
              }
            />
            {desktopTab === "cards" ? (
              <>
                <div className="mb-4 max-w-2xl">{searchInput}</div>
                {searchBody}
              </>
            ) : desktopTab === "counters" ? (
              <div className="flex flex-col gap-6">
                <LiveCountersManager
                  variant="desktop"
                  counters={state.counters}
                  enabled={state.countersEnabled}
                  runAction={runAction}
                  actionLoading={actionLoading}
                />
                <ColorBreakPanel
                  variant="desktop"
                  colorBreak={state.colorBreak}
                  runAction={runAction}
                  actionLoading={actionLoading}
                />
              </div>
            ) : desktopTab === "duel" ? (
              <div className="flex flex-col gap-6">
                {sandbox ? <SandboxPanel overlayToken={overlayToken} onChanged={() => loadState().catch(() => {})} /> : null}
                <DuelPanel
                  variant="desktop"
                  duel={state.duel}
                  queue={state.orderQueue}
                  runAction={runAction}
                  actionLoading={actionLoading}
                />
              </div>
            ) : desktopTab === "scenes" ? (
              scenesPanel
            ) : desktopTab === "orders" ? (
              <div className="flex flex-col gap-6">
                {sandbox ? <SandboxPanel overlayToken={overlayToken} onChanged={() => loadState().catch(() => {})} /> : null}
                <LiveOrdersPanel />
              </div>
            ) : desktopTab === "bracket" ? (
              bracketPanel
            ) : (
              battlePanel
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
              <div className="col-span-full grid place-items-center rounded-3xl border border-dashed border-slate-300 bg-white/60 text-sm text-slate-500">
                Sin contadores — créalos en la pestaña Contadores (desktop o móvil)
              </div>
            ) : null}
            {state.counters.map((counter) => {
              const name = counterDisplayName(counter);
              return (
                <div
                  key={counter.id}
                  className="flex min-h-0 snap-start flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
                >
                  <div className="flex flex-1 flex-col items-center justify-center px-2">
                    <span className="max-w-full truncate text-base font-black uppercase tracking-wide text-slate-400 lg:text-lg">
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
                      className="text-6xl font-black leading-none tabular-nums text-slate-900 lg:text-7xl"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-px bg-slate-200">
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
                      className="flex h-16 items-center justify-center bg-white text-slate-700 active:bg-slate-100 disabled:opacity-25"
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
                      className="flex h-16 items-center justify-center bg-amber-400 text-slate-900 active:bg-amber-300"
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
                className={`flex min-h-0 flex-col items-center justify-center gap-2 rounded-3xl border px-2 text-center shadow-sm transition active:scale-[0.98] disabled:opacity-40 ${FOCUS_RING} ${
                  a.tone === "fuchsia"
                    ? "border-transparent bg-gradient-to-br from-fuchsia-500 to-amber-400 text-white"
                    : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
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
            className="absolute inset-0 z-30 flex flex-col justify-end bg-slate-950/40 backdrop-blur-[2px]"
            onClick={() => setTabletDrawer(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              className="flex max-h-[90%] min-h-0 flex-col rounded-t-3xl bg-slate-50 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto mb-3 h-1.5 w-12 shrink-0 rounded-full bg-slate-300" />
              {tabletDrawer === "search" ? (
                <div className="flex min-h-0 flex-1 flex-col gap-3">
                  <div className="flex items-center gap-2">
                    <div className="flex-1">{searchInput}</div>
                    <button
                      type="button"
                      onClick={() => setTabletDrawer(null)}
                      aria-label="Cerrar"
                      className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-slate-200 bg-white text-slate-600 ${FOCUS_RING}`}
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
                    className="h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-base outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-200"
                  />
                  <input
                    value={bannerSubtitle}
                    onChange={(e) => setBannerSubtitle(e.target.value)}
                    placeholder="Subtítulo (opcional)"
                    className="h-11 w-full rounded-2xl border border-slate-200 bg-white px-4 text-base outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-200"
                  />
                  <button
                    type="button"
                    disabled={!bannerText.trim() || actionLoading === "banner"}
                    onClick={() => {
                      showBanner();
                      setTabletDrawer(null);
                    }}
                    className="h-12 rounded-2xl bg-slate-900 text-base font-bold text-white active:bg-slate-800 disabled:opacity-40"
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
          <div className="shrink-0 border-b border-slate-200 bg-white px-3 py-2">{liveCardChip}</div>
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
            <div className="grid shrink-0 grid-cols-4 gap-1 rounded-2xl bg-slate-100 p-1">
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
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500"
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
                      className="flex flex-1 items-center justify-center rounded-3xl border border-dashed border-slate-300 text-sm font-semibold text-slate-500"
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
                        className="flex min-h-[96px] flex-1 items-center gap-3 rounded-3xl border border-slate-200 bg-white px-3 shadow-sm"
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
                          className="grid h-[68px] w-[68px] shrink-0 place-items-center rounded-2xl bg-slate-100 text-slate-700 transition active:scale-95 active:bg-slate-200 disabled:opacity-25"
                        >
                          <Minus className="h-8 w-8" strokeWidth={2.5} />
                        </button>

                        <div className="flex min-w-0 flex-1 flex-col items-center justify-center">
                          <span className="max-w-full truncate text-lg font-black uppercase leading-none tracking-wide text-slate-400">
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
                            className="mt-1 text-6xl font-black leading-none tabular-nums text-slate-900"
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
                          className="grid h-[76px] w-[88px] shrink-0 place-items-center rounded-2xl bg-amber-400 text-slate-900 shadow-sm transition active:scale-95 active:bg-amber-300 disabled:opacity-50"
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
                    className="h-12 shrink-0 rounded-2xl border border-slate-200 bg-white text-sm font-bold text-slate-500 active:bg-slate-50"
                  >
                    Reiniciar contadores
                  </button>
                ) : null}
              </>
            )}
          </div>
        ) : mobileTab === "effects" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3">
            {scenesPanel}
            {state.scenes.length > 0 ? (
              <button
                type="button"
                onClick={() =>
                  runAction({ action: "clear_scenes" }, "clear-scenes")
                }
                className="h-11 shrink-0 rounded-2xl border border-slate-200 bg-white text-sm font-bold text-slate-500 active:bg-slate-50"
              >
                Limpiar escenas
              </button>
            ) : null}
          </div>
        ) : mobileTab === "orders" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3">
            <LiveOrdersPanel />
          </div>
        ) : mobileTab === "bracket" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3">
            {bracketPanel}
          </div>
        ) : mobileTab === "battle" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3">
            {battlePanel}
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3">
            <div className="sticky top-0 z-10 -mx-3 -mt-3 bg-slate-50 px-3 pb-2 pt-3">
              {searchInput}
            </div>
            {searchBody}
          </div>
        )}

        {/* Pestañas (abajo) */}
        <nav
          role="tablist"
          aria-label="Secciones del Live Desk"
          className={`grid shrink-0 ${mobileTabs.length === 6 ? "grid-cols-6" : "grid-cols-5"} border-t border-slate-200 bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur`}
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
                className={`flex h-[58px] min-w-0 flex-col items-center justify-center gap-1 text-[10px] font-semibold transition ${FOCUS_RING} ${
                  active ? "text-slate-900" : "text-slate-400 active:text-slate-600"
                }`}
              >
                <span
                  className={`grid h-7 w-11 place-items-center rounded-full transition ${
                    active ? "bg-slate-900 text-white" : ""
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span className="max-w-full truncate px-0.5">{tab.short}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
