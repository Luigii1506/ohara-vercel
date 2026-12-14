"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isMysteryImage, mysteryTiming, type MysteryVideo, type MysteryVideoSlot } from "@/lib/live-overlay/mystery";
import { suggestMysteryPool, summarize, tierOfCard } from "@/lib/mystery/builder";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronsUpDown,
  Film,
  LayoutDashboard,
  LayoutGrid,
  PackagePlus,
  Receipt,
  Settings2,
  ShieldCheck,
  ChevronDown,
  FolderOpen,
  Package,
  Copy,
  ExternalLink,
  Gift,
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
 * Mystery packs (/admin/mystery): el pool de cartas reales, lo que queda y el
 * registro de lo que le salió a cada quien. Ver lib/live-stream/mystery.ts.
 *
 * Arriba siempre: pool elegido (selector), Activar/Pausar, cómo va y los avisos.
 * Lo demás va por pestañas (?tab=): Resumen · Cargar cartas · Revisión ·
 * Cartas · Ventas · Empaque · Videos.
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
  hit: { label: "HIT", className: "bg-amber-400 text-amber-950" },
  good: { label: "Buena", className: "bg-violet-100 text-violet-800" },
  normal: { label: "Normal", className: "bg-slate-100 text-slate-600" },
};
const STATUS_META: Record<PoolRow["status"], { label: string; className: string }> = {
  ACTIVE: { label: "Activo", className: "bg-emerald-100 text-emerald-800" },
  DRAFT: { label: "Pausado", className: "bg-slate-100 text-slate-600" },
  CLOSED: { label: "Cerrado", className: "bg-rose-50 text-rose-700" },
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
const inputClass = "h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-400";
const btn = "flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-bold transition disabled:opacity-50";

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
    <span className="flex flex-col text-[11px] text-slate-600">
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
    <span className="text-[11px] font-semibold text-amber-800">
      Ojo: la lectura es vieja ({when}). Deja abierta una pestaña del portal de Palmstreet con la extensión 0.6.0 o más nueva.
    </span>
  ) : null;
  const box = (tone: "ok" | "warn" | "bad", title: string, body: string) => (
    <div
      className={`flex flex-col gap-1 rounded-2xl p-3 text-xs ring-1 ${
        tone === "ok" ? "bg-emerald-50 text-emerald-900 ring-emerald-200" : tone === "warn" ? "bg-amber-50 text-amber-900 ring-amber-200" : "bg-rose-50 text-rose-900 ring-rose-200"
      }`}
    >
      <span className="font-black">{title}</span>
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
    <span className={`flex flex-col rounded-2xl px-3 py-2 ring-1 ${ok ? "bg-emerald-50 ring-emerald-200" : "bg-rose-50 ring-rose-200"}`}>
      <span className={`text-xs font-black ${ok ? "text-emerald-800" : "text-rose-800"}`}>
        {ok ? "✓" : "✕"} {label}
      </span>
      <span className="text-[11px] text-slate-500">{detail}</span>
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
        <div className="flex flex-col gap-1 rounded-2xl bg-rose-50 p-3 text-xs text-rose-900 ring-1 ring-rose-200">
          <span className="font-black">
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
                className="rounded-lg bg-white px-2 py-1 text-[11px] font-bold text-rose-800 ring-1 ring-rose-200 disabled:opacity-50"
              >
                {busy === `dismiss:${o.id}` ? "…" : "Ignorar"}
              </button>
            </span>
          ))}
        </div>
      ) : null}
      {health.missedReveals ? (
        <p className="rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-900 ring-1 ring-amber-200">
          ⚠️ {health.missedReveals} revelado(s) no se vieron en el stream (OBS estaba cerrado o sin internet). No se repiten: la carta
          sí es del comprador (está en el registro); avísale.
        </p>
      ) : null}
    </section>
  );
}

type TabKey = "resumen" | "cargar" | "revision" | "cartas" | "ventas" | "empaque" | "videos";
const TAB_KEYS: TabKey[] = ["resumen", "cargar", "revision", "cartas", "ventas", "empaque", "videos"];
type Alert = { tone: "bad" | "warn"; text: string; tab?: TabKey };

/** Cuántas quedan, hits, valor… del pool (sobre lo que sigue disponible). */
function usePoolStats(cards: CardGroup[]) {
  return useMemo(() => {
    let remaining = 0;
    let value = 0;
    let priced = 0;
    let hits = 0;
    let good = 0;
    let pending = 0;
    let drawn = 0;
    for (const c of cards) {
      const n = c.available.length;
      remaining += n;
      pending += c.pending.length;
      drawn += c.drawn;
      if (c.valueMxn != null) {
        value += c.valueMxn * n;
        priced += n;
      }
      if (c.tier === "hit") hits += n;
      if (c.tier === "good") good += n;
    }
    return { remaining, value, priced, hits, good, pending, drawn, avg: priced ? value / priced : null };
  }, [cards]);
}
type PoolStats = ReturnType<typeof usePoolStats>;

const isTest = (d: DrawRow) => d.liveId === "sandbox-local";
const needsRefund = (d: DrawRow) => !d.cardName && !d.returnedAt && !isTest(d);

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
  const [editing, setEditing] = useState(false);
  const [tab, setTabState] = useState<TabKey>("resumen");

  // Pestaña desde la URL (?tab=…). Desde el botón «Armar Mystery» de la carpeta (?folder=…#armar): Cargar cartas.
  useEffect(() => {
    const url = new URL(window.location.href);
    const fromUrl = url.searchParams.get("tab") as TabKey | null;
    if (fromUrl && TAB_KEYS.includes(fromUrl)) setTabState(fromUrl);
    else if (url.hash === "#armar" || url.searchParams.get("folder")) setTabState("cargar");
  }, []);
  const navRef = useRef<HTMLElement>(null);
  const setTab = useCallback((next: TabKey) => {
    setTabState(next);
    // Si ya bajé (pestañas pegadas arriba), la pestaña nueva empieza desde arriba.
    const nav = navRef.current;
    if (nav && nav.getBoundingClientRect().top <= 1) nav.scrollIntoView({ block: "start" });
    nav?.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    url.hash = "";
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}`);
  }, []);

  const loadPools = useCallback(async () => {
    const data = await api<{ pools: PoolRow[]; sandbox: boolean; settings: Settings; health: Health }>();
    setPools(data.pools);
    setSandbox(data.sandbox);
    setSettings(data.settings);
    setHealth(data.health);
    setSelectedId((current) => current ?? data.pools.find((p) => p.status === "ACTIVE")?.id ?? data.pools[0]?.id ?? null);
  }, []);

  const loadDetail = useCallback(async (id: number) => {
    setDetail(await api<PoolDetail>(undefined, `poolId=${id}`));
  }, []);

  useEffect(() => {
    loadPools().catch((e) => setError((e as Error).message));
    // Salud y pools al día aunque nadie le pique (la pantalla se queda abierta).
    const t = window.setInterval(() => loadPools().catch(() => {}), 30_000);
    return () => window.clearInterval(t);
  }, [loadPools]);

  useEffect(() => {
    if (!selectedId) return setDetail(null);
    loadDetail(selectedId).catch((e) => setError((e as Error).message));
    // El registro se mueve solo con cada compra: refresco suave.
    const t = window.setInterval(() => loadDetail(selectedId).catch(() => {}), 15_000);
    return () => window.clearInterval(t);
  }, [selectedId, loadDetail]);

  const run = async (key: string, body: Record<string, unknown>) => {
    setBusy(key);
    setError(null);
    try {
      const out = await api<{ poolId?: number }>(body);
      await loadPools();
      if (out.poolId) setSelectedId(out.poolId);
      const id = out.poolId ?? selectedId;
      if (body.op === "delete_pool") {
        setSelectedId(null);
        setDetail(null);
      } else if (id) await loadDetail(id);
      return out;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(null);
    }
  };

  const current = detail && detail.pool.id === selectedId ? detail : null;
  const stats = usePoolStats(current?.cards ?? []);
  const draws = current?.draws ?? [];
  const realDraws = draws.filter((d) => !isTest(d));
  const toPack = realDraws.filter((d) => d.cardName && !d.returnedAt && !d.packedAt).length;
  const refunds = realDraws.filter(needsRefund).length;
  const unverified = current?.review.filter((c) => c.status === "UNVERIFIED").length ?? 0;

  // Lo que pide atención, en una línea cada cosa (el detalle vive en su pestaña).
  const alerts: Alert[] = [];
  if (current) {
    if (unverified)
      alerts.push({ tone: "warn", text: `${unverified} carta(s) por revisar en físico: no salen en sorteos y el pool no se activa hasta revisarlas.`, tab: "revision" });
    if (current.pool.soldOutAt)
      alerts.push({ tone: "warn", text: `Se acabaron las cartas (${timeOf(current.pool.soldOutAt)}): pon el producto en 0 en Palmstreet o carga más.`, tab: "cargar" });
    if (refunds) alerts.push({ tone: "bad", text: `${refunds} sobre(s) sin carta por reembolsar.`, tab: "ventas" });
  }
  if (health) {
    if (health.unhandled.length) alerts.push({ tone: "bad", text: `${health.unhandled.length} compra(s) del mystery sin sorteo.`, tab: "resumen" });
    if (health.missedReveals) alerts.push({ tone: "warn", text: `${health.missedReveals} revelado(s) no se vieron en el stream: avísale al comprador.`, tab: "resumen" });
    if (health.stock?.state === "over")
      alerts.push({ tone: "bad", text: `Palmstreet tiene ${health.stock.diff} sobre(s) de más que saldrían sin carta.`, tab: "resumen" });
  }

  const tabs: { key: TabKey; label: string; icon: React.ReactNode; badge?: number; warn?: boolean }[] = [
    { key: "resumen", label: "Resumen", icon: <LayoutDashboard className="h-4 w-4" /> },
    { key: "cargar", label: "Cargar cartas", icon: <PackagePlus className="h-4 w-4" /> },
    { key: "revision", label: "Revisión", icon: <ShieldCheck className="h-4 w-4" />, badge: unverified, warn: unverified > 0 },
    { key: "cartas", label: "Cartas", icon: <LayoutGrid className="h-4 w-4" />, badge: stats.remaining },
    { key: "ventas", label: "Ventas", icon: <Receipt className="h-4 w-4" />, badge: realDraws.length, warn: refunds > 0 },
    { key: "empaque", label: "Empaque", icon: <Package className="h-4 w-4" />, badge: toPack, warn: toPack > 0 },
    { key: "videos", label: "Videos", icon: <Film className="h-4 w-4" />, badge: settings ? Object.keys(settings.videos).length : undefined },
  ];

  const switcher = (
    <PoolSwitcher
      pools={pools}
      selectedId={creating ? null : selectedId}
      onSelect={(id) => {
        setCreating(false);
        setEditing(false);
        setSelectedId(id);
      }}
      onNew={() => {
        setCreating(true);
        setEditing(false);
      }}
    />
  );

  return (
    <main className="mx-auto flex w-full min-w-0 max-w-6xl flex-1 flex-col gap-3 self-start px-3 pb-12 pt-4 sm:px-6">
      {/* Encabezado: título, salud de un vistazo y links */}
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="mr-auto flex items-center gap-2 text-lg font-black text-slate-900 sm:text-2xl">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-violet-600 text-white sm:h-9 sm:w-9">
            <Gift className="h-4 w-4 sm:h-5 sm:w-5" />
          </span>
          Mystery packs
        </h1>
        {health ? (
          <div className="order-last w-full sm:order-none sm:w-auto">
            <HealthDots health={health} sandbox={sandbox} onOpen={() => setTab("resumen")} />
          </div>
        ) : null}
        <div className="flex gap-2">
          <a
            href="/mystery"
            target="_blank"
            rel="noreferrer"
            className="flex h-9 items-center gap-1.5 rounded-xl bg-lime-300 px-3 text-xs font-bold text-slate-900"
            title="Resultados públicos: lo que le tocó a cada quien"
          >
            <Trophy className="h-4 w-4" /> <span className="hidden sm:inline">Resultados</span>
          </a>
          {overlayToken ? (
            <a
              href={`/overlay/${overlayToken}`}
              target="_blank"
              rel="noreferrer"
              className="flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-bold text-white"
              title={`Ver overlay${sandbox ? " de prueba" : ""}`}
            >
              <MonitorPlay className="h-4 w-4" /> <span className="hidden sm:inline">Overlay{sandbox ? " de prueba" : ""}</span>
            </a>
          ) : null}
        </div>
      </header>

      {sandbox ? (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 ring-1 ring-amber-200">
          Sandbox local: prueba con «Mystery» en Live Desk → Fila de prueba («Borrar todas» regresa las cartas).
        </p>
      ) : null}
      {error ? (
        <p className="flex items-start justify-between gap-2 rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700 ring-1 ring-rose-200">
          {error}
          <button type="button" onClick={() => setError(null)} className="text-rose-400 hover:text-rose-700" aria-label="Cerrar">
            ✕
          </button>
        </p>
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
              setTab("cargar");
            }
          }}
        />
      ) : current ? (
        <>
          <PoolHero
            switcher={switcher}
            detail={current}
            stats={stats}
            busy={busy}
            run={run}
            editing={editing}
            onToggleEdit={() => setEditing((v) => !v)}
          />
          {editing ? (
            <PoolForm
              key={current.pool.id}
              pool={current.pool}
              busy={busy === "save"}
              onCancel={() => setEditing(false)}
              onSave={async (values) => {
                await run("save", { op: "save_pool", ...values });
                setEditing(false);
              }}
            />
          ) : null}

          {alerts.length ? (
            <ul className="flex flex-col gap-1.5">
              {alerts.map((a, i) => (
                <li
                  key={i}
                  className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ring-1 ${
                    a.tone === "bad" ? "bg-rose-50 text-rose-900 ring-rose-200" : "bg-amber-50 text-amber-900 ring-amber-200"
                  }`}
                >
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 flex-1">{a.text}</span>
                  {a.tab && a.tab !== tab ? (
                    <button
                      type="button"
                      onClick={() => setTab(a.tab!)}
                      className="shrink-0 rounded-lg bg-white px-2 py-1 text-[11px] font-bold ring-1 ring-current/20"
                    >
                      Ver
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}

          {/* Pestañas: fijas arriba al bajar; en el celular se deslizan. */}
          <nav ref={navRef} className="sticky top-0 z-30 -mx-3 scroll-mt-0 bg-[#f0ecdc]/95 px-3 py-2 backdrop-blur sm:-mx-6 sm:px-6">
            <div className="flex gap-1 overflow-x-auto rounded-2xl bg-white p-1 ring-1 ring-slate-200 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {tabs.map((t) => {
                const on = tab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    data-tab={t.key}
                    onClick={() => setTab(t.key)}
                    className={`flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-bold transition ${
                      on ? "bg-violet-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {t.icon}
                    <span className="whitespace-nowrap">{t.label}</span>
                    {t.badge ? (
                      <span
                        className={`min-w-[1.25rem] rounded-full px-1.5 text-center text-[11px] font-black tabular-nums ${
                          on ? "bg-white/25 text-white" : t.warn ? "bg-amber-400 text-amber-950" : "bg-slate-100 text-slate-500"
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

          <div className="flex min-w-0 flex-col gap-3">
            {tab === "resumen" ? (
              <SummaryTab detail={current} stats={stats} health={health} sandbox={sandbox} busy={busy} run={run} goTo={setTab} />
            ) : tab === "cargar" ? (
              <LoadTab detail={current} busy={busy} run={run} />
            ) : tab === "revision" ? (
              current.review.length ? (
                <ReviewSection poolId={current.pool.id} review={current.review} run={run} busy={busy} />
              ) : (
                <Empty icon={<ShieldCheck className="h-8 w-8" />} title="Nada que revisar" body="Las cartas que cargues aparecen aquí para confirmar que las tienes en la mano." />
              )
            ) : tab === "cartas" ? (
              <CardsTab detail={current} busy={busy} run={run} goTo={setTab} />
            ) : tab === "ventas" ? (
              <SalesTab draws={draws} busy={busy} run={run} />
            ) : tab === "empaque" ? (
              realDraws.some((d) => d.cardName && !d.returnedAt) ? (
                <PackingSection draws={draws} run={run} busy={busy} />
              ) : (
                <Empty icon={<Package className="h-8 w-8" />} title="Nada que empacar todavía" body="Cuando salgan cartas, aquí las ves por comprador con su código y su lugar en la carpeta." />
              )
            ) : settings ? (
              <VideosSection settings={settings} busy={busy} run={run} />
            ) : null}
          </div>
        </>
      ) : selectedId || pools === null ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        </div>
      ) : null}
    </main>
  );
}

/** Extensión, OBS y stock de un vistazo (el detalle está en Resumen). */
function HealthDots({ health, sandbox, onOpen }: { health: Health; sandbox: boolean; onOpen: () => void }) {
  const extAgo = health.extension ? Date.now() - Date.parse(health.extension.lastSeenAt) : null;
  const extOk = extAgo !== null && extAgo < 3 * 60_000 && !health.extension?.endedAt;
  const obsAgo = health.overlaySeenAt ? Date.now() - Date.parse(health.overlaySeenAt) : null;
  const obsOk = obsAgo !== null && obsAgo < 2 * 60_000;
  const stock = health.stock;
  const stockTone = !stock || stock.state === "no_data" ? "off" : stock.state === "ok" && !stock.stale ? "ok" : stock.state === "over" ? "bad" : "warn";
  const dots: { label: string; tone: "ok" | "bad" | "warn" | "off"; title: string }[] = [
    ...(sandbox ? [] : [{ label: "Extensión", tone: (extOk ? "ok" : "bad") as "ok" | "bad", title: health.extension ? `último latido ${agoOf(health.extension.lastSeenAt)}` : "nunca se ha conectado" }]),
    { label: "OBS", tone: obsOk ? "ok" : "bad", title: health.overlaySeenAt ? `último aviso ${agoOf(health.overlaySeenAt)}` : "no se ha abierto" },
    { label: "Stock", tone: stockTone, title: stock ? `Palmstreet ${stock.palmstreet} · pool ${stock.palmstreet - stock.diff}` : "sin lectura" },
  ];
  const color = { ok: "bg-emerald-500", bad: "bg-rose-500", warn: "bg-amber-400", off: "bg-slate-300" };
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex h-9 items-center gap-3 rounded-xl bg-white px-3 text-xs font-bold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
      title="Ver la salud en Resumen"
    >
      {dots.map((d) => (
        <span key={d.label} className="flex items-center gap-1.5" title={d.title}>
          <span className={`h-2.5 w-2.5 rounded-full ${color[d.tone]} ${d.tone === "bad" ? "animate-pulse" : ""}`} />
          {d.label}
        </span>
      ))}
    </button>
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
    <div ref={ref} className="relative flex gap-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl bg-white px-3 py-2 text-left ring-1 ring-slate-200 hover:bg-slate-50"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Pool · {pools?.length ?? 0}</span>
          <span className="truncate text-base font-black text-slate-900 sm:text-lg">
            {current ? current.name : pools === null ? "Cargando…" : selectedId === null ? "Nuevo pool" : "Elige un pool"}
          </span>
        </span>
        {current ? (
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black ${STATUS_META[current.status].className}`}>
            {STATUS_META[current.status].label}
          </span>
        ) : null}
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-slate-400" />
      </button>
      <button type="button" onClick={onNew} className={`${btn} h-auto bg-violet-600 text-white`} title="Nuevo pool">
        <Plus className="h-4 w-4" /> <span className="hidden sm:inline">Nuevo pool</span>
      </button>
      {open ? (
        <ul className="absolute inset-x-0 top-full z-40 mt-1 flex max-h-[60vh] flex-col gap-0.5 overflow-y-auto rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-slate-200">
          {sorted.map((pool) => (
            <li key={pool.id}>
              <button
                type="button"
                onClick={() => {
                  onSelect(pool.id);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left ${pool.id === selectedId ? "bg-violet-50" : "hover:bg-slate-50"}`}
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-bold text-slate-900">{pool.name}</span>
                  <span className="text-[11px] text-slate-500">
                    Quedan {pool.available} de {total(pool)}
                    {pool.unverified ? ` · ${pool.unverified} por revisar` : ""}
                    {pool.palmstreet ? ` · Palmstreet ${pool.palmstreet.quantity}` : ""}
                    {pool.activatedAt ? ` · ${timeOf(pool.activatedAt)}` : ""}
                  </span>
                </span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black ${STATUS_META[pool.status].className}`}>
                  {STATUS_META[pool.status].label}
                </span>
                {pool.id === selectedId ? <Check className="h-4 w-4 shrink-0 text-violet-600" /> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** El pool elegido: estado, acción principal y cómo va (barra de progreso + números). */
function PoolHero({
  switcher,
  detail,
  stats,
  busy,
  run,
  editing,
  onToggleEdit,
}: {
  switcher: React.ReactNode;
  detail: PoolDetail;
  stats: PoolStats;
  busy: string | null;
  run: (key: string, body: Record<string, unknown>) => Promise<unknown>;
  editing: boolean;
  onToggleEdit: () => void;
}) {
  const { pool, draws } = detail;
  const total = stats.remaining + stats.pending + stats.drawn;
  const pctOf = (n: number) => (total ? `${(n / total) * 100}%` : "0%");
  const share = (n: number) => (stats.remaining ? `${Math.round((n / stats.remaining) * 100)}%` : "0%");
  return (
    <section className="flex flex-col gap-3 rounded-3xl bg-white p-3 ring-1 ring-slate-200 sm:p-4">
      {switcher}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <span className="min-w-0 flex-1 text-xs text-slate-500">
          Producto con «{pool.productMatch}» · <b className="text-slate-700">{money(pool.priceMxn)} MXN</b> el sobre
          {pool.activatedAt && pool.status === "ACTIVE" ? ` · activo desde ${timeOf(pool.activatedAt)}` : ""}
        </span>
        <div className="flex gap-2">
          {pool.status !== "ACTIVE" ? (
            <button
              type="button"
              disabled={busy !== null || pool.status === "CLOSED"}
              onClick={() => run("status", { op: "status", poolId: pool.id, status: "ACTIVE" })}
              className={`${btn} flex-1 bg-emerald-600 text-white sm:flex-none`}
            >
              {busy === "status" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Activar
            </button>
          ) : (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => run("status", { op: "status", poolId: pool.id, status: "DRAFT" })}
              className={`${btn} flex-1 bg-slate-900 text-white sm:flex-none`}
            >
              {busy === "status" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Pause className="h-4 w-4" />} Pausar
            </button>
          )}
          <button
            type="button"
            onClick={onToggleEdit}
            className={`${btn} ring-1 ${editing ? "bg-violet-50 text-violet-700 ring-violet-200" : "bg-white text-slate-700 ring-slate-200"}`}
            title="Nombre, producto, precio y opciones del overlay"
          >
            <Settings2 className="h-4 w-4" /> <span className="hidden sm:inline">Ajustes</span>
          </button>
          {pool.status !== "CLOSED" ? (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => {
                if (window.confirm("¿Cerrar este pool? Deja de sacar cartas; el registro se queda.")) {
                  run("close", { op: "status", poolId: pool.id, status: "CLOSED" });
                }
              }}
              className={`${btn} bg-white text-slate-700 ring-1 ring-slate-200`}
              title="Cerrar el pool (el registro se queda)"
            >
              <Square className="h-4 w-4" /> <span className="hidden sm:inline">Cerrar</span>
            </button>
          ) : null}
          {!draws.length ? (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => {
                if (window.confirm("¿Borrar el pool y sus cartas?")) run("delete", { op: "delete_pool", poolId: pool.id });
              }}
              className={`${btn} bg-white text-rose-600 ring-1 ring-rose-200`}
              aria-label="Borrar pool"
              title="Borrar pool (solo sin ventas)"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Barra: salieron · quedan · por revisar */}
      <div className="flex flex-col gap-1.5">
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
          <span className="bg-violet-500" style={{ width: pctOf(stats.drawn) }} title={`Salieron ${stats.drawn}`} />
          <span className="bg-emerald-500" style={{ width: pctOf(stats.remaining) }} title={`Quedan ${stats.remaining}`} />
          <span className="bg-amber-400" style={{ width: pctOf(stats.pending) }} title={`Por revisar ${stats.pending}`} />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold text-slate-500">
          <Legend color="bg-violet-500" label={`Salieron ${stats.drawn}`} />
          <Legend color="bg-emerald-500" label={`Quedan ${stats.remaining}`} />
          {stats.pending ? <Legend color="bg-amber-400" label={`Por revisar ${stats.pending}`} /> : null}
          <span className="ml-auto">{total} cartas en total</span>
        </div>
      </div>

      {/* Números clave en una sola fila (en el celular sin las notas). */}
      <div className="grid grid-cols-4 divide-x divide-slate-200 rounded-2xl bg-slate-50 py-2">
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

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center px-1 text-center sm:items-start sm:px-4 sm:text-left">
      <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</span>
      <span className="truncate text-base font-black tabular-nums text-slate-900 sm:text-xl">{value}</span>
      {hint ? <span className="hidden truncate text-[11px] text-slate-500 sm:block">{hint}</span> : null}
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
    <div className="flex flex-col items-center gap-2 rounded-3xl bg-white px-6 py-12 text-center ring-1 ring-slate-200">
      <span className="text-slate-300">{icon}</span>
      <p className="text-sm font-black text-slate-800">{title}</p>
      <p className="max-w-sm text-xs text-slate-500">{body}</p>
      {action}
    </div>
  );
}

/** Resumen: qué está pasando, salud del live y lo último que salió. */
function SummaryTab({
  detail,
  stats,
  health,
  sandbox,
  busy,
  run,
  goTo,
}: {
  detail: PoolDetail;
  stats: PoolStats;
  health: Health | null;
  sandbox: boolean;
  busy: string | null;
  run: (key: string, body: Record<string, unknown>) => Promise<unknown>;
  goTo: (tab: TabKey) => void;
}) {
  const { pool, draws, cards } = detail;
  const latest = draws.filter((d) => !isTest(d) && d.cardName && !d.returnedAt).slice(0, 6);
  const hitsLeft = cards.filter((c) => c.tier === "hit" && c.available.length).sort((a, b) => (b.valueMxn ?? 0) - (a.valueMxn ?? 0));
  return (
    <>
      {pool.status === "ACTIVE" ? (
        <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
          Activo: cada orden nueva de «{pool.productMatch}» saca carta sola y el overlay la revela. Mantén la cantidad del producto en
          Palmstreet igual a las cartas que quedan (<b>{stats.remaining}</b>).
        </p>
      ) : null}
      {pool.status !== "ACTIVE" && detail.review.length ? (
        <div className="flex flex-col gap-2 rounded-2xl bg-white p-4 ring-1 ring-slate-200 sm:flex-row sm:items-center">
          <p className="flex-1 text-xs font-semibold text-slate-700">
            {detail.review.length} carta(s) de este pool no han salido y siguen apartadas en la carpeta. Si ya terminaste, regrésalas: quedan
            libres en su lugar para venderlas o armar otro pool.
          </p>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => {
              if (window.confirm(`¿Regresar ${detail.review.length} carta(s) a la carpeta? Salen de este pool y quedan libres en su lugar.`)) {
                run("release-left", { op: "release_left", poolId: pool.id });
              }
            }}
            className={`${btn} bg-white text-slate-800 ring-1 ring-slate-300`}
          >
            {busy === "release-left" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderOpen className="h-4 w-4" />} Regresar a la carpeta
          </button>
        </div>
      ) : null}

      <div className="grid min-w-0 gap-3 lg:grid-cols-5">
        {/* Salud del live */}
        <section className="flex min-w-0 flex-col gap-2 rounded-3xl bg-white p-4 ring-1 ring-slate-200 lg:col-span-2">
          <h3 className="text-sm font-black text-slate-900">Salud del live</h3>
          {health ? <HealthPanel health={health} sandbox={sandbox} busy={busy} run={run} /> : <Loader2 className="h-5 w-5 animate-spin text-slate-300" />}
        </section>

        {/* Últimas que salieron */}
        <section className="flex min-w-0 flex-col gap-2 rounded-3xl bg-white p-4 ring-1 ring-slate-200 lg:col-span-3">
          <div className="flex items-center gap-2">
            <h3 className="mr-auto text-sm font-black text-slate-900">Lo último que salió</h3>
            {latest.length ? (
              <button type="button" onClick={() => goTo("ventas")} className="text-xs font-bold text-violet-700 hover:underline">
                Ver todas →
              </button>
            ) : null}
          </div>
          {latest.length ? (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {latest.map((d) => (
                <li key={d.id} className="flex min-w-0 gap-2 rounded-2xl bg-slate-50 p-2 ring-1 ring-slate-200">
                  {d.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={d.imageUrl} alt="" className="h-16 w-[46px] shrink-0 rounded object-cover" loading="lazy" />
                  ) : null}
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-xs font-black text-slate-900">@{d.username}</span>
                    <span className="truncate text-[11px] text-slate-600">{d.cardName}</span>
                    <span className="mt-auto flex items-center gap-1">
                      <span className={`rounded px-1 text-[9px] font-black ${TIER_META[d.tier].className}`}>{TIER_META[d.tier].label}</span>
                      <span className="text-[11px] font-bold tabular-nums text-slate-700">{money(d.valueMxn)}</span>
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-xs text-slate-400">Todavía no sale ninguna carta de este pool.</p>
          )}

          {hitsLeft.length ? (
            <>
              <h3 className="mt-2 text-sm font-black text-slate-900">Hits que siguen dentro</h3>
              <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
                {hitsLeft.map((c) => (
                  <div key={c.key} className="flex w-20 shrink-0 flex-col items-center gap-1" title={`${c.name} · ${c.code}`}>
                    {c.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.imageUrl} alt="" className="h-28 w-20 rounded-lg object-cover ring-2 ring-amber-300" loading="lazy" />
                    ) : (
                      <span className="grid h-28 w-20 place-items-center rounded-lg bg-slate-100 text-[10px] text-slate-500">{c.code}</span>
                    )}
                    <span className="text-[11px] font-bold tabular-nums text-slate-700">
                      {money(c.valueMxn)}
                      {c.available.length > 1 ? ` ×${c.available.length}` : ""}
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : null}
        </section>
      </div>
    </>
  );
}

/** Cargar cartas: desde una carpeta (inventario físico) o buscando en el catálogo. */
function LoadTab({
  detail,
  busy,
  run,
}: {
  detail: PoolDetail;
  busy: string | null;
  run: (key: string, body: Record<string, unknown>) => Promise<unknown>;
}) {
  const [mode, setMode] = useState<"folder" | "search">("folder");
  if (detail.pool.status === "CLOSED") {
    return <Empty icon={<PackagePlus className="h-8 w-8" />} title="Este pool está cerrado" body="Crea un pool nuevo para cargar cartas." />;
  }
  return (
    <>
      <div className="flex w-full gap-1 rounded-2xl bg-slate-100 p-1 sm:w-fit">
        {(
          [
            ["folder", "Desde una carpeta", <FolderOpen key="f" className="h-4 w-4" />],
            ["search", "Buscar en el catálogo", <Search key="s" className="h-4 w-4" />],
          ] as const
        ).map(([key, label, icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setMode(key)}
            className={`flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold sm:flex-none ${
              mode === key ? "bg-white text-violet-700 shadow-sm" : "text-slate-500"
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

/** Las cartas del pool, con filtro por nivel y buscador. */
function CardsTab({
  detail,
  busy,
  run,
  goTo,
}: {
  detail: PoolDetail;
  busy: string | null;
  run: (key: string, body: Record<string, unknown>) => Promise<unknown>;
  goTo: (tab: TabKey) => void;
}) {
  const [query, setQuery] = useState("");
  const [tier, setTier] = useState<Tier | "all" | "left">("all");
  const { cards, pool } = detail;
  if (!cards.length) {
    return (
      <Empty
        icon={<LayoutGrid className="h-8 w-8" />}
        title="Aún no hay cartas"
        body="Cárgalas desde tu carpeta (inventario físico) o búscalas en el catálogo."
        action={
          pool.status !== "CLOSED" ? (
            <button type="button" onClick={() => goTo("cargar")} className={`${btn} mt-2 bg-violet-600 text-white`}>
              <PackagePlus className="h-4 w-4" /> Cargar cartas
            </button>
          ) : null
        }
      />
    );
  }
  const q = query.trim().toLowerCase();
  const shown = cards.filter(
    (c) =>
      (tier === "all" || (tier === "left" ? c.available.length > 0 : c.tier === tier)) &&
      (!q || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q))
  );
  const chips: [typeof tier, string][] = [
    ["all", `Todas (${cards.length})`],
    ["left", `Con copias (${cards.filter((c) => c.available.length).length})`],
    ["hit", `Hits (${cards.filter((c) => c.tier === "hit").length})`],
    ["good", `Buenas (${cards.filter((c) => c.tier === "good").length})`],
    ["normal", `Normales (${cards.filter((c) => c.tier === "normal").length})`],
  ];
  return (
    <section className="flex flex-col gap-3 rounded-3xl bg-white p-4 ring-1 ring-slate-200">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nombre o código" className={`${inputClass} pl-9`} />
        </div>
        <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {chips.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTier(key)}
              className={`h-8 shrink-0 rounded-full px-3 text-xs font-bold ring-1 ${
                tier === key ? "bg-violet-600 text-white ring-violet-600" : "bg-white text-slate-600 ring-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {!shown.length ? <p className="py-6 text-center text-sm text-slate-400">Nada con ese filtro.</p> : null}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {shown.map((card) => (
          <CardTile key={card.key} card={card} poolId={pool.id} run={run} busy={busy} />
        ))}
      </div>
    </section>
  );
}

/** Registro de ventas: lo que le salió a cada quien, con buscador. */
function SalesTab({
  draws,
  busy,
  run,
}: {
  draws: DrawRow[];
  busy: string | null;
  run: (key: string, body: Record<string, unknown>) => Promise<unknown>;
}) {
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
    <section className="flex flex-col gap-3 rounded-3xl bg-white p-4 ring-1 ring-slate-200">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Sobres" value={`${delivered.length}`} hint={refunds ? `${refunds} sin carta` : undefined} />
        <Stat label="Compradores" value={`${buyers}`} />
        <Stat label="Valor entregado" value={money(value)} />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Usuario, carta, código u orden" className={`${inputClass} pl-9`} />
        </div>
        <div className="flex flex-wrap gap-3">
          {refunds ? (
            <label className="flex items-center gap-1.5 text-xs font-semibold text-rose-700">
              <input type="checkbox" checked={onlyRefund} onChange={(e) => setOnlyRefund(e.target.checked)} className="accent-rose-600" />
              Solo por reembolsar ({refunds})
            </label>
          ) : null}
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <input type="checkbox" checked={hideTests} onChange={(e) => setHideTests(e.target.checked)} className="accent-violet-600" />
            Ocultar pruebas
          </label>
        </div>
      </div>
      <span className="text-xs text-slate-500">Toca una venta para ver todo de la compra y dónde está la carta.</span>
      {!shown.length ? (
        <p className="py-6 text-center text-sm text-slate-400">{base.length ? "Nada con esa búsqueda." : "Todavía no sale ninguna carta."}</p>
      ) : null}
      <ol className="flex flex-col gap-1">
        {shown.map((draw) => (
          <DrawItem key={draw.id} draw={draw} busy={busy} run={run} />
        ))}
      </ol>
    </section>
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
      className="flex flex-col gap-3 rounded-3xl bg-white p-4 ring-1 ring-slate-200"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ id: pool?.id, name, productMatch, priceMxn: Number(price), showBoard, showShowcase });
      }}
    >
      <h2 className="text-base font-black text-slate-900">{pool ? "Ajustes del pool" : "Nuevo pool"}</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-xs font-bold text-slate-600">
          Nombre (se ve en el stream)
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-bold text-slate-600">
          El producto en Palmstreet contiene…
          <input value={productMatch} onChange={(e) => setProductMatch(e.target.value)} className={inputClass} placeholder="Mystery Pack" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-bold text-slate-600">
          Precio del sobre (MXN)
          <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="numeric" className={inputClass} />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
        <input type="checkbox" checked={showBoard} onChange={(e) => setShowBoard(e.target.checked)} className="h-4 w-4 accent-violet-600" />
        Mostrar «quedan N» en el overlay (para el live 24/7)
      </label>
      <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
        <input type="checkbox" checked={showShowcase} onChange={(e) => setShowShowcase(e.target.checked)} className="h-4 w-4 accent-violet-600" />
        Carrusel «Puedes ganar» en el overlay (las cartas que quedan, girando entre compras)
      </label>
      <p className="text-xs text-slate-500">
        Cuenta toda orden cuyo producto contenga ese texto (sin importar mayúsculas ni acentos), hecha después de activar el pool. Cada
        sobre de la orden = 1 carta.
      </p>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={`${btn} bg-violet-600 text-white`}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} {pool ? "Guardar" : "Crear pool"}
        </button>
        {onCancel ? (
          <button type="button" onClick={onCancel} className={`${btn} bg-white text-slate-600 ring-1 ring-slate-200`}>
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
    <li className={`flex flex-col rounded-xl bg-slate-50 ${draw.returnedAt ? "opacity-60" : ""}`}>
      <div className="flex items-center gap-2 px-2.5 py-1.5">
        {draw.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={draw.imageUrl} alt="" className="h-12 w-[34px] shrink-0 rounded object-cover" loading="lazy" />
        ) : (
          <span className="flex h-12 w-[34px] shrink-0 items-center justify-center rounded bg-slate-200 text-xs">?</span>
        )}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-bold text-slate-800">
            @{draw.username}
            {draw.liveId === "sandbox-local" ? <span className="ml-1 text-[10px] font-black text-amber-600">PRUEBA</span> : null}
          </span>
          <span className="truncate text-[11px] text-slate-500">
            {draw.cardName
            ? `${draw.cardCode} · ${draw.cardName}`
            : draw.returnReason === "ignorada"
              ? "Compra sin sorteo (pool pausado): resuelta a mano"
              : "⚠️ Sin carta: el pool estaba vacío"}
            {draw.valueMxn != null ? ` · ${money(draw.valueMxn)}` : ""}
          </span>
          <span className="truncate text-[11px] text-slate-400">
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
          <span className="shrink-0 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-black text-rose-700">CANCELADA</span>
        ) : null}
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black ${TIER_META[draw.tier].className}`}>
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
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-slate-500 ring-1 ring-slate-200 hover:bg-slate-100"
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
            className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50"
          >
            {busy === `return${draw.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Reembolsado"}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          title={open ? "Ocultar detalles" : "Ver todos los datos de la compra"}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-slate-500 ring-1 ring-slate-200 hover:bg-slate-100"
        >
          <ChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} />
        </button>
      </div>
      {open ? (
        <div className="grid grid-cols-1 gap-2 border-t border-slate-200 px-3 py-2.5 sm:grid-cols-2">
          <Detail label="Comprador">
            @{draw.username}
            {o?.firstPurchase ? <span className="ml-1 rounded bg-sky-100 px-1 text-[10px] font-black text-sky-700">1ª COMPRA</span> : null}
            {o?.buyerId ? <span className="block text-[11px] font-normal text-slate-400">id Palmstreet {o.buyerId}</span> : null}
          </Detail>
          <Detail label="Orden">
            {draw.orderNumber ?? "sin número"} <span className="font-normal text-slate-400">(#{draw.orderId})</span>
            {o?.externalOrderId ? <span className="block text-[11px] font-normal text-slate-400">id {o.externalOrderId}</span> : null}
          </Detail>
          <Detail label="Compró">
            {o ? `${o.quantity}× «${o.productName}»` : "—"}
            <span className="block text-[11px] font-normal text-slate-500">
              Pagó {o?.price ?? "—"} · este es el sobre {draw.packIndex + 1}
              {o ? ` de ${o.quantity}` : ""}
            </span>
          </Detail>
          <Detail label="Pago y estado en Palmstreet">
            {o?.paymentStatus ? (PAYMENT_LABEL[o.paymentStatus] ?? o.paymentStatus) : "—"}
            {" · "}
            {o?.platformStatus ? (PLATFORM_LABEL[o.platformStatus] ?? o.platformStatus) : "—"}
            {draw.voided ? <span className="ml-1 font-black text-rose-600">CANCELADA</span> : null}
            <span className="block text-[11px] font-normal text-slate-500">
              Fila: {o ? (QUEUE_LABEL[o.queueStatus] ?? o.queueStatus) : "—"}
              {o?.origin === "backfill" ? " · recuperada de la lista de órdenes" : ""}
            </span>
          </Detail>
          <Detail label="Le salió">
            {draw.cardName ? `${draw.cardCode} · ${draw.cardName}` : "Sin carta (reembolso)"}
            <span className="block text-[11px] font-normal text-slate-500">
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
              <span className="font-normal text-slate-400">No está reservada en una carpeta</span>
            )}
            {draw.spots.length > 1 ? (
              <span className="block text-[11px] font-normal text-slate-400">Hay varias copias: cualquiera sirve.</span>
            ) : null}
          </Detail>
          <Detail label="Horas">
            Compra: {timeFull(o?.createdAt ?? draw.createdAt)}
            <span className="block text-[11px] font-normal text-slate-500">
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
            className="flex h-9 items-center justify-center gap-1.5 rounded-xl bg-white text-xs font-bold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 sm:col-span-2"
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
    <div className="flex min-w-0 flex-col rounded-lg bg-white px-2.5 py-1.5 ring-1 ring-slate-200">
      <span className="text-[10px] font-black uppercase tracking-wide text-slate-400">{label}</span>
      <span className="text-sm font-semibold text-slate-800">{children}</span>
    </div>
  );
}

const FLAG_META: Record<ReviewFlag, { label: string; className: string; hint: string }> = {
  same_card: {
    label: "REPETIDA",
    className: "bg-rose-600 text-white",
    hint: "La misma carta está más de una vez: confirma cada copia en su lugar (la carpeta puede tener un registro de más).",
  },
  same_code: {
    label: "OTRA VERSIÓN",
    className: "bg-rose-100 text-rose-700",
    hint: "Mismo código en otra versión: en el stream se ven casi iguales. Revisa que sea la versión correcta.",
  },
  same_name: {
    label: "MISMO PERSONAJE",
    className: "bg-amber-100 text-amber-800",
    hint: "Hay otra carta del mismo personaje: al empacar, guíate por el código.",
  },
};

/**
 * Revisión física: cada copia que aún no sale, en el orden de la carpeta. Una
 * copia sin revisar NO sale en sorteos y el pool no se activa con pendientes.
 */
function ReviewSection({
  poolId,
  review,
  run,
  busy,
}: {
  poolId: number;
  review: ReviewCopy[];
  run: (key: string, body: Record<string, unknown>) => Promise<unknown>;
  busy: string | null;
}) {
  const pending = review.filter((c) => c.status === "UNVERIFIED");
  const [onlyPending, setOnlyPending] = useState(true);
  const shown = onlyPending && pending.length ? pending : review;
  const flagged = (f: ReviewFlag) => review.filter((c) => c.flags.includes(f)).length;
  const done = review.length - pending.length;
  return (
    <section className="flex flex-col gap-3 rounded-3xl bg-white p-4 ring-1 ring-slate-200">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-auto flex flex-col">
          <span className="text-sm font-black text-slate-900">Revisión física</span>
          <span className="text-xs text-slate-500">
            Ve a la carpeta y toca «La tengo» con cada carta en la mano. Si no está, quítala: así nunca se vende una carta que no existe.
          </span>
        </h3>
        {pending.length ? (
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <input type="checkbox" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} className="accent-violet-600" />
            Solo las que faltan
          </label>
        ) : null}
      </div>
      <div className="flex flex-col gap-1">
        <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${review.length ? (done / review.length) * 100 : 0}%` }} />
        </div>
        <span className="text-xs font-bold text-slate-600">
          {done} de {review.length} revisadas{pending.length ? ` · faltan ${pending.length}` : " · ¡todas listas!"}
        </span>
      </div>
      {flagged("same_card") || flagged("same_code") || flagged("same_name") ? (
        <div className="flex flex-col gap-1 rounded-2xl bg-rose-50 p-3 text-xs text-rose-900 ring-1 ring-rose-200">
          {flagged("same_card") ? (
            <span>
              <b>{flagged("same_card")} copias de cartas repetidas.</b> {FLAG_META.same_card.hint}
            </span>
          ) : null}
          {flagged("same_code") ? (
            <span>
              <b>{flagged("same_code")} con otra versión del mismo código.</b> {FLAG_META.same_code.hint}
            </span>
          ) : null}
          {flagged("same_name") ? (
            <span className="text-amber-800">
              <b>{flagged("same_name")} del mismo personaje.</b> {FLAG_META.same_name.hint}
            </span>
          ) : null}
        </div>
      ) : null}
      <ul className="flex flex-col gap-1.5">
        {shown.map((c) => {
          const ok = c.status === "AVAILABLE";
          const key = `verify${c.id}`;
          return (
            <li
              key={c.id}
              className={`flex items-center gap-2.5 rounded-2xl p-2 ring-1 ${ok ? "bg-emerald-50 ring-emerald-200" : "bg-white ring-slate-200"}`}
            >
              {c.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.imageUrl} alt="" className="h-20 w-[57px] shrink-0 rounded-md object-cover" loading="lazy" />
              ) : (
                <span className="flex h-20 w-[57px] shrink-0 items-center justify-center rounded-md bg-slate-200 text-xs">?</span>
              )}
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="w-fit rounded-md bg-slate-900 px-2 py-0.5 text-base font-black tracking-wide text-white">{c.code}</span>
                <span className="truncate text-sm font-bold text-slate-800">{c.name}</span>
                <span className="truncate text-[11px] text-slate-500">
                  {[c.rarity, c.alternateArt].filter(Boolean).join(" · ") || "—"} · {money(c.valueMxn)} · {TIER_META[c.tier].label}
                </span>
                <span className={`text-xs font-bold ${c.spot ? "text-violet-700" : "text-amber-700"}`}>
                  {c.spot ? `📍 ${spotText(c.spot)}` : "Sin carpeta: tenla aparte y confírmala"}
                </span>
                {c.flags.length ? (
                  <span className="flex flex-wrap gap-1">
                    {c.flags.map((f) => (
                      <span key={f} title={FLAG_META[f].hint} className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${FLAG_META[f].className}`}>
                        {FLAG_META[f].label}
                      </span>
                    ))}
                  </span>
                ) : null}
              </span>
              <span className="flex shrink-0 flex-col items-stretch gap-1">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => run(key, { op: "verify", poolId, ids: [c.id], verified: !ok })}
                  className={`flex h-10 items-center justify-center gap-1 rounded-xl px-3 text-xs font-black ${
                    ok ? "bg-white text-emerald-700 ring-1 ring-emerald-300" : "bg-emerald-600 text-white"
                  }`}
                  title={ok ? "Deshacer (vuelve a «por revisar» y no sale en sorteos)" : "La tengo en la mano"}
                >
                  {busy === key ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  {ok ? "Revisada" : "La tengo"}
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => {
                    if (window.confirm(`¿Quitar ${c.code} ${c.name} del pool? Vuelve a quedar libre en la carpeta.`)) {
                      run(`rmc${c.id}`, { op: "remove_cards", poolId, ids: [c.id], count: 1 });
                    }
                  }}
                  className="h-8 rounded-xl bg-white px-3 text-[11px] font-bold text-rose-600 ring-1 ring-rose-200"
                >
                  No está · quitar
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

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
 * la carpeta («Reservada para …») y entra «por revisar» hasta confirmarla en
 * la mano. Cuando sale en un sobre, la carpeta la marca vendida sola.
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
    hit: { label: "🔥 Hits", on: "bg-rose-600 text-white" },
    good: { label: "✨ Buenas", on: "bg-violet-600 text-white" },
    normal: { label: "Normales", on: "bg-slate-800 text-white" },
  };

  return (
    <section ref={sectionRef} id="armar" className="flex scroll-mt-20 flex-col gap-3 rounded-3xl bg-white p-4 ring-1 ring-slate-200">
      <h3 className="flex flex-col">
        <span className="flex items-center gap-1.5 text-sm font-black text-slate-900">
          <FolderOpen className="h-4 w-4" /> Armar desde la carpeta
        </span>
        <span className="text-xs text-slate-500">
          Tu carpeta es el inventario: cada fila es una carta física en su lugar. Al agregarla se aparta ahí, entra «por revisar» y, cuando
          sale en un sobre, la carpeta la marca vendida sola.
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
          <a href={`/lists/${data.list.id}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs font-bold text-violet-700">
            Abrir «{data.list.name}» <ExternalLink className="h-3 w-3" />
          </a>
        ) : null}
        {loading ? <Loader2 className="h-4 w-4 animate-spin text-slate-400" /> : null}
      </div>
      {error ? <p className="text-xs font-semibold text-rose-600">{error}</p> : null}

      {data ? (
        <>
          {/* Armar automático */}
          <div className="rounded-2xl bg-gradient-to-br from-violet-50 to-amber-50 p-3 ring-1 ring-violet-200">
            <button type="button" onClick={() => setAutoOpen((v) => !v)} className="flex w-full items-center justify-between gap-2 text-left">
              <span className="flex flex-col">
                <span className="flex items-center gap-1.5 text-sm font-black text-violet-900">
                  <Sparkles className="h-4 w-4" /> Armar automático
                </span>
                <span className="text-[11px] text-violet-800/80">
                  Dices cuántos sobres, cuánto quieres repartir y cuántos hits; te propone las cartas (de las libres que pasan los filtros).
                </span>
              </span>
              <ChevronDown className={`h-4 w-4 shrink-0 text-violet-700 transition ${autoOpen ? "rotate-180" : ""}`} />
            </button>
            {autoOpen ? (
              <div className="mt-3 flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <NumField label="Sobres" value={autoCount} onChange={setAutoCount} />
                  <NumField label="Valor total (MXN)" value={autoTarget} onChange={setAutoTarget} hint={`entra ${money((Number(autoCount) || 0) * priceMxn)}`} />
                  <NumField label="Hits" value={autoHits} onChange={setAutoHits} hint={`≥ ${money(priceMxn * 3)} c/u`} />
                  <NumField label="Premio mayor hasta" value={autoTop} onChange={setAutoTop} hint="vacío = 12 % del total" />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={suggest} className={`${btn} bg-violet-600 text-white`}>
                    <Sparkles className="h-4 w-4" /> Proponer cartas
                  </button>
                  <span className="text-[11px] font-semibold text-violet-900/70">
                    Usa {freeFiltered.length} libres de {freeTotal}. Para limitarlo (p. ej. páginas 1–10), ajusta los filtros de abajo.
                  </span>
                </div>
                {autoNotes.map((n) => (
                  <p key={n} className="text-xs font-bold text-amber-800">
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
                <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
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
                  className={`rounded-full px-2.5 py-1 text-xs font-black ${tiers.has(t) ? tierChip[t].on : "bg-slate-100 text-slate-400"}`}
                >
                  {tierChip[t].label}
                </button>
              ))}
              <label className="ml-1 flex items-center gap-1 text-xs font-bold text-slate-600">
                <input type="checkbox" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} className="accent-violet-600" /> Solo libres
              </label>
              <label className="flex items-center gap-1 text-xs font-bold text-slate-600">
                <input type="checkbox" checked={onlyPicked} onChange={(e) => setOnlyPicked(e.target.checked)} className="accent-violet-600" /> Solo elegidas
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-500">
                {filtered.length} en la vista · {freeFiltered.length} libres
              </span>
              <button
                type="button"
                disabled={!freeFiltered.length}
                onClick={() => setPicked((prev) => new Set([...Array.from(prev), ...freeFiltered.map((c) => c.listCardId)]))}
                className="rounded-full bg-violet-100 px-2.5 py-1 font-black text-violet-700 disabled:opacity-40"
              >
                + Elegir las {freeFiltered.length} libres de la vista
              </button>
              {picked.size ? (
                <button type="button" onClick={() => setPicked(new Set())} className="rounded-full bg-slate-100 px-2.5 py-1 font-black text-slate-600">
                  Quitar selección
                </button>
              ) : null}
            </div>
          </div>

          {/* Cartas */}
          {filtered.length ? (
            <ul className="grid max-h-[520px] grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.slice(0, shown).map((c) => {
                const free = c.state === "libre";
                const many = (copiesOf.get(c.cardId) ?? 0) > 1;
                const tier = tierOf(c);
                const on = picked.has(c.listCardId);
                return (
                  <li key={c.listCardId}>
                    <label
                      className={`flex items-center gap-2 rounded-xl p-1.5 ring-1 ${on ? "bg-violet-50 ring-violet-400" : "bg-slate-50 ring-slate-200"} ${
                        free ? "cursor-pointer" : "opacity-55"
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={!free}
                        checked={on}
                        onChange={() => toggle(c.listCardId)}
                        className="h-4 w-4 shrink-0 accent-violet-600"
                      />
                      {c.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c.imageUrl} alt="" className="h-14 w-10 shrink-0 rounded object-cover" loading="lazy" />
                      ) : null}
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-xs font-black text-slate-900">
                          {c.code} · {c.name}
                        </span>
                        <span className="truncate text-[11px] text-slate-500">{[c.rarity, c.alternateArt, c.region].filter(Boolean).join(" · ")}</span>
                        <span className="text-[11px] font-bold text-violet-700">
                          pág. {c.page ?? "?"} · fila {c.row ?? "?"} · col. {c.column ?? "?"}
                        </span>
                        {many && free ? (
                          <span className="text-[10px] font-black text-rose-600">
                            ⚠️ {copiesOf.get(c.cardId)} lugares con esta carta: ¿de verdad tienes {copiesOf.get(c.cardId)}?
                          </span>
                        ) : null}
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-sm font-black text-slate-900">{money(c.valueMxn)}</span>
                        {free ? (
                          tier !== "normal" ? (
                            <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${tier === "hit" ? "bg-rose-100 text-rose-700" : "bg-violet-100 text-violet-700"}`}>
                              {tier === "hit" ? "HIT" : "Buena"}
                            </span>
                          ) : null
                        ) : (
                          <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${FOLDER_STATE[c.state].className}`}>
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
                    className="w-full rounded-xl bg-slate-100 py-2 text-xs font-black text-slate-600"
                  >
                    Ver {Math.min(SHOW_STEP, filtered.length - shown)} más ({filtered.length - shown} restantes)
                  </button>
                </li>
              ) : null}
            </ul>
          ) : (
            <p className="text-sm text-slate-400">Nada con estos filtros.</p>
          )}

          {/* La cuenta de lo elegido */}
          {picked.size ? (
            <div className="sticky bottom-2 z-10 flex flex-col gap-1.5 rounded-2xl bg-slate-900 p-2.5 text-white shadow-xl sm:flex-row sm:items-center sm:gap-2 sm:p-3">
              <div className="grid flex-1 grid-cols-4 gap-2 sm:grid-cols-6">
                <MiniStat label="Cartas" value={String(sum.count)} />
                <MiniStat label="Valor" value={money(sum.total)} />
                <MiniStat label="Entra" value={money(sum.revenue)} hint={`${money(priceMxn)} c/u`} className="hidden sm:flex" />
                <MiniStat
                  label={sum.margin >= 0 ? "Ganas" : "Pierdes"}
                  value={money(Math.abs(sum.margin))}
                  tone={sum.margin >= 0 ? "text-lime-300" : "text-rose-300"}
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
                  <span className="hidden text-[10px] font-bold text-amber-300 sm:block">
                    {pickedDupes ? `${pickedDupes} carta(s) repetidas en la selección` : ""}
                    {pickedDupes && sum.unpriced ? " · " : ""}
                    {sum.unpriced ? `${sum.unpriced} sin precio` : ""}
                  </span>
                ) : null}
                <button type="button" disabled={busy !== null} onClick={add} className={`${btn} h-9 bg-lime-300 text-slate-900 sm:h-10`}>
                  {busy === "folder-add" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Agregar {picked.size} al pool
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
    <label className="flex flex-col gap-0.5">
      <span className="text-[10px] font-black uppercase tracking-wide text-violet-900/70">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" className={inputClass} />
      {hint ? <span className="text-[10px] font-semibold text-violet-900/60">{hint}</span> : null}
    </label>
  );
}

function RangeField({ label, from, to, setFrom, setTo }: { label: string; from: string; to: string; setFrom: (v: string) => void; setTo: (v: string) => void }) {
  const clean = (v: string) => v.replace(/[^\d]/g, "");
  return (
    <div className="flex h-10 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 text-sm">
      <span className="text-xs font-black text-slate-500">{label}</span>
      <input value={from} onChange={(e) => setFrom(clean(e.target.value))} placeholder="desde" inputMode="numeric" className="w-14 bg-transparent outline-none" />
      <span className="text-slate-300">–</span>
      <input value={to} onChange={(e) => setTo(clean(e.target.value))} placeholder="hasta" inputMode="numeric" className="w-14 bg-transparent outline-none" />
    </div>
  );
}

function MiniStat({ label, value, hint, tone, className }: { label: string; value: string; hint?: string; tone?: string; className?: string }) {
  return (
    <div className={`${className ?? "flex"} min-w-0 flex-col`}>
      <span className="text-[10px] font-black uppercase tracking-wide text-white/50">{label}</span>
      <span className={`truncate text-sm font-black ${tone ?? "text-white"}`}>{value}</span>
      {hint ? <span className="truncate text-[10px] text-white/50">{hint}</span> : null}
    </div>
  );
}

/**
 * Lista de empaque: lo que le salió a cada comprador, con el código grande y
 * su lugar en la carpeta, para separarlo sin confundir versiones parecidas.
 */
function PackingSection({
  draws,
  run,
  busy,
}: {
  draws: DrawRow[];
  run: (key: string, body: Record<string, unknown>) => Promise<unknown>;
  busy: string | null;
}) {
  const [onlyPending, setOnlyPending] = useState(true);
  const all = draws.filter((d) => d.cardName && !d.returnedAt && d.liveId !== "sandbox-local");
  const buyers = useMemo(() => {
    const m = new Map<string, DrawRow[]>();
    for (const d of [...all].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
      m.set(d.username, [...(m.get(d.username) ?? []), d]);
    }
    return Array.from(m.entries());
  }, [all]);
  if (!all.length) return null;
  const packed = all.filter((d) => d.packedAt).length;
  const visible = buyers
    .map(([user, list]) => [user, onlyPending ? list.filter((d) => !d.packedAt) : list] as const)
    .filter(([, list]) => list.length);
  return (
    <section className="flex flex-col gap-3 rounded-3xl bg-white p-4 ring-1 ring-slate-200">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-auto flex flex-col">
          <span className="flex items-center gap-1.5 text-sm font-black text-slate-900">
            <Package className="h-4 w-4" /> Lista de empaque
          </span>
          <span className="text-xs text-slate-500">
            Por comprador. Guíate por el CÓDIGO y el lugar: hay personajes con varias versiones.
          </span>
        </h3>
        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
          <input type="checkbox" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} className="accent-violet-600" />
          Solo pendientes
        </label>
      </div>
      <span className="text-xs font-bold text-slate-600">
        {packed} de {all.length} empacadas · {buyers.length} compradores
      </span>
      {!visible.length ? <p className="text-sm text-emerald-700">¡Todo empacado!</p> : null}
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        {visible.map(([user, list]) => (
          <div key={user} className="flex flex-col gap-1.5 rounded-2xl bg-slate-50 p-2.5 ring-1 ring-slate-200">
            <span className="text-sm font-black text-slate-900">
              @{user} <span className="font-semibold text-slate-500">· {buyers.find(([u]) => u === user)?.[1].length} carta(s)</span>
            </span>
            {list.map((d) => {
              const key = `pack${d.id}`;
              return (
                <label key={d.id} className={`flex cursor-pointer items-center gap-2 rounded-xl bg-white p-1.5 ring-1 ${d.packedAt ? "ring-emerald-300" : "ring-slate-200"}`}>
                  <input
                    type="checkbox"
                    checked={Boolean(d.packedAt)}
                    disabled={busy !== null}
                    onChange={(e) => run(key, { op: "pack", drawId: d.id, packed: e.target.checked })}
                    className="h-5 w-5 shrink-0 accent-emerald-600"
                  />
                  {d.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={d.imageUrl} alt="" className="h-16 w-[46px] shrink-0 rounded object-cover" loading="lazy" />
                  ) : null}
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="w-fit rounded-md bg-slate-900 px-2 py-0.5 text-sm font-black tracking-wide text-white">{d.cardCode}</span>
                    <span className="truncate text-xs font-bold text-slate-800">
                      {d.cardName}
                      {d.alternateArt ? ` · ${d.alternateArt}` : ""}
                    </span>
                    <span className="truncate text-[11px] font-bold text-violet-700">
                      {d.spots[0] ? `📍 ${spotText(d.spots[0])}` : "Sin carpeta"}
                    </span>
                    <span className="truncate text-[10px] text-slate-400">
                      {d.orderNumber ? `orden ${d.orderNumber}` : `orden #${d.orderId}`} · sobre {d.packIndex + 1}
                    </span>
                  </span>
                  {busy === key ? <Loader2 className="h-4 w-4 animate-spin text-slate-400" /> : null}
                </label>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col rounded-2xl bg-slate-50 px-3 py-2">
      <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{label}</span>
      <span className="text-xl font-black text-slate-900">{value}</span>
      {hint ? <span className="text-[11px] text-slate-500">{hint}</span> : null}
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
    <div className={`flex flex-col gap-1.5 rounded-2xl p-2 ring-1 ring-slate-200 ${empty ? "opacity-50" : ""}`}>
      <div className="relative">
        {card.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={card.imageUrl} alt={card.name} className="aspect-[5/7] w-full rounded-lg object-cover" loading="lazy" />
        ) : (
          <div className="aspect-[5/7] w-full rounded-lg bg-slate-100" />
        )}
        <span className={`absolute left-1 top-1 rounded-full px-2 py-0.5 text-[10px] font-black ${TIER_META[card.tier].className}`}>
          {TIER_META[card.tier].label}
        </span>
        <span className="absolute bottom-1 right-1 rounded-full bg-slate-900/85 px-2 py-0.5 text-[11px] font-black text-white">
          {card.available.length}/{ids.length + card.drawn}
        </span>
        {card.pending.length ? (
          <span className="absolute bottom-1 left-1 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-900">
            {card.pending.length} por revisar
          </span>
        ) : null}
      </div>
      <span className="flex flex-col">
        <span className="truncate text-xs font-bold text-slate-800">{card.name}</span>
        <span className="truncate text-[11px] text-slate-500">
          {card.code}
          {card.rarity ? ` · ${card.rarity}` : ""}
          {card.alternateArt ? " · alterna" : ""}
        </span>
        <span className="text-[11px] font-semibold text-slate-700">
          {money(card.valueMxn)} {card.manualValue ? "(a mano)" : card.valueMxn != null ? "(Market)" : ""}
        </span>
        {card.winners.map((w, i) => (
          <span key={i} className="truncate rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-emerald-700" title={timeOf(w.at)}>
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
          className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 px-2 text-xs"
        />
        <button type="submit" disabled={busy !== null || empty} className="h-8 rounded-lg bg-slate-100 px-2 text-[11px] font-bold text-slate-700">
          OK
        </button>
      </form>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={busy !== null || empty}
          onClick={() => run(`rm${card.key}`, { op: "remove_cards", poolId, ids, count: 1 })}
          className="flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-white text-[11px] font-bold text-slate-600 ring-1 ring-slate-200"
          title="Quitar una copia"
        >
          <Minus className="h-3.5 w-3.5" /> 1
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
            className="flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-white text-[11px] font-bold text-slate-600 ring-1 ring-slate-200"
            title="Agregar una copia"
          >
            <Plus className="h-3.5 w-3.5" /> 1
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
    <section className="flex flex-col gap-3 rounded-3xl bg-white p-4 ring-1 ring-slate-200">
      <h3 className="flex items-center gap-2 text-sm font-black text-slate-900">
        <Sparkles className="h-4 w-4 text-violet-600" /> Cargar cartas
      </h3>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Código (OP05-119) o nombre" className={`${inputClass} pl-9`} />
        </div>
        <select value={region} onChange={(e) => setRegion(e.target.value)} className="h-10 rounded-xl border border-slate-200 bg-white px-2 text-sm">
          <option value="US">Inglés</option>
          <option value="JP">Japonés</option>
          <option value="ALL">Todas</option>
        </select>
      </div>
      {searching ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" /> : null}
      {results && !results.length && !searching ? <p className="text-sm text-slate-400">Sin resultados.</p> : null}
      {results?.length ? (
        <div className="grid max-h-[460px] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-4 lg:grid-cols-6">
          {results.map((card) => {
            const mxn = card.marketPriceUsd != null && rate ? Math.round(card.marketPriceUsd * rate) : null;
            const key = `pick${card.id}`;
            return (
              <div key={card.id} className="flex flex-col gap-1 rounded-2xl p-1.5 ring-1 ring-slate-200">
                {card.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={card.imageUrl} alt={card.name} className="aspect-[5/7] w-full rounded-lg object-cover" loading="lazy" />
                ) : (
                  <div className="aspect-[5/7] w-full rounded-lg bg-slate-100" />
                )}
                <span className="truncate text-[11px] font-bold text-slate-800">{card.name}</span>
                <span className="truncate text-[10px] text-slate-500">
                  {card.code}
                  {card.rarity ? ` · ${card.rarity}` : ""}
                  {card.alternateArt ? ` · ${card.alternateArt}` : ""}
                </span>
                <span className="truncate text-[10px] text-slate-500">{card.setTitle ?? card.region ?? ""}</span>
                <span className="text-[11px] font-semibold text-slate-700">{mxn != null ? `${money(mxn)} MXN` : "sin precio"}</span>
                <div className="flex items-center gap-1">
                  <input
                    value={qty[card.id] ?? "1"}
                    onChange={(e) => setQty((q) => ({ ...q, [card.id]: e.target.value }))}
                    inputMode="numeric"
                    className="h-8 w-10 rounded-lg border border-slate-200 px-1 text-center text-xs"
                    aria-label="Copias"
                  />
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => run(key, { op: "add_cards", poolId, cardId: card.id, quantity: Number(qty[card.id] ?? 1) })}
                    className="flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-violet-600 text-[11px] font-bold text-white"
                  >
                    {busy === key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />} Agregar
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
    <section className="flex flex-col gap-3 rounded-3xl bg-white p-4 ring-1 ring-slate-200">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto flex flex-col">
          <span className="text-base font-black text-slate-900">Videos de Ohara chan</span>
          <span className="text-xs text-slate-500">
            Capa a pantalla completa (vertical 1080×1920) detrás de todo el overlay. MP4 en H.264 (no HEVC/H.265: OBS puede no
            reproducirlo), sin audio. Cada video empieza en el cuadro en que termina el anterior.
          </span>
        </h2>
        <button
          type="button"
          disabled={busy !== null || (!settings.videosEnabled && !count)}
          onClick={() => run("videos_enabled", { op: "videos_enabled", enabled: !settings.videosEnabled })}
          className={`${btn} ${settings.videosEnabled ? "bg-emerald-600 text-white" : "bg-slate-900 text-white"}`}
        >
          {busy === "videos_enabled" ? <Loader2 className="h-4 w-4 animate-spin" /> : settings.videosEnabled ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {settings.videosEnabled ? "Prendidos · apagar" : "Prender en el overlay"}
        </button>
      </div>
      {settings.videosEnabled ? (
        <p className="rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-900 ring-1 ring-amber-200">
          Prendidos: el overlay muestra los videos encima de lo que haya detrás (tu cámara). Apágalos para tu live normal.
        </p>
      ) : null}
      {count ? (
        <p className="flex flex-col rounded-2xl bg-violet-50 p-3 text-xs text-violet-900 ring-1 ring-violet-200">
          <span className="font-black">
            Cada compra: la carta sale a los {secs(first.cardMs)} y el sobre dura {secs(first.durationMs)}
          </span>
          <span>
            {first.introMs ? `venta ${secs(first.introMs)} → ` : ""}apertura → carta y reacción (mín. 12 s para leerla y tomar captura).
            {first.introMs ? ` Los demás sobres de la misma orden no repiten la venta: ${secs(next.durationMs)} cada uno.` : ""} Los
            cambios cuentan para los sobres que se sorteen después.
          </span>
        </p>
      ) : null}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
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
    <div className="flex flex-col gap-2 rounded-2xl p-3 ring-1 ring-slate-200">
      <div className="flex flex-col">
        <span className="text-sm font-black text-slate-800">
          {item.label}
          {video?.durationMs ? <span className="ml-1 font-semibold text-slate-400">· {secs(video.durationMs)}</span> : null}
        </span>
        <span className="text-[11px] text-slate-500">{item.hint}</span>
      </div>
      {url && image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="aspect-[9/16] max-h-56 w-full rounded-xl bg-black object-contain" />
      ) : url ? (
        <video src={url} className="aspect-[9/16] max-h-56 w-full rounded-xl bg-black object-contain" muted loop playsInline controls preload="metadata" />
      ) : (
        <div className="flex aspect-[9/16] max-h-56 w-full items-center justify-center rounded-xl bg-slate-100 text-xs font-semibold text-slate-400">
          Sin video
        </div>
      )}
      {item.slot === "opening" && url ? <TearInput video={video!} busy={busy} onSave={(tearAtMs) => run(key, { op: "video", slot: "opening", tearAtMs })} /> : null}
      <div className="flex items-center gap-1.5">
        <label className={`${btn} h-9 flex-1 cursor-pointer bg-violet-600 text-white`}>
          {uploading || busy === key ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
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
            className={`${btn} h-9 bg-white text-rose-600 ring-1 ring-rose-200`}
            aria-label="Quitar video"
          >
            <Trash2 className="h-4 w-4" />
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
