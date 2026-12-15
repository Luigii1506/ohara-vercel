"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isMysteryImage, mysteryTiming, type MysteryVideo, type MysteryVideoSlot } from "@/lib/live-overlay/mystery";
import { suggestMysteryPool, summarize, tierOfCard } from "@/lib/mystery/builder";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { StudioBanner, StudioPage, studioButtonClass, studioControlClass } from "@/components/studio/ui";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronsUpDown,
  LayoutGrid,
  PackagePlus,
  Receipt,
  Settings2,
  ChevronDown,
  FolderOpen,
  Package,
  Copy,
  ExternalLink,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  MonitorPlay,
  Trash2,
  Trophy,
} from "lucide-react";

/**
 * Mystery packs (/studio/mystery): el pool de cartas reales, lo que queda y el
 * registro de lo que le salió a cada quien. Ver lib/live-stream/mystery.ts.
 *
 * Arriba siempre: pool elegido (selector), el interruptor «Vendiendo / Pausado»,
 * Ajustes (panel: overlay, videos, datos, cerrar/borrar), cómo va y los avisos
 * (con su acción ahí mismo). Pestañas en el orden de trabajo (?tab=):
 * Agregar · Cartas · Ventas · Empaque; al abrir se elige sola la que sirve.
 */

type Tier = "normal" | "good" | "hit";
type PoolRow = {
  id: number;
  name: string;
  productMatch: string;
  priceMxn: number;
  status: "DRAFT" | "ACTIVE" | "CLOSED";
  showBoard: boolean;
  showShowcase: boolean;
  soldOutAt: string | null;
  activatedAt: string | null;
  available: number;
  /** Cargadas que falta revisar en físico (no salen en sorteos). */
  unverified?: number;
  drawn: number;
  /** Stock en Palmstreet de los productos que coinciden (null = sin lectura de la extensión). */
  palmstreet?: { quantity: number; products: { title: string; quantity: number }[] } | null;
};
type CardGroup = {
  key: string;
  cardId: number | null;
  name: string;
  code: string;
  imageUrl: string | null;
  rarity: string | null;
  alternateArt: string | null;
  valueMxn: number | null;
  manualValue: boolean;
  tier: Tier;
  available: number[];
  /** Copias por revisar en físico. */
  pending: number[];
  drawn: number;
  /** A quién le salieron las copias que ya no están (sin las devueltas). */
  winners: { username: string; at: string }[];
};
type FolderSpot = { listCardId?: number; listId: number; listName: string; page: number | null; row: number | null; column: number | null };
type ReviewFlag = "same_card" | "same_code" | "same_name";
type ReviewCopy = {
  id: number;
  status: "UNVERIFIED" | "AVAILABLE";
  verifiedAt: string | null;
  name: string;
  code: string;
  imageUrl: string | null;
  rarity: string | null;
  alternateArt: string | null;
  valueMxn: number | null;
  tier: Tier;
  spot: FolderSpot | null;
  flags: ReviewFlag[];
};
type FolderCard = {
  listCardId: number;
  page: number | null;
  row: number | null;
  column: number | null;
  quantity: number;
  cardId: number;
  name: string;
  code: string;
  imageUrl: string | null;
  rarity: string | null;
  alternateArt: string | null;
  region: string | null;
  valueMxn: number | null;
  state: "libre" | "apartada" | "vendida" | "falta" | "en_pool" | "varias";
  claimedBy: string | null;
  inPool: number | null;
};
type DrawOrder = {
  externalOrderId: string | null;
  productName: string;
  quantity: number;
  paidMxn: number | null;
  price: string | null;
  platformStatus: string | null;
  paymentStatus: string | null;
  saleType: string | null;
  firstPurchase: boolean | null;
  origin: string;
  queueStatus: string;
  buyerId: string | null;
  createdAt: string;
};
type DrawRow = {
  id: number;
  orderId: number;
  orderNumber: string | null;
  voided: boolean;
  order: DrawOrder | null;
  rarity: string | null;
  alternateArt: string | null;
  shownAt: string | null;
  replays: number;
  /** Dónde está la carta en la carpeta (reserva «Mistery Pack»). */
  spots: FolderSpot[];
  /** Ya se separó para el comprador (lista de empaque). */
  packedAt: string | null;
  packIndex: number;
  username: string;
  avatarUrl: string | null;
  cardName: string | null;
  cardCode: string | null;
  imageUrl: string | null;
  valueMxn: number | null;
  tier: Tier;
  liveId: string | null;
  revealAt: string;
  returnedAt: string | null;
  returnReason: string | null;
  createdAt: string;
};
type VideoSlot = MysteryVideoSlot;
type Settings = { videosEnabled: boolean; videos: Partial<Record<VideoSlot, MysteryVideo>> };
type PoolDetail = { pool: PoolRow; rate: number | null; review: ReviewCopy[]; cards: CardGroup[]; draws: DrawRow[] };
type SearchCard = {
  id: number;
  name: string;
  code: string;
  imageUrl: string | null;
  rarity: string | null;
  alternateArt: string | null;
  region: string | null;
  setTitle: string | null;
  marketPriceUsd: number | null;
};

const TIER_META: Record<Tier, { label: string; className: string }> = {
  hit: { label: "HIT", className: "border border-amber-300 bg-amber-100 text-amber-900" },
  good: { label: "Buena", className: "border border-sky-200 bg-sky-50 text-sky-800" },
  normal: { label: "Normal", className: "border border-zinc-200 bg-zinc-100 text-zinc-600" },
};
const STATUS_META: Record<PoolRow["status"], { label: string; className: string }> = {
  ACTIVE: { label: "Activo", className: "border border-emerald-200 bg-emerald-50 text-emerald-700" },
  DRAFT: { label: "Pausado", className: "border border-zinc-200 bg-zinc-100 text-zinc-600" },
  CLOSED: { label: "Cerrado", className: "border border-rose-200 bg-rose-50 text-rose-700" },
};

const money = (mxn: number | null | undefined) => (mxn == null ? "—" : `$${Math.round(mxn).toLocaleString("es-MX")}`);
const timeOf = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const timeFull = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const spotText = (s: FolderSpot) =>
  `«${s.listName}» pág. ${s.page ?? "?"} · fila ${s.row ?? "?"} · columna ${s.column ?? "?"}`;
const PAYMENT_LABEL: Record<string, string> = { paid: "Pagado", pending: "Pendiente", refunded: "Reembolsado", failed: "Falló" };
const PLATFORM_LABEL: Record<string, string> = {
  created: "Creada",
  shipped: "Enviada",
  delivered: "Entregada",
  completed: "Completada",
  canceled: "Cancelada",
  cancelled: "Cancelada",
};
const QUEUE_LABEL: Record<string, string> = { PENDING: "En fila", OPENED: "Abierta (carta asignada)", REJECTED: "Rechazada" };
const inputClass = studioControlClass;
const btn = "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors disabled:opacity-45";

async function api<T = Record<string, unknown>>(body?: Record<string, unknown>, query?: string): Promise<T> {
  const res = await fetch(`/api/admin/mystery${query ? `?${query}` : ""}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Error ${res.status}`);
  return json as T;
}

type Health = {
  unhandled: { id: number; username: string; productName: string; quantity: number; createdAt: string }[];
  missedReveals: number;
  extension: { liveId: string; lastSeenAt: string; endedAt: string | null } | null;
  overlaySeenAt: string | null;
  stock: StockCheck | null;
};
type StockCheck = {
  poolId: number;
  poolName: string;
  productMatch: string;
  state: "ok" | "over" | "under" | "no_match" | "no_data";
  stale: boolean;
  seenAt: string | null;
  palmstreet: number;
  pool: number;
  diff: number;
  products: { title: string; quantity: number; availability: string | null; visibility: string | null }[];
};

/**
 * Stock del producto en Palmstreet vs cartas del pool que recibe las compras.
 * Lo grave es "over": Palmstreet vendería sobres sin carta (reembolsos).
 */
function StockPanel({ stock, sandbox }: { stock: StockCheck; sandbox: boolean }) {
  const list = stock.products.length ? (
    <span className="flex flex-col text-[11px] text-zinc-600">
      {stock.products.map((p, i) => (
        <span key={i}>
          · {p.title}: <b>{p.quantity}</b>
          {p.visibility === "private" ? " (privado)" : ""}
        </span>
      ))}
    </span>
  ) : null;
  const when = stock.seenAt ? `leído ${agoOf(stock.seenAt)}` : "";
  const stale = stock.stale && stock.state !== "no_data" ? (
    <span className="text-[11px] font-medium text-amber-800">
      Ojo: la lectura es vieja ({when}). Deja abierta una pestaña del portal de Palmstreet con la extensión 0.6.0 o más nueva.
    </span>
  ) : null;
  const box = (tone: "ok" | "warn" | "bad", title: string, body: string) => (
    <div
      className={`flex flex-col gap-1 rounded-xl border p-3 text-xs ${
        tone === "ok"
          ? "border-emerald-200 bg-emerald-50 text-emerald-900"
          : tone === "warn"
            ? "border-amber-200 bg-amber-50 text-amber-900"
            : "border-rose-200 bg-rose-50 text-rose-900"
      }`}
    >
      <span className="font-semibold">{title}</span>
      <span>{body}</span>
      {list}
      {stale}
    </div>
  );
  const name = `«${stock.poolName}»`;
  if (stock.state === "no_data")
    return sandbox
      ? null
      : box(
          "warn",
          "Stock de Palmstreet: sin lectura",
          "La extensión (0.6.0 o más nueva) lee la cantidad de tus productos en cualquier pestaña del portal de Palmstreet. Abre una y espera unos minutos."
        );
  if (stock.state === "no_match")
    return box(
      "warn",
      `Stock de Palmstreet: ningún producto contiene «${stock.productMatch}»`,
      `Las compras de ${name} se reconocen por ese texto en el nombre del producto. Revisa que el producto exista en Palmstreet con ese nombre.`
    );
  if (stock.state === "over")
    return box(
      "bad",
      `⚠️ Palmstreet tiene ${stock.palmstreet} y al pool ${name} le quedan ${stock.palmstreet - stock.diff} cartas`,
      `Palmstreet puede vender ${stock.diff} sobre(s) de más: saldrían sin carta y habría que reembolsarlos. Baja la cantidad del producto en Palmstreet a ${stock.palmstreet - stock.diff} o carga más cartas.`
    );
  if (stock.state === "under")
    return box(
      "warn",
      `Palmstreet tiene ${stock.palmstreet} y al pool ${name} le quedan ${stock.palmstreet - stock.diff} cartas`,
      `Palmstreet se agotará con ${-stock.diff} carta(s) todavía en el pool. Si quieres venderlas, sube la cantidad en Palmstreet a ${stock.palmstreet - stock.diff}.`
    );
  return box("ok", `✓ Stock cuadra: Palmstreet ${stock.palmstreet} = ${stock.palmstreet - stock.diff} cartas en ${name}`, when);
}

const agoOf = (iso: string | null) => {
  if (!iso) return null;
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  return s < 90 ? `hace ${s} s` : s < 5400 ? `hace ${Math.round(s / 60)} min` : `hace ${Math.round(s / 3600)} h`;
};

/**
 * Salud del live 24/7 de un vistazo: ¿la extensión sigue leyendo Palmstreet?
 * ¿el overlay de OBS sigue abierto? + lo que quedó pendiente para el dueño.
 */
function HealthPanel({
  health,
  sandbox,
  busy,
  run,
}: {
  health: Health;
  sandbox: boolean;
  busy: string | null;
  run: (key: string, body: Record<string, unknown>) => Promise<unknown>;
}) {
  const extAgo = health.extension ? Date.now() - Date.parse(health.extension.lastSeenAt) : null;
  const extOk = extAgo !== null && extAgo < 3 * 60_000 && !health.extension?.endedAt;
  const obsAgo = health.overlaySeenAt ? Date.now() - Date.parse(health.overlaySeenAt) : null;
  const obsOk = obsAgo !== null && obsAgo < 2 * 60_000;
  const chip = (ok: boolean, label: string, detail: string) => (
    <span className={`flex flex-col rounded-xl border px-3 py-2 ${ok ? "border-emerald-200 bg-emerald-50" : "border-rose-200 bg-rose-50"}`}>
      <span className={`text-xs font-semibold ${ok ? "text-emerald-800" : "text-rose-800"}`}>
        {ok ? "✓" : "✕"} {label}
      </span>
      <span className="text-[11px] text-zinc-500">{detail}</span>
    </span>
  );
  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {sandbox
          ? null
          : chip(
              extOk,
              "Lector de Palmstreet (extensión)",
              !health.extension
                ? "nunca se ha conectado"
                : health.extension.endedAt
                  ? `el live terminó ${agoOf(health.extension.endedAt)}`
                  : `último latido ${agoOf(health.extension.lastSeenAt)}`
            )}
        {chip(obsOk, "Overlay en OBS", health.overlaySeenAt ? `último aviso ${agoOf(health.overlaySeenAt)}` : "no se ha abierto")}
      </div>
      {health.stock ? <StockPanel stock={health.stock} sandbox={sandbox} /> : null}
      {health.unhandled.length ? (
        <div className="flex flex-col gap-1.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
          <span className="font-semibold">
            ⚠️ {health.unhandled.length} compra(s) del mystery sin sorteo: llegaron con el pool pausado a mano o cerrado (si tú lo
            pausaste, el sistema no decide). Al activar el pool salen solas; si ya las resolviste (reembolso), márcalas «Ignorar».
          </span>
          {health.unhandled.slice(0, 12).map((o) => (
            <span key={o.id} className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1">
                @{o.username} · {o.quantity}× «{o.productName}» · {timeOf(o.createdAt)} · orden #{o.id}
              </span>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => run(`dismiss:${o.id}`, { op: "dismiss_order", orderId: o.id })}
                className="rounded-lg border border-rose-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-800 hover:bg-rose-50 disabled:opacity-50"
              >
                {busy === `dismiss:${o.id}` ? "…" : "Ignorar"}
              </button>
            </span>
          ))}
        </div>
      ) : null}
      {health.missedReveals ? (
        <StudioBanner tone="warning">
          {health.missedReveals} revelado(s) no se vieron en el stream (OBS estaba cerrado o sin internet). No se repiten: la carta
          sí es del comprador (está en el registro); avísale.
        </StudioBanner>
      ) : null}
    </section>
  );
}

type TabKey = "agregar" | "cartas" | "ventas" | "empaque";
const TAB_KEYS: TabKey[] = ["agregar", "cartas", "ventas", "empaque"];
/** Links viejos (?tab=cargar|revision|resumen|videos) → la pestaña nueva. */
const OLD_TABS: Record<string, TabKey | "ajustes"> = { cargar: "agregar", revision: "cartas", resumen: "cartas", videos: "ajustes" };
type Run = (key: string, body: Record<string, unknown>) => Promise<unknown>;

/** Cuántas quedan, hits, valor… del pool (sobre lo que sigue disponible). */
function usePoolStats(cards: CardGroup[]) {
  return useMemo(() => {
    let remaining = 0;
    let value = 0;
    let priced = 0;
    let hits = 0;
    let good = 0;
    let drawn = 0;
    const pendingIds: number[] = [];
    for (const c of cards) {
      const n = c.available.length;
      remaining += n;
      pendingIds.push(...c.pending);
      drawn += c.drawn;
      if (c.valueMxn != null) {
        value += c.valueMxn * n;
        priced += n;
      }
      if (c.tier === "hit") hits += n;
      if (c.tier === "good") good += n;
    }
    return { remaining, value, priced, hits, good, pending: pendingIds.length, pendingIds, drawn, avg: priced ? value / priced : null };
  }, [cards]);
}
type PoolStats = ReturnType<typeof usePoolStats>;

const isTest = (d: DrawRow) => d.liveId === "sandbox-local";
const needsRefund = (d: DrawRow) => !d.cardName && !d.returnedAt && !isTest(d);
const toPackOf = (draws: DrawRow[]) => draws.filter((d) => !isTest(d) && d.cardName && !d.returnedAt);

/** La pestaña que más sirve ahorita: sin cartas → Agregar; vendiendo → Ventas; algo por empacar → Empaque. */
function smartTab(detail: PoolDetail): TabKey {
  if (!detail.cards.length) return "agregar";
  if (detail.pool.status === "ACTIVE") return "ventas";
  if (toPackOf(detail.draws).some((d) => !d.packedAt)) return "empaque";
  return "cartas";
}

export default function MysteryAdminClient({ overlayToken }: { overlayToken: string | null }) {
  const [pools, setPools] = useState<PoolRow[] | null>(null);
  const [sandbox, setSandbox] = useState(false);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<PoolDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tab, setTabState] = useState<TabKey | null>(null);
  /** Pool para el que ya se eligió pestaña (la automática solo se pone una vez por pool). */
  const tabFor = useRef<number | null>(null);
  const navRef = useRef<HTMLElement>(null);

  // Pestaña desde la URL (?tab=…). El botón «Armar Mystery» de la carpeta (?folder=…#armar) abre Agregar.
  useEffect(() => {
    const url = new URL(window.location.href);
    const raw = url.searchParams.get("tab") ?? "";
    const mapped = (TAB_KEYS as string[]).includes(raw) ? (raw as TabKey) : OLD_TABS[raw];
    if (mapped === "ajustes") setSettingsOpen(true);
    else if (mapped) setTabState(mapped);
    else if (url.hash === "#armar" || url.searchParams.get("folder")) setTabState("agregar");
  }, []);

  const setTab = useCallback((next: TabKey) => {
    setTabState(next);
    const nav = navRef.current;
    // Si ya bajé (pestañas pegadas arriba), la pestaña nueva empieza desde arriba.
    if (nav && nav.getBoundingClientRect().top <= 1) nav.scrollIntoView({ block: "start" });
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    url.hash = "";
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}`);
  }, []);

  const poolsInFlight = useRef(false);
  const detailInFlight = useRef(false);

  const loadPools = useCallback(async () => {
    if (poolsInFlight.current) return;
    poolsInFlight.current = true;
    try {
      const data = await api<{ pools: PoolRow[]; sandbox: boolean; settings: Settings; health: Health }>();
      setPools(data.pools);
      setSandbox(data.sandbox);
      setSettings(data.settings);
      setHealth(data.health);
      setSelectedId((current) => current ?? data.pools.find((p) => p.status === "ACTIVE")?.id ?? data.pools[0]?.id ?? null);
    } finally {
      poolsInFlight.current = false;
    }
  }, []);

  const loadDetail = useCallback(async (id: number) => {
    if (detailInFlight.current) return;
    detailInFlight.current = true;
    try {
      setDetail(await api<PoolDetail>(undefined, `poolId=${id}`));
    } finally {
      detailInFlight.current = false;
    }
  }, []);

  useEffect(() => {
    loadPools().catch((e) => setError((e as Error).message));
    // Salud y pools al día solo cuando la pestaña está visible.
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") loadPools().catch(() => {});
    }, 30_000);
    const onVisible = () => document.visibilityState === "visible" && loadPools().catch(() => {});
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loadPools]);

  const selectedPoolStatus = pools?.find((p) => p.id === selectedId)?.status ?? null;
  useEffect(() => {
    if (!selectedId) return setDetail(null);
    loadDetail(selectedId).catch((e) => setError((e as Error).message));
    // Un pool CLOSED ya no cambia; DRAFT rara vez cambia (60 s); ACTIVE refresca cada 15 s si la pestaña está visible.
    if (selectedPoolStatus === "CLOSED") return;
    const ms = selectedPoolStatus === "ACTIVE" ? 15_000 : 60_000;
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") loadDetail(selectedId).catch(() => {});
    }, ms);
    const onVisible = () => document.visibilityState === "visible" && loadDetail(selectedId).catch(() => {});
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [selectedId, selectedPoolStatus, loadDetail]);

  const current = detail && detail.pool.id === selectedId ? detail : null;

  // Pestaña automática al abrir (o cambiar de) pool, si la URL no pidió una.
  useEffect(() => {
    if (!current || tabFor.current === current.pool.id) return;
    const first = tabFor.current === null;
    tabFor.current = current.pool.id;
    if (first && tab) return; // la URL ya eligió
    setTabState(smartTab(current));
  }, [current, tab]);

  const run: Run = async (key, body) => {
    setBusy(key);
    setError(null);
    try {
      const out = await api<{ poolId?: number }>(body);
      if (out.poolId) setSelectedId(out.poolId);
      const id = out.poolId ?? selectedId;
      if (body.op === "delete_pool") {
        await loadPools();
        setSelectedId(null);
        setDetail(null);
        setSettingsOpen(false);
      } else if (id) {
        await Promise.all([loadPools(), loadDetail(id)]);
      } else {
        await loadPools();
      }
      return out;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(null);
    }
  };

  const stats = usePoolStats(current?.cards ?? []);
  const draws = current?.draws ?? [];
  const realDraws = draws.filter((d) => !isTest(d));
  const packable = toPackOf(draws);
  const toPack = packable.filter((d) => !d.packedAt).length;
  const refunds = realDraws.filter(needsRefund).length;
  const activeTab: TabKey = tab ?? "cartas";

  const tabs: { key: TabKey; label: string; icon: React.ReactNode; badge?: number; warn?: boolean }[] = [
    { key: "agregar", label: "Agregar", icon: <PackagePlus className="h-4 w-4" /> },
    { key: "cartas", label: "Cartas", icon: <LayoutGrid className="h-4 w-4" />, badge: stats.pending || stats.remaining, warn: stats.pending > 0 },
    { key: "ventas", label: "Ventas", icon: <Receipt className="h-4 w-4" />, badge: refunds || realDraws.length, warn: refunds > 0 },
    { key: "empaque", label: "Empaque", icon: <Package className="h-4 w-4" />, badge: toPack, warn: toPack > 0 },
  ];

  const switcher = (
    <PoolSwitcher
      pools={pools}
      selectedId={creating ? null : selectedId}
      onSelect={(id) => {
        setCreating(false);
        setSelectedId(id);
      }}
      onNew={() => setCreating(true)}
    />
  );

  return (
    <StudioPage size="default">
      {/* Encabezado: salud de un vistazo y links (el título lo da la barra de Ohara Studio) */}
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="mr-auto">
          {health ? <HealthDots health={health} sandbox={sandbox} busy={busy} run={run} /> : null}
        </div>
        <div className="flex gap-2">
          <a
            href="/mystery"
            target="_blank"
            rel="noreferrer"
            className={studioButtonClass("secondary", "sm")}
            title="Resultados públicos: lo que le tocó a cada quien"
          >
            <Trophy className="h-3.5 w-3.5 text-amber-500" /> <span className="hidden sm:inline">Resultados</span>
          </a>
          {overlayToken ? (
            <a
              href={`/overlay/${overlayToken}`}
              target="_blank"
              rel="noreferrer"
              className={studioButtonClass("primary", "sm")}
              title={`Ver overlay${sandbox ? " de prueba" : ""}`}
            >
              <MonitorPlay className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Overlay{sandbox ? " de prueba" : ""}</span>
            </a>
          ) : null}
        </div>
      </header>

      {sandbox ? (
        <StudioBanner tone="warning">
          Sandbox local: prueba con «Mystery» en En vivo → Fila de prueba («Borrar todas» regresa las cartas).
        </StudioBanner>
      ) : null}
      {error ? (
        <StudioBanner
          tone="danger"
          action={
            <button type="button" onClick={() => setError(null)} className="text-rose-500 hover:text-rose-800" aria-label="Cerrar">
              ✕
            </button>
          }
        >
          {error}
        </StudioBanner>
      ) : null}

      {creating || !current ? switcher : null}

      {creating || (pools && !pools.length) ? (
        <PoolForm
          key="new"
          busy={busy === "save"}
          onCancel={pools?.length ? () => setCreating(false) : undefined}
          onSave={async (values) => {
            const out = await run("save", { op: "save_pool", ...values });
            if (out) {
              setCreating(false);
              tabFor.current = null;
              setTabState("agregar");
            }
          }}
        />
      ) : current ? (
        <>
          <PoolHero switcher={switcher} detail={current} stats={stats} busy={busy} run={run} onSettings={() => setSettingsOpen(true)} />

          <Alerts current={current} stats={stats} health={health} refunds={refunds} busy={busy} run={run} goTo={setTab} />

          {/* Pestañas: en el orden en que se trabaja (cargar → vender → empacar). Fijas arriba al bajar. */}
          <nav ref={navRef} className="sticky top-0 z-30 -mx-4 border-b border-zinc-200/80 bg-zinc-50/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6">
            <div className="grid grid-cols-4 gap-1 rounded-xl border border-zinc-200 bg-white p-1">
              {tabs.map((t) => {
                const on = activeTab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setTab(t.key)}
                    className={`relative flex h-11 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[11px] font-medium transition-colors sm:h-9 sm:flex-row sm:gap-1.5 sm:text-xs ${
                      on ? "bg-zinc-900 text-white" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                    }`}
                  >
                    {t.icon}
                    <span className="whitespace-nowrap">{t.label}</span>
                    {t.badge ? (
                      <span
                        className={`absolute right-1 top-1 min-w-[1.1rem] rounded px-1 text-center text-[10px] font-semibold tabular-nums sm:static ${
                          on ? "bg-white/20 text-white" : t.warn ? "bg-amber-100 text-amber-800" : "bg-zinc-100 text-zinc-600"
                        }`}
                      >
                        {t.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </nav>

          <div className="flex min-w-0 flex-col gap-4">
            {activeTab === "agregar" ? (
              <LoadTab detail={current} busy={busy} run={run} />
            ) : activeTab === "cartas" ? (
              <CardsTab detail={current} stats={stats} busy={busy} run={run} goTo={setTab} />
            ) : activeTab === "ventas" ? (
              <SalesTab draws={draws} busy={busy} run={run} />
            ) : (
              <PackingTab draws={draws} busy={busy} run={run} />
            )}
          </div>

          <PoolSettings
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            detail={current}
            settings={settings}
            busy={busy}
            run={run}
          />
        </>
      ) : selectedId || pools === null ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-5 w-5 animate-spin text-zinc-400" />
        </div>
      ) : null}
    </StudioPage>
  );
}

/** Extensión, OBS y stock de un vistazo; al tocarlo, el detalle (y lo que haya que resolver). */
function HealthDots({ health, sandbox, busy, run }: { health: Health; sandbox: boolean; busy: string | null; run: Run }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const extAgo = health.extension ? Date.now() - Date.parse(health.extension.lastSeenAt) : null;
  const extOk = extAgo !== null && extAgo < 3 * 60_000 && !health.extension?.endedAt;
  const obsAgo = health.overlaySeenAt ? Date.now() - Date.parse(health.overlaySeenAt) : null;
  const obsOk = obsAgo !== null && obsAgo < 2 * 60_000;
  const stock = health.stock;
  const stockTone = !stock || stock.state === "no_data" ? "off" : stock.state === "ok" && !stock.stale ? "ok" : stock.state === "over" ? "bad" : "warn";
  const dots: { label: string; tone: "ok" | "bad" | "warn" | "off" }[] = [
    ...(sandbox ? [] : [{ label: "Extensión", tone: (extOk ? "ok" : "bad") as "ok" | "bad" }]),
    { label: "OBS", tone: obsOk ? "ok" : "bad" },
    { label: "Stock", tone: stockTone },
  ];
  const color = { ok: "bg-emerald-500", bad: "bg-rose-500", warn: "bg-amber-400", off: "bg-zinc-300" };
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-8 items-center gap-3 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50"
        title="Salud del live: toca para ver el detalle"
      >
        {dots.map((d) => (
          <span key={d.label} className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${color[d.tone]} ${d.tone === "bad" ? "animate-pulse" : ""}`} />
            {d.label}
          </span>
        ))}
        <ChevronDown className={`h-3.5 w-3.5 text-zinc-400 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <div className="absolute left-0 top-full z-40 mt-1.5 w-[min(92vw,26rem)] rounded-xl border border-zinc-200 bg-white p-3 shadow-lg sm:left-0">
          <HealthPanel health={health} sandbox={sandbox} busy={busy} run={run} />
        </div>
      ) : null}
    </div>
  );
}

/** Selector de pool: el actual a la vista y la lista al tocarlo (con «Nuevo pool»). */
function PoolSwitcher({
  pools,
  selectedId,
  onSelect,
  onNew,
}: {
  pools: PoolRow[] | null;
  selectedId: number | null;
  onSelect: (id: number) => void;
  onNew: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const current = pools?.find((p) => p.id === selectedId) ?? null;
  const total = (p: PoolRow) => p.available + (p.unverified ?? 0) + p.drawn;
  // Activo primero; luego los más nuevos.
  const sorted = [...(pools ?? [])].sort((a, b) => (a.status === "ACTIVE" ? -1 : 0) - (b.status === "ACTIVE" ? -1 : 0) || b.id - a.id);
  return (
    <div ref={ref} className="relative flex min-w-0 flex-1 gap-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-left transition-colors hover:border-zinc-300 hover:bg-zinc-100/70"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">Pool · {pools?.length ?? 0}</span>
          <span className="truncate text-sm font-semibold text-zinc-950 sm:text-base">
            {current ? current.name : pools === null ? "Cargando…" : selectedId === null ? "Nuevo pool" : "Elige un pool"}
          </span>
        </span>
        {current ? (
          <span className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium ${STATUS_META[current.status].className}`}>
            {STATUS_META[current.status].label}
          </span>
        ) : null}
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-zinc-400" />
      </button>
      {open ? (
        <ul className="absolute inset-x-0 top-full z-40 mt-1.5 flex max-h-[60vh] flex-col gap-0.5 overflow-y-auto rounded-xl border border-zinc-200 bg-white p-1.5 shadow-lg">
          <li>
            <button
              type="button"
              onClick={() => {
                onNew();
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-zinc-950 hover:bg-zinc-100"
            >
              <Plus className="h-3.5 w-3.5" /> Nuevo pool
            </button>
          </li>
          {sorted.map((pool) => (
            <li key={pool.id}>
              <button
                type="button"
                onClick={() => {
                  onSelect(pool.id);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left ${pool.id === selectedId ? "bg-zinc-100" : "hover:bg-zinc-50"}`}
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium text-zinc-950">{pool.name}</span>
                  <span className="text-[11px] text-zinc-500">
                    Quedan {pool.available} de {total(pool)}
                    {pool.palmstreet ? ` · Palmstreet ${pool.palmstreet.quantity}` : ""}
                    {pool.activatedAt ? ` · ${timeOf(pool.activatedAt)}` : ""}
                  </span>
                </span>
                <span className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium ${STATUS_META[pool.status].className}`}>
                  {STATUS_META[pool.status].label}
                </span>
                {pool.id === selectedId ? <Check className="h-4 w-4 shrink-0 text-zinc-900" /> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** El pool elegido: selector, el interruptor grande (vender / pausado), Ajustes y cómo va. */
function PoolHero({
  switcher,
  detail,
  stats,
  busy,
  run,
  onSettings,
}: {
  switcher: React.ReactNode;
  detail: PoolDetail;
  stats: PoolStats;
  busy: string | null;
  run: Run;
  onSettings: () => void;
}) {
  const { pool } = detail;
  const total = stats.remaining + stats.pending + stats.drawn;
  const pctOf = (n: number) => (total ? `${(n / total) * 100}%` : "0%");
  const share = (n: number) => (stats.remaining ? `${Math.round((n / stats.remaining) * 100)}%` : "0%");
  const active = pool.status === "ACTIVE";
  const closed = pool.status === "CLOSED";
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4">
      <div className="flex items-stretch gap-2">
        {switcher}
        <button
          type="button"
          onClick={onSettings}
          className="grid w-11 shrink-0 place-items-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 sm:flex sm:w-auto sm:gap-1.5 sm:px-3.5 sm:text-xs sm:font-medium"
          title="Ajustes: nombre, precio, overlay, videos"
          aria-label="Ajustes"
        >
          <Settings2 className="h-4 w-4" /> <span className="hidden sm:inline">Ajustes</span>
        </button>
      </div>

      {/* El interruptor grande: vender o no. */}
      <button
        type="button"
        disabled={busy !== null || closed}
        onClick={() => run("status", { op: "status", poolId: pool.id, status: active ? "DRAFT" : "ACTIVE" })}
        className={`group flex items-center gap-3 rounded-xl border p-3 text-left transition-colors disabled:opacity-60 ${
          active
            ? "border-emerald-200 bg-emerald-50/70"
            : closed
              ? "border-zinc-200 bg-zinc-50"
              : "border-zinc-200 bg-zinc-50 hover:border-zinc-300 hover:bg-zinc-100/70"
        }`}
      >
        <span
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${active ? "bg-emerald-600" : "bg-zinc-300"}`}
          aria-hidden
        >
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${active ? "left-6" : "left-1"}`} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={`text-sm font-semibold ${active ? "text-emerald-900" : "text-zinc-900"}`}>
            {busy === "status" ? "Cambiando…" : active ? "Vendiendo" : closed ? "Pool cerrado" : "Pausado · toca para empezar a vender"}
          </span>
          <span className="truncate text-xs text-zinc-500">
            {active
              ? `Cada compra de «${pool.productMatch}» saca carta sola. Palmstreet debe tener ${stats.remaining}.`
              : `Producto «${pool.productMatch}» · ${money(pool.priceMxn)} MXN el sobre`}
          </span>
        </span>
        {busy === "status" ? <Loader2 className="h-4 w-4 animate-spin text-zinc-400" /> : null}
      </button>

      {/* Barra: salieron · quedan · por confirmar */}
      <div className="flex flex-col gap-1.5">
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-zinc-100">
          <span className="bg-zinc-900" style={{ width: pctOf(stats.drawn) }} />
          <span className="bg-emerald-500" style={{ width: pctOf(stats.remaining) }} />
          <span className="bg-amber-400" style={{ width: pctOf(stats.pending) }} />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-medium text-zinc-500">
          <Legend color="bg-zinc-900" label={`Salieron ${stats.drawn}`} />
          <Legend color="bg-emerald-500" label={`Quedan ${stats.remaining}`} />
          {stats.pending ? <Legend color="bg-amber-400" label={`Por confirmar ${stats.pending}`} /> : null}
          <span className="ml-auto tabular-nums">{total} cartas</span>
        </div>
      </div>

      <div className="grid grid-cols-4 divide-x divide-zinc-200 rounded-lg border border-zinc-200/80 bg-zinc-50 py-2.5">
        <Kpi label="Quedan" value={`${stats.remaining}`} hint={`de ${total}`} />
        <Kpi label="Hits" value={`${stats.hits}`} hint={`${share(stats.hits)} · buenas ${stats.good}`} />
        <Kpi
          label="Promedio"
          value={money(stats.avg)}
          hint={stats.avg != null ? `${Math.round((stats.avg / pool.priceMxn) * 100)}% del sobre` : "sin precios"}
        />
        <Kpi
          label="Valor"
          value={money(stats.value)}
          hint={`venta ${money(stats.remaining * pool.priceMxn)}${stats.priced < stats.remaining ? ` · ${stats.remaining - stats.priced} sin precio` : ""}`}
        />
      </div>
    </section>
  );
}

/** Lo que pide atención, una línea cada cosa y, si se puede, resuelto ahí mismo (un clic). */
function Alerts({
  current,
  stats,
  health,
  refunds,
  busy,
  run,
  goTo,
}: {
  current: PoolDetail;
  stats: PoolStats;
  health: Health | null;
  refunds: number;
  busy: string | null;
  run: Run;
  goTo: (tab: TabKey) => void;
}) {
  const [showOrders, setShowOrders] = useState(false);
  const rows: { tone: "bad" | "warn"; text: React.ReactNode; action?: React.ReactNode }[] = [];
  const small = "shrink-0 rounded-lg bg-white px-2.5 py-1 text-[11px] font-black ring-1 ring-current/20 disabled:opacity-50";
  if (stats.pending) {
    rows.push({
      tone: "warn",
      text: `${stats.pending} copia(s) por confirmar: la misma carta está en varios lugares o la agregaste sin carpeta. No salen hasta confirmarlas.`,
      action: (
        <span className="flex shrink-0 gap-1.5">
          <button type="button" onClick={() => goTo("cartas")} className={small}>
            Ver
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => {
              if (window.confirm(`¿Tienes en la mano las ${stats.pending} copias? Quedan listas para salir.`)) {
                run("verify-all", { op: "verify", poolId: current.pool.id, ids: stats.pendingIds, verified: true });
              }
            }}
            className={`${small} bg-amber-400 text-amber-950`}
          >
            {busy === "verify-all" ? "…" : "Sí las tengo"}
          </button>
        </span>
      ),
    });
  }
  if (current.pool.soldOutAt && current.pool.status !== "ACTIVE") {
    rows.push({
      tone: "warn",
      text: `Se acabaron las cartas (${timeOf(current.pool.soldOutAt)}). Pon el producto en 0 en Palmstreet o agrega más.`,
      action: (
        <button type="button" onClick={() => goTo("agregar")} className={small}>
          Agregar
        </button>
      ),
    });
  }
  if (refunds) {
    rows.push({
      tone: "bad",
      text: `${refunds} sobre(s) sin carta por reembolsar.`,
      action: (
        <button type="button" onClick={() => goTo("ventas")} className={small}>
          Ver
        </button>
      ),
    });
  }
  if (health?.unhandled.length) {
    rows.push({
      tone: "bad",
      text: (
        <span className="flex flex-col gap-1">
          <span>
            {health.unhandled.length} compra(s) sin sorteo (llegaron con el pool pausado o cerrado). Al activar salen solas; si ya las
            reembolsaste, «Ignorar».
          </span>
          {showOrders
            ? health.unhandled.slice(0, 12).map((o) => (
                <span key={o.id} className="flex items-center gap-2 font-normal">
                  <span className="min-w-0 flex-1 truncate">
                    @{o.username} · {o.quantity}× {timeOf(o.createdAt)}
                  </span>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => run(`dismiss:${o.id}`, { op: "dismiss_order", orderId: o.id })}
                    className={small}
                  >
                    {busy === `dismiss:${o.id}` ? "…" : "Ignorar"}
                  </button>
                </span>
              ))
            : null}
        </span>
      ),
      action: (
        <button type="button" onClick={() => setShowOrders((v) => !v)} className={small}>
          {showOrders ? "Ocultar" : "Ver"}
        </button>
      ),
    });
  }
  if (health?.missedReveals) {
    rows.push({ tone: "warn", text: `${health.missedReveals} revelado(s) no se vieron en el stream (OBS cerrado): la carta sí es del comprador, avísale.` });
  }
  if (health?.stock?.state === "over") {
    const s = health.stock;
    rows.push({ tone: "bad", text: `Palmstreet tiene ${s.palmstreet} y quedan ${s.palmstreet - s.diff} cartas: baja el producto a ${s.palmstreet - s.diff}.` });
  }
  if (!rows.length) return null;
  return (
    <ul className="flex flex-col gap-1.5">
      {rows.map((a, i) => (
        <li
          key={i}
          className={`flex items-start gap-2 rounded-xl px-3 py-2 text-xs font-semibold ring-1 ${
            a.tone === "bad" ? "bg-rose-50 text-rose-900 ring-rose-200" : "bg-amber-50 text-amber-900 ring-amber-200"
          }`}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1">{a.text}</span>
          {a.action}
        </li>
      ))}
    </ul>
  );
}

/** Ajustes del pool: datos, interruptores del overlay (se guardan al tocarlos), videos y lo delicado. */
function PoolSettings({
  open,
  onClose,
  detail,
  settings,
  busy,
  run,
}: {
  open: boolean;
  onClose: () => void;
  detail: PoolDetail;
  settings: Settings | null;
  busy: string | null;
  run: Run;
}) {
  const { pool, draws, review } = detail;
  const [name, setName] = useState(pool.name);
  const [productMatch, setProductMatch] = useState(pool.productMatch);
  const [price, setPrice] = useState(String(pool.priceMxn));
  const [showVideos, setShowVideos] = useState(false);
  useEffect(() => {
    if (!open) return;
    setName(pool.name);
    setProductMatch(pool.productMatch);
    setPrice(String(pool.priceMxn));
  }, [open, pool.id, pool.name, pool.productMatch, pool.priceMxn]);
  const base = { op: "save_pool", id: pool.id, name: pool.name, productMatch: pool.productMatch, priceMxn: pool.priceMxn, showBoard: pool.showBoard, showShowcase: pool.showShowcase };
  const dirty = name !== pool.name || productMatch !== pool.productMatch || Number(price) !== pool.priceMxn;
  const videoCount = settings ? Object.keys(settings.videos).length : 0;
  const left = review.length; // lo que no ha salido (apartado en la carpeta)

  return (
    <BaseDrawer isOpen={open} onClose={onClose} desktopModal desktopMaxWidth="max-w-2xl" maxHeight="90vh">
      <div className="flex max-h-[calc(90dvh-2.25rem)] flex-col md:max-h-[calc(85vh-1rem)]" onPointerDown={(e) => e.stopPropagation()}>
        <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-3 pt-2">
          <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-950">
            <Settings2 className="h-4 w-4 text-zinc-500" /> Ajustes
          </h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700">
            ✕
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-5 pb-6">
          {/* En el overlay: un toque y queda */}
          <SettingsGroup title="En el overlay" hint="Se guarda al tocarlo.">
            <ToggleRow
              label="Videos de Ohara chan"
              hint={
                videoCount
                  ? settings?.videosEnabled
                    ? "Prendidos: tapan la cámara. Apágalos en un live normal."
                    : `${videoCount} video(s) listos. Para el live 24/7.`
                  : "Primero sube los videos (abajo)."
              }
              on={Boolean(settings?.videosEnabled)}
              busy={busy === "videos_enabled"}
              disabled={busy !== null || (!settings?.videosEnabled && !videoCount)}
              onToggle={(on) => run("videos_enabled", { op: "videos_enabled", enabled: on })}
            />
            <ToggleRow
              label="«Quedan N» en pantalla"
              hint="Cuántos sobres quedan y cuántos hits hay dentro."
              on={pool.showBoard}
              busy={busy === "toggle-board"}
              disabled={busy !== null}
              onToggle={(on) => run("toggle-board", { ...base, showBoard: on })}
            />
            <ToggleRow
              label="Carrusel «Puedes ganar»"
              hint="Las cartas del pool girando entre compras."
              on={pool.showShowcase}
              busy={busy === "toggle-showcase"}
              disabled={busy !== null}
              onToggle={(on) => run("toggle-showcase", { ...base, showShowcase: on })}
            />
          </SettingsGroup>

          <SettingsGroup title="Pool">
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                run("save", { ...base, name, productMatch, priceMxn: Number(price) });
              }}
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="flex flex-col gap-1 text-xs font-medium text-zinc-700">
                  Nombre (se ve en el stream)
                  <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-zinc-700">
                  Producto en Palmstreet contiene…
                  <input value={productMatch} onChange={(e) => setProductMatch(e.target.value)} className={inputClass} />
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-zinc-700">
                  Precio del sobre (MXN)
                  <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="numeric" className={inputClass} />
                </label>
              </div>
              {dirty ? (
                <button type="submit" disabled={busy !== null} className={`${btn} self-start bg-zinc-900 text-white hover:bg-zinc-800`}>
                  {busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Guardar cambios
                </button>
              ) : null}
            </form>
          </SettingsGroup>

          <SettingsGroup title={`Videos de Ohara chan${videoCount ? ` · ${videoCount}` : ""}`}>
            <button
              type="button"
              onClick={() => setShowVideos((v) => !v)}
              className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs font-semibold text-zinc-800 hover:border-zinc-300"
            >
              {showVideos ? "Ocultar videos" : "Subir o cambiar videos"}
              <ChevronDown className={`h-4 w-4 text-zinc-400 transition ${showVideos ? "rotate-180" : ""}`} />
            </button>
            {showVideos && settings ? <VideosSection settings={settings} busy={busy} run={run} /> : null}
          </SettingsGroup>

          <SettingsGroup title="Terminar con este pool">
            {pool.status !== "ACTIVE" && left ? (
              <DangerRow
                label={`Regresar ${left} carta(s) a la carpeta`}
                hint="Las que no salieron quedan libres en su lugar para venderlas o armar otro pool."
                busy={busy === "release-left"}
                disabled={busy !== null}
                onClick={() => {
                  if (window.confirm(`¿Regresar ${left} carta(s) a la carpeta? Salen de este pool.`)) run("release-left", { op: "release_left", poolId: pool.id });
                }}
                icon={<FolderOpen className="h-4 w-4" />}
              />
            ) : null}
            {pool.status !== "CLOSED" ? (
              <DangerRow
                label="Cerrar pool"
                hint="Deja de sacar cartas. El registro y los resultados se quedan."
                busy={busy === "close"}
                disabled={busy !== null}
                onClick={() => {
                  if (window.confirm("¿Cerrar este pool? Deja de sacar cartas; el registro se queda.")) run("close", { op: "status", poolId: pool.id, status: "CLOSED" });
                }}
                icon={<Square className="h-4 w-4" />}
              />
            ) : null}
            {!draws.length ? (
              <DangerRow
                label="Borrar pool"
                hint="Solo sin ventas. Las cartas regresan a la carpeta."
                busy={busy === "delete"}
                disabled={busy !== null}
                danger
                onClick={() => {
                  if (window.confirm("¿Borrar el pool y sus cartas?")) run("delete", { op: "delete_pool", poolId: pool.id });
                }}
                icon={<Trash2 className="h-4 w-4" />}
              />
            ) : null}
          </SettingsGroup>
        </div>
      </div>
    </BaseDrawer>
  );
}

function SettingsGroup({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex items-baseline gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
        {title}
        {hint ? <span className="font-normal normal-case tracking-normal text-zinc-400">{hint}</span> : null}
      </h3>
      {children}
    </section>
  );
}

function ToggleRow({
  label,
  hint,
  on,
  busy,
  disabled,
  onToggle,
}: {
  label: string;
  hint: string;
  on: boolean;
  busy: boolean;
  disabled: boolean;
  onToggle: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onToggle(!on)}
      className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3 text-left transition-colors hover:border-zinc-300 hover:bg-zinc-50/70 disabled:opacity-60"
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-medium text-zinc-950">{label}</span>
        <span className="text-xs text-zinc-500">{hint}</span>
      </span>
      {busy ? <Loader2 className="h-4 w-4 animate-spin text-zinc-400" /> : null}
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? "bg-emerald-600" : "bg-zinc-300"}`} aria-hidden>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-5" : "left-0.5"}`} />
      </span>
    </button>
  );
}

function DangerRow({
  label,
  hint,
  icon,
  busy,
  disabled,
  danger,
  onClick,
}: {
  label: string;
  hint: string;
  icon: React.ReactNode;
  busy: boolean;
  disabled: boolean;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex items-center gap-3 rounded-xl border bg-white p-3 text-left transition-colors hover:bg-zinc-50 disabled:opacity-60 ${
        danger ? "border-rose-200 text-rose-700 hover:bg-rose-50/50" : "border-zinc-200 text-zinc-800 hover:border-zinc-300"
      }`}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-xs text-zinc-500">{hint}</span>
      </span>
    </button>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center px-1 text-center sm:items-start sm:px-4 sm:text-left">
      <span className="text-[11px] font-medium text-zinc-500">{label}</span>
      <span className="truncate text-base font-semibold tabular-nums text-zinc-950 sm:text-lg">{value}</span>
      {hint ? <span className="hidden truncate text-[11px] text-zinc-500 sm:block">{hint}</span> : null}
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`h-2 w-2 rounded-full ${color}`} /> {label}
    </span>
  );
}

function Empty({ icon, title, body, action }: { icon: React.ReactNode; title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-6 py-12 text-center">
      <span className="text-zinc-300">{icon}</span>
      <p className="block text-sm font-semibold text-zinc-900">{title}</p>
      <p className="block max-w-sm text-xs text-zinc-500">{body}</p>
      {action}
    </div>
  );
}

/** Agregar cartas: desde una carpeta (inventario físico) o buscando en el catálogo. */
function LoadTab({ detail, busy, run }: { detail: PoolDetail; busy: string | null; run: Run }) {
  const [mode, setMode] = useState<"folder" | "search">("folder");
  if (detail.pool.status === "CLOSED") {
    return <Empty icon={<PackagePlus className="h-7 w-7" />} title="Este pool está cerrado" body="Crea un pool nuevo para agregar cartas." />;
  }
  return (
    <>
      <div className="flex w-full gap-1 rounded-lg border border-zinc-200 bg-white p-1 sm:w-fit">
        {(
          [
            ["folder", "Desde una carpeta", <FolderOpen key="f" className="h-3.5 w-3.5" />],
            ["search", "Buscar en el catálogo", <Search key="s" className="h-3.5 w-3.5" />],
          ] as const
        ).map(([key, label, icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setMode(key)}
            className={`flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors sm:flex-none ${
              mode === key ? "bg-zinc-900 text-white" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
            }`}
          >
            {icon} {label}
          </button>
        ))}
      </div>
      {mode === "folder" ? (
        <FolderAdd poolId={detail.pool.id} priceMxn={detail.pool.priceMxn} run={run} busy={busy} />
      ) : (
        <AddCards poolId={detail.pool.id} rate={detail.rate} run={run} busy={busy} />
      )}
    </>
  );
}

/** Las cartas del pool: filtro por nivel, buscador y confirmar las repetidas ahí mismo. */
function CardsTab({
  detail,
  stats,
  busy,
  run,
  goTo,
}: {
  detail: PoolDetail;
  stats: PoolStats;
  busy: string | null;
  run: Run;
  goTo: (tab: TabKey) => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Tier | "all" | "left" | "pending">(stats.pending ? "pending" : "all");
  const { cards, pool } = detail;
  useEffect(() => {
    if (!stats.pending && filter === "pending") setFilter("all");
  }, [stats.pending, filter]);
  if (!cards.length) {
    return (
      <Empty
        icon={<LayoutGrid className="h-8 w-8" />}
        title="Aún no hay cartas"
        body="Agrégalas desde tu carpeta (inventario físico) o búscalas en el catálogo."
        action={
          pool.status !== "CLOSED" ? (
            <button type="button" onClick={() => goTo("agregar")} className={`${btn} mt-2 bg-zinc-900 text-white hover:bg-zinc-800`}>
              <PackagePlus className="h-3.5 w-3.5" /> Agregar cartas
            </button>
          ) : null
        }
      />
    );
  }
  const q = query.trim().toLowerCase();
  const shown = cards.filter(
    (c) =>
      (filter === "all" ||
        (filter === "left" ? c.available.length > 0 : filter === "pending" ? c.pending.length > 0 : c.tier === filter)) &&
      (!q || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q))
  );
  const chips: [typeof filter, string][] = [
    ...(stats.pending ? ([["pending", `Por confirmar (${cards.filter((c) => c.pending.length).length})`]] as [typeof filter, string][]) : []),
    ["all", `Todas (${cards.length})`],
    ["left", `Quedan (${cards.filter((c) => c.available.length).length})`],
    ["hit", `Hits (${cards.filter((c) => c.tier === "hit").length})`],
    ["good", `Buenas (${cards.filter((c) => c.tier === "good").length})`],
    ["normal", `Normales (${cards.filter((c) => c.tier === "normal").length})`],
  ];
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nombre o código" className={`${inputClass} pl-9`} />
        </div>
        <div className="-mx-4 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
          {chips.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`h-8 shrink-0 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                filter === key
                  ? key === "pending"
                    ? "border-amber-300 bg-amber-100 text-amber-900"
                    : "border-zinc-900 bg-zinc-900 text-white"
                  : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-950"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {filter === "pending" ? (
        <StudioBanner tone="warning">
          Estas cartas están en más de un lugar de la carpeta (o las agregaste sin carpeta). Revisa que tengas cada copia en la mano y toca
          «La tengo». Si una no está, quítala con «−1».
        </StudioBanner>
      ) : null}
      {!shown.length ? <p className="block py-6 text-center text-sm text-zinc-400">Nada con ese filtro.</p> : null}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
        {shown.map((card) => (
          <CardTile key={card.key} card={card} poolId={pool.id} run={run} busy={busy} />
        ))}
      </div>
    </section>
  );
}

/** Registro de ventas: lo que le salió a cada quien, con buscador. */
function SalesTab({ draws, busy, run }: { draws: DrawRow[]; busy: string | null; run: Run }) {
  const [hideTests, setHideTests] = useState(true);
  const [query, setQuery] = useState("");
  const [onlyRefund, setOnlyRefund] = useState(false);
  const q = query.trim().toLowerCase().replace(/^@/, "");
  const base = hideTests ? draws.filter((d) => !isTest(d)) : draws;
  const shown = base.filter(
    (d) =>
      (!onlyRefund || needsRefund(d)) &&
      (!q ||
        d.username.toLowerCase().includes(q) ||
        (d.cardName ?? "").toLowerCase().includes(q) ||
        (d.cardCode ?? "").toLowerCase().includes(q) ||
        (d.orderNumber ?? "").toLowerCase().includes(q))
  );
  const delivered = base.filter((d) => d.cardName && !d.returnedAt);
  const buyers = new Set(delivered.map((d) => d.username)).size;
  const value = delivered.reduce((sum, d) => sum + (d.valueMxn ?? 0), 0);
  const refunds = base.filter(needsRefund).length;
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4">
      <div className="grid grid-cols-3 divide-x divide-zinc-200 rounded-lg border border-zinc-200/80 bg-zinc-50 py-2.5">
        <Kpi label="Sobres" value={`${delivered.length}`} hint={refunds ? `${refunds} sin carta` : undefined} />
        <Kpi label="Compradores" value={`${buyers}`} />
        <Kpi label="Valor" value={money(value)} hint="entregado" />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Usuario, carta, código u orden" className={`${inputClass} pl-9`} />
        </div>
        <div className="flex flex-wrap gap-3">
          {refunds ? (
            <label className="flex items-center gap-1.5 text-xs font-medium text-rose-700">
              <input type="checkbox" checked={onlyRefund} onChange={(e) => setOnlyRefund(e.target.checked)} className="accent-rose-600" />
              Solo por reembolsar ({refunds})
            </label>
          ) : null}
          <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-600">
            <input type="checkbox" checked={hideTests} onChange={(e) => setHideTests(e.target.checked)} className="accent-zinc-900" />
            Ocultar pruebas
          </label>
        </div>
      </div>
      {!shown.length ? (
        <p className="block py-6 text-center text-sm text-zinc-400">{base.length ? "Nada con esa búsqueda." : "Todavía no sale ninguna carta."}</p>
      ) : null}
      <ol className="flex flex-col gap-1.5">
        {shown.map((draw) => (
          <DrawItem key={draw.id} draw={draw} busy={busy} run={run} />
        ))}
      </ol>
    </section>
  );
}

/**
 * Lista de empaque, en dos pasos:
 *   1. «Sacar de la carpeta»: todas las cartas por empacar en el orden de la
 *      carpeta (página → fila → columna): la recorres UNA vez.
 *   2. «Por comprador»: el sobre de cada quien; «Empacar todo» de un toque.
 */
function PackingTab({ draws, busy, run }: { draws: DrawRow[]; busy: string | null; run: Run }) {
  const all = useMemo(() => toPackOf(draws), [draws]);
  const [mode, setMode] = useState<"route" | "buyer">("route");
  const [onlyPending, setOnlyPending] = useState(true);
  const [query, setQuery] = useState("");
  if (!all.length) {
    return (
      <Empty
        icon={<Package className="h-8 w-8" />}
        title="Nada que empacar todavía"
        body="Cuando salgan cartas, aquí las sacas de la carpeta en orden y las separas por comprador."
      />
    );
  }
  const packed = all.filter((d) => d.packedAt).length;
  const q = query.trim().toLowerCase().replace(/^@/, "");
  const match = (d: DrawRow) =>
    !q || d.username.toLowerCase().includes(q) || (d.cardCode ?? "").toLowerCase().includes(q) || (d.cardName ?? "").toLowerCase().includes(q);
  const visible = all.filter((d) => (!onlyPending || !d.packedAt) && match(d));
  const pct = Math.round((packed / all.length) * 100);
  const toggle = (d: DrawRow) => run(`pack${d.id}`, { op: "pack", drawId: d.id, packed: !d.packedAt });

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4">
      {/* Avance */}
      <div className="flex items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-semibold text-zinc-950">
              {packed === all.length ? "¡Todo empacado! 🎉" : `${packed} de ${all.length} empacadas`}
            </span>
            <span className="text-xs font-medium text-zinc-500">{new Set(all.map((d) => d.username)).size} compradores</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100">
            <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex gap-1 rounded-lg bg-zinc-100 p-0.5">
          {(
            [
              ["route", "1 · Sacar de la carpeta", <FolderOpen key="r" className="h-3.5 w-3.5" />],
              ["buyer", "2 · Por comprador", <Package key="b" className="h-3.5 w-3.5" />],
            ] as const
          ).map(([key, label, icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              className={`flex h-8 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors sm:flex-none ${
                mode === key ? "bg-white text-zinc-950 shadow-sm" : "text-zinc-600 hover:text-zinc-950"
              }`}
            >
              {icon} {label}
            </button>
          ))}
        </div>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Usuario o código" className={`${inputClass} pl-9`} />
        </div>
        <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-600">
          <input type="checkbox" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} className="accent-zinc-900" />
          Solo pendientes
        </label>
      </div>

      {!visible.length ? (
        <p className="block py-8 text-center text-sm font-medium text-emerald-700">{q ? "Nada con esa búsqueda." : "Nada pendiente aquí. ✓"}</p>
      ) : mode === "route" ? (
        <PackRoute draws={visible} busy={busy} onToggle={toggle} />
      ) : (
        <PackByBuyer draws={visible} all={all} busy={busy} run={run} onToggle={toggle} />
      )}
    </section>
  );
}

/** Orden de la carpeta: carpeta → página → fila → columna; las que no tienen lugar, al final. */
const bySpot = (a: DrawRow, b: DrawRow) => {
  const x = a.spots[0];
  const y = b.spots[0];
  if (!x || !y) return (x ? 0 : 1) - (y ? 0 : 1);
  return (
    x.listName.localeCompare(y.listName) ||
    (x.page ?? 9999) - (y.page ?? 9999) ||
    (x.row ?? 99) - (y.row ?? 99) ||
    (x.column ?? 99) - (y.column ?? 99)
  );
};

/** Paso 1: en el orden de la carpeta, agrupado por página. */
function PackRoute({ draws, busy, onToggle }: { draws: DrawRow[]; busy: string | null; onToggle: (d: DrawRow) => void }) {
  const groups = useMemo(() => {
    const m = new Map<string, DrawRow[]>();
    for (const d of [...draws].sort(bySpot)) {
      const s = d.spots[0];
      const key = s ? `${s.listName} · página ${s.page ?? "?"}` : "Sin lugar en carpeta";
      m.set(key, [...(m.get(key) ?? []), d]);
    }
    return Array.from(m.entries());
  }, [draws]);
  return (
    <div className="flex flex-col gap-3">
      {groups.map(([page, list]) => (
        <div key={page} className="flex flex-col gap-1.5">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-700">
            📖 {page} <span className="font-medium text-zinc-400">· {list.length}</span>
          </h4>
          <div className="grid grid-cols-1 gap-1.5 lg:grid-cols-2">
            {list.map((d) => (
              <PackRow key={d.id} draw={d} busy={busy === `pack${d.id}`} disabled={busy !== null} onToggle={() => onToggle(d)} showBuyer />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Paso 2: el sobre de cada comprador. */
function PackByBuyer({
  draws,
  all,
  busy,
  run,
  onToggle,
}: {
  draws: DrawRow[];
  all: DrawRow[];
  busy: string | null;
  run: Run;
  onToggle: (d: DrawRow) => void;
}) {
  const buyers = useMemo(() => {
    const m = new Map<string, DrawRow[]>();
    for (const d of [...draws].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) m.set(d.username, [...(m.get(d.username) ?? []), d]);
    return Array.from(m.entries());
  }, [draws]);
  return (
    <div className="grid grid-cols-1 items-start gap-2 lg:grid-cols-2">
      {buyers.map(([user, list]) => {
        const mine = all.filter((d) => d.username === user);
        const done = mine.filter((d) => d.packedAt).length;
        const pending = mine.filter((d) => !d.packedAt);
        const value = mine.reduce((sum, d) => sum + (d.valueMxn ?? 0), 0);
        const key = `packall:${user}`;
        const avatar = mine.find((d) => d.avatarUrl)?.avatarUrl;
        return (
          <div key={user} className={`flex min-w-0 flex-col gap-2 rounded-xl border p-3 ${done === mine.length ? "border-emerald-200 bg-emerald-50/50" : "border-zinc-200 bg-zinc-50/70"}`}>
            <div className="flex items-center gap-2">
              {avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatar} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
              ) : (
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-zinc-200 text-xs font-semibold text-zinc-700">
                  {user.slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold text-zinc-950">@{user}</span>
                <span className="text-[11px] font-medium text-zinc-500">
                  {done}/{mine.length} empacadas · {money(value)}
                </span>
              </span>
              {pending.length ? (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => run(key, { op: "pack", drawIds: pending.map((d) => d.id), packed: true })}
                  className={`${btn} h-8 bg-zinc-900 text-xs text-white hover:bg-zinc-800`}
                >
                  {busy === key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Empacar todo
                </button>
              ) : (
                <span className="flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /> Listo
                </span>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              {[...list].sort(bySpot).map((d) => (
                <PackRow key={d.id} draw={d} busy={busy === `pack${d.id}`} disabled={busy !== null} onToggle={() => onToggle(d)} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Una carta por empacar: toda la fila es el botón (dedo grande, en el celular). */
function PackRow({
  draw: d,
  busy,
  disabled,
  onToggle,
  showBuyer,
}: {
  draw: DrawRow;
  busy: boolean;
  disabled: boolean;
  onToggle: () => void;
  showBuyer?: boolean;
}) {
  const s = d.spots[0];
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onToggle}
      className={`flex w-full items-center gap-2.5 rounded-lg border bg-white p-2 text-left transition-colors active:scale-[0.99] ${
        d.packedAt ? "border-emerald-300 opacity-60" : "border-zinc-200 hover:border-zinc-400"
      }`}
    >
      <span
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-md border ${
          d.packedAt ? "border-emerald-600 bg-emerald-600 text-white" : "border-zinc-300 bg-white text-transparent"
        }`}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin text-zinc-400" /> : <Check className="h-4 w-4" />}
      </span>
      {d.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={d.imageUrl} alt="" className="h-16 w-[46px] shrink-0 rounded object-cover" loading="lazy" />
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-xs font-semibold tracking-wide text-white">{d.cardCode}</span>
          {d.tier !== "normal" ? (
            <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${TIER_META[d.tier].className}`}>{TIER_META[d.tier].label}</span>
          ) : null}
        </span>
        <span className="truncate text-xs font-medium text-zinc-900">
          {d.cardName}
          {d.alternateArt ? ` · ${d.alternateArt}` : ""}
        </span>
        {showBuyer ? <span className="truncate text-[11px] font-medium text-zinc-600">→ @{d.username}</span> : null}
      </span>
      {/* El lugar, grande: es lo que buscas con la carpeta en la mano. */}
      {s ? (
        <span className="flex shrink-0 flex-col items-center rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-zinc-900">
          <span className="text-[9px] font-medium uppercase tracking-wide text-zinc-500">Pág</span>
          <span className="text-base font-semibold leading-none tabular-nums">{s.page ?? "?"}</span>
          <span className="text-[10px] font-medium tabular-nums text-zinc-600">
            F{s.row ?? "?"} · C{s.column ?? "?"}
          </span>
        </span>
      ) : (
        <span className="shrink-0 rounded-md bg-zinc-100 px-2 py-1 text-[10px] font-medium text-zinc-500">Sin carpeta</span>
      )}
    </button>
  );
}

function PoolForm({
  pool,
  busy,
  onSave,
  onCancel,
}: {
  pool?: PoolRow;
  busy: boolean;
  onCancel?: () => void;
  onSave: (values: { id?: number; name: string; productMatch: string; priceMxn: number; showBoard: boolean; showShowcase: boolean }) => void;
}) {
  const [name, setName] = useState(pool?.name ?? "Mystery Pack");
  const [productMatch, setProductMatch] = useState(pool?.productMatch ?? "Mystery");
  const [price, setPrice] = useState(String(pool?.priceMxn ?? 100));
  const [showBoard, setShowBoard] = useState(pool?.showBoard ?? true);
  const [showShowcase, setShowShowcase] = useState(pool?.showShowcase ?? true);
  return (
    <form
      className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ id: pool?.id, name, productMatch, priceMxn: Number(price), showBoard, showShowcase });
      }}
    >
      <h2 className="text-sm font-semibold text-zinc-950">{pool ? "Ajustes del pool" : "Nuevo pool"}</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-xs font-medium text-zinc-700">
          Nombre (se ve en el stream)
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-zinc-700">
          El producto en Palmstreet contiene…
          <input value={productMatch} onChange={(e) => setProductMatch(e.target.value)} className={inputClass} placeholder="Mystery Pack" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-zinc-700">
          Precio del sobre (MXN)
          <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="numeric" className={inputClass} />
        </label>
      </div>
      <label className="flex items-center gap-2 text-xs font-medium text-zinc-700">
        <input type="checkbox" checked={showBoard} onChange={(e) => setShowBoard(e.target.checked)} className="h-4 w-4 accent-zinc-900" />
        Mostrar «quedan N» en el overlay (para el live 24/7)
      </label>
      <label className="flex items-center gap-2 text-xs font-medium text-zinc-700">
        <input type="checkbox" checked={showShowcase} onChange={(e) => setShowShowcase(e.target.checked)} className="h-4 w-4 accent-zinc-900" />
        Carrusel «Puedes ganar» en el overlay (las cartas que quedan, girando entre compras)
      </label>
      <p className="block text-xs text-zinc-500">
        Cuenta toda orden cuyo producto contenga ese texto (sin importar mayúsculas ni acentos), hecha después de activar el pool. Cada
        sobre de la orden = 1 carta.
      </p>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={`${btn} bg-zinc-900 text-white hover:bg-zinc-800`}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} {pool ? "Guardar" : "Crear pool"}
        </button>
        {onCancel ? (
          <button type="button" onClick={onCancel} className={`${btn} border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50`}>
            Cancelar
          </button>
        ) : null}
      </div>
    </form>
  );
}

/** Una fila del registro; al tocarla se abren todos los datos de la compra. */
function DrawItem({
  draw,
  busy,
  run,
}: {
  draw: DrawRow;
  busy: string | null;
  run: (key: string, body: Record<string, unknown>) => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const o = draw.order;
  const copy = async () => {
    const lines = [
      `Comprador: @${draw.username}${o?.buyerId ? ` (id ${o.buyerId})` : ""}`,
      `Orden: ${draw.orderNumber ?? `#${draw.orderId}`}${o ? ` · ${o.quantity}× «${o.productName}»${o.price ? ` · ${o.price}` : ""}` : ""}`,
      `Sobre: ${draw.packIndex + 1}${o ? ` de ${o.quantity}` : ""}`,
      `Carta: ${draw.cardName ? `${draw.cardCode} · ${draw.cardName}${draw.alternateArt ? ` (${draw.alternateArt})` : ""}` : "sin carta (reembolso)"}${draw.valueMxn != null ? ` · ${money(draw.valueMxn)} MXN` : ""}`,
      ...draw.spots.map((sp) => `En la carpeta: ${spotText(sp)}`),
      `Compra: ${timeFull(o?.createdAt ?? draw.createdAt)}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* sin portapapeles */
    }
  };
  return (
    <li className={`flex flex-col rounded-xl border border-zinc-200/80 bg-zinc-50/70 ${draw.returnedAt ? "opacity-60" : ""}`}>
      <div className="flex items-center gap-2.5 px-3 py-2">
        {draw.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={draw.imageUrl} alt="" className="h-12 w-[34px] shrink-0 rounded object-cover" loading="lazy" />
        ) : (
          <span className="flex h-12 w-[34px] shrink-0 items-center justify-center rounded bg-zinc-200 text-xs text-zinc-500">?</span>
        )}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-semibold text-zinc-900">
            @{draw.username}
            {draw.liveId === "sandbox-local" ? <span className="ml-1.5 rounded bg-amber-100 px-1 py-0.5 text-[10px] font-semibold text-amber-800">PRUEBA</span> : null}
          </span>
          <span className="truncate text-xs text-zinc-600">
            {draw.cardName
              ? `${draw.cardCode} · ${draw.cardName}`
              : draw.returnReason === "ignorada"
                ? "Compra sin sorteo (pool pausado): resuelta a mano"
                : "⚠️ Sin carta: el pool estaba vacío"}
            {draw.valueMxn != null ? ` · ${money(draw.valueMxn)}` : ""}
          </span>
          <span className="truncate text-[11px] text-zinc-400">
            {timeOf(draw.createdAt)}
            {draw.orderNumber ? ` · orden ${draw.orderNumber}` : ` · orden #${draw.orderId}`}
            {draw.packIndex ? ` · sobre ${draw.packIndex + 1}` : ""}
            {draw.spots[0] && !draw.returnedAt
              ? ` · 📍 pág. ${draw.spots[0].page ?? "?"} fila ${draw.spots[0].row ?? "?"} col. ${draw.spots[0].column ?? "?"}`
              : ""}
            {draw.returnedAt
              ? draw.returnReason === "ignorada"
                ? " · ignorada"
                : draw.returnReason === "reembolsada"
                  ? " · reembolsada"
                  : draw.returnReason === "cancelada"
                    ? " · orden cancelada: regresó sola al pool"
                    : " · devuelta al pool"
              : ""}
          </span>
        </span>
        {draw.voided && !draw.returnedAt ? (
          <span className="shrink-0 rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">CANCELADA</span>
        ) : null}
        <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${TIER_META[draw.tier].className}`}>
          {TIER_META[draw.tier].label}
        </span>
        {!draw.returnedAt && draw.cardName ? (
          <button
            type="button"
            disabled={busy !== null}
            title="Devolver la carta al pool (orden cancelada o error)"
            onClick={() => {
              if (window.confirm(`¿Regresar ${draw.cardName} al pool? El registro queda marcado como devuelto.`)) {
                run(`return${draw.id}`, { op: "return_draw", drawId: draw.id });
              }
            }}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
          >
            {busy === `return${draw.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
          </button>
        ) : null}
        {!draw.returnedAt && !draw.cardName ? (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => {
              if (window.confirm(`¿Ya le reembolsaste a @${draw.username}?`)) run(`return${draw.id}`, { op: "return_draw", drawId: draw.id });
            }}
            className="shrink-0 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
          >
            {busy === `return${draw.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Reembolsado"}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          title={open ? "Ocultar detalles" : "Ver todos los datos de la compra"}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
        >
          <ChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} />
        </button>
      </div>
      {open ? (
        <div className="grid grid-cols-1 gap-2 border-t border-zinc-200/80 px-3 py-2.5 sm:grid-cols-2">
          <Detail label="Comprador">
            @{draw.username}
            {o?.firstPurchase ? <span className="ml-1 rounded bg-sky-100 px-1 text-[10px] font-semibold text-sky-700">1ª COMPRA</span> : null}
            {o?.buyerId ? <span className="block text-[11px] font-normal text-zinc-400">id Palmstreet {o.buyerId}</span> : null}
          </Detail>
          <Detail label="Orden">
            {draw.orderNumber ?? "sin número"} <span className="font-normal text-zinc-400">(#{draw.orderId})</span>
            {o?.externalOrderId ? <span className="block text-[11px] font-normal text-zinc-400">id {o.externalOrderId}</span> : null}
          </Detail>
          <Detail label="Compró">
            {o ? `${o.quantity}× «${o.productName}»` : "—"}
            <span className="block text-[11px] font-normal text-zinc-500">
              Pagó {o?.price ?? "—"} · este es el sobre {draw.packIndex + 1}
              {o ? ` de ${o.quantity}` : ""}
            </span>
          </Detail>
          <Detail label="Pago y estado en Palmstreet">
            {o?.paymentStatus ? (PAYMENT_LABEL[o.paymentStatus] ?? o.paymentStatus) : "—"}
            {" · "}
            {o?.platformStatus ? (PLATFORM_LABEL[o.platformStatus] ?? o.platformStatus) : "—"}
            {draw.voided ? <span className="ml-1 font-semibold text-rose-600">CANCELADA</span> : null}
            <span className="block text-[11px] font-normal text-zinc-500">
              Fila: {o ? (QUEUE_LABEL[o.queueStatus] ?? o.queueStatus) : "—"}
              {o?.origin === "backfill" ? " · recuperada de la lista de órdenes" : ""}
            </span>
          </Detail>
          <Detail label="Le salió">
            {draw.cardName ? `${draw.cardCode} · ${draw.cardName}` : "Sin carta (reembolso)"}
            <span className="block text-[11px] font-normal text-zinc-500">
              {[draw.rarity, draw.alternateArt].filter(Boolean).join(" · ") || "—"}
              {draw.valueMxn != null ? ` · vale ${money(draw.valueMxn)} MXN` : ""}
              {` · ${TIER_META[draw.tier].label}`}
            </span>
          </Detail>
          <Detail label="Dónde está la carta">
            {draw.spots.length ? (
              draw.spots.map((sp, i) => (
                <span key={i} className="block">
                  {spotText(sp)}
                </span>
              ))
            ) : (
              <span className="font-normal text-zinc-400">No está reservada en una carpeta</span>
            )}
            {draw.spots.length > 1 ? (
              <span className="block text-[11px] font-normal text-zinc-400">Hay varias copias: cualquiera sirve.</span>
            ) : null}
          </Detail>
          <Detail label="Horas">
            Compra: {timeFull(o?.createdAt ?? draw.createdAt)}
            <span className="block text-[11px] font-normal text-zinc-500">
              Revelado: {timeFull(draw.revealAt)}
              {" · "}
              {draw.shownAt ? `OBS lo mostró ${timeFull(draw.shownAt)}` : "OBS no ha confirmado que se vio"}
              {draw.replays ? ` · repetido ${draw.replays}×` : ""}
            </span>
          </Detail>
          <Detail label="Live">
            <span className="break-all">{draw.liveId ?? "—"}</span>
          </Detail>
          <button
            type="button"
            onClick={copy}
            className="flex h-8 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-100 sm:col-span-2"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copiado" : "Copiar datos de la compra"}
          </button>
        </div>
      ) : null}
    </li>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5">
      <span className="text-[10px] font-medium uppercase tracking-wide text-zinc-400">{label}</span>
      <span className="text-xs font-medium text-zinc-900">{children}</span>
    </div>
  );
}

/**
 * Revisión física: cada copia que aún no sale, en el orden de la carpeta. Una
 * copia sin revisar NO sale en sorteos y el pool no se activa con pendientes.
 */
const FOLDER_STATE: Record<FolderCard["state"], { label: string; className: string }> = {
  libre: { label: "Libre", className: "bg-emerald-100 text-emerald-700" },
  apartada: { label: "Apartada", className: "bg-amber-100 text-amber-800" },
  vendida: { label: "Vendida", className: "bg-slate-200 text-slate-600" },
  falta: { label: "Falta", className: "bg-slate-200 text-slate-600" },
  en_pool: { label: "En un pool", className: "bg-violet-100 text-violet-700" },
  varias: { label: "Varias en un lugar", className: "bg-rose-100 text-rose-700" },
};

/**
 * Armar el pool desde la carpeta (el inventario físico): cada fila es UNA
 * copia en su lugar. Filtros (página, valor, nivel, texto), selección una por
 * una o masiva, «Armar automático» (sobres + valor total + hits) y la cuenta en
 * vivo de lo que se va a regalar contra lo que entra. Al agregar se aparta en
 * la carpeta («Reservada para …») y entra lista para salir; solo si la misma
 * carta queda 2+ veces en el pool hay que confirmarla en la mano. Cuando sale
 * en un sobre, la carpeta la marca vendida sola.
 */
type FolderData = { list: { id: number; name: string }; cards: FolderCard[] };
/** Como inputClass pero sin ancho completo (para filas con varios campos). */
const fieldClass = inputClass.replace("w-full ", "");
type SortKey = "spot" | "value_desc" | "value_asc";
const SHOW_STEP = 120;

function FolderAdd({
  poolId,
  priceMxn,
  run,
  busy,
}: {
  poolId: number;
  priceMxn: number;
  run: (key: string, body: Record<string, unknown>) => Promise<unknown>;
  busy: string | null;
}) {
  const [folders, setFolders] = useState<{ id: number; name: string; cards: number }[]>([]);
  const [folder, setFolder] = useState(() => {
    if (typeof window === "undefined") return "282";
    return new URLSearchParams(window.location.search).get("folder") || window.localStorage.getItem("mystery-folder") || "282";
  });
  const [data, setData] = useState<FolderData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [reload, setReload] = useState(0);
  // Filtros
  const [query, setQuery] = useState("");
  const [pageFrom, setPageFrom] = useState("");
  const [pageTo, setPageTo] = useState("");
  const [minMxn, setMinMxn] = useState("");
  const [maxMxn, setMaxMxn] = useState("");
  const [tiers, setTiers] = useState<Set<Tier>>(new Set<Tier>(["hit", "good", "normal"]));
  const [onlyFree, setOnlyFree] = useState(true);
  const [onlyPicked, setOnlyPicked] = useState(false);
  const [sort, setSort] = useState<SortKey>("spot");
  const [shown, setShown] = useState(SHOW_STEP);
  // Armar automático
  const [autoOpen, setAutoOpen] = useState(false);
  const [autoCount, setAutoCount] = useState("50");
  const [autoTarget, setAutoTarget] = useState(String(Math.round(50 * priceMxn * 0.7)));
  const [autoHits, setAutoHits] = useState("10");
  const [autoTop, setAutoTop] = useState("");
  const [autoNotes, setAutoNotes] = useState<string[]>([]);

  useEffect(() => {
    api<{ folders: { id: number; name: string; cards: number }[] }>(undefined, "folders=1")
      .then((out) => setFolders(out.folders))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const id = folder.trim();
    if (!/^\d+$/.test(id)) {
      setData(null);
      return;
    }
    let alive = true;
    setLoading(true);
    setError(null);
    api<FolderData>(undefined, `folder=${id}`)
      .then((out) => {
        if (!alive) return;
        setData(out);
        window.localStorage.setItem("mystery-folder", id);
      })
      .catch((e) => alive && (setData(null), setError((e as Error).message)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [folder, reload]);

  // Viene del botón «Armar Mystery» de la carpeta (#armar): bajar hasta aquí una vez.
  const sectionRef = useRef<HTMLElement>(null);
  const scrolled = useRef(false);
  useEffect(() => {
    if (!data || scrolled.current || typeof window === "undefined" || window.location.hash !== "#armar") return;
    scrolled.current = true;
    sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [data]);

  const tierOf = useCallback((c: FolderCard) => tierOfCard(c, priceMxn), [priceMxn]);
  // La misma carta en varios lugares de la carpeta: ¿de verdad hay tantas?
  const copiesOf = useMemo(() => {
    const m = new Map<number, number>();
    for (const c of data?.cards ?? []) if (c.state !== "vendida") m.set(c.cardId, (m.get(c.cardId) ?? 0) + 1);
    return m;
  }, [data]);
  const byId = useMemo(() => new Map((data?.cards ?? []).map((c) => [c.listCardId, c])), [data]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const num = (v: string) => (v.trim() === "" ? null : Number(v));
    const [pf, pt, mn, mx] = [num(pageFrom), num(pageTo), num(minMxn), num(maxMxn)];
    const list = (data?.cards ?? []).filter((c) => {
      if (onlyPicked && !picked.has(c.listCardId)) return false;
      if (onlyFree && c.state !== "libre") return false;
      if (q && !c.code.toLowerCase().includes(q) && !c.name.toLowerCase().includes(q)) return false;
      if (pf != null && (c.page ?? 0) < pf) return false;
      if (pt != null && (c.page ?? 0) > pt) return false;
      if (mn != null && (c.valueMxn ?? 0) < mn) return false;
      if (mx != null && (c.valueMxn ?? Infinity) > mx) return false;
      return tiers.has(tierOf(c));
    });
    if (sort === "value_desc") list.sort((a, b) => (b.valueMxn ?? -1) - (a.valueMxn ?? -1));
    else if (sort === "value_asc") list.sort((a, b) => (a.valueMxn ?? Infinity) - (b.valueMxn ?? Infinity));
    return list;
  }, [data, query, pageFrom, pageTo, minMxn, maxMxn, tiers, onlyFree, onlyPicked, picked, sort, tierOf]);

  useEffect(() => setShown(SHOW_STEP), [query, pageFrom, pageTo, minMxn, maxMxn, tiers, onlyFree, onlyPicked, sort, folder]);

  const pickedCards = useMemo(() => Array.from(picked).map((id) => byId.get(id)).filter((c): c is FolderCard => !!c), [picked, byId]);
  const sum = useMemo(() => summarize(pickedCards, priceMxn), [pickedCards, priceMxn]);
  const freeFiltered = filtered.filter((c) => c.state === "libre");
  const freeTotal = (data?.cards ?? []).filter((c) => c.state === "libre").length;
  const pickedDupes = useMemo(() => {
    const m = new Map<number, number>();
    for (const c of pickedCards) m.set(c.cardId, (m.get(c.cardId) ?? 0) + 1);
    return Array.from(m.values()).filter((n) => n > 1).length;
  }, [pickedCards]);

  const toggle = (id: number) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleTier = (t: Tier) =>
    setTiers((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next.size ? next : prev;
    });

  const suggest = () => {
    // Sobre lo que pasa los filtros (p. ej. solo ciertas páginas), siempre libres.
    const out = suggestMysteryPool(freeFiltered, {
      count: Number(autoCount) || 0,
      targetMxn: Number(autoTarget) || 0,
      hits: Number(autoHits) || 0,
      priceMxn,
      topPrizeMaxMxn: autoTop.trim() ? Number(autoTop) : null,
    });
    setPicked(new Set(out.ids));
    setAutoNotes(out.notes);
    setOnlyPicked(true);
    setSort("value_desc");
  };

  const add = async () => {
    const out = await run("folder-add", { op: "add_from_list", poolId, listCardIds: Array.from(picked) });
    if (out) {
      setPicked(new Set());
      setOnlyPicked(false);
      setAutoNotes([]);
      setReload((n) => n + 1);
    }
  };

  const tierChip: Record<Tier, { label: string; on: string }> = {
    hit: { label: "🔥 Hits", on: "border-amber-300 bg-amber-100 text-amber-950" },
    good: { label: "✨ Buenas", on: "border-sky-200 bg-sky-50 text-sky-900" },
    normal: { label: "Normales", on: "border-zinc-900 bg-zinc-900 text-white" },
  };

  return (
    <section ref={sectionRef} id="armar" className="flex scroll-mt-20 flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4">
      <h3 className="flex flex-col gap-0.5">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-zinc-950">
          <FolderOpen className="h-4 w-4 text-zinc-400" /> Armar desde la carpeta
        </span>
        <span className="text-xs text-zinc-500">
          Tu carpeta es el inventario: cada fila es una carta física en su lugar. Al agregarla se aparta ahí y queda lista para salir (si la
          misma carta queda repetida en el pool, te pide confirmarla). Cuando sale en un sobre, la carpeta la marca vendida sola.
        </span>
      </h3>

      {/* Carpeta */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={folders.some((f) => String(f.id) === folder) ? folder : ""}
          onChange={(e) => {
            if (!e.target.value) return;
            setFolder(e.target.value);
            setPicked(new Set());
          }}
          className={`${fieldClass} min-w-0 flex-1 sm:w-80 sm:flex-none`}
        >
          <option value="">{folders.length ? "Elige una carpeta…" : "Carpeta (id) →"}</option>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} · {f.cards} cartas
            </option>
          ))}
        </select>
        <input
          value={folder}
          onChange={(e) => {
            setFolder(e.target.value);
            setPicked(new Set());
          }}
          inputMode="numeric"
          placeholder="id"
          className={`${fieldClass} w-20`}
          aria-label="Id de la carpeta"
        />
        {data ? (
          <a href={`/lists/${data.list.id}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs font-medium text-zinc-700 underline decoration-zinc-300 underline-offset-2 hover:text-zinc-950">
            Abrir «{data.list.name}» <ExternalLink className="h-3 w-3" />
          </a>
        ) : null}
        {loading ? <Loader2 className="h-4 w-4 animate-spin text-zinc-400" /> : null}
      </div>
      {error ? <p className="block text-xs font-medium text-rose-600">{error}</p> : null}

      {data ? (
        <>
          {/* Armar automático */}
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 p-3.5">
            <button type="button" onClick={() => setAutoOpen((v) => !v)} className="flex w-full items-center justify-between gap-2 text-left">
              <span className="flex flex-col">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-zinc-950">
                  <Sparkles className="h-4 w-4 text-zinc-500" /> Armar automático
                </span>
                <span className="text-xs text-zinc-500">
                  Dices cuántos sobres, cuánto quieres repartir y cuántos hits; te propone las cartas (de las libres que pasan los filtros).
                </span>
              </span>
              <ChevronDown className={`h-4 w-4 shrink-0 text-zinc-400 transition ${autoOpen ? "rotate-180" : ""}`} />
            </button>
            {autoOpen ? (
              <div className="mt-3 flex flex-col gap-2.5 border-t border-zinc-200/80 pt-3">
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <NumField label="Sobres" value={autoCount} onChange={setAutoCount} />
                  <NumField label="Valor total (MXN)" value={autoTarget} onChange={setAutoTarget} hint={`entra ${money((Number(autoCount) || 0) * priceMxn)}`} />
                  <NumField label="Hits" value={autoHits} onChange={setAutoHits} hint={`≥ ${money(priceMxn * 3)} c/u`} />
                  <NumField label="Premio mayor hasta" value={autoTop} onChange={setAutoTop} hint="vacío = 12 % del total" />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={suggest} className={`${btn} bg-zinc-900 text-white hover:bg-zinc-800`}>
                    <Sparkles className="h-3.5 w-3.5" /> Proponer cartas
                  </button>
                  <span className="text-xs text-zinc-500">
                    Usa {freeFiltered.length} libres de {freeTotal}. Para limitarlo (p. ej. páginas 1–10), ajusta los filtros de abajo.
                  </span>
                </div>
                {autoNotes.map((n) => (
                  <p key={n} className="block text-xs font-medium text-amber-800">
                    ⚠️ {n}
                  </p>
                ))}
              </div>
            ) : null}
          </div>

          {/* Filtros */}
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap gap-2">
              <div className="relative min-w-[180px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Código o nombre" className={`${inputClass} pl-9`} />
              </div>
              <RangeField label="Pág." from={pageFrom} to={pageTo} setFrom={setPageFrom} setTo={setPageTo} />
              <RangeField label="$" from={minMxn} to={maxMxn} setFrom={setMinMxn} setTo={setMaxMxn} />
              <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className={`${fieldClass} w-32`} aria-label="Orden">
                <option value="spot">Por lugar</option>
                <option value="value_desc">Valor ↓</option>
                <option value="value_asc">Valor ↑</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(["hit", "good", "normal"] as Tier[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => toggleTier(t)}
                  className={`h-7 rounded-lg border px-2.5 text-xs font-medium transition-colors ${tiers.has(t) ? tierChip[t].on : "border-zinc-200 bg-white text-zinc-400"}`}
                >
                  {tierChip[t].label}
                </button>
              ))}
              <label className="ml-1 flex items-center gap-1.5 text-xs font-medium text-zinc-600">
                <input type="checkbox" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} className="accent-zinc-900" /> Solo libres
              </label>
              <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-600">
                <input type="checkbox" checked={onlyPicked} onChange={(e) => setOnlyPicked(e.target.checked)} className="accent-zinc-900" /> Solo elegidas
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-zinc-500">
                {filtered.length} en la vista · {freeFiltered.length} libres
              </span>
              <button
                type="button"
                disabled={!freeFiltered.length}
                onClick={() => setPicked((prev) => new Set([...Array.from(prev), ...freeFiltered.map((c) => c.listCardId)]))}
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 font-medium text-zinc-800 hover:border-zinc-300 hover:bg-zinc-50 disabled:opacity-40"
              >
                + Elegir las {freeFiltered.length} libres de la vista
              </button>
              {picked.size ? (
                <button type="button" onClick={() => setPicked(new Set())} className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-medium text-zinc-600 hover:text-zinc-900">
                  Quitar selección
                </button>
              ) : null}
            </div>
          </div>

          {/* Cartas */}
          {filtered.length ? (
            <ul className="grid max-h-[520px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.slice(0, shown).map((c) => {
                const free = c.state === "libre";
                const many = (copiesOf.get(c.cardId) ?? 0) > 1;
                const tier = tierOf(c);
                const on = picked.has(c.listCardId);
                return (
                  <li key={c.listCardId}>
                    <label
                      className={`flex items-center gap-2 rounded-lg border p-2 transition-colors ${on ? "border-zinc-900 bg-zinc-50" : "border-zinc-200 bg-white"} ${
                        free ? "cursor-pointer hover:border-zinc-300" : "opacity-55"
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={!free}
                        checked={on}
                        onChange={() => toggle(c.listCardId)}
                        className="h-4 w-4 shrink-0 accent-zinc-900"
                      />
                      {c.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c.imageUrl} alt="" className="h-14 w-10 shrink-0 rounded object-cover" loading="lazy" />
                      ) : null}
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-xs font-semibold text-zinc-950">
                          {c.code} · {c.name}
                        </span>
                        <span className="truncate text-[11px] text-zinc-500">{[c.rarity, c.alternateArt, c.region].filter(Boolean).join(" · ")}</span>
                        <span className="text-[11px] font-medium text-zinc-600">
                          pág. {c.page ?? "?"} · fila {c.row ?? "?"} · col. {c.column ?? "?"}
                        </span>
                        {many && free ? (
                          <span className="text-[10px] font-semibold text-rose-600">
                            ⚠️ {copiesOf.get(c.cardId)} lugares con esta carta: ¿de verdad tienes {copiesOf.get(c.cardId)}?
                          </span>
                        ) : null}
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-xs font-semibold tabular-nums text-zinc-950">{money(c.valueMxn)}</span>
                        {free ? (
                          tier !== "normal" ? (
                            <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${tier === "hit" ? "bg-amber-100 text-amber-900" : "bg-sky-50 text-sky-800"}`}>
                              {tier === "hit" ? "HIT" : "Buena"}
                            </span>
                          ) : null
                        ) : (
                          <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${FOLDER_STATE[c.state].className}`}>
                            {FOLDER_STATE[c.state].label}
                          </span>
                        )}
                      </span>
                    </label>
                  </li>
                );
              })}
              {filtered.length > shown ? (
                <li className="sm:col-span-2 xl:col-span-3">
                  <button
                    type="button"
                    onClick={() => setShown((n) => n + SHOW_STEP)}
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                  >
                    Ver {Math.min(SHOW_STEP, filtered.length - shown)} más ({filtered.length - shown} restantes)
                  </button>
                </li>
              ) : null}
            </ul>
          ) : (
            <p className="block text-sm text-zinc-400">Nada con estos filtros.</p>
          )}

          {/* La cuenta de lo elegido */}
          {picked.size ? (
            <div className="sticky bottom-2 z-10 flex flex-col gap-2 rounded-xl bg-zinc-950 p-3 text-white shadow-lg sm:flex-row sm:items-center sm:gap-3">
              <div className="grid flex-1 grid-cols-4 gap-2 sm:grid-cols-6">
                <MiniStat label="Cartas" value={String(sum.count)} />
                <MiniStat label="Valor" value={money(sum.total)} />
                <MiniStat label="Entra" value={money(sum.revenue)} hint={`${money(priceMxn)} c/u`} className="hidden sm:flex" />
                <MiniStat
                  label={sum.margin >= 0 ? "Ganas" : "Pierdes"}
                  value={money(Math.abs(sum.margin))}
                  tone={sum.margin >= 0 ? "text-emerald-400" : "text-rose-400"}
                />
                <MiniStat
                  label="Promedio"
                  value={money(sum.avg)}
                  hint={`${Math.round((sum.avg / priceMxn) * 100)}% del sobre`}
                  className="hidden sm:flex"
                />
                <MiniStat label="Niveles" value={`🔥${sum.tiers.hit} ✨${sum.tiers.good} · ${sum.tiers.normal}`} hint={`premio ${money(sum.top)}`} />
              </div>
              <div className="flex flex-col gap-1 sm:items-end">
                {pickedDupes || sum.unpriced ? (
                  <span className="hidden text-[10px] font-medium text-amber-300 sm:block">
                    {pickedDupes ? `${pickedDupes} carta(s) repetidas en la selección` : ""}
                    {pickedDupes && sum.unpriced ? " · " : ""}
                    {sum.unpriced ? `${sum.unpriced} sin precio` : ""}
                  </span>
                ) : null}
                <button type="button" disabled={busy !== null} onClick={add} className={`${btn} h-9 bg-white text-zinc-950 hover:bg-zinc-100`}>
                  {busy === "folder-add" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />} Agregar {picked.size} al pool
                </button>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

function NumField({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] font-medium text-zinc-600">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" className={inputClass} />
      {hint ? <span className="text-[11px] text-zinc-500">{hint}</span> : null}
    </label>
  );
}

function RangeField({ label, from, to, setFrom, setTo }: { label: string; from: string; to: string; setFrom: (v: string) => void; setTo: (v: string) => void }) {
  const clean = (v: string) => v.replace(/[^\d]/g, "");
  return (
    <div className="flex h-9 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs">
      <span className="font-medium text-zinc-500">{label}</span>
      <input value={from} onChange={(e) => setFrom(clean(e.target.value))} placeholder="desde" inputMode="numeric" className="w-12 bg-transparent text-zinc-950 outline-none placeholder:text-zinc-400" />
      <span className="text-zinc-300">–</span>
      <input value={to} onChange={(e) => setTo(clean(e.target.value))} placeholder="hasta" inputMode="numeric" className="w-12 bg-transparent text-zinc-950 outline-none placeholder:text-zinc-400" />
    </div>
  );
}

function MiniStat({ label, value, hint, tone, className }: { label: string; value: string; hint?: string; tone?: string; className?: string }) {
  return (
    <div className={`${className ?? "flex"} min-w-0 flex-col`}>
      <span className="text-[10px] font-medium uppercase tracking-wide text-zinc-400">{label}</span>
      <span className={`truncate text-sm font-semibold tabular-nums ${tone ?? "text-white"}`}>{value}</span>
      {hint ? <span className="truncate text-[10px] text-zinc-400">{hint}</span> : null}
    </div>
  );
}

/**
 * Lista de empaque: lo que le salió a cada comprador, con el código grande y
 * su lugar en la carpeta, para separarlo sin confundir versiones parecidas.
 */
function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2">
      <span className="text-[11px] font-medium text-zinc-500">{label}</span>
      <span className="text-lg font-semibold tabular-nums text-zinc-950">{value}</span>
      {hint ? <span className="text-[11px] text-zinc-500">{hint}</span> : null}
    </div>
  );
}

function CardTile({
  card,
  poolId,
  run,
  busy,
}: {
  card: CardGroup;
  poolId: number;
  run: (key: string, body: Record<string, unknown>) => Promise<unknown>;
  busy: string | null;
}) {
  const [value, setValue] = useState(card.manualValue && card.valueMxn != null ? String(card.valueMxn) : "");
  // Para quitar: primero las que faltan por revisar.
  const ids = [...card.pending, ...card.available];
  const empty = !ids.length;
  return (
    <div className={`flex flex-col gap-1.5 rounded-xl border border-zinc-200 bg-white p-2 ${empty ? "opacity-50" : ""}`}>
      <div className="relative">
        {card.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={card.imageUrl} alt={card.name} className="aspect-[5/7] w-full rounded-lg object-cover" loading="lazy" />
        ) : (
          <div className="aspect-[5/7] w-full rounded-lg bg-zinc-100" />
        )}
        <span className={`absolute left-1 top-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${TIER_META[card.tier].className}`}>
          {TIER_META[card.tier].label}
        </span>
        <span className="absolute bottom-1 right-1 rounded-md bg-zinc-950/85 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">
          {card.available.length}/{ids.length + card.drawn}
        </span>
        {card.pending.length ? (
          <span className="absolute bottom-1 left-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
            {card.pending.length} por confirmar
          </span>
        ) : null}
      </div>
      {card.pending.length ? (
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => run(`verify${card.key}`, { op: "verify", poolId, ids: card.pending, verified: true })}
          className="flex h-8 items-center justify-center gap-1 rounded-lg bg-zinc-900 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          title="Ya la tengo en la mano: queda lista para salir"
        >
          {busy === `verify${card.key}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          La tengo{card.pending.length > 1 ? ` (${card.pending.length})` : ""}
        </button>
      ) : null}
      <span className="flex flex-col">
        <span className="truncate text-xs font-semibold text-zinc-900">{card.name}</span>
        <span className="truncate text-[11px] text-zinc-500">
          {card.code}
          {card.rarity ? ` · ${card.rarity}` : ""}
          {card.alternateArt ? " · alterna" : ""}
        </span>
        <span className="text-[11px] font-medium tabular-nums text-zinc-700">
          {money(card.valueMxn)} {card.manualValue ? "(a mano)" : card.valueMxn != null ? "(Market)" : ""}
        </span>
        {card.winners.map((w, i) => (
          <span key={i} className="mt-0.5 truncate rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700" title={timeOf(w.at)}>
            🎁 @{w.username}
          </span>
        ))}
      </span>
      <form
        className="flex items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          const all = ids.length ? ids : [];
          if (all.length) run(`value${card.key}`, { op: "set_value", poolId, ids: all, valueMxn: value.trim() ? Number(value) : null });
        }}
      >
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Valor MXN"
          inputMode="numeric"
          className="h-7 min-w-0 flex-1 rounded-md border border-zinc-200 px-2 text-xs text-zinc-900 outline-none focus:border-zinc-400"
        />
        <button type="submit" disabled={busy !== null || empty} className="h-7 rounded-md border border-zinc-200 bg-zinc-50 px-2 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100">
          OK
        </button>
      </form>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={busy !== null || empty}
          onClick={() => run(`rm${card.key}`, { op: "remove_cards", poolId, ids, count: 1 })}
          className="flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-zinc-200 bg-white text-[11px] font-medium text-zinc-700 hover:bg-zinc-50"
          title="Quitar una copia"
        >
          <Minus className="h-3 w-3" /> 1
        </button>
        {card.cardId ? (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() =>
              run(`add${card.key}`, {
                op: "add_cards",
                poolId,
                cardId: card.cardId,
                quantity: 1,
                valueMxn: card.manualValue ? card.valueMxn : null,
              })
            }
            className="flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-zinc-200 bg-white text-[11px] font-medium text-zinc-700 hover:bg-zinc-50"
            title="Agregar una copia"
          >
            <Plus className="h-3 w-3" /> 1
          </button>
        ) : null}
      </div>
    </div>
  );
}

function AddCards({
  poolId,
  rate,
  run,
  busy,
}: {
  poolId: number;
  rate: number | null;
  run: (key: string, body: Record<string, unknown>) => Promise<unknown>;
  busy: string | null;
}) {
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState("US");
  const [results, setResults] = useState<SearchCard[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [qty, setQty] = useState<Record<number, string>>({});

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      return;
    }
    const t = window.setTimeout(async () => {
      setSearching(true);
      try {
        const data = await api<{ cards: SearchCard[] }>(undefined, `search=${encodeURIComponent(q)}&region=${region}`);
        setResults(data.cards);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => window.clearTimeout(t);
  }, [query, region]);

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-950">
        <Sparkles className="h-4 w-4 text-zinc-400" /> Cargar cartas
      </h3>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Código (OP05-119) o nombre" className={`${inputClass} pl-9`} />
        </div>
        <select value={region} onChange={(e) => setRegion(e.target.value)} className="h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-sm text-zinc-900">
          <option value="US">Inglés</option>
          <option value="JP">Japonés</option>
          <option value="ALL">Todas</option>
        </select>
      </div>
      {searching ? <Loader2 className="h-4 w-4 animate-spin text-zinc-400" /> : null}
      {results && !results.length && !searching ? <p className="block text-sm text-zinc-400">Sin resultados.</p> : null}
      {results?.length ? (
        <div className="grid max-h-[460px] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-4 lg:grid-cols-6">
          {results.map((card) => {
            const mxn = card.marketPriceUsd != null && rate ? Math.round(card.marketPriceUsd * rate) : null;
            const key = `pick${card.id}`;
            return (
              <div key={card.id} className="flex flex-col gap-1 rounded-xl border border-zinc-200 bg-white p-1.5">
                {card.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={card.imageUrl} alt={card.name} className="aspect-[5/7] w-full rounded-lg object-cover" loading="lazy" />
                ) : (
                  <div className="aspect-[5/7] w-full rounded-lg bg-zinc-100" />
                )}
                <span className="truncate text-[11px] font-semibold text-zinc-900">{card.name}</span>
                <span className="truncate text-[10px] text-zinc-500">
                  {card.code}
                  {card.rarity ? ` · ${card.rarity}` : ""}
                  {card.alternateArt ? ` · ${card.alternateArt}` : ""}
                </span>
                <span className="truncate text-[10px] text-zinc-500">{card.setTitle ?? card.region ?? ""}</span>
                <span className="text-[11px] font-medium tabular-nums text-zinc-700">{mxn != null ? `${money(mxn)} MXN` : "sin precio"}</span>
                <div className="flex items-center gap-1">
                  <input
                    value={qty[card.id] ?? "1"}
                    onChange={(e) => setQty((q) => ({ ...q, [card.id]: e.target.value }))}
                    inputMode="numeric"
                    className="h-7 w-10 rounded-md border border-zinc-200 px-1 text-center text-xs text-zinc-900"
                    aria-label="Copias"
                  />
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => run(key, { op: "add_cards", poolId, cardId: card.id, quantity: Number(qty[card.id] ?? 1) })}
                    className="flex h-7 flex-1 items-center justify-center gap-1 rounded-md bg-zinc-900 text-[11px] font-medium text-white hover:bg-zinc-800"
                  >
                    {busy === key ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />} Agregar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

// ─── Videos de Ohara chan ──────────────────────────────────────────────────

const VIDEO_SLOTS: { slot: VideoSlot; label: string; hint: string }[] = [
  { slot: "idle", label: "Reposo", hint: "Video en bucle o imagen fija (fondo + Ohara chan) mientras no pasa nada." },
  { slot: "sale", label: "Venta: agarra el sobre", hint: "Al llegar una compra (1 vez por orden). Empieza en el cuadro del reposo." },
  { slot: "opening", label: "Apertura", hint: "Cada sobre. La carta sale cuando se rompe el sobre (pon el segundo abajo)." },
  { slot: "hit", label: "Reacción: HIT", hint: "Cuando sale un hit. Termina en la pose de reposo." },
  { slot: "good", label: "Reacción: buena", hint: "Alterna / vale ≥ el sobre. Termina en la pose de reposo." },
  { slot: "normal", label: "Reacción: normal", hint: "Carta normal. Termina en la pose de reposo." },
  { slot: "soldOut", label: "Se acabaron", hint: "Cuando un sobre llegó sin carta (pool agotado)." },
];

const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** Duración real de un video (archivo local o link), medida en el navegador. */
function measureVideoMs(src: string): Promise<number | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    const done = (ms: number | null) => {
      video.removeAttribute("src");
      video.load();
      resolve(ms);
    };
    const timer = window.setTimeout(() => done(null), 20_000);
    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = () => {
      window.clearTimeout(timer);
      done(Number.isFinite(video.duration) && video.duration > 0 ? Math.round(video.duration * 1000) : null);
    };
    video.onerror = () => {
      window.clearTimeout(timer);
      done(null);
    };
    video.src = src;
  });
}

function VideosSection({
  settings,
  busy,
  run,
}: {
  settings: Settings;
  busy: string | null;
  run: (key: string, body: Record<string, unknown>) => Promise<unknown>;
}) {
  const count = Object.keys(settings.videos).length;
  // Cómo queda la secuencia con lo que hay (una carta normal).
  const first = mysteryTiming(settings.videos, { firstPack: true, tier: "normal", hasCard: true });
  const next = mysteryTiming(settings.videos, { firstPack: false, tier: "normal", hasCard: true });
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto flex flex-col">
          <span className="text-sm font-semibold text-zinc-950">Videos de Ohara chan</span>
          <span className="text-xs text-zinc-500">
            Capa a pantalla completa (vertical 1080×1920) detrás de todo el overlay. MP4 en H.264 (no HEVC/H.265: OBS puede no
            reproducirlo), sin audio. Cada video empieza en el cuadro en que termina el anterior.
          </span>
        </h2>
        <button
          type="button"
          disabled={busy !== null || (!settings.videosEnabled && !count)}
          onClick={() => run("videos_enabled", { op: "videos_enabled", enabled: !settings.videosEnabled })}
          className={`${btn} ${settings.videosEnabled ? "bg-emerald-600 text-white hover:bg-emerald-700" : "bg-zinc-900 text-white hover:bg-zinc-800"}`}
        >
          {busy === "videos_enabled" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : settings.videosEnabled ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {settings.videosEnabled ? "Prendidos · apagar" : "Prender en el overlay"}
        </button>
      </div>
      {settings.videosEnabled ? (
        <StudioBanner tone="warning">
          Prendidos: el overlay muestra los videos encima de lo que haya detrás (tu cámara). Apágalos para tu live normal.
        </StudioBanner>
      ) : null}
      {count ? (
        <StudioBanner tone="info">
          <span className="font-semibold">
            Cada compra: la carta sale a los {secs(first.cardMs)} y el sobre dura {secs(first.durationMs)}.{" "}
          </span>
          <span>
            {first.introMs ? `venta ${secs(first.introMs)} → ` : ""}apertura → carta y reacción (mín. 12 s para leerla y tomar captura).
            {first.introMs ? ` Los demás sobres de la misma orden no repiten la venta: ${secs(next.durationMs)} cada uno.` : ""} Los
            cambios cuentan para los sobres que se sorteen después.
          </span>
        </StudioBanner>
      ) : null}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {VIDEO_SLOTS.map((item) => (
          <VideoSlotCard key={item.slot} item={item} video={settings.videos[item.slot] ?? null} busy={busy} run={run} />
        ))}
      </div>
    </section>
  );
}

function VideoSlotCard({
  item,
  video,
  busy,
  run,
}: {
  item: { slot: VideoSlot; label: string; hint: string };
  video: MysteryVideo | null;
  busy: string | null;
  run: (key: string, body: Record<string, unknown>) => Promise<unknown>;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState("");
  const key = `video-${item.slot}`;
  const url = video?.url ?? null;
  const image = Boolean(url && isMysteryImage(url));
  const allowImage = item.slot === "idle";

  // Videos guardados sin duración (de antes): se mide sola una vez.
  const measured = useRef<string | null>(null);
  useEffect(() => {
    if (!url || image || video?.durationMs || measured.current === url) return;
    measured.current = url;
    measureVideoMs(url).then((ms) => {
      if (ms) run(key, { op: "video", slot: item.slot, durationMs: ms });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, image, video?.durationMs]);

  const save = async (nextUrl: string, localSrc?: string) => {
    const durationMs = isMysteryImage(nextUrl) ? null : await measureVideoMs(localSrc ?? nextUrl);
    await run(key, { op: "video", slot: item.slot, url: nextUrl, ...(durationMs ? { durationMs } : {}) });
  };

  const upload = async (file: File) => {
    setUploading(true);
    setError(null);
    const local = URL.createObjectURL(file);
    try {
      const contentType = file.type || "video/mp4";
      const okType = allowImage ? /^(video\/(mp4|webm)|image\/(png|jpeg|webp))$/ : /^video\/(mp4|webm)$/;
      if (!okType.test(contentType)) throw new Error(allowImage ? "Usa .mp4, .webm o una imagen .png/.jpg/.webp" : "Usa .mp4 o .webm");
      const res = await fetch("/api/admin/live-overlay/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: `ohara-chan-${item.slot}-${file.name}`, contentType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? "No se pudo firmar la subida");
      const put = await fetch(data.uploadUrl, { method: "PUT", headers: { "Content-Type": data.contentType }, body: file }).catch(() => null);
      if (!put?.ok) throw new Error("R2 rechazó la subida (en localhost no se puede: súbelo desde oharatcg.com o pega un link)");
      await save(data.publicUrl, local);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      URL.revokeObjectURL(local);
      setUploading(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-3">
      <div className="flex flex-col">
        <span className="text-xs font-semibold text-zinc-900">
          {item.label}
          {video?.durationMs ? <span className="ml-1 font-normal text-zinc-400">· {secs(video.durationMs)}</span> : null}
        </span>
        <span className="text-[11px] text-zinc-500">{item.hint}</span>
      </div>
      {url && image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="aspect-[9/16] max-h-56 w-full rounded-lg bg-black object-contain" />
      ) : url ? (
        <video src={url} className="aspect-[9/16] max-h-56 w-full rounded-lg bg-black object-contain" muted loop playsInline controls preload="metadata" />
      ) : (
        <div className="flex aspect-[9/16] max-h-56 w-full items-center justify-center rounded-lg bg-zinc-100 text-xs font-medium text-zinc-400">
          Sin video
        </div>
      )}
      {item.slot === "opening" && url ? <TearInput video={video!} busy={busy} onSave={(tearAtMs) => run(key, { op: "video", slot: "opening", tearAtMs })} /> : null}
      <div className="flex items-center gap-1.5">
        <label className={`${btn} h-8 flex-1 cursor-pointer bg-zinc-900 text-white hover:bg-zinc-800`}>
          {uploading || busy === key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
          {url ? "Cambiar" : "Subir"}
          <input
            type="file"
            accept={allowImage ? "video/mp4,video/webm,image/png,image/jpeg,image/webp" : "video/mp4,video/webm"}
            className="hidden"
            disabled={uploading || busy !== null}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) upload(file);
            }}
          />
        </label>
        {url ? (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => run(key, { op: "video", slot: item.slot, url: null })}
            className={`${btn} h-8 border border-rose-200 bg-white text-rose-600 hover:bg-rose-50`}
            aria-label="Quitar video"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
      <form
        className="flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (link.trim()) save(link.trim()).then(() => setLink(""));
        }}
      >
        <input
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder={allowImage ? "o pega un link .mp4/.webm/.png" : "o pega un link .mp4/.webm"}
          className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 px-2 text-xs"
        />
        <button type="submit" disabled={busy !== null || !link.trim()} className="h-8 rounded-lg bg-slate-100 px-2 text-[11px] font-bold text-slate-700">
          OK
        </button>
      </form>
      {error ? <p className="text-[11px] font-semibold text-rose-600">{error}</p> : null}
    </div>
  );
}

/** «Se rompe el sobre en el segundo…» del video de apertura (vacío = al final). */
function TearInput({ video, busy, onSave }: { video: MysteryVideo; busy: string | null; onSave: (tearAtMs: number | "") => void }) {
  const [value, setValue] = useState(video.tearAtMs != null ? String(video.tearAtMs / 1000) : "");
  useEffect(() => setValue(video.tearAtMs != null ? String(video.tearAtMs / 1000) : ""), [video.tearAtMs]);
  const fallback = video.durationMs ? Math.max(0, video.durationMs - 1100) / 1000 : null;
  return (
    <form
      className="flex items-center gap-1.5 text-[11px] text-slate-600"
      onSubmit={(e) => {
        e.preventDefault();
        const n = Number(value.replace(",", "."));
        onSave(value.trim() && Number.isFinite(n) && n >= 0 ? Math.round(n * 1000) : "");
      }}
    >
      <span className="shrink-0 font-semibold">Se rompe en el segundo</span>
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        inputMode="decimal"
        placeholder={fallback != null ? `${fallback.toFixed(1)} (al final)` : "al final"}
        className="h-8 w-24 min-w-0 rounded-lg border border-slate-200 px-2 text-xs"
      />
      <button type="submit" disabled={busy !== null} className="h-8 rounded-lg bg-slate-100 px-2 text-[11px] font-bold text-slate-700">
        Guardar
      </button>
    </form>
  );
}
