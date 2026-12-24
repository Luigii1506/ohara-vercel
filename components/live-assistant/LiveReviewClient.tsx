"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowLeft,
  Bot,
  Check,
  FileText,
  Film,
  Gift,
  Loader2,
  MessagesSquare,
  Mic,
  Package,
  Play,
  ShoppingBag,
  Truck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import RecordingPlayer, { DownloadButton } from "@/components/live-stream/RecordingPlayer";
import { isPlayable, PART_SEC } from "@/lib/live-stream/recordingTime";
import {
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioChips,
  StudioEmpty,
  StudioPage,
  StudioSearchInput,
  StudioSegmented,
  StudioStat,
  StudioTabs,
} from "@/components/studio/ui";
import type { LiveReview, ReviewFeedItem, ReviewOrder } from "@/lib/live-stream/liveReview";
import type { LivePlatform } from "@/lib/live-stream/platform";
import { PlatformBadge } from "@/components/live-stream/PlatformIcon";
import { Chip, formatLongDay, formatTime, number, post } from "./shared";

/**
 * Revisar un live (/studio/historial/<liveId>): el video a la izquierda y, al lado, el chat y tu voz AL RITMO del
 * video, las órdenes (para revisar un paquete: qué compró, cuándo se abrió, si se empacó/envió y con qué guía) y el
 * resumen de Muse. Debajo del video, un mapa de actividad: dónde hubo chat y compras (clic = saltar ahí).
 */

type Tab = "chat" | "orders" | "summary";
type FeedFilter = "all" | "chat" | "voice" | "buys" | "gifts" | "social";
type OrderFilter = "all" | "unshipped" | "mystery" | "voided";

const mxn = (value: number) => `$${Math.round(value).toLocaleString("es-MX")}`;
const clock = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
};
const hoursOf = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
};
const norm = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const SALE_TYPE: Record<string, string> = { auction: "Subasta", giveaway: "Regalo", normal: "Precio fijo", fixed: "Precio fijo" };

export default function LiveReviewClient({ liveId, platform = "palmstreet" }: { liveId: string; platform?: LivePlatform }) {
  const [data, setData] = useState<LiveReview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("chat");
  const [now, setNow] = useState(0);
  const [jumpTo, setJumpTo] = useState<{ sec: number; n: number } | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/live-review?liveId=${encodeURIComponent(liveId)}${platform === "tiktok" ? "&platform=tiktok" : ""}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `Error ${res.status}`);
      setData(json as LiveReview);
      if (!(json as LiveReview).kpis.chats && platform !== "tiktok") setTab("orders");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [liveId, platform]);
  useEffect(() => {
    load();
  }, [load]);

  const jump = useCallback((sec: number) => setJumpTo((prev) => ({ sec: Math.max(0, sec), n: (prev?.n ?? 0) + 1 })), []);

  if (error) {
    return (
      <StudioPage size="default">
        <BackLink />
        <StudioBanner tone="danger">{error}</StudioBanner>
      </StudioPage>
    );
  }
  if (!data) {
    return (
      <StudioPage size="default">
        <BackLink />
        <div className="flex items-center justify-center gap-2 py-24 text-sm text-st-subtle">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando el live…
        </div>
      </StudioPage>
    );
  }

  const rec = data.recording;
  const playable = rec ? isPlayable(rec) : false;
  const duration = rec?.durationSec ?? (Date.parse(data.endedAt) - Date.parse(data.startedAt)) / 1000;
  const k = data.kpis;
  const day = new Date(data.startedAt).toISOString().slice(0, 10);
  const tk = data.tiktok;

  return (
    <StudioPage size="default">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <BackLink />
        <PlatformBadge platform={data.platform} />
        <h2 className="text-base font-semibold text-st-ink">{formatLongDay(data.startedAt)}</h2>
        <span className="text-sm tabular-nums text-st-subtle">
          {formatTime(data.startedAt)} – {formatTime(data.endedAt)} · {hoursOf(duration)}
        </span>
        {rec?.archived ? <Chip tone="border-st-ok-line bg-st-ok-soft text-st-ok-ink">Respaldado en Ohara</Chip> : null}
      </div>

      {tk ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
          <StudioStat label="Comentarios" value={k.chats ? number(k.chats) : "—"} sub={k.chats ? `${number(k.chatters)} personas` : undefined} />
          <StudioStat label="Regalos" value={tk.diamonds ? `${number(tk.diamonds)} 💎` : number(tk.gifts)} sub={tk.gifts ? `${number(tk.gifts)} ${tk.gifts === 1 ? "regalo" : "regalos"}` : undefined} />
          <StudioStat label="Follows" value={number(tk.follows)} sub={tk.shares ? `${number(tk.shares)} ${tk.shares === 1 ? "compartido" : "compartidos"}` : undefined} />
          <StudioStat label="Entraron" value={number(tk.joins)} sub={tk.viewerPeak ? `pico ${number(tk.viewerPeak)} viendo` : undefined} />
          <StudioStat label="Likes" value={tk.likeTotal ? number(tk.likeTotal) : "—"} />
          <StudioStat label="Tienda" value={number(tk.shop)} sub={tk.shop ? "avisos de TikTok Shop" : "sin avisos"} />
        </div>
      ) : (
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
        <StudioStat label="Vendido" value={k.salesMxn ? mxn(k.salesMxn) : "—"} sub={k.orders ? `ticket prom. ${mxn((k.salesMxn ?? 0) / Math.max(1, k.orders))}` : undefined} />
        <StudioStat label="Órdenes" value={number(k.orders)} sub={[k.giveaways ? `${k.giveaways} regalos` : null, k.voided ? `${k.voided} canceladas` : null].filter(Boolean).join(" · ") || undefined} />
        <StudioStat label="Compradores" value={number(k.buyers)} sub={data.topBuyers[0] ? `top: @${data.topBuyers[0].username}` : undefined} />
        <StudioStat
          label="Sin enviar"
          value={<span className={k.unshipped ? "text-st-warn-ink" : "text-st-ok-ink"}>{number(k.unshipped)}</span>}
          sub={k.mysteryPacks ? `${k.mysteryPacks} cartas Mystery` : data.orders.some((o) => o.fromExport) ? "sin datos de envío" : undefined}
        />
        <StudioStat label="Chat" value={k.chats ? number(k.chats) : "—"} sub={k.chats ? `${number(k.chatters)} personas` : "antes de conectar el chat"} />
        <StudioStat label="Propinas" value={k.tipsMxn ? mxn(k.tipsMxn) : "—"} sub={k.voiceLines ? `${number(k.voiceLines)} frases tuyas` : undefined} />
      </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
        <div className="flex flex-col gap-3 lg:sticky lg:top-16 lg:self-start">
          {rec && playable ? (
            <RecordingPlayer
              liveId={liveId}
              url={rec.playUrl}
              fileBase={`ohara-live-${day}`}
              autoPlay={false}
              jumpTo={jumpTo}
              onTime={setNow}
              compact
            />
          ) : (
            <StudioCard className="p-6 text-center text-sm text-st-subtle">
              {rec ? "La repetición ya no existe en Palmstreet." : tk ? "De TikTok solo guardamos el chat, regalos y follows (sin video)." : "Este live no tiene video."}
            </StudioCard>
          )}
          {rec && playable ? <ActivityMap data={data} duration={duration} now={now} onJump={jump} /> : null}
          {rec && playable ? <Downloads liveId={liveId} durationSec={rec.durationSec} now={now} day={day} /> : null}
        </div>

        <StudioCard className="flex min-h-[70vh] flex-col overflow-hidden p-0">
          <StudioTabs
            value={tab}
            onChange={setTab}
            className="px-2"
            items={
              tk
                ? [{ key: "chat", label: "Chat", icon: MessagesSquare, badge: k.chats || null }]
                : [
                    { key: "chat", label: "Chat en vivo", icon: MessagesSquare, badge: k.chats || null },
                    { key: "orders", label: "Órdenes", icon: ShoppingBag, badge: data.orders.length || null },
                    { key: "summary", label: "Resumen", icon: FileText },
                  ]
            }
          />
          {tab === "chat" ? <FeedPanel feed={data.feed} synced={playable} now={now} onJump={jump} tiktok={Boolean(tk)} /> : null}
          {tab === "orders" ? <OrdersPanel orders={data.orders} synced={playable} now={now} onJump={jump} liveId={liveId} day={day} /> : null}
          {tab === "summary" ? <SummaryPanel data={data} onReload={load} /> : null}
        </StudioCard>
      </div>
    </StudioPage>
  );
}

function BackLink() {
  return (
    <Link href="/studio/historial" className="inline-flex items-center gap-1 text-sm font-medium text-st-subtle hover:text-st-ink">
      <ArrowLeft className="h-4 w-4" /> Historial
    </Link>
  );
}

/** Mapa del live: barras = chat por minuto, puntos = compras; la línea es donde va el video. Clic = saltar. */
function ActivityMap({ data, duration, now, onJump }: { data: LiveReview; duration: number; now: number; onJump: (sec: number) => void }) {
  const BINS = 90;
  const { bins, max, buys } = useMemo(() => {
    const bins = new Array(BINS).fill(0);
    for (const item of data.feed) if (item.kind === "chat" && item.sec !== null) bins[Math.min(BINS - 1, Math.floor((item.sec / duration) * BINS))] += 1;
    const buys = data.orders.filter((o) => o.sec !== null && !o.voided).map((o) => o.sec! / duration);
    return { bins, max: Math.max(1, ...bins), buys };
  }, [data, duration]);
  if (!duration) return null;
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-st-border bg-st-surface p-3">
      <div className="flex items-center justify-between text-[11px] text-st-subtle">
        <span className="font-medium">Actividad</span>
        <span className="flex items-center gap-2">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-sm bg-st-faint/50" /> chat
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-st-ok-dot" /> compra
          </span>
        </span>
      </div>
      <button
        type="button"
        className="relative h-14 w-full cursor-pointer"
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          onJump(((e.clientX - box.left) / box.width) * duration);
        }}
        aria-label="Saltar a ese momento"
      >
        <div className="absolute inset-x-0 bottom-3 top-0 flex items-end gap-px">
          {bins.map((n, i) => (
            <div key={i} className="flex-1 rounded-t-sm bg-st-border" style={{ height: `${Math.max(4, (n / max) * 100)}%` }} />
          ))}
        </div>
        <div className="absolute inset-x-0 bottom-0 h-2.5">
          {buys.map((x, i) => (
            <span key={i} className="absolute top-0.5 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-st-ok-dot" style={{ left: `${x * 100}%` }} />
          ))}
        </div>
        <div className="absolute bottom-0 top-0 w-0.5 bg-st-live-dot" style={{ left: `${Math.min(100, (now / duration) * 100)}%` }} />
      </button>
      <div className="flex justify-between text-[10px] tabular-nums text-st-subtle">
        <span>0:00</span>
        <span>{clock(duration)}</span>
      </div>
    </div>
  );
}

function Downloads({ liveId, durationSec, now, day }: { liveId: string; durationSec: number | null; now: number; day: string }) {
  if (!durationSec) return null;
  const parts = Math.ceil(durationSec / PART_SEC);
  const from = Math.max(0, now - 5);
  return (
    <details className="group rounded-xl border border-st-border bg-st-surface">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-st-subtle">
        <span>Bajar a tu compu (mp4) · opcional</span>
        <span className="text-st-subtle transition group-open:rotate-180">▾</span>
      </summary>
      <div className="flex flex-col gap-1.5 px-2 pb-2">
        <DownloadButton liveId={liveId} from={from} to={from + 60} name={`ohara-live-${day}-${Math.floor(now)}s`} label={`1 min desde ${clock(from)}`} />
        <div className="grid grid-cols-2 gap-1.5">
          {Array.from({ length: parts }, (_, i) => {
            const a = i * PART_SEC;
            const b = Math.min(durationSec, a + PART_SEC);
            return (
              <DownloadButton key={i} liveId={liveId} from={a} to={Math.ceil(b)} name={`ohara-live-${day}-parte-${i + 1}`} label={`Parte ${i + 1} · ${clock(a)}`} />
            );
          })}
        </div>
      </div>
    </details>
  );
}

// ─── Chat en vivo ──────────────────────────────────────────────────────

const FEED_WINDOW = 200;

function FeedPanel({
  feed,
  synced,
  now,
  onJump,
  tiktok = false,
}: {
  feed: ReviewFeedItem[];
  synced: boolean;
  now: number;
  onJump: (sec: number) => void;
  tiktok?: boolean;
}) {
  const [filter, setFilter] = useState<FeedFilter>("all");
  // Sin video: se ve lo último y «Ver anteriores» trae más (buscar busca en todo).
  const [windowSize, setWindowSize] = useState(FEED_WINDOW * 3);
  const [query, setQuery] = useState("");
  const [follow, setFollow] = useState(true);
  const boxRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(
    () =>
      feed.filter((item) =>
        filter === "chat"
          ? item.kind === "chat"
          : filter === "voice"
            ? item.kind === "voice" || item.kind === "assistant"
            : filter === "buys"
              ? item.kind === "purchase" || item.kind === "shop"
              : filter === "gifts"
                ? item.kind === "gift"
                : filter === "social"
                  ? item.kind === "follow" || item.kind === "share"
                  : true
      ),
    [feed, filter]
  );
  const needle = norm(query.trim());
  const searching = needle.length >= 2;
  // Con video: lo que ya pasó hasta el segundo actual (como si lo vieras en vivo). Buscando: todo lo que coincide.
  const shown = useMemo(() => {
    if (searching) return filtered.filter((item) => norm(`${item.username ?? ""} ${item.text}`).includes(needle)).slice(0, 300);
    if (!synced) return filtered.slice(-windowSize);
    let end = 0;
    while (end < filtered.length && (filtered[end].sec ?? Infinity) <= now + 0.5) end += 1;
    return filtered.slice(Math.max(0, end - FEED_WINDOW), end);
  }, [filtered, synced, now, searching, needle, windowSize]);
  const older = !synced && !searching ? Math.max(0, filtered.length - windowSize) : 0;

  const last = shown[shown.length - 1]?.id;
  useEffect(() => {
    const box = boxRef.current;
    if (box && follow && !searching) box.scrollTop = box.scrollHeight;
  }, [last, follow, searching]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-st-border-soft px-3 py-2">
        <StudioSegmented
          size="xs"
          value={filter}
          onChange={setFilter}
          options={
            tiktok
              ? [
                  { value: "all", label: "Todo" },
                  { value: "chat", label: "Chat" },
                  { value: "gifts", label: "Regalos" },
                  { value: "social", label: "Follows" },
                  { value: "buys", label: "Tienda" },
                ]
              : [
                  { value: "all", label: "Todo" },
                  { value: "chat", label: "Chat" },
                  { value: "voice", label: "Tu voz" },
                  { value: "buys", label: "Compras" },
                ]
          }
        />
        <StudioSearchInput
          controlSize="sm"
          value={query}
          onChange={setQuery}
          onClear={() => setQuery("")}
          placeholder="Buscar en todo el chat…"
          containerClassName="min-w-0 flex-1 sm:max-w-xs"
        />
        {synced && !searching ? (
          <span className="ml-auto text-[11px] tabular-nums text-st-subtle">al {clock(now)} del video</span>
        ) : null}
      </div>
      <div
        ref={boxRef}
        onScroll={(e) => {
          const box = e.currentTarget;
          setFollow(box.scrollHeight - box.scrollTop - box.clientHeight < 60);
        }}
        className="relative h-[68vh] overflow-y-auto px-3 py-2"
      >
        {!feed.length ? (
          <StudioEmpty icon={MessagesSquare} title="Sin chat" description="Este live fue antes de conectar el chat a Ohara." />
        ) : !shown.length ? (
          <p className="py-10 text-center text-sm text-st-subtle">{searching ? "Nada coincide." : "Dale play: el chat aparece al ritmo del video."}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {older ? (
              <li className="flex justify-center pb-1">
                <button
                  type="button"
                  onClick={() => setWindowSize((n) => n + FEED_WINDOW * 5)}
                  className="rounded-st-sm px-2 py-1 text-xs font-medium text-st-subtle hover:bg-st-muted hover:text-st-ink"
                >
                  Ver anteriores ({number(older)} más)
                </button>
              </li>
            ) : null}
            {shown.map((item) => (
              <FeedRow key={`${item.kind}-${item.id}`} item={item} onJump={onJump} />
            ))}
          </ul>
        )}
      </div>
      {synced && !follow && !searching ? (
        <button
          type="button"
          onClick={() => setFollow(true)}
          className="mx-auto -mt-12 mb-3 flex items-center gap-1 rounded-full bg-st-primary px-3 py-1.5 text-xs font-medium text-st-on-primary shadow-lg"
        >
          <ArrowDown className="h-3.5 w-3.5" /> Seguir el video
        </button>
      ) : null}
    </div>
  );
}

function FeedRow({ item, onJump }: { item: ReviewFeedItem; onJump: (sec: number) => void }) {
  const time =
    item.sec !== null ? (
      <button type="button" onClick={() => onJump(item.sec! - 3)} className="shrink-0 pt-0.5 font-mono text-[10px] tabular-nums text-st-subtle hover:text-st-info-ink" title="Ir a ese momento">
        {clock(item.sec)}
      </button>
    ) : (
      <span className="shrink-0 pt-0.5 font-mono text-[10px] tabular-nums text-st-faint">{formatTime(item.at)}</span>
    );
  if (item.kind === "voice" || item.kind === "assistant") {
    const bot = item.kind === "assistant";
    return (
      <li className={cn("flex gap-2 rounded-lg px-2 py-1.5", bot ? "bg-st-info-soft" : "bg-st-gold-soft")}>
        {time}
        <span className={cn("flex shrink-0 items-center gap-1 text-xs font-semibold", bot ? "text-st-info-ink" : "text-st-gold-ink")}>
          {bot ? <Bot className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />} {bot ? "Ohara chan" : "Tú"}
        </span>
        <span className="min-w-0 text-sm text-st-text">{item.text}</span>
      </li>
    );
  }
  if (item.kind === "gift" || item.kind === "follow" || item.kind === "share" || item.kind === "shop") {
    const tone =
      item.kind === "gift" ? "bg-st-gold-soft text-st-gold-ink" : item.kind === "shop" ? "bg-st-ok-soft text-st-ok-ink" : "bg-st-info-soft text-st-info-ink";
    return (
      <li className={cn("flex gap-2 rounded-lg px-2 py-1.5", tone)}>
        {time}
        <span className="min-w-0 text-sm">
          {item.username ? <span className="mr-1.5 font-semibold">{item.username}</span> : null}
          {item.text}
        </span>
      </li>
    );
  }
  if (item.kind === "purchase") {
    return (
      <li className="flex gap-2 rounded-lg bg-st-ok-soft px-2 py-1.5">
        {time}
        <ShoppingBag className="mt-0.5 h-3.5 w-3.5 shrink-0 text-st-ok-ink" />
        <span className="min-w-0 text-sm text-st-ok-ink">{item.text}</span>
      </li>
    );
  }
  return (
    <li className={cn("flex gap-2 px-2 py-0.5", item.mine && "rounded-lg bg-st-info-soft")}>
      {time}
      <span className="min-w-0 text-sm leading-snug text-st-text">
        <span className={cn("mr-1.5 font-semibold", item.mine ? "text-st-info-ink" : "text-st-subtle")}>{item.username ?? "?"}</span>
        {item.text}
      </span>
    </li>
  );
}

// ─── Órdenes ───────────────────────────────────────────────────────────

function OrdersPanel({
  orders,
  synced,
  now,
  onJump,
  liveId,
  day,
}: {
  orders: ReviewOrder[];
  synced: boolean;
  now: number;
  onJump: (sec: number) => void;
  liveId: string;
  day: string;
}) {
  const [filter, setFilter] = useState<OrderFilter>("all");
  const [query, setQuery] = useState("");
  const needle = norm(query.trim().replace(/^@+/, ""));
  const counts = {
    unshipped: orders.filter((o) => !o.voided && !o.shippedAt && !o.fromExport).length,
    mystery: orders.filter((o) => o.mystery.length).length,
    voided: orders.filter((o) => o.voided).length,
  };
  const list = orders.filter((o) => {
    if (filter === "unshipped" && (o.voided || o.shippedAt || o.fromExport)) return false;
    if (filter === "mystery" && !o.mystery.length) return false;
    if (filter === "voided" && !o.voided) return false;
    if (!needle) return true;
    return norm([o.username, o.product, o.orderNumber, o.tracking, ...o.mystery.map((m) => `${m.name} ${m.code ?? ""}`)].filter(Boolean).join(" ")).includes(needle);
  });
  // La orden que va «ahorita» en el video.
  const currentKey = synced ? [...orders].reverse().find((o) => o.sec !== null && o.sec <= now)?.key : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-st-border-soft px-3 py-2">
        <StudioChips
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "Todas", count: orders.length },
            ...(orders.some((o) => !o.fromExport) ? [{ value: "unshipped" as const, label: "Sin enviar", count: counts.unshipped || null }] : []),
            ...(counts.mystery ? [{ value: "mystery" as const, label: "Mystery", count: counts.mystery }] : []),
            ...(counts.voided ? [{ value: "voided" as const, label: "Canceladas", count: counts.voided }] : []),
          ]}
        />
        <StudioSearchInput
          controlSize="sm"
          value={query}
          onChange={setQuery}
          onClear={() => setQuery("")}
          placeholder="Comprador, producto, # orden, guía, carta…"
          containerClassName="min-w-0 flex-1 sm:max-w-xs"
        />
      </div>
      {orders.some((o) => o.fromExport) ? (
        <p className="border-b border-st-border-soft bg-st-hover px-3 py-1.5 text-[11px] text-st-subtle">
          Live de antes de conectar Ohara: las órdenes salen del export de Palmstreet (sin despacho ni empacado).
        </p>
      ) : null}
      <ul className="h-[68vh] divide-y divide-st-border-soft overflow-y-auto">
        {list.length ? (
          list.map((o) => <OrderRow key={o.key} order={o} current={o.key === currentKey} onJump={onJump} liveId={liveId} day={day} />)
        ) : (
          <li className="py-10 text-center text-sm text-st-subtle">Nada por aquí.</li>
        )}
      </ul>
    </div>
  );
}

function OrderRow({ order: o, current, onJump, liveId, day }: { order: ReviewOrder; current: boolean; onJump: (sec: number) => void; liveId: string; day: string }) {
  const type = o.saleType ? SALE_TYPE[o.saleType] ?? o.saleType : null;
  return (
    <li className={cn("flex flex-col gap-2 px-3 py-2.5", current && "bg-st-info-soft/70", o.voided && "opacity-60")}>
      <div className="flex items-start gap-2.5">
        {o.sec !== null ? (
          <button
            type="button"
            onClick={() => onJump(o.sec! - 5)}
            className="mt-0.5 flex h-6 shrink-0 items-center gap-1 rounded-md border border-st-border bg-st-surface px-1.5 font-mono text-[11px] tabular-nums text-st-subtle hover:border-st-info-line hover:text-st-info-ink"
            title="Ver cuando compró"
          >
            <Play className="h-3 w-3" /> {clock(o.sec)}
          </button>
        ) : (
          <span className="mt-1 w-14 shrink-0 font-mono text-[11px] tabular-nums text-st-subtle">{formatTime(o.at)}</span>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
            {o.customerHref ? (
              <Link href={o.customerHref} className="truncate text-sm font-semibold text-st-ink hover:underline">
                @{o.username}
              </Link>
            ) : (
              <span className="truncate text-sm font-semibold text-st-ink">@{o.username}</span>
            )}
            {o.priceMxn !== null ? <span className="text-sm tabular-nums text-st-text">{o.priceMxn ? mxn(o.priceMxn) : "Gratis"}</span> : null}
            {type ? <span className="text-[11px] text-st-subtle">{type}</span> : null}
          </div>
          <span className="text-xs text-st-subtle">
            {o.product}
            {o.quantity > 1 && !o.fromExport ? ` ×${o.quantity}` : ""}
          </span>
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {o.voided ? <Chip tone="border-st-live-line bg-st-live-soft text-st-live-ink">{o.voided}</Chip> : null}
            {o.dispatchedAt ? (
              <Chip tone="border-st-border bg-st-hover text-st-subtle">
                Despachada {o.openToSec !== null ? `en el ${clock(Math.max(0, o.openToSec - 15))}` : `a las ${formatTime(o.dispatchedAt)}`}
              </Chip>
            ) : null}
            {o.mystery.length ? (
              <Chip tone="border-st-info-line bg-st-info-soft text-st-info-ink">
                <Gift className="h-3 w-3" /> Mystery
              </Chip>
            ) : null}
            {o.packedAt ? (
              <Chip tone="border-st-ok-line bg-st-ok-soft text-st-ok-ink">
                <Package className="h-3 w-3" /> Empacada
              </Chip>
            ) : null}
            {o.shippedAt ? (
              <Chip tone="border-st-ok-line bg-st-ok-soft text-st-ok-ink">
                <Truck className="h-3 w-3" /> Enviada{o.tracking ? ` · ${o.tracking}` : ""}
              </Chip>
            ) : !o.voided && !o.fromExport ? (
              <Chip tone="border-st-warn-line bg-st-warn-soft text-st-warn-ink">Sin enviar</Chip>
            ) : null}
            {o.orderNumber ? <span className="font-mono text-[10px] text-st-subtle">#{o.orderNumber}</span> : null}
          </div>
        </div>
        {o.openFromSec !== null ? (
          <div className="flex shrink-0 items-center gap-1">
            <StudioButton size="sm" variant="secondary" onClick={() => onJump(o.openFromSec!)} title="Ver cuando se abrió el sobre">
              <Film className="h-3.5 w-3.5" /> Apertura
            </StudioButton>
            {o.openToSec !== null ? (
              <DownloadButton liveId={liveId} from={o.openFromSec} to={o.openToSec} name={`ohara-${day}-${o.username}`} label="Bajar clip" icon />
            ) : null}
          </div>
        ) : null}
      </div>
      {o.mystery.length ? (
        <div className="flex flex-wrap gap-1.5 pl-[4.25rem]">
          {o.mystery.map((m, i) => (
            <span key={i} className={cn("flex items-center gap-1.5 rounded-md border border-st-border bg-st-surface py-0.5 pl-0.5 pr-2", m.returned && "opacity-50 line-through")}>
              {m.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={m.imageUrl} alt="" className="h-8 w-6 rounded object-cover" loading="lazy" />
              ) : null}
              <span className="flex flex-col leading-tight">
                <span className="text-[11px] font-medium text-st-text">{m.name}</span>
                <span className="font-mono text-[10px] text-st-subtle">{m.code}</span>
              </span>
              {m.packed ? <Check className="h-3 w-3 text-st-ok-ink" /> : null}
            </span>
          ))}
        </div>
      ) : null}
    </li>
  );
}

// ─── Resumen (lo de Muse, para el dueño) ───────────────────────────────

function SummaryPanel({ data, onReload }: { data: LiveReview; onReload: () => void }) {
  const d = data.digest;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const finish = async () => {
    setBusy(true);
    setNote(null);
    try {
      await post({ op: "run", what: "finish", liveId: data.liveId });
      onReload();
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const label = "text-[11px] font-medium uppercase tracking-wide text-st-subtle";
  return (
    <div className="flex h-[72vh] flex-col gap-5 overflow-y-auto p-4">
      {d?.summary ? (
        <div className="flex flex-col gap-1">
          <span className={label}>Qué pasó</span>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-st-text">{d.summary}</p>
          {d.data.mood ? <span className="text-xs text-st-subtle">Ánimo: {d.data.mood}</span> : null}
        </div>
      ) : (
        <p className="text-sm text-st-subtle">{data.kpis.chats ? "Sin resumen todavía." : "Este live fue antes de conectar el chat: no hay resumen de Muse."}</p>
      )}
      {d?.data.topics.length ? (
        <div className="flex flex-wrap gap-1.5">
          {d.data.topics.map((t) => (
            <Chip key={t}>{t}</Chip>
          ))}
        </div>
      ) : null}

      <div className="grid gap-5 md:grid-cols-2">
        {data.topBuyers.length ? (
          <div className="flex flex-col gap-2">
            <span className={label}>Los que más compraron</span>
            <ul className="flex flex-col divide-y divide-st-border-soft rounded-lg border border-st-border">
              {data.topBuyers.map((b, i) => (
                <li key={b.username} className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm">
                  <span className="truncate font-medium text-st-text">
                    {i === 0 ? "👑 " : ""}@{b.username}
                  </span>
                  <span className="shrink-0 tabular-nums text-st-subtle">
                    {b.orders} · {mxn(b.mxn)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {data.topChatters.length ? (
          <div className="flex flex-col gap-2">
            <span className={label}>Los que más hablaron</span>
            <div className="flex flex-wrap gap-1.5">
              {data.topChatters.map((t, i) => (
                <Chip key={t.username} tone={i === 0 ? "border-st-warn-line bg-st-warn-soft text-st-warn-ink" : undefined}>
                  @{t.username} · {t.n}
                </Chip>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {d?.data.moments.length ? (
        <div className="flex flex-col gap-2">
          <span className={label}>Momentos</span>
          <ul className="flex flex-col gap-1.5">
            {d.data.moments.map((m, i) => (
              <li key={i} className="flex gap-2 rounded-lg border border-st-border/80 bg-st-hover px-3 py-2 text-xs text-st-text">
                <span>⭐</span>
                <span className="min-w-0">{m.text}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {d?.data.openQuestions.length ? (
        <div className="flex flex-col gap-2">
          <span className={label}>Preguntas sin responder</span>
          <ul className="flex flex-col gap-1.5">
            {d.data.openQuestions.map((q, i) => (
              <li key={i} className="flex flex-col rounded-lg border border-st-info-line/80 bg-st-info-soft/70 px-3 py-2 text-xs">
                <span className="font-semibold text-st-info-ink">@{q.username}</span>
                <span className="text-st-info-ink">{q.question}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {data.kpis.chats && !d?.consolidatedAt ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-st-border-soft pt-3">
          <StudioButton size="sm" variant="secondary" disabled={busy} onClick={finish}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />} Generar resumen completo
          </StudioButton>
          <span className="text-xs text-st-subtle">Resumen final, perfiles y lore de este live (para Muse).</span>
          {note ? <span className="text-xs text-st-live-ink">{note}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
