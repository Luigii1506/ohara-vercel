"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, Bell, BellOff, Bug, CircleDot, MessageSquare, ShoppingBag, Truck, Users, X } from "lucide-react";
import { playOverlaySfx, unlockOverlayAudio } from "@/lib/live-overlay/sfx";
import OrderDetailDialog from "@/components/live-stream/OrderDetailDialog";
import { OrdersTab, orderCounts, type Act, type Order, type QueueInfo, type Vip } from "@/components/live-stream/OrdersPanel";
import { Avatar, EmptyState, timeOf } from "@/components/live-stream/ui";
import PollsPanel, { type Poll, type PollTemplate } from "@/components/live-stream/PollsPanel";
import ShippingTab from "@/components/shipping/ShippingTab";
import { isOlderVersion } from "@/lib/live-stream/types";

/**
 * Panel del stream (Palmstreet): cola de compras, chat en vivo, encuestas por
 * emoji/palabra y depuración del parser. Los datos llegan desde la extensión de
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

  const counts = useMemo(() => orderCounts(data?.orders ?? []), [data?.orders]);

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
      <nav className="grid grid-cols-5 gap-1 rounded-xl bg-slate-100 p-1">
        {(
          [
            ["orders", "Compras", ShoppingBag, counts.active],
            ["shipping", "Envíos", Truck, null],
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

