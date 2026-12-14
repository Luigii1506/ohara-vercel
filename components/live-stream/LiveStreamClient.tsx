"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Bell, BellOff, Bug, ChevronLeft, MessageSquare, MoreHorizontal, Search, Users, X } from "lucide-react";
import { playOverlaySfx, unlockOverlayAudio } from "@/lib/live-overlay/sfx";
import OrderDetailDialog from "@/components/live-stream/OrderDetailDialog";
import { OrdersTab, orderCounts, type Act, type Order, type QueueInfo, type Vip } from "@/components/live-stream/OrdersPanel";
import { Avatar, EmptyState, timeOf } from "@/components/live-stream/ui";
import PollsPanel, { type Poll, type PollTemplate } from "@/components/live-stream/PollsPanel";
import ShippingTab from "@/components/shipping/ShippingTab";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { isOlderVersion } from "@/lib/live-stream/types";

/**
 * Panel del stream (Palmstreet): compras y su fila, chat en vivo, encuestas por
 * emoji/palabra y envíos; la depuración del parser vive en el menú ⋯. Los datos llegan desde la extensión de
 * Chrome → /api/live/stream/ingest; aquí solo se consulta cada 2 s.
 */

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

type LiveHealth = {
  liveId: string;
  online: boolean;
  firstSeenAt: string;
  lastSeenAt: string;
  /** Palmstreet avisó que terminó (ya no está al aire aunque la pestaña siga abierta). */
  endedAt: string | null;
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
  queue: QueueInfo;
  vips?: Vip[];
  events: LiveEvent[];
  polls: Poll[];
  templates: PollTemplate[];
  pollDurations: number[];
  rawCount: number;
};

type Tab = "orders" | "shipping" | "chat" | "polls" | "debug";

const POLL_MS = 2000;
const PLATFORM = "palmstreet";

const ago = (iso: string) => {
  const seconds = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return `hace ${seconds}s`;
  if (seconds < 3600) return `hace ${Math.round(seconds / 60)} min`;
  return `hace ${Math.round(seconds / 3600)} h`;
};

/** Datos del panel (una sola consulta cada 2 s): la usan la página completa y el riel de Ohara Studio → En vivo. */
function useStreamData() {
  const [liveFilter, setLiveFilter] = useState<string>(""); // "" = live actual
  const [data, setData] = useState<Snapshot | null>(null);
  const [rawEvents, setRawEvents] = useState<LiveEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(false);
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

  const counts = useMemo(() => orderCounts(data?.orders ?? []), [data?.orders]);
  const activePoll = data?.polls.find((poll) => poll.status === "ACTIVE") ?? null;

  return { liveFilter, setLiveFilter, data, rawEvents, loadRaw, error, setError, busy, soundOn, setSoundOn, act, counts, activePoll };
}

/** Sonido al entrar una compra. */
function SoundToggle({ soundOn, setSoundOn }: { soundOn: boolean; setSoundOn: (fn: (on: boolean) => boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => {
        unlockOverlayAudio();
        setSoundOn((on) => !on);
        if (!soundOn) playOverlaySfx("coin");
      }}
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${soundOn ? "bg-slate-900 text-white" : "text-slate-500 hover:bg-white"}`}
      title={soundOn ? "Sonido al entrar una compra: prendido" : "Sonido al entrar una compra: apagado"}
      aria-label="Sonido al entrar una compra"
      aria-pressed={soundOn}
    >
      {soundOn ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
    </button>
  );
}

export default function LiveStreamClient() {
  const [tab, setTab] = useState<Tab>("orders");
  const [menuOpen, setMenuOpen] = useState(false);
  const [detailOrderId, setDetailOrderId] = useState<number | null>(null);
  const { liveFilter, setLiveFilter, data, rawEvents, loadRaw, error, setError, busy, soundOn, setSoundOn, act, counts, activePoll } =
    useStreamData();

  useEffect(() => {
    if (tab === "debug") loadRaw();
  }, [tab, loadRaw]);

  const live = data?.live ?? null;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 self-start px-3 pb-24 pt-4 sm:px-6 sm:pt-8">
      {/* ── Encabezado: estado + live + sonido + ⋯ ─────────────────────── */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <h1 className="text-2xl font-black tracking-tight text-slate-900">Stream</h1>
          <StatusLine live={live} hasData={Boolean(data)} />
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <select
            value={liveFilter}
            onChange={(event) => setLiveFilter(event.target.value)}
            aria-label="Qué live ver"
            className="h-9 max-w-[8.5rem] rounded-full border-0 bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm ring-1 ring-slate-900/5 sm:max-w-[14rem]"
          >
            <option value="">Live actual</option>
            {(data?.lives ?? []).map((row) => (
              <option key={row.liveId} value={row.liveId}>
                {row.online ? "● " : ""}
                {liveLabel(row.firstSeenAt)}
              </option>
            ))}
            <option value="all">Todos los lives</option>
          </select>
          <SoundToggle soundOn={soundOn} setSoundOn={setSoundOn} />
          <Popover open={menuOpen} onOpenChange={setMenuOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label="Más"
                className={`relative grid h-9 w-9 place-items-center rounded-full ${
                  tab === "debug" ? "bg-slate-900 text-white" : "text-slate-500 hover:bg-white"
                }`}
              >
                <MoreHorizontal className="h-4 w-4" />
                {data?.rawCount ? <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-amber-500" /> : null}
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-60 rounded-2xl p-1.5">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setTab("debug");
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100"
              >
                <Bug className="h-4 w-4 text-slate-400" />
                <span className="flex-1">Eventos sin reconocer</span>
                {data?.rawCount ? <span className="text-xs tabular-nums text-slate-400">{data.rawCount}</span> : null}
              </button>
              {live?.extVersion && (
                <p className="px-3 pb-1.5 pt-1 text-xs text-slate-400">
                  Extensión v{live.extVersion}
                  {live.tabCount && live.tabCount > 1 ? ` · ${live.tabCount} pestañas` : ""}
                </p>
              )}
            </PopoverContent>
          </Popover>
        </div>
      </header>

      {error && (
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-red-50 px-4 py-2.5 text-sm text-red-700 ring-1 ring-red-100">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Cerrar" className="shrink-0">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {data && <HealthBanners data={data} liveFilter={liveFilter} onSelectLive={setLiveFilter} />}

      {/* ── Pestañas ───────────────────────────────────────────────────── */}
      <nav className="sticky top-0 z-20 -mx-3 bg-[#f0ecdc]/95 px-3 py-1 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="grid grid-cols-4 gap-1 rounded-full bg-slate-900/5 p-1">
          {(
            [
              ["orders", "Compras", counts.active],
              ["chat", "Chat", null],
              ["polls", "Encuestas", activePoll ? activePoll.totalVotes : null],
              ["shipping", "Envíos", null],
            ] as const
          ).map(([key, label, badge]) => (
            <button
              key={key}
              type="button"
              data-tab={key}
              onClick={() => setTab(key)}
              className={`flex items-center justify-center gap-1.5 rounded-full py-2 text-sm font-semibold transition ${
                tab === key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {label}
              {badge ? <span className="text-xs tabular-nums text-slate-400">{badge}</span> : null}
              {key === "polls" && activePoll ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-500" /> : null}
            </button>
          ))}
        </div>
      </nav>

      {!data ? (
        <p className="py-16 text-center text-sm text-slate-400">Cargando…</p>
      ) : tab === "orders" ? (
        <OrdersTab
          orders={data.orders}
          queue={data.queue}
          vips={data.vips}
          counts={counts}
          act={act}
          busy={busy}
          liveId={data.liveId}
          onOpen={setDetailOrderId}
        />
      ) : tab === "shipping" ? (
        <ShippingTab liveId={liveFilter && liveFilter !== "all" ? liveFilter : null} />
      ) : tab === "chat" ? (
        <ChatTab events={data.events} activePoll={activePoll} />
      ) : tab === "polls" ? (
        <PollsPanel
          polls={data.polls}
          templates={data.templates ?? []}
          durations={data.pollDurations ?? [30, 60, 120, 300]}
          act={act}
          busy={busy}
          liveId={data.liveId}
        />
      ) : (
        <DebugTab events={rawEvents} reload={loadRaw} act={act} busy={busy} onBack={() => setTab("orders")} />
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

// ─── Riel de Ohara Studio → En vivo ───────────────────────────────────────

export type RailTab = "orders" | "chat" | "polls";

// Una sola columna (xl) con pestañas, o dos (≥1760 px, `min-[1760px]:`): compras | chat y encuestas.
// Las clases van escritas completas: Tailwind no ve clases armadas con variables.

/**
 * La fila de compras, el chat y las encuestas al lado de la mesa del overlay,
 * con la misma consulta que la página completa. En celular la pantalla de En
 * vivo elige la pestaña (tab/onTabChange) y aquí no se pinta el menú.
 */
export function LiveStreamRail({
  tab,
  onTabChange,
  ordersExtra,
  fullHref,
}: {
  tab: RailTab;
  onTabChange: (tab: RailTab) => void;
  /** Algo debajo de la fila (la fila de prueba del sandbox). */
  ordersExtra?: React.ReactNode;
  /** La página completa (lives anteriores, depurar). */
  fullHref: string;
}) {
  const [detailOrderId, setDetailOrderId] = useState<number | null>(null);
  const [side, setSide] = useState<"chat" | "polls">("chat");
  const { data, error, setError, busy, soundOn, setSoundOn, act, counts, activePoll, setLiveFilter } = useStreamData();
  useEffect(() => {
    if (tab !== "orders") setSide(tab);
  }, [tab]);
  const live = data?.live ?? null;
  const sideTab = tab === "orders" ? side : tab;

  const tabButton = (key: RailTab, label: string, badge: number | null) => (
    <button
      key={key}
      type="button"
      onClick={() => onTabChange(key)}
      className={`flex items-center justify-center gap-1.5 rounded-full py-1.5 text-sm font-semibold transition ${
        tab === key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
      }`}
    >
      {label}
      {badge ? <span className="text-xs tabular-nums text-slate-400">{badge}</span> : null}
      {key === "polls" && activePoll ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-500" /> : null}
    </button>
  );

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 px-3 pb-2 pt-3">
        <div className="min-w-0 flex-1">
          <StatusLine live={live} hasData={Boolean(data)} />
        </div>
        <SoundToggle soundOn={soundOn} setSoundOn={setSoundOn} />
        <a
          href={fullHref}
          title="Panel completo: lives anteriores y eventos sin reconocer"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-white"
          aria-label="Panel completo"
        >
          <MoreHorizontal className="h-4 w-4" />
        </a>
      </div>

      {error || data ? (
        <div className="flex shrink-0 flex-col gap-1.5 px-3 pb-2 empty:hidden">
          {error ? (
            <div className="flex items-center justify-between gap-2 rounded-2xl bg-red-50 px-3.5 py-2 text-sm text-red-700 ring-1 ring-red-100">
              <span>{error}</span>
              <button type="button" onClick={() => setError(null)} aria-label="Cerrar" className="shrink-0">
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : null}
          {data ? <HealthBanners data={data} liveFilter="" onSelectLive={setLiveFilter} /> : null}
        </div>
      ) : null}

      {/* Pestañas: solo con una columna en escritorio (en celular las pone En vivo). */}
      <nav className={`mx-3 mb-2 hidden shrink-0 grid-cols-3 gap-1 rounded-full bg-slate-900/5 p-1 xl:grid min-[1760px]:hidden`}>
        {tabButton("orders", "Compras", counts.active)}
        {tabButton("chat", "Chat", null)}
        {tabButton("polls", "Encuestas", activePoll ? activePoll.totalVotes : null)}
      </nav>

      {!data ? (
        <p className="py-16 text-center text-sm text-slate-400">Cargando…</p>
      ) : (
        <div className="flex min-h-0 flex-1">
          <div
            className={`${tab === "orders" ? "flex" : "hidden"} min-[1760px]:flex min-h-0 w-full min-w-0 flex-col gap-3 overflow-y-auto overscroll-contain px-3 pb-6 min-[1760px]:w-1/2 min-[1760px]:border-r min-[1760px]:border-slate-900/10`}
          >
            <h3 className={`hidden shrink-0 pt-1 text-xs font-black uppercase tracking-wide text-slate-500 min-[1760px]:block`}>
              Compras {counts.active ? <span className="tabular-nums text-slate-400">· {counts.active} en fila</span> : null}
            </h3>
            <OrdersTab
              orders={data.orders}
              queue={data.queue}
              vips={data.vips}
              counts={counts}
              act={act}
              busy={busy}
              liveId={data.liveId}
              onOpen={setDetailOrderId}
            />
            {ordersExtra}
          </div>
          <div
            className={`${tab === "orders" ? "hidden" : "flex"} min-[1760px]:flex min-h-0 w-full min-w-0 flex-col gap-3 px-3 pb-3 min-[1760px]:w-1/2`}
          >
            <div className={`hidden shrink-0 grid-cols-2 gap-1 rounded-full bg-slate-900/5 p-1 min-[1760px]:grid`}>
              {(["chat", "polls"] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => (tab === "orders" ? setSide(key) : onTabChange(key))}
                  className={`flex items-center justify-center gap-1.5 rounded-full py-1.5 text-sm font-semibold ${
                    sideTab === key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {key === "chat" ? "Chat" : "Encuestas"}
                  {key === "polls" && activePoll ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-500" /> : null}
                </button>
              ))}
            </div>
            {sideTab === "chat" ? (
              <ChatTab events={data.events} activePoll={activePoll} fill />
            ) : (
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-3">
                <PollsPanel
                  polls={data.polls}
                  templates={data.templates ?? []}
                  durations={data.pollDurations ?? [30, 60, 120, 300]}
                  act={act}
                  busy={busy}
                  liveId={data.liveId}
                />
              </div>
            )}
          </div>
        </div>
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

/** "12 dic 19:40" (hora de México). */
const liveLabel = (iso: string) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("es-MX", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: "America/Mexico_City",
    })
      .formatToParts(new Date(iso))
      .map((part) => [part.type, part.value])
  );
  return `${parts.day} ${String(parts.month).replace(".", "")} ${parts.hour}:${parts.minute}`;
};

/** Sin latido por más de esto = el live ya acabó (aunque Palmstreet no haya mandado el fin). */
const STALE_MS = 2 * 60 * 60 * 1000;
const isOver = (live: LiveHealth) => Boolean(live.endedAt) || Date.now() - Date.parse(live.lastSeenAt) > STALE_MS;

/** Una línea bajo el título: al aire / terminó / sin señal / sin conectar. */
function StatusLine({ live, hasData }: { live: LiveHealth | null; hasData: boolean }) {
  if (!hasData) return <span className="text-sm text-slate-400">…</span>;
  if (!live) {
    return (
      <span className="flex items-center gap-1.5 text-sm text-slate-400">
        <span className="h-2 w-2 rounded-full bg-slate-300" /> Sin conectar
      </span>
    );
  }
  if (live.online) {
    return (
      <span
        className="flex items-center gap-1.5 text-sm font-semibold text-emerald-700"
        title={`Último latido ${timeOf(live.lastSeenAt)}`}
      >
        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" /> Al aire
        {typeof live.viewerCount === "number" && (
          <span className="flex items-center gap-1 font-normal text-slate-500">
            · <Users className="h-3.5 w-3.5" /> {live.viewerCount}
          </span>
        )}
      </span>
    );
  }
  if (isOver(live)) {
    return (
      <span className="flex items-center gap-1.5 whitespace-nowrap text-sm text-slate-500">
        <span className="h-2 w-2 rounded-full bg-slate-300" /> Terminó · {liveLabel(live.endedAt ?? live.lastSeenAt)}
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-red-600">
      <span className="h-2 w-2 rounded-full bg-red-500" /> Sin señal · {ago(live.lastSeenAt)}
    </span>
  );
}

const moneyCents = (cents: number, currency?: string | null) =>
  `$${(cents / 100).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${currency ? ` ${currency}` : ""}`;

/** Avisos de salud (solo lo que pide hacer algo), una línea cada uno. */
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
  const banners: { tone: "red" | "amber"; text: React.ReactNode; key: string }[] = [];

  if (data.onlineLiveIds.length > 1) {
    banners.push({
      key: "multi",
      tone: "amber",
      text: (
        <span className="flex flex-wrap items-center gap-1.5">
          <span>
            <b>{data.onlineLiveIds.length} lives abiertos</b> a la vez. Ver:
          </span>
          {data.onlineLiveIds.map((id) => {
            const row = data.lives.find((item) => item.liveId === id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectLive(id)}
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  data.liveId === id ? "bg-amber-900 text-white" : "bg-white text-amber-900 ring-1 ring-amber-200"
                }`}
              >
                {row ? liveLabel(row.firstSeenAt) : `${id.slice(0, 8)}…`}
              </button>
            );
          })}
        </span>
      ),
    });
  }

  // Sin señal en un live que NO ha terminado (uno terminado ya no manda nada: es normal).
  if (live && !live.online && !isOver(live) && (liveFilter === "" || liveFilter === live.liveId)) {
    banners.push({
      key: "offline",
      tone: "red",
      text: (
        <>
          <b>La extensión no reporta desde {timeOf(live.lastSeenAt).slice(0, 5)}.</b> Revisa la pestaña del broadcast en Chrome
          (abierta, compu despierta, internet).
        </>
      ),
    });
  }

  if (live?.online && (live.tabsDiscarded ?? 0) > 0) {
    banners.push({
      key: "discarded",
      tone: "red",
      text: <><b>Chrome durmió la pestaña del broadcast.</b> Ábrela y recárgala.</>,
    });
  }

  if (live?.extVersion && isOlderVersion(live.extVersion, data.extLatest)) {
    banners.push({
      key: "version",
      tone: "amber",
      text: (
        <>
          Extensión desactualizada (v{live.extVersion} → v{data.extLatest}): ↻ en <code>chrome://extensions</code> y recarga el
          broadcast.
        </>
      ),
    });
  }

  const rec = data.reconciliation;
  if (rec?.source === "orders" && rec.platformCount !== null && rec.oharaCount !== null && rec.oharaCount < rec.platformCount) {
    // Con la lista de órdenes, las que faltan se crean solas en la siguiente lectura.
    banners.push({
      key: "reconcile",
      tone: "amber",
      text: (
        <>
          Palmstreet tiene <b>{rec.platformCount}</b> órdenes y aquí hay <b>{rec.oharaCount}</b>: las que faltan entran solas en ~2 min.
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
          Palmstreet: <b>{moneyCents(rec.platformTotalCents, rec.currency)}</b> · aquí:{" "}
          <b>{moneyCents(rec.oharaTotalCents, rec.currency)}</b> (
          {diff > 0 ? `faltan ${moneyCents(diff, rec.currency)}` : `sobran ${moneyCents(-diff, rec.currency)}`}). Actualiza la
          extensión a v{data.extLatest} para recuperarlas solas.
        </>
      ),
    });
  }

  if (!banners.length) return null;
  const toneClass = {
    red: "bg-red-50 text-red-800 ring-red-100",
    amber: "bg-amber-50 text-amber-900 ring-amber-100",
  };
  return (
    <div className="flex flex-col gap-1.5">
      {banners.map((banner) => (
        <div key={banner.key} className={`flex items-start gap-2 rounded-2xl px-3.5 py-2.5 text-sm ring-1 ${toneClass[banner.tone]}`}>
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 opacity-70" />
          <span className="min-w-0">{banner.text}</span>
        </div>
      ))}
    </div>
  );
}

/** Lo que se ve en "Todo" además de los mensajes. */
const CHAT_KINDS = new Set(["chat", "purchase", "broadcast"]);
const ALL_KINDS = new Set(["chat", "purchase", "purchase_hint", "broadcast", "join", "system"]);

/** fill: llena el alto de su columna (riel de Ohara Studio) en vez de 65vh. */
function ChatTab({ events, activePoll, fill = false }: { events: LiveEvent[]; activePoll: Poll | null; fill?: boolean }) {
  const [everything, setEverything] = useState(false);
  const [query, setQuery] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const kinds = everything ? ALL_KINDS : CHAT_KINDS;
  const needle = query.trim().toLowerCase();

  const visible = events.filter(
    (event) =>
      kinds.has(event.kind) &&
      (!needle || event.username?.toLowerCase().includes(needle) || event.text?.toLowerCase().includes(needle))
  );

  useEffect(() => {
    const el = listRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [visible.length]);

  return (
    <section className={`flex flex-col gap-3 ${fill ? "min-h-0 flex-1" : ""}`}>
      <div className="flex items-center gap-2">
        <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full bg-white px-4 shadow-sm ring-1 ring-slate-900/5">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar usuario o texto"
            className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Borrar búsqueda" className="text-slate-400">
              <X className="h-4 w-4" />
            </button>
          )}
        </label>
        <div className="flex shrink-0 items-center rounded-full bg-slate-900/5 p-1">
          {([false, true] as const).map((all) => (
            <button
              key={String(all)}
              type="button"
              onClick={() => setEverything(all)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                everything === all ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"
              }`}
            >
              {all ? "Todo" : "Mensajes"}
            </button>
          ))}
        </div>
      </div>
      {activePoll && (
        <p className="flex items-center gap-2 px-1 text-xs text-violet-700">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-500" />
          Encuesta activa: <b className="truncate">{activePoll.question}</b>
        </p>
      )}
      <div
        ref={listRef}
        onScroll={(event) => {
          const el = event.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
        className={`flex ${fill ? "min-h-0 flex-1" : "h-[65vh]"} flex-col overflow-y-auto rounded-3xl bg-white px-2 py-2 shadow-sm ring-1 ring-slate-900/5`}
      >
        {visible.length === 0 ? (
          <EmptyState icon={MessageSquare} title="Sin mensajes" text="Aparecen aquí mientras la extensión lee el broadcast." />
        ) : (
          visible.map((event) => <ChatLine key={event.id} event={event} />)
        )}
      </div>
    </section>
  );
}

function ChatLine({ event }: { event: LiveEvent }) {
  const time = timeOf(event.createdAt).slice(0, 5);
  if (event.kind === "chat") {
    return (
      <div className="flex items-start gap-2.5 rounded-2xl px-2 py-1.5 hover:bg-slate-50">
        <Avatar name={event.username} url={event.avatarUrl} size={28} />
        <div className="flex min-w-0 flex-col">
          <span className="flex items-baseline gap-2 text-xs">
            <b className="truncate text-slate-800">{event.username ?? "—"}</b>
            <span className="shrink-0 tabular-nums text-slate-300">{time}</span>
          </span>
          <span className="whitespace-pre-wrap break-words text-sm text-slate-700">{event.text}</span>
        </div>
      </div>
    );
  }
  // Compras, avisos, entradas: una línea discreta.
  const tone =
    event.kind === "purchase"
      ? "text-emerald-700"
      : event.kind === "purchase_hint"
        ? "text-amber-700"
        : event.kind === "broadcast"
          ? "text-sky-700"
          : "text-slate-400";
  const icon = event.kind === "purchase" || event.kind === "purchase_hint" ? "🛍️" : event.kind === "join" ? "👋" : "·";
  return (
    <div className={`flex items-baseline gap-2 px-2 py-1 pl-[2.9rem] text-xs ${tone}`}>
      <span>{icon}</span>
      <span className="min-w-0 flex-1 break-words">
        {event.username && <b>{event.username} </b>}
        {event.text ?? (event.kind === "join" ? "entró" : "")}
      </span>
      <span className="shrink-0 tabular-nums text-slate-300">{time}</span>
    </div>
  );
}

// ─── Depurar (desde el menú ⋯) ────────────────────────────────────────────

function DebugTab({
  events,
  reload,
  act,
  busy,
  onBack,
}: {
  events: LiveEvent[];
  reload: () => void;
  act: Act;
  busy: string | null;
  onBack: () => void;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} className="flex h-9 items-center gap-1 rounded-full px-2 text-sm font-semibold text-slate-600 hover:bg-white">
          <ChevronLeft className="h-4 w-4" /> Volver
        </button>
        <h2 className="flex-1 text-sm font-bold text-slate-900">Eventos sin reconocer</h2>
        <button type="button" onClick={reload} className="h-9 rounded-full px-3 text-sm font-semibold text-slate-600 hover:bg-white">
          Recargar
        </button>
        <button
          type="button"
          disabled={busy === "clear-raw" || events.length === 0}
          onClick={async () => {
            if (await act({ action: "clear_raw" }, "clear-raw")) reload();
          }}
          className="h-9 rounded-full px-3 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40"
        >
          Borrar
        </button>
      </div>
      <p className="px-1 text-xs text-slate-500">
        Frames que el parser no entiende. Con ellos se ajusta <code>lib/live-stream/palmstreet.ts</code> (sin reinstalar la extensión).
      </p>
      {events.length === 0 ? (
        <div className="rounded-3xl bg-white shadow-sm ring-1 ring-slate-900/5">
          <EmptyState icon={Bug} title="Nada raro" text="Todos los eventos se entendieron." />
        </div>
      ) : (
        <div className="divide-y divide-slate-100 rounded-3xl bg-white shadow-sm ring-1 ring-slate-900/5">
          {events
            .slice()
            .reverse()
            .map((event) => (
              <details key={event.id} className="px-4 py-2.5 text-sm">
                <summary className="cursor-pointer">
                  <b>{event.text}</b> <span className="text-xs text-slate-400">{timeOf(event.createdAt)}</span>
                </summary>
                <pre className="mt-2 max-h-80 overflow-auto rounded-xl bg-slate-900 p-3 text-[11px] text-slate-100">
                  {JSON.stringify(event.payload, null, 2)}
                </pre>
              </details>
            ))}
        </div>
      )}
    </section>
  );
}
