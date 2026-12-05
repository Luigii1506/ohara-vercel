"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Bell,
  BellOff,
  Bug,
  Check,
  CircleDot,
  MessageSquare,
  Package,
  PackageOpen,
  Plus,
  RotateCcw,
  ShoppingBag,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { playOverlaySfx, unlockOverlayAudio } from "@/lib/live-overlay/sfx";
import OrderDetailDialog from "@/components/live-stream/OrderDetailDialog";
import {
  LIVE_STREAM_ORDER_STATUS_LABEL,
  isOlderVersion,
  isPlatformVoided,
  type LiveStreamOrderStatusValue,
} from "@/lib/live-stream/types";

/**
 * Panel del stream (Palmstreet): cola de compras, chat en vivo, encuestas por
 * emoji/palabra y depuración del parser. Los datos llegan desde la extensión de
 * Chrome → /api/live/stream/ingest; aquí solo se consulta cada 2 s.
 */

type Order = {
  id: number;
  username: string;
  avatarUrl: string | null;
  productName: string;
  quantity: number;
  status: LiveStreamOrderStatusValue;
  note: string | null;
  externalOrderId: string | null;
  priceCents: number | null;
  currency: string | null;
  firstPurchase: boolean | null;
  /** "live" (aviso en vivo), "backfill" (recuperada de la lista) o "manual". */
  origin: string;
  orderNumber: string | null;
  platformStatus: string | null;
  paymentStatus: string | null;
  createdAt: string;
};

const money = (cents: number, currency?: string | null) =>
  `$${(cents / 100).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${currency ? ` ${currency}` : ""}`;

type LiveEvent = {
  id: number;
  kind: string;
  source: string;
  username: string | null;
  avatarUrl: string | null;
  text: string | null;
  createdAt: string;
  payload?: unknown;
};

type PollOption = {
  key: string;
  label: string;
  emojis: string[];
  keywords: string[];
  count: number;
  voters: { username: string; text: string | null; updatedAt: string }[];
};

type Poll = {
  id: number;
  question: string;
  status: "ACTIVE" | "CLOSED";
  allowChange: boolean;
  createdAt: string;
  options: PollOption[];
  totalVotes: number;
};

type LiveHealth = {
  liveId: string;
  online: boolean;
  firstSeenAt: string;
  lastSeenAt: string;
  lastFrameAt: string | null;
  viewerCount: number | null;
  tabCount: number | null;
  tabsDiscarded: number | null;
  extVersion: string | null;
};

type Snapshot = {
  liveId: string | null;
  extLatest: string;
  live: LiveHealth | null;
  currentLiveId: string | null;
  lives: LiveHealth[];
  onlineLiveIds: string[];
  reconciliation: {
    source: "orders" | "summary";
    platformTotalCents: number | null;
    oharaTotalCents: number;
    platformCount: number | null;
    oharaCount: number | null;
    currency: string | null;
    at: string | null;
  } | null;
  orders: Order[];
  events: LiveEvent[];
  polls: Poll[];
  rawCount: number;
};

type Tab = "orders" | "chat" | "polls" | "debug";

const POLL_MS = 2000;
const PLATFORM = "palmstreet";

const STATUS_STYLE: Record<LiveStreamOrderStatusValue, string> = {
  PENDING: "bg-amber-100 text-amber-800",
  ACCEPTED: "bg-sky-100 text-sky-800",
  OPENED: "bg-violet-100 text-violet-800",
  DONE: "bg-emerald-100 text-emerald-800",
  REJECTED: "bg-slate-200 text-slate-500 line-through",
};

const ACTIVE_STATUSES: LiveStreamOrderStatusValue[] = ["PENDING", "ACCEPTED", "OPENED"];

const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

const ago = (iso: string) => {
  const seconds = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return `hace ${seconds}s`;
  if (seconds < 3600) return `hace ${Math.round(seconds / 60)} min`;
  return `hace ${Math.round(seconds / 3600)} h`;
};

function Avatar({ name, url, size = 32 }: { name: string | null; url: string | null; size?: number }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full bg-slate-900 text-xs font-black uppercase text-white"
      style={{ width: size, height: size }}
    >
      {(name ?? "?").slice(0, 1)}
    </span>
  );
}

export default function LiveStreamClient() {
  const [tab, setTab] = useState<Tab>("orders");
  const [liveFilter, setLiveFilter] = useState<string>(""); // "" = live actual
  const [data, setData] = useState<Snapshot | null>(null);
  const [rawEvents, setRawEvents] = useState<LiveEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(false);
  const [detailOrderId, setDetailOrderId] = useState<number | null>(null);
  const knownOrderIds = useRef<Set<number> | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams({ platform: PLATFORM });
    if (liveFilter) params.set("liveId", liveFilter);
    try {
      const res = await fetch(`/api/admin/live-stream?${params}`, { cache: "no-store" });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `HTTP ${res.status}`);
      const json = (await res.json()) as Snapshot;
      setData(json);
      setError(null);

      // Aviso de compras nuevas (no en la primera carga).
      const ids = new Set(json.orders.map((order) => order.id));
      if (knownOrderIds.current) {
        const fresh = json.orders.filter((order) => !knownOrderIds.current!.has(order.id));
        if (fresh.length && soundOn) playOverlaySfx("coin");
      }
      knownOrderIds.current = ids;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar");
    }
  }, [liveFilter, soundOn]);

  const loadRaw = useCallback(async () => {
    const params = new URLSearchParams({ platform: PLATFORM, kinds: "raw", liveId: liveFilter || "all" });
    const res = await fetch(`/api/admin/live-stream?${params}`, { cache: "no-store" });
    if (res.ok) setRawEvents(((await res.json()) as Snapshot).events);
  }, [liveFilter]);

  useEffect(() => {
    knownOrderIds.current = null;
  }, [liveFilter]);

  useEffect(() => {
    load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (tab === "debug") loadRaw();
  }, [tab, loadRaw]);

  const act = useCallback(
    async (payload: Record<string, unknown>, key: string) => {
      setBusy(key);
      try {
        const res = await fetch("/api/admin/live-stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ platform: PLATFORM, ...payload }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          setError(json?.error ?? `HTTP ${res.status}`);
          return false;
        }
        await load();
        return true;
      } finally {
        setBusy(null);
      }
    },
    [load]
  );

  const counts = useMemo(() => {
    const result: Record<string, number> = { active: 0 };
    for (const order of data?.orders ?? []) {
      result[order.status] = (result[order.status] ?? 0) + 1;
      if (ACTIVE_STATUSES.includes(order.status)) result.active += 1;
    }
    return result;
  }, [data?.orders]);

  const activePoll = data?.polls.find((poll) => poll.status === "ACTIVE") ?? null;
  const live = data?.live ?? null;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 p-3 sm:p-6">
      {/* ── Encabezado ─────────────────────────────────────────────────── */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-black tracking-tight text-slate-900">Stream · Palmstreet</h1>
          <p className="text-sm text-slate-500">
            Chat, compras y encuestas leídos por la extensión de Chrome desde el broadcast.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ConnectionPill live={live} hasData={Boolean(data)} />
          <select
            value={liveFilter}
            onChange={(event) => setLiveFilter(event.target.value)}
            className="h-9 max-w-[16rem] rounded-lg border border-slate-200 bg-white px-2 text-sm"
          >
            <option value="">
              Live actual{data?.currentLiveId ? ` (${data.currentLiveId.slice(0, 8)}…)` : ""}
            </option>
            <option value="all">Todos los lives</option>
            {(data?.lives ?? []).map((row) => (
              <option key={row.liveId} value={row.liveId}>
                {row.online ? "● " : ""}
                {row.liveId.slice(0, 10)}… · {new Date(row.lastSeenAt).toLocaleDateString("es-MX")}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              unlockOverlayAudio();
              setSoundOn((on) => !on);
              if (!soundOn) playOverlaySfx("coin");
            }}
            className={`flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold ${
              soundOn ? "bg-slate-900 text-white" : "border border-slate-200 bg-white text-slate-700"
            }`}
            title="Sonido al entrar una compra"
          >
            {soundOn ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
            Sonido
          </button>
        </div>
      </header>

      {error && (
        <div className="flex items-start justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Cerrar">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {data && <HealthBanners data={data} liveFilter={liveFilter} onSelectLive={setLiveFilter} />}

      {/* ── Pestañas ───────────────────────────────────────────────────── */}
      <nav className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
        {(
          [
            ["orders", "Compras", ShoppingBag, counts.active],
            ["chat", "Chat", MessageSquare, null],
            ["polls", "Encuestas", BarChart3, activePoll ? activePoll.totalVotes : null],
            ["debug", "Depurar", Bug, data?.rawCount || null],
          ] as const
        ).map(([key, label, Icon, badge]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold ${
              tab === key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"
            }`}
          >
            <Icon className="h-4 w-4" />
            <span className="hidden sm:inline">{label}</span>
            {badge ? (
              <span className="rounded-full bg-slate-900 px-1.5 text-[11px] font-bold text-white">{badge}</span>
            ) : null}
          </button>
        ))}
      </nav>

      {!data ? (
        <p className="py-10 text-center text-sm text-slate-400">Cargando…</p>
      ) : tab === "orders" ? (
        <OrdersTab
          orders={data.orders}
          counts={counts}
          act={act}
          busy={busy}
          liveId={data.liveId}
          onOpen={setDetailOrderId}
        />
      ) : tab === "chat" ? (
        <ChatTab events={data.events} activePoll={activePoll} />
      ) : tab === "polls" ? (
        <PollsTab polls={data.polls} act={act} busy={busy} liveId={data.liveId} />
      ) : (
        <DebugTab events={rawEvents} reload={loadRaw} act={act} busy={busy} />
      )}

      <OrderDetailDialog
        orderId={detailOrderId}
        onClose={() => setDetailOrderId(null)}
        refreshKey={data?.orders}
        onOpenOrder={setDetailOrderId}
      />
    </div>
  );
}

function ConnectionPill({ live, hasData }: { live: LiveHealth | null; hasData: boolean }) {
  if (!live) {
    return (
      <span className="flex h-9 items-center gap-1.5 rounded-lg bg-slate-100 px-3 text-sm text-slate-500">
        <CircleDot className="h-4 w-4" /> {hasData ? "Extensión sin conectar" : "…"}
      </span>
    );
  }
  return (
    <span
      className={`flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold ${
        live.online ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
      }`}
      title={`Último latido ${timeOf(live.lastSeenAt)}${live.extVersion ? ` · ext v${live.extVersion}` : ""}`}
    >
      <span className={`h-2 w-2 rounded-full ${live.online ? "animate-pulse bg-emerald-500" : "bg-red-500"}`} />
      {live.online ? "Leyendo chat" : `Sin señal (${ago(live.lastSeenAt)})`}
      {live.online && typeof live.viewerCount === "number" && (
        <span className="flex items-center gap-1 font-normal">
          <Users className="h-3.5 w-3.5" /> {live.viewerCount}
        </span>
      )}
    </span>
  );
}

const moneyCents = (cents: number, currency?: string | null) =>
  `$${(cents / 100).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${currency ? ` ${currency}` : ""}`;

/** Avisos de salud: qué puede estar fallando y qué hacer. */
function HealthBanners({
  data,
  liveFilter,
  onSelectLive,
}: {
  data: Snapshot;
  liveFilter: string;
  onSelectLive: (liveId: string) => void;
}) {
  const live = data.live;
  const banners: { tone: "red" | "amber" | "sky"; text: React.ReactNode; key: string }[] = [];

  if (data.onlineLiveIds.length > 1) {
    banners.push({
      key: "multi",
      tone: "amber",
      text: (
        <span className="flex flex-col gap-1.5">
          <span>
            Hay <b>{data.onlineLiveIds.length} lives abiertos</b> a la vez en Chrome. Cada uno se guarda por separado; elige cuál ver:
          </span>
          <span className="flex flex-wrap gap-1.5">
            {data.onlineLiveIds.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => onSelectLive(id)}
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  data.liveId === id ? "bg-amber-800 text-white" : "bg-white text-amber-900 ring-1 ring-amber-300"
                }`}
              >
                {id.slice(0, 10)}…
              </button>
            ))}
          </span>
        </span>
      ),
    });
  }

  if (live && !live.online && (liveFilter === "" || liveFilter === live.liveId)) {
    banners.push({
      key: "offline",
      tone: "red",
      text: (
        <>
          <b>La extensión no reporta desde {timeOf(live.lastSeenAt)}.</b> Revisa que la pestaña del broadcast siga abierta en
          Chrome, que la computadora no esté dormida y que haya internet. Las compras que pasen mientras tanto no entran a la
          cola.
        </>
      ),
    });
  }

  if (live?.online && (live.tabsDiscarded ?? 0) > 0) {
    banners.push({
      key: "discarded",
      tone: "red",
      text: <><b>Chrome durmió la pestaña del broadcast.</b> Ábrela y recárgala para volver a leer el chat.</>,
    });
  }

  if (live?.online && (live.tabCount ?? 0) > 1) {
    banners.push({
      key: "tabs",
      tone: "sky",
      text: (
        <>
          Este live está abierto en <b>{live.tabCount} pestañas</b>. No pasa nada: los mensajes repetidos se eliminan. Puedes
          cerrar las que sobren.
        </>
      ),
    });
  }

  if (live?.extVersion && isOlderVersion(live.extVersion, data.extLatest)) {
    banners.push({
      key: "version",
      tone: "amber",
      text: (
        <>
          La extensión está desactualizada (v{live.extVersion}, hay v{data.extLatest}). En <code>chrome://extensions</code> pulsa
          ↻ en Ohara Live y recarga la pestaña del broadcast.
        </>
      ),
    });
  }

  const rec = data.reconciliation;
  if (rec?.source === "orders" && rec.platformCount !== null && rec.oharaCount !== null && rec.oharaCount < rec.platformCount) {
    // Con la lista de órdenes, las que faltan se crean solas en la siguiente
    // lectura; si persiste, la lista vino incompleta.
    banners.push({
      key: "reconcile",
      tone: "amber",
      text: (
        <>
          Palmstreet tiene <b>{rec.platformCount}</b> órdenes en este live y Ohara <b>{rec.oharaCount}</b>. Las que faltan se
          recuperan solas en la siguiente lectura de la lista (cada ~2 min).
          {rec.at && <span className="opacity-70"> (lista de las {timeOf(rec.at)})</span>}
        </>
      ),
    });
  } else if (rec?.source === "summary" && rec.platformTotalCents !== null && rec.platformTotalCents !== rec.oharaTotalCents) {
    const diff = rec.platformTotalCents - rec.oharaTotalCents;
    banners.push({
      key: "reconcile",
      tone: "amber",
      text: (
        <>
          Palmstreet registra <b>{moneyCents(rec.platformTotalCents, rec.currency)}</b> vendidos en este live y la cola tiene{" "}
          <b>{moneyCents(rec.oharaTotalCents, rec.currency)}</b> en órdenes verificadas (
          {diff > 0 ? `faltan ${moneyCents(diff, rec.currency)}` : `sobran ${moneyCents(-diff, rec.currency)}`}). Actualiza la
          extensión a v{data.extLatest}: recupera sola las órdenes que falten.
          {rec.at && <span className="opacity-70"> (resumen de las {timeOf(rec.at)})</span>}
        </>
      ),
    });
  }

  if (!banners.length) return null;
  const toneClass = {
    red: "border-red-200 bg-red-50 text-red-800",
    amber: "border-amber-200 bg-amber-50 text-amber-900",
    sky: "border-sky-200 bg-sky-50 text-sky-900",
  };
  return (
    <div className="flex flex-col gap-2">
      {banners.map((banner) => (
        <div key={banner.key} className={`rounded-xl border px-3 py-2 text-sm ${toneClass[banner.tone]}`}>
          {banner.text}
        </div>
      ))}
    </div>
  );
}

// ─── Compras ──────────────────────────────────────────────────────────────

type Act = (payload: Record<string, unknown>, key: string) => Promise<boolean>;

const ORDER_FILTERS = [
  ["active", "Activas"],
  ["PENDING", "Pendientes"],
  ["ACCEPTED", "Aceptadas"],
  ["OPENED", "Abiertas"],
  ["DONE", "Entregadas"],
  ["REJECTED", "Rechazadas"],
  ["all", "Todas"],
] as const;

function OrdersTab({
  orders,
  counts,
  act,
  busy,
  liveId,
  onOpen,
}: {
  orders: Order[];
  counts: Record<string, number>;
  act: Act;
  busy: string | null;
  liveId: string | null;
  onOpen: (orderId: number) => void;
}) {
  const [filter, setFilter] = useState<(typeof ORDER_FILTERS)[number][0]>("active");
  const [byBuyer, setByBuyer] = useState(false);
  const [showAdd, setShowAdd] = useState(false);

  const sold = orders.filter((order) => order.status !== "REJECTED" && !isPlatformVoided(order));
  const totalCents = sold.reduce((sum, order) => sum + (order.priceCents ?? 0), 0);
  const currency = sold.find((order) => order.currency)?.currency ?? null;

  const visible = orders.filter((order) =>
    filter === "all" ? true : filter === "active" ? ACTIVE_STATUSES.includes(order.status) : order.status === filter
  );

  const groups = useMemo(() => {
    const map = new Map<string, Order[]>();
    for (const order of visible) {
      const key = order.username.toLowerCase();
      map.set(key, [...(map.get(key) ?? []), order]);
    }
    return Array.from(map.values());
  }, [visible]);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {ORDER_FILTERS.map(([key, label]) => {
          const count = key === "all" ? orders.length : counts[key] ?? 0;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
                filter === key ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"
              }`}
            >
              {label}
              <span className="opacity-60">{count}</span>
            </button>
          );
        })}
        <div className="ml-auto flex gap-1.5">
          <button
            type="button"
            onClick={() => setByBuyer((on) => !on)}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              byBuyer ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"
            }`}
          >
            Por comprador
          </button>
          <button
            type="button"
            onClick={() => setShowAdd((on) => !on)}
            className="flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200"
          >
            <Plus className="h-3.5 w-3.5" /> Manual
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {[
          ["Órdenes", String(sold.length)],
          ["Vendido", money(totalCents, currency)],
          ["Por atender", String(counts.PENDING ?? 0)],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col rounded-2xl border border-slate-200 bg-white px-3 py-2">
            <span className="text-xs text-slate-500">{label}</span>
            <span className="text-lg font-black text-slate-900">{value}</span>
          </div>
        ))}
      </div>

      {showAdd && <AddOrderForm act={act} busy={busy} liveId={liveId} onDone={() => setShowAdd(false)} />}

      {visible.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="Sin compras aquí"
          text="Cuando alguien compre en el live («X purchased “…”») aparecerá en esta cola."
        />
      ) : byBuyer ? (
        <div className="grid gap-3 md:grid-cols-2">
          {groups.map((group) => (
            <div key={group[0].username} className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-3">
              <div className="flex items-center gap-2">
                <Avatar name={group[0].username} url={group[0].avatarUrl} />
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-bold text-slate-900">{group[0].username}</span>
                  <span className="text-xs text-slate-500">
                    {group.reduce((sum, order) => sum + order.quantity, 0)} artículo(s)
                  </span>
                </div>
              </div>
              {group.map((order) => (
                <OrderRow key={order.id} order={order} act={act} busy={busy} onOpen={onOpen} compact />
              ))}
            </div>
          ))}
        </div>
      ) : (
        <ol className="flex flex-col gap-2">
          {visible.map((order, index) => (
            <li key={order.id}>
              <OrderRow order={order} act={act} busy={busy} onOpen={onOpen} position={index + 1} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function OrderRow({
  order,
  act,
  busy,
  position,
  compact,
  onOpen,
}: {
  order: Order;
  act: Act;
  busy: string | null;
  position?: number;
  compact?: boolean;
  onOpen: (orderId: number) => void;
}) {
  const [editingNote, setEditingNote] = useState(false);
  const [note, setNote] = useState(order.note ?? "");
  const loading = busy?.startsWith(`order-${order.id}`) ?? false;
  const setStatus = (status: LiveStreamOrderStatusValue) =>
    act({ action: "set_order_status", orderId: order.id, status }, `order-${order.id}-${status}`);

  const next: { status: LiveStreamOrderStatusValue; label: string; icon: typeof Check } | null =
    order.status === "PENDING"
      ? { status: "ACCEPTED", label: "Aceptar", icon: Check }
      : order.status === "ACCEPTED"
        ? { status: "OPENED", label: "Abierto", icon: PackageOpen }
        : order.status === "OPENED"
          ? { status: "DONE", label: "Entregado", icon: Package }
          : null;

  return (
    <div
      className={`flex flex-col gap-2 rounded-2xl border bg-white p-3 sm:flex-row sm:items-center ${
        order.status === "PENDING" ? "border-amber-300" : "border-slate-200"
      } ${compact ? "border-slate-100 bg-slate-50 p-2" : ""}`}
    >
      <div
        role="button"
        tabIndex={0}
        title="Ver detalle de la orden"
        onClick={() => onOpen(order.id)}
        onKeyDown={(event) => {
          if (event.key === "Enter") onOpen(order.id);
        }}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl hover:bg-slate-50"
      >
        {position !== undefined && (
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-black text-slate-600">
            {position}
          </span>
        )}
        {!compact && <Avatar name={order.username} url={order.avatarUrl} />}
        <div className="flex min-w-0 flex-col">
          {!compact && <span className="truncate font-bold text-slate-900">{order.username}</span>}
          <span className="truncate text-sm text-slate-700">
            {order.quantity > 1 && <b>{order.quantity}× </b>}
            {order.productName}
            {order.priceCents !== null && (
              <span className="text-slate-500"> · {money(order.priceCents, order.currency)}</span>
            )}
          </span>
          <span className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
            <span className={`rounded-full px-2 py-0.5 font-semibold ${STATUS_STYLE[order.status]}`}>
              {LIVE_STREAM_ORDER_STATUS_LABEL[order.status]}
            </span>
            {order.firstPurchase && (
              <span className="rounded-full bg-pink-100 px-2 py-0.5 font-semibold text-pink-700">1ª compra</span>
            )}
            {!order.externalOrderId && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-500" title="Sin order_id de la plataforma">
                manual / sin verificar
              </span>
            )}
            {order.origin === "backfill" && (
              <span
                className="rounded-full bg-sky-100 px-2 py-0.5 font-semibold text-sky-700"
                title="No llegó el aviso en vivo (la extensión no estaba leyendo); se recuperó de la lista de órdenes de Palmstreet"
              >
                recuperada
              </span>
            )}
            {isPlatformVoided(order) && (
              <span className="rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-700" title={`Palmstreet: ${[order.platformStatus, order.paymentStatus].filter(Boolean).join(" / ")}`}>
                cancelada en Palmstreet
              </span>
            )}
            {timeOf(order.createdAt)}
            {order.note && !editingNote && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setEditingNote(true);
                }}
                className="italic text-slate-500"
              >
                “{order.note}”
              </button>
            )}
          </span>
          {editingNote && (
            <form
              onClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => event.stopPropagation()}
              className="mt-1 flex gap-1"
              onSubmit={async (event) => {
                event.preventDefault();
                if (await act({ action: "set_order_note", orderId: order.id, note }, `order-${order.id}-note`)) {
                  setEditingNote(false);
                }
              }}
            >
              <input
                autoFocus
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Nota (ej. pagó envío)"
                className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 px-2 text-sm"
              />
              <button type="submit" className="rounded-lg bg-slate-900 px-2 text-xs font-bold text-white">
                Guardar
              </button>
            </form>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {next && (
          <button
            type="button"
            disabled={loading}
            onClick={() => setStatus(next.status)}
            className="flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3 text-sm font-bold text-white active:bg-slate-800 disabled:opacity-40"
          >
            <next.icon className="h-4 w-4" />
            {next.label}
          </button>
        )}
        {order.status !== "PENDING" && (
          <IconButton title="Volver a pendiente" disabled={loading} onClick={() => setStatus("PENDING")}>
            <RotateCcw className="h-4 w-4" />
          </IconButton>
        )}
        {order.status !== "REJECTED" && order.status !== "DONE" && (
          <IconButton title="Rechazar" disabled={loading} onClick={() => setStatus("REJECTED")}>
            <X className="h-4 w-4" />
          </IconButton>
        )}
        {!editingNote && (
          <IconButton title="Nota" disabled={loading} onClick={() => setEditingNote(true)}>
            <MessageSquare className="h-4 w-4" />
          </IconButton>
        )}
      </div>
    </div>
  );
}

function AddOrderForm({ act, busy, liveId, onDone }: { act: Act; busy: string | null; liveId: string | null; onDone: () => void }) {
  const [username, setUsername] = useState("");
  const [productName, setProductName] = useState("");
  const [quantity, setQuantity] = useState(1);
  return (
    <form
      className="flex flex-col gap-2 rounded-2xl border border-dashed border-slate-300 bg-white p-3 sm:flex-row"
      onSubmit={async (event) => {
        event.preventDefault();
        if (await act({ action: "add_order", username, productName, quantity, liveId }, "add-order")) onDone();
      }}
    >
      <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Usuario" className="h-10 flex-1 rounded-lg border border-slate-200 px-3 text-sm" />
      <input value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="Producto" className="h-10 flex-[2] rounded-lg border border-slate-200 px-3 text-sm" />
      <input type="number" min={1} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} className="h-10 w-20 rounded-lg border border-slate-200 px-3 text-sm" />
      <button type="submit" disabled={busy === "add-order"} className="h-10 rounded-lg bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-40">
        Agregar
      </button>
    </form>
  );
}

// ─── Chat ─────────────────────────────────────────────────────────────────

const KIND_STYLE: Record<string, string> = {
  purchase: "bg-emerald-50 ring-1 ring-emerald-200",
  purchase_hint: "bg-amber-50 ring-1 ring-amber-200",
  join: "opacity-60",
  leave: "opacity-40",
  broadcast: "bg-sky-50",
  system: "opacity-60",
};

function ChatTab({ events, activePoll }: { events: LiveEvent[]; activePoll: Poll | null }) {
  const [kinds, setKinds] = useState<Set<string>>(new Set(["chat", "purchase", "broadcast"]));
  const [query, setQuery] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  const visible = events.filter(
    (event) =>
      kinds.has(event.kind) &&
      (!query ||
        event.username?.toLowerCase().includes(query.toLowerCase()) ||
        event.text?.toLowerCase().includes(query.toLowerCase()))
  );

  useEffect(() => {
    const el = listRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [visible.length]);

  const toggle = (kind: string) =>
    setKinds((prev) => {
      const next = new Set(prev);
      if (next.has(kind)) next.delete(kind);
      else next.add(kind);
      return next;
    });

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {[
          ["chat", "Mensajes"],
          ["purchase", "Compras"],
          ["purchase_hint", "Compras (pantalla)"],
          ["join", "Entradas"],
          ["broadcast", "Avisos"],
          ["system", "Sistema"],
        ].map(([kind, label]) => (
          <button
            key={kind}
            type="button"
            onClick={() => toggle(kind)}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              kinds.has(kind) ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"
            }`}
          >
            {label}
          </button>
        ))}
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar usuario o texto…"
          className="ml-auto h-8 w-full rounded-lg border border-slate-200 px-3 text-sm sm:w-56"
        />
      </div>
      {activePoll && (
        <p className="rounded-xl bg-violet-50 px-3 py-2 text-xs text-violet-700">
          Encuesta activa: <b>{activePoll.question}</b> — los mensajes que coincidan cuentan como voto.
        </p>
      )}
      <div
        ref={listRef}
        onScroll={(event) => {
          const el = event.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
        className="flex h-[60vh] flex-col gap-1 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2"
      >
        {visible.length === 0 ? (
          <EmptyState icon={MessageSquare} title="Sin mensajes" text="Abre el broadcast en Chrome con la extensión activa." />
        ) : (
          visible.map((event) => (
            <div key={event.id} className={`flex items-start gap-2 rounded-xl px-2 py-1.5 ${KIND_STYLE[event.kind] ?? ""}`}>
              <Avatar name={event.username} url={event.avatarUrl} size={26} />
              <div className="flex min-w-0 flex-col">
                <span className="flex items-center gap-1.5 text-xs text-slate-400">
                  <b className="text-slate-700">{event.username ?? "—"}</b>
                  {timeOf(event.createdAt)}
                  {event.kind !== "chat" && <span className="uppercase">{event.kind}</span>}
                  {event.source === "dom" && <span title="Leído de la pantalla">·dom</span>}
                </span>
                <span className="whitespace-pre-wrap break-words text-sm text-slate-900">
                  {event.text ?? (event.kind === "join" ? "entró" : event.kind === "leave" ? "salió" : "")}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

// ─── Encuestas ────────────────────────────────────────────────────────────

const POLL_PRESETS: { label: string; question: string; options: { label: string; triggers: string }[] }[] = [
  {
    label: "Sí / No (🔥 / 🌶️)",
    question: "¿Abrimos otra caja?",
    options: [
      { label: "Sí", triggers: "🔥 si sí yes" },
      { label: "No", triggers: "🌶️ no nel" },
    ],
  },
  {
    label: "1 / 2 / 3",
    question: "¿Cuál sobre abrimos?",
    options: [
      { label: "Opción 1", triggers: "1 1️⃣" },
      { label: "Opción 2", triggers: "2 2️⃣" },
      { label: "Opción 3", triggers: "3 3️⃣" },
    ],
  },
];

function PollsTab({ polls, act, busy, liveId }: { polls: Poll[]; act: Act; busy: string | null; liveId: string | null }) {
  const active = polls.find((poll) => poll.status === "ACTIVE");
  const past = polls.filter((poll) => poll.status !== "ACTIVE");
  const [creating, setCreating] = useState(!active);

  return (
    <section className="flex flex-col gap-4">
      {active && <PollCard poll={active} act={act} busy={busy} />}
      {creating ? (
        <PollForm act={act} busy={busy} liveId={liveId} hasActive={Boolean(active)} onDone={() => setCreating(false)} />
      ) : (
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="flex h-11 items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 text-sm font-semibold text-slate-600"
        >
          <Plus className="h-4 w-4" /> Nueva encuesta
        </button>
      )}
      {past.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-bold text-slate-500">Anteriores</h3>
          {past.map((poll) => (
            <PollCard key={poll.id} poll={poll} act={act} busy={busy} collapsed />
          ))}
        </div>
      )}
    </section>
  );
}

function PollForm({
  act,
  busy,
  liveId,
  hasActive,
  onDone,
}: {
  act: Act;
  busy: string | null;
  liveId: string | null;
  hasActive: boolean;
  onDone: () => void;
}) {
  const [question, setQuestion] = useState(POLL_PRESETS[0].question);
  const [options, setOptions] = useState(POLL_PRESETS[0].options);
  const [allowChange, setAllowChange] = useState(true);

  return (
    <form
      className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4"
      onSubmit={async (event) => {
        event.preventDefault();
        if (await act({ action: "create_poll", question, options, allowChange, liveId }, "create-poll")) onDone();
      }}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-semibold text-slate-500">Plantillas:</span>
        {POLL_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => {
              setQuestion(preset.question);
              setOptions(preset.options);
            }}
            className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700"
          >
            {preset.label}
          </button>
        ))}
      </div>
      <label className="flex flex-col gap-1">
        <span className="text-xs font-semibold text-slate-500">Pregunta</span>
        <input value={question} onChange={(e) => setQuestion(e.target.value)} className="h-10 rounded-lg border border-slate-200 px-3 text-sm" />
      </label>
      <div className="flex flex-col gap-2">
        {options.map((option, index) => (
          <div key={index} className="flex flex-col gap-1.5 rounded-xl bg-slate-50 p-2 sm:flex-row sm:items-end">
            <label className="flex flex-1 flex-col gap-1">
              <span className="text-xs font-semibold text-slate-500">Opción {index + 1}</span>
              <input
                value={option.label}
                onChange={(e) => setOptions(options.map((o, i) => (i === index ? { ...o, label: e.target.value } : o)))}
                className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm"
              />
            </label>
            <label className="flex flex-[2] flex-col gap-1">
              <span className="text-xs font-semibold text-slate-500">Cuenta como voto si escriben (emojis o palabras, separados por espacio)</span>
              <input
                value={option.triggers}
                onChange={(e) => setOptions(options.map((o, i) => (i === index ? { ...o, triggers: e.target.value } : o)))}
                placeholder="🌶️ no nel"
                className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm"
              />
            </label>
            {options.length > 2 && (
              <IconButton title="Quitar opción" onClick={() => setOptions(options.filter((_, i) => i !== index))}>
                <Trash2 className="h-4 w-4" />
              </IconButton>
            )}
          </div>
        ))}
        {options.length < 10 && (
          <button
            type="button"
            onClick={() => setOptions([...options, { label: "", triggers: "" }])}
            className="self-start text-xs font-semibold text-slate-600"
          >
            + Agregar opción
          </button>
        )}
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={allowChange} onChange={(e) => setAllowChange(e.target.checked)} />
        Si alguien vota otra vez, cuenta su último voto
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={busy === "create-poll"} className="h-11 flex-1 rounded-xl bg-slate-900 text-sm font-bold text-white disabled:opacity-40">
          {hasActive ? "Iniciar (cierra la actual)" : "Iniciar encuesta"}
        </button>
        {hasActive && (
          <button type="button" onClick={onDone} className="h-11 rounded-xl px-4 text-sm font-semibold text-slate-600 ring-1 ring-slate-200">
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}

function PollCard({ poll, act, busy, collapsed }: { poll: Poll; act: Act; busy: string | null; collapsed?: boolean }) {
  const [open, setOpen] = useState(!collapsed);
  const [showVoters, setShowVoters] = useState<string | null>(null);
  const max = Math.max(1, ...poll.options.map((option) => option.count));
  const key = (name: string) => `poll-${poll.id}-${name}`;

  return (
    <div className={`flex flex-col gap-3 rounded-2xl border bg-white p-4 ${poll.status === "ACTIVE" ? "border-violet-300" : "border-slate-200"}`}>
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex items-start justify-between gap-2 text-left">
        <div className="flex flex-col">
          <span className="text-xs font-semibold uppercase text-slate-400">
            {poll.status === "ACTIVE" ? "🟣 En curso" : "Cerrada"} · {poll.totalVotes} votos
          </span>
          <span className="text-lg font-black text-slate-900">{poll.question}</span>
        </div>
      </button>
      {open && (
        <>
          <div className="flex flex-col gap-2">
            {poll.options.map((option) => {
              const pct = poll.totalVotes ? Math.round((option.count / poll.totalVotes) * 100) : 0;
              return (
                <div key={option.key} className="flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => setShowVoters(showVoters === option.key ? null : option.key)}
                    className="relative h-11 overflow-hidden rounded-xl bg-slate-100 text-left"
                  >
                    <span
                      className={`absolute inset-y-0 left-0 ${option.count === max && option.count > 0 ? "bg-violet-300" : "bg-slate-300"} transition-all`}
                      style={{ width: `${(option.count / max) * 100}%` }}
                    />
                    <span className="relative flex h-full items-center justify-between px-3 text-sm">
                      <span className="flex flex-col leading-tight">
                        <b className="text-slate-900">{option.label}</b>
                        <span className="text-[11px] text-slate-600">{[...option.emojis, ...option.keywords].join(" ")}</span>
                      </span>
                      <span className="flex flex-col items-end leading-tight">
                        <b className="text-slate-900">{option.count}</b>
                        <span className="text-[11px] text-slate-600">{pct}%</span>
                      </span>
                    </span>
                  </button>
                  {showVoters === option.key && (
                    <div className="flex flex-wrap gap-1 px-1">
                      {option.voters.length === 0 ? (
                        <span className="text-xs text-slate-400">Nadie todavía</span>
                      ) : (
                        option.voters.map((voter) => (
                          <span key={voter.username} title={voter.text ?? ""} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                            {voter.username}
                          </span>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {poll.status === "ACTIVE" ? (
              <button type="button" disabled={busy === key("close")} onClick={() => act({ action: "close_poll", pollId: poll.id }, key("close"))} className="h-9 rounded-xl bg-slate-900 px-3 text-sm font-bold text-white disabled:opacity-40">
                Cerrar encuesta
              </button>
            ) : (
              <button type="button" disabled={busy === key("reopen")} onClick={() => act({ action: "reopen_poll", pollId: poll.id }, key("reopen"))} className="h-9 rounded-xl px-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-200">
                Reabrir
              </button>
            )}
            <button type="button" disabled={busy === key("reset")} onClick={() => act({ action: "reset_poll_votes", pollId: poll.id }, key("reset"))} className="h-9 rounded-xl px-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-200">
              Reiniciar votos
            </button>
            <button type="button" disabled={busy === key("delete")} onClick={() => act({ action: "delete_poll", pollId: poll.id }, key("delete"))} className="h-9 rounded-xl px-3 text-sm font-semibold text-red-600 ring-1 ring-red-200">
              Borrar
            </button>
          </div>
          <p className="text-xs text-slate-400">Toca una opción para ver quién votó.</p>
        </>
      )}
    </div>
  );
}

// ─── Depurar ──────────────────────────────────────────────────────────────

function DebugTab({ events, reload, act, busy }: { events: LiveEvent[]; reload: () => void; act: Act; busy: string | null }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1 rounded-2xl bg-slate-50 p-3 text-sm text-slate-600">
        <b className="text-slate-900">Eventos que el parser no reconoce</b>
        <span>
          La extensión manda los frames del WebSocket tal cual; si Palmstreet emite un evento nuevo aparece aquí. Con eso se
          ajusta <code>lib/live-stream/palmstreet.ts</code> (sin reinstalar la extensión).
        </span>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={reload} className="h-9 rounded-xl px-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-200">
          Recargar
        </button>
        <button
          type="button"
          disabled={busy === "clear-raw"}
          onClick={async () => {
            if (await act({ action: "clear_raw" }, "clear-raw")) reload();
          }}
          className="h-9 rounded-xl px-3 text-sm font-semibold text-red-600 ring-1 ring-red-200"
        >
          Borrar todos
        </button>
      </div>
      {events.length === 0 ? (
        <EmptyState icon={Bug} title="Nada raro" text="Todos los eventos recibidos se entendieron." />
      ) : (
        events
          .slice()
          .reverse()
          .map((event) => (
            <details key={event.id} className="rounded-xl border border-slate-200 bg-white p-2 text-sm">
              <summary className="cursor-pointer">
                <b>{event.text}</b> <span className="text-xs text-slate-400">{timeOf(event.createdAt)}</span>
              </summary>
              <pre className="mt-2 max-h-80 overflow-auto rounded-lg bg-slate-900 p-2 text-[11px] text-slate-100">
                {JSON.stringify(event.payload, null, 2)}
              </pre>
            </details>
          ))
      )}
    </section>
  );
}

// ─── Utilidades UI ────────────────────────────────────────────────────────

function IconButton({
  children,
  title,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  title: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className="grid h-9 w-9 place-items-center rounded-xl text-slate-600 ring-1 ring-slate-200 active:bg-slate-100 disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function EmptyState({ icon: Icon, title, text }: { icon: typeof Bug; title: string; text: string }) {
  return (
    <div className="flex flex-col items-center gap-1 py-10 text-center">
      <Icon className="h-8 w-8 text-slate-300" />
      <b className="text-slate-700">{title}</b>
      <span className="max-w-sm text-sm text-slate-500">{text}</span>
    </div>
  );
}
