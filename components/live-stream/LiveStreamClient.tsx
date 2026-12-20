"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bell, BellOff, Bug, ChevronLeft, MessageSquare, MoreHorizontal, PanelRightClose, Users } from "lucide-react";
import { playOverlaySfx, unlockOverlayAudio } from "@/lib/live-overlay/sfx";
import OrderDetailDialog from "@/components/live-stream/OrderDetailDialog";
import { OrdersTab, orderCounts, type Act, type Order, type QueueInfo, type Vip } from "@/components/live-stream/OrdersPanel";
import { Avatar, EmptyState, timeOf } from "@/components/live-stream/ui";
import PollsPanel, { type Poll, type PollTemplate } from "@/components/live-stream/PollsPanel";
import ShippingTab from "@/components/shipping/ShippingTab";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { isOlderVersion } from "@/lib/live-stream/types";
import {
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioIconButton,
  StudioPage,
  StudioSearchInput,
  StudioSegmented,
  StudioSelect,
  StudioTabs,
  StudioToolbar,
} from "@/components/studio/ui";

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

/** Datos del panel (una sola consulta cada 2 s): la usan la página completa y /studio/en-vivo. */
export function useStreamData(options?: { includeRaw?: boolean }) {
  const includeRaw = options?.includeRaw ?? false;
  const [liveFilter, setLiveFilter] = useState<string>(""); // "" = live actual
  const [data, setData] = useState<Snapshot | null>(null);
  const [rawEvents, setRawEvents] = useState<LiveEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(false);
  const soundOnRef = useRef(false);
  soundOnRef.current = soundOn;
  const knownOrderIds = useRef<Set<number> | null>(null);
  const inFlight = useRef(false);

  const load = useCallback(async (force = false) => {
    if (inFlight.current && !force) return;
    inFlight.current = true;
    const params = new URLSearchParams({ platform: PLATFORM, includeTemplates: "0" });
    if (!includeRaw) params.set("includeRaw", "0");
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
        if (fresh.length && soundOnRef.current) playOverlaySfx("coin");
      }
      knownOrderIds.current = ids;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar");
    } finally {
      inFlight.current = false;
    }
  }, [liveFilter, includeRaw]);

  const loadRaw = useCallback(async () => {
    const params = new URLSearchParams({
      platform: PLATFORM,
      kinds: "raw",
      liveId: liveFilter || "all",
      includePolls: "0",
      includeTemplates: "0",
    });
    const res = await fetch(`/api/admin/live-stream?${params}`, { cache: "no-store" });
    if (res.ok) setRawEvents(((await res.json()) as Snapshot).events);
  }, [liveFilter]);

  useEffect(() => {
    knownOrderIds.current = null;
  }, [liveFilter]);

  useEffect(() => {
    load(true);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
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
        await load(true);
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
    <StudioIconButton
      label="Sonido al entrar una compra"
      title={soundOn ? "Sonido al entrar una compra: prendido" : "Sonido al entrar una compra: apagado"}
      active={soundOn}
      variant="ghost"
      size="icon-sm"
      aria-pressed={soundOn}
      onClick={() => {
        unlockOverlayAudio();
        setSoundOn((on) => !on);
        if (!soundOn) playOverlaySfx("coin");
      }}
    >
      {soundOn ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
    </StudioIconButton>
  );
}

export default function LiveStreamClient() {
  const [tab, setTab] = useState<Tab>("orders");
  const [menuOpen, setMenuOpen] = useState(false);
  const [detailOrderId, setDetailOrderId] = useState<number | null>(null);
  const { liveFilter, setLiveFilter, data, rawEvents, loadRaw, error, setError, busy, soundOn, setSoundOn, act, counts, activePoll } =
    useStreamData({ includeRaw: true });

  useEffect(() => {
    if (tab === "debug") loadRaw();
  }, [tab, loadRaw]);

  const live = data?.live ?? null;

  return (
    <StudioPage size="default">
      {/* Toolbar: volver a En vivo + estado + selector de live + sonido + ⋯ */}
      <StudioToolbar
        left={
          <>
            <Link
              href="/studio/en-vivo"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-st-border bg-st-surface px-2.5 text-xs font-medium text-st-text transition-colors hover:bg-st-hover hover:text-st-ink"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> En vivo
            </Link>
            <span className="h-4 w-px bg-st-border" />
            <StatusLine live={live} hasData={Boolean(data)} />
          </>
        }
        right={
          <>
            <StudioSelect
              value={liveFilter}
              onChange={(event) => setLiveFilter(event.target.value)}
              aria-label="Qué live ver"
              className="h-8 w-auto max-w-[14rem] text-xs"
            >
              <option value="">Live actual</option>
              {(data?.lives ?? []).map((row) => (
                <option key={row.liveId} value={row.liveId}>
                  {row.online ? "● " : ""}
                  {liveLabel(row.firstSeenAt)}
                </option>
              ))}
              <option value="all">Todos los lives</option>
            </StudioSelect>
            <SoundToggle soundOn={soundOn} setSoundOn={setSoundOn} />
            <Popover open={menuOpen} onOpenChange={setMenuOpen}>
              <PopoverTrigger asChild>
                <StudioIconButton
                  label="Más"
                  active={tab === "debug"}
                  variant="ghost"
                  size="icon-sm"
                  className="relative"
                >
                  <MoreHorizontal className="h-4 w-4" />
                  {data?.rawCount ? <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-st-warn-dot" /> : null}
                </StudioIconButton>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-60 rounded-xl border-st-border p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setTab("debug");
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-st-text hover:bg-st-muted"
                >
                  <Bug className="h-3.5 w-3.5 text-st-subtle" />
                  <span className="flex-1">Eventos sin reconocer</span>
                  {data?.rawCount ? <span className="tabular-nums text-st-subtle">{data.rawCount}</span> : null}
                </button>
                {live?.extVersion && (
                  <p className="block px-2.5 pb-1.5 pt-1 text-[11px] text-st-subtle">
                    Extensión v{live.extVersion}
                    {live.tabCount && live.tabCount > 1 ? ` · ${live.tabCount} pestañas` : ""}
                  </p>
                )}
              </PopoverContent>
            </Popover>
          </>
        }
      />

      {error ? (
        <StudioBanner tone="danger" onDismiss={() => setError(null)}>
          {error}
        </StudioBanner>
      ) : null}

      {data && <HealthBanners data={data} liveFilter={liveFilter} onSelectLive={setLiveFilter} />}

      {/* Pestañas */}
      <StudioTabs
        value={tab === "debug" ? "orders" : tab}
        onChange={setTab}
        className="-mx-4 bg-transparent px-4 sm:-mx-6 sm:px-6"
        items={[
          { key: "orders", label: "Compras", badge: counts.active || null },
          { key: "chat", label: "Chat" },
          { key: "polls", label: "Encuestas", badge: activePoll ? activePoll.totalVotes : null, dot: activePoll ? "bg-st-info-dot animate-pulse" : undefined },
          { key: "shipping", label: "Envíos" },
        ]}
      />

      {!data ? (
        <p className="py-16 text-center text-sm text-st-subtle">Cargando…</p>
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
        refreshKey={orderRefreshKey(data?.orders, detailOrderId)}
        onOpenOrder={setDetailOrderId}
      />
    </StudioPage>
  );
}

/** Firma estable de la orden abierta para no recargar el modal cada 2 s. */
function orderRefreshKey(orders: Order[] | undefined, orderId: number | null) {
  if (!orderId || !orders) return null;
  const o = orders.find((row) => row.id === orderId);
  return o ? `${o.id}:${o.status}:${o.openedCount}:${o.note ?? ""}:${o.platformStatus ?? ""}:${o.paymentStatus ?? ""}` : null;
}

// ─── Riel de Fila de Compras (Ohara Studio → En vivo) ─────────────────────

export type StreamDataState = ReturnType<typeof useStreamData>;

/**
 * Panel lateral dedicado 100% a la Fila de Compras durante el stream.
 * - Encuestas ya vive como pestaña principal de la mesa de control.
 * - El chat no roba espacio fijo: queda accesible con 1 clic en el ícono de
 *   mensaje arriba solo cuando necesites buscar algo o revisar la extensión.
 */
export function LiveQueueRail({
  stream,
  ordersExtra,
  onCollapse,
}: {
  stream: StreamDataState;
  /** Algo debajo de la fila (la fila de prueba del sandbox). */
  ordersExtra?: React.ReactNode;
  /** Ocultar el riel en escritorio para dar 100% de ancho a la mesa de control. */
  onCollapse?: () => void;
}) {
  const [detailOrderId, setDetailOrderId] = useState<number | null>(null);
  const [showChat, setShowChat] = useState(false);
  const { data, error, setError, busy, act, counts, activePoll, setLiveFilter } = stream;
  const live = data?.live ?? null;

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col bg-st-hover">
      {/* Barra superior limpia y sin íconos misteriosos (alineada a 44px) */}
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-st-border bg-st-surface px-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="text-[13px] font-semibold text-st-ink">
            {showChat ? "Chat" : "Fila de compras"}
          </span>
          {!showChat && counts.active > 0 ? (
            <span className="rounded bg-st-muted px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-st-text">
              {counts.active}
            </span>
          ) : null}
          <span className="h-3.5 w-px shrink-0 bg-st-border" />
          <div className="min-w-0 truncate">
            <StatusLine live={live} hasData={Boolean(data)} />
          </div>
        </div>

        <StudioButton
          variant={showChat ? "primary" : "ghost"}
          size="xs"
          onClick={() => setShowChat((v) => !v)}
          title={showChat ? "Volver a la fila de compras" : "Ver mensajes del chat"}
        >
          {showChat ? (
            <>
              <ChevronLeft className="h-3.5 w-3.5" /> Fila
            </>
          ) : (
            <>
              <MessageSquare className="h-3.5 w-3.5" /> Chat
            </>
          )}
        </StudioButton>

        {onCollapse ? (
          <StudioIconButton
            label="Ocultar fila"
            title="Ocultar panel de fila para usar todo el ancho"
            variant="ghost"
            size="icon-sm"
            className="hidden xl:inline-flex"
            onClick={onCollapse}
          >
            <PanelRightClose className="h-4 w-4" />
          </StudioIconButton>
        ) : null}
      </div>

      {error || data ? (
        <div className="flex shrink-0 flex-col gap-1.5 px-3 pt-2.5 empty:hidden">
          {error ? (
            <StudioBanner tone="danger" onDismiss={() => setError(null)}>
              {error}
            </StudioBanner>
          ) : null}
          {data ? <HealthBanners data={data} liveFilter="" onSelectLive={setLiveFilter} /> : null}
        </div>
      ) : null}

      {!data ? (
        <p className="py-16 text-center text-sm text-st-subtle">Cargando…</p>
      ) : showChat ? (
        <div className="flex min-h-0 flex-1 flex-col gap-2 px-3 py-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowChat(false)}
              className="inline-flex items-center gap-1 text-xs font-medium text-st-subtle hover:text-st-ink"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Volver a la fila
            </button>
            <span className="text-[11px] text-st-subtle">Solo lectura · Palmstreet</span>
          </div>
          <ChatTab events={data.events} activePoll={activePoll} fill />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-3 py-3 pb-6">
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
      )}

      <OrderDetailDialog
        orderId={detailOrderId}
        onClose={() => setDetailOrderId(null)}
        refreshKey={orderRefreshKey(data?.orders, detailOrderId)}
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

/** Una línea de estado: al aire / terminó / sin señal / sin conectar. */
function StatusLine({ live, hasData }: { live: LiveHealth | null; hasData: boolean }) {
  if (!hasData) return <span className="text-xs text-st-subtle">Cargando…</span>;
  if (!live) {
    return (
      <span className="flex items-center gap-1.5 text-xs font-medium text-st-subtle">
        <span className="h-1.5 w-1.5 rounded-full bg-st-faint/50" /> Sin conectar
      </span>
    );
  }
  if (live.online) {
    return (
      <span
        className="flex items-center gap-1.5 text-xs font-semibold text-st-ok-ink"
        title={`Último latido ${timeOf(live.lastSeenAt)}`}
      >
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-st-ok-dot" /> Al aire
        {typeof live.viewerCount === "number" && (
          <span className="flex items-center gap-1 font-normal tabular-nums text-st-subtle">
            · <Users className="h-3 w-3" /> {live.viewerCount}
          </span>
        )}
      </span>
    );
  }
  if (isOver(live)) {
    return (
      <span className="flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-st-subtle">
        <span className="h-1.5 w-1.5 rounded-full bg-st-faint/50" /> Terminó · {liveLabel(live.endedAt ?? live.lastSeenAt)}
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-st-live-ink">
      <span className="h-1.5 w-1.5 rounded-full bg-st-live-dot" /> Sin señal · {ago(live.lastSeenAt)}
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
                  data.liveId === id ? "bg-st-warn-strong text-st-on-strong" : "bg-st-surface text-st-warn-ink ring-1 ring-st-warn-line"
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
  return (
    <div className="flex flex-col gap-1.5">
      {banners.map((banner) => (
        <StudioBanner key={banner.key} tone={banner.tone === "red" ? "danger" : "warning"}>
          {banner.text}
        </StudioBanner>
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
    <section className={`flex flex-col gap-2.5 ${fill ? "min-h-0 flex-1" : ""}`}>
      <div className="flex items-center gap-2">
        <StudioSearchInput
          value={query}
          onChange={setQuery}
          placeholder="Buscar usuario o texto"
          containerClassName="flex-1"
        />
        <StudioSegmented
          value={everything ? "all" : "chat"}
          onChange={(v) => setEverything(v === "all")}
          options={[
            { value: "chat", label: "Mensajes" },
            { value: "all", label: "Todo" },
          ]}
        />
      </div>
      {activePoll && (
        <p className="flex items-center gap-2 px-1 text-xs text-st-info-ink">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-st-info-dot" />
          Encuesta activa: <b className="truncate font-semibold">{activePoll.question}</b>
        </p>
      )}
      <div
        ref={listRef}
        onScroll={(event) => {
          const el = event.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
        className={`flex ${fill ? "min-h-0 flex-1" : "h-[65vh]"} flex-col overflow-y-auto rounded-xl border border-st-border bg-st-surface p-1.5 shadow-st-xs`}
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
      <div className="flex items-start gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-st-hover">
        <Avatar name={event.username} url={event.avatarUrl} size={26} />
        <div className="flex min-w-0 flex-col">
          <span className="flex items-baseline gap-2 text-xs">
            <b className="truncate font-semibold text-st-ink">{event.username ?? "—"}</b>
            <span className="shrink-0 tabular-nums text-st-subtle">{time}</span>
          </span>
          <span className="whitespace-pre-wrap break-words text-[13px] leading-snug text-st-text">{event.text}</span>
        </div>
      </div>
    );
  }
  // Compras, avisos, entradas: una línea discreta.
  const tone =
    event.kind === "purchase"
      ? "text-st-ok-ink"
      : event.kind === "purchase_hint"
        ? "text-st-warn-ink"
        : event.kind === "broadcast"
          ? "text-st-info-ink"
          : "text-st-subtle";
  const icon = event.kind === "purchase" || event.kind === "purchase_hint" ? "🛍️" : event.kind === "join" ? "👋" : "·";
  return (
    <div className={`flex items-baseline gap-2 px-2 py-1 pl-[2.6rem] text-xs ${tone}`}>
      <span>{icon}</span>
      <span className="min-w-0 flex-1 break-words">
        {event.username && <b>{event.username} </b>}
        {event.text ?? (event.kind === "join" ? "entró" : "")}
      </span>
      <span className="shrink-0 tabular-nums text-st-subtle">{time}</span>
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
        <StudioButton variant="ghost" size="sm" onClick={onBack}>
          <ChevronLeft className="h-3.5 w-3.5" /> Volver
        </StudioButton>
        <h2 className="flex-1 text-sm font-semibold text-st-ink">Eventos sin reconocer</h2>
        <StudioButton variant="secondary" size="sm" onClick={reload}>
          Recargar
        </StudioButton>
        <StudioButton
          variant="danger-ghost"
          size="sm"
          disabled={busy === "clear-raw" || events.length === 0}
          onClick={async () => {
            if (await act({ action: "clear_raw" }, "clear-raw")) reload();
          }}
        >
          Borrar
        </StudioButton>
      </div>
      <p className="text-xs text-st-subtle">
        Frames que el parser no entiende. Con ellos se ajusta <code className="rounded bg-st-muted px-1 py-0.5 text-[11px]">lib/live-stream/palmstreet.ts</code> (sin reinstalar la extensión).
      </p>
      {events.length === 0 ? (
        <StudioCard>
          <EmptyState icon={Bug} title="Nada raro" text="Todos los eventos se entendieron." />
        </StudioCard>
      ) : (
        <StudioCard className="divide-y divide-st-border-soft">
          {events
            .slice()
            .reverse()
            .map((event) => (
              <details key={event.id} className="px-4 py-2.5 text-sm">
                <summary className="cursor-pointer">
                  <b className="font-medium text-st-ink">{event.text}</b> <span className="text-xs tabular-nums text-st-subtle">{timeOf(event.createdAt)}</span>
                </summary>
                <pre className="mt-2 max-h-80 overflow-auto rounded-lg bg-st-primary p-3 text-[11px] text-st-on-primary">
                  {JSON.stringify(event.payload, null, 2)}
                </pre>
              </details>
            ))}
        </StudioCard>
      )}
    </section>
  );
}
