"use client";

import { SHOP_TZ } from "@/lib/time/shopZone";
import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, Film, HelpCircle, Loader2, MessagesSquare, MoreHorizontal, Play, RefreshCw, ShieldCheck, Tv, Users } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { StudioBanner, StudioChips, StudioDivider, StudioIconButton, StudioStatStrip, StudioToolbar, studioButtonClass } from "@/components/studio/ui";
import { PlatformIcon } from "@/components/live-stream/PlatformIcon";
import type { LivePlatform } from "@/lib/live-stream/platform";
import ConversationDrawer from "./ConversationDrawer";
import RecordingDrawer from "./RecordingDrawer";
import {
  Button,
  Card,
  Chip,
  Empty,
  ErrorNote,
  formatLongDay,
  formatTime,
  ago,
  number,
  post,
  Spinner,
  Stat,
  useApi,
  useBusy,
  type LiveItem,
} from "./shared";

type RunResult = { rounds?: number; lines?: number; viewers?: number; calls?: number; errors?: string[]; error?: string; skipped?: string };
type RunReport = {
  liveId?: string | null;
  online?: boolean;
  digest?: RunResult;
  profiles?: RunResult;
  ended?: { liveId: string; done: boolean; digest?: RunResult; profiles?: RunResult; lore?: { added?: number; updated?: number } };
} & RunResult;

/** Convierte el reporte del cron en frases. */
function describe(report: RunReport): string[] {
  const out: string[] = [];
  const digest = (d?: RunResult) =>
    d?.error ? `⚠️ Resumen: ${d.error}` : d?.skipped ? `Resumen: ${d.skipped}` : d?.lines ? `📝 Resumen al día (${number(d.lines)} mensajes nuevos).` : null;
  const profiles = (p?: RunResult) =>
    p?.errors?.length ? `⚠️ Perfiles: ${p.errors.join(" · ")}` : p?.viewers ? `🧠 ${p.viewers} perfiles actualizados.` : null;

  if ("viewers" in report && report.calls !== undefined && !report.digest && !report.ended) {
    out.push(profiles(report) ?? "Todos los perfiles ya estaban al día.");
    return out;
  }
  if (report.online) out.push("🔴 Hay un live en curso.");
  const d = digest(report.digest);
  if (d) out.push(d);
  const p = profiles(report.profiles);
  if (p) out.push(p);
  if (report.ended) {
    const e = report.ended;
    const ed = digest(e.digest);
    if (ed) out.push(ed);
    const ep = profiles(e.profiles);
    if (ep) out.push(ep);
    if (e.lore) out.push(`📚 Lore: ${e.lore.added ?? 0} nuevos, ${e.lore.updated ?? 0} actualizados.`);
    out.push(e.done ? "✅ Live terminado y procesado." : "⏳ Faltó tiempo; se sigue en el próximo minuto.");
  }
  if (!out.length) out.push("Todo estaba al día: no había nada nuevo que procesar.");
  return out;
}

type Filter = "all" | "chat" | "video";

const TZ = SHOP_TZ;
const monthFmt = new Intl.DateTimeFormat("es-MX", { timeZone: TZ, month: "long", year: "numeric" });
const dayNumFmt = new Intl.DateTimeFormat("es-MX", { timeZone: TZ, day: "numeric" });
const weekdayFmt = new Intl.DateTimeFormat("es-MX", { timeZone: TZ, weekday: "short" });
const monthKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit" }).format(new Date(iso));
const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const mxn = (value: number) => `$${Math.round(value).toLocaleString("es-MX")}`;
const hoursOf = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
};

const videoSec = (l: LiveItem) =>
  l.recording?.durationSec ?? Math.max(0, (Date.parse(l.endedAt) - Date.parse(l.startedAt)) / 1000);
/** Live de prueba: casi sin video (o sin él) y casi sin chat. TikTok no tiene video: cuenta lo que duró. */
const isTiny = (l: LiveItem) =>
  !l.online && (l.platform === "tiktok" ? videoSec(l) : l.recording?.durationSec ?? 0) < 5 * 60 && l.chats < 30;
/** Link a «Revisar live» (los de TikTok llevan su plataforma). */
export const reviewHref = (l: Pick<LiveItem, "liveId" | "platform">) =>
  `/studio/historial/${encodeURIComponent(l.liveId)}${l.platform === "tiktok" ? "?platform=tiktok" : ""}`;

export default function LivesTab({ onChanged }: { onChanged: () => void }) {
  const lives = useApi<{ lives: LiveItem[] }>("view=lives");
  const { busy, run } = useBusy();
  const [report, setReport] = useState<string[] | null>(null);
  const [hideTests, setHideTests] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [platform, setPlatform] = useState<LivePlatform | "all">("all");
  const [menuOpen, setMenuOpen] = useState(false);

  const runOp = (key: string, body: Record<string, unknown>) =>
    run(key, async () => {
      setReport(null);
      const data = await post<{ report: RunReport }>({ op: "run", ...body });
      setReport(describe(data.report));
      await lives.reload();
      onChanged();
    });

  const list = lives.data?.lives ?? [];
  const real = list.filter((l) => !isTiny(l));
  const testCount = list.length - real.length;
  const tested = hideTests && real.length ? real : list;
  const platformCounts = { all: tested.length, palmstreet: tested.filter((l) => l.platform !== "tiktok").length, tiktok: tested.filter((l) => l.platform === "tiktok").length };
  const base = platform === "all" ? tested : tested.filter((l) => (platform === "tiktok" ? l.platform === "tiktok" : l.platform !== "tiktok"));
  const counts = { all: base.length, chat: base.filter((l) => l.chats > 0).length, video: base.filter((l) => l.chats === 0).length };
  const visible = base.filter((l) => (filter === "chat" ? l.chats > 0 : filter === "video" ? l.chats === 0 : true));

  // Números de arriba (sin los de prueba).
  const totals = useMemo(() => {
    const withVideo = real.filter((l) => l.recording?.durationSec);
    return {
      lives: real.length,
      hours: withVideo.reduce((sum, l) => sum + (l.recording?.durationSec ?? 0), 0),
      backedUp: withVideo.filter((l) => l.recording?.archived).length,
      withVideo: withVideo.length,
      gb: withVideo.reduce((sum, l) => sum + (l.recording?.archiveGb ?? 0), 0),
      orders: real.reduce((sum, l) => sum + (l.sales?.orders ?? 0), 0),
      mxn: real.reduce((sum, l) => sum + (l.sales?.mxn ?? 0), 0),
      first: real.length ? real[real.length - 1].startedAt : null,
    };
  }, [real]);

  // El título de siempre («Apertura de Sobres…») no dice nada: solo se enseña el que es distinto.
  const commonTitle = useMemo(() => {
    const n = new Map<string, number>();
    for (const l of list) if (l.title) n.set(l.title, (n.get(l.title) ?? 0) + 1);
    return Array.from(n.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  }, [list]);

  // Por mes, del más nuevo al más viejo.
  const months = useMemo(() => {
    const map = new Map<string, LiveItem[]>();
    for (const live of visible) map.set(monthKey(live.startedAt), [...(map.get(monthKey(live.startedAt)) ?? []), live]);
    return Array.from(map.values());
  }, [visible]);

  return (
    <div className="flex flex-col gap-4">
      {lives.data && totals.lives ? (
        <StudioStatStrip
          items={[
            { label: "Lives", value: number(totals.lives), sub: totals.first ? `desde el ${formatLongDay(totals.first).toLowerCase()}` : undefined },
            { label: "Horas de video", value: hoursOf(totals.hours), sub: `${totals.withVideo} repeticiones` },
            {
              label: "Respaldados en Ohara",
              value: `${totals.backedUp} de ${totals.withVideo}`,
              tone: totals.backedUp === totals.withVideo ? "ok" : "warn",
              sub: totals.gb ? `${Math.round(totals.gb)} GB · no caducan` : undefined,
            },
            { label: "Vendido", value: totals.mxn ? mxn(totals.mxn) : "—", sub: `${number(totals.orders)} órdenes · precio de lista` },
          ]}
        />
      ) : null}

      <StudioToolbar
        left={
          <div className="flex flex-wrap items-center gap-3">
            {platformCounts.tiktok ? (
              <>
                <StudioChips
                  label="Plataforma"
                  value={platform}
                  onChange={setPlatform}
                  options={[
                    { value: "all", label: "Todas", count: platformCounts.all },
                    {
                      value: "palmstreet",
                      label: (
                        <span className="inline-flex items-center gap-1">
                          <PlatformIcon platform="palmstreet" className="h-3.5 w-3.5" /> Palmstreet
                        </span>
                      ),
                      count: platformCounts.palmstreet,
                    },
                    {
                      value: "tiktok",
                      label: (
                        <span className="inline-flex items-center gap-1">
                          <PlatformIcon platform="tiktok" className="h-3.5 w-3.5" /> TikTok
                        </span>
                      ),
                      count: platformCounts.tiktok,
                    },
                  ]}
                />
                <StudioDivider />
              </>
            ) : null}
            <StudioChips
              label="Filtrar lives"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "Todos", count: counts.all },
                { value: "chat", label: "Con chat", count: counts.chat },
                { value: "video", label: "Solo video", count: counts.video },
              ]}
            />
            {testCount > 0 && real.length ? (
              <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-st-subtle">
                <input type="checkbox" checked={hideTests} onChange={(e) => setHideTests(e.target.checked)} className="accent-st-ink" />
                Ocultar de prueba ({testCount})
              </label>
            ) : null}
            {busy ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-st-subtle">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Procesando…
              </span>
            ) : null}
          </div>
        }
        right={
          <>
            <StudioIconButton variant="ghost" onClick={lives.reload} aria-label="Actualizar" title="Actualizar">
              <RefreshCw className={`h-4 w-4 ${lives.loading ? "animate-spin" : ""}`} />
            </StudioIconButton>
            <Popover open={menuOpen} onOpenChange={setMenuOpen}>
              <PopoverTrigger asChild>
                <StudioIconButton variant="ghost" aria-label="Mantenimiento de resúmenes" title="Mantenimiento de resúmenes">
                  <MoreHorizontal className="h-4 w-4" />
                </StudioIconButton>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-60 rounded-xl border-st-border p-1.5 shadow-lg">
                <p className="px-2.5 pb-1.5 pt-1 text-[11px] text-st-subtle">El resumen corre solo cada minuto.</p>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => {
                    setMenuOpen(false);
                    runOp("now", { what: "now" });
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-st-text hover:bg-st-muted disabled:opacity-45"
                >
                  <Play className="h-3.5 w-3.5 text-st-subtle" /> Procesar ahora
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => {
                    setMenuOpen(false);
                    runOp("profiles", { what: "profiles" });
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-st-text hover:bg-st-muted disabled:opacity-45"
                >
                  <Users className="h-3.5 w-3.5 text-st-subtle" /> Actualizar perfiles
                </button>
              </PopoverContent>
            </Popover>
          </>
        }
      />

      {report ? (
        <StudioBanner tone="info" onDismiss={() => setReport(null)}>
          <ul className="flex flex-col gap-0.5 text-xs">
            {report.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </StudioBanner>
      ) : null}

      {lives.error ? <ErrorNote onRetry={lives.reload}>{lives.error}</ErrorNote> : null}
      {lives.loading && !lives.data ? <Spinner /> : null}
      {lives.data && !visible.length ? (
        <Card>
          <Empty icon={Tv} title="Nada por aquí">
            Cambia el filtro para ver más lives.
          </Empty>
        </Card>
      ) : null}

      {months.map((group) => (
        <section key={monthKey(group[0].startedAt)} className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between px-1">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-st-subtle">{upper(monthFmt.format(new Date(group[0].startedAt)))}</h3>
            <span className="text-[11px] tabular-nums text-st-subtle">
              {group.length} live{group.length === 1 ? "" : "s"} · {hoursOf(group.reduce((sum, l) => sum + videoSec(l), 0))}
            </span>
          </div>
          <div className="flex flex-col overflow-hidden rounded-st-lg border border-st-border bg-st-surface">
            {/* Encabezado de columnas UNA vez (antes cada fila repetía «Vendido / Órdenes…») */}
            <div className="hidden h-9 items-center gap-3 border-b border-st-border bg-st-muted/50 px-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-st-subtle md:flex">
              <span className="flex min-w-0 flex-1 items-center gap-3">
                <span className="w-11 shrink-0" />
                <span className="flex-1">Live</span>
                <span className="flex shrink-0 gap-5">
                  {["Vendido", "Órdenes", "Compradores", "Chat"].map((label) => (
                    <span key={label} className="w-[4.5rem] text-right">
                      {label}
                    </span>
                  ))}
                </span>
              </span>
              <span className="w-28 text-right">Estado</span>
              <span className="w-[5.75rem]" />
              <span className="w-6" />
            </div>
            {group.map((live) => (
              <LiveRow
                key={live.liveId}
                live={live}
                commonTitle={commonTitle}
                defaultOpen={false}
                busy={busy}
                onFinish={() => runOp(`finish:${live.liveId}`, { what: "finish", liveId: live.liveId })}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** Estado del video en una pastilla. */
function VideoChip({ live }: { live: LiveItem }) {
  const r = live.recording;
  if (!r) return <Chip tone="border-st-border bg-st-hover text-st-subtle">Sin video</Chip>;
  if (r.archived)
    return (
      <Chip tone="border-st-ok-line bg-st-ok-soft text-st-ok-ink">
        <ShieldCheck className="h-3 w-3" /> Respaldado
      </Chip>
    );
  if (r.archiveError) return <Chip tone="border-st-live-line bg-st-live-soft text-st-live-ink">Error al respaldar</Chip>;
  if (r.gone) return <Chip tone="border-st-live-line bg-st-live-soft text-st-live-ink">Video perdido</Chip>;
  return (
    <Chip tone="border-st-warn-line bg-st-warn-soft text-st-warn-ink">
      {r.archivePct ? `Respaldando ${r.archivePct}%` : live.online ? "Grabando" : "Por respaldar"}
    </Chip>
  );
}

function LiveRow({
  live,
  commonTitle,
  defaultOpen,
  busy,
  onFinish,
}: {
  live: LiveItem;
  commonTitle: string | null;
  defaultOpen: boolean;
  busy: string | null;
  onFinish: () => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [talk, setTalk] = useState(false);
  const [video, setVideo] = useState(false);
  const d = live.digest;
  const tiny = isTiny(live);
  const hasChat = live.chats > 0;
  const when = new Date(live.startedAt);
  const sec = videoSec(live);
  const orders = live.sales?.orders ?? live.orders;
  const meta = [`${formatTime(live.startedAt)} – ${live.online ? "ahora" : formatTime(live.endedAt)}`, sec ? hoursOf(sec) : null]
    .filter(Boolean)
    .join(" · ");
  const href = reviewHref(live);
  const tk = live.tiktok;
  const isTikTok = live.platform === "tiktok";
  // Lo que más sirve para revisar un live de un vistazo (etiqueta arriba, número abajo).
  const metrics = [
    { label: "Vendido", value: live.sales?.mxn ? mxn(live.sales.mxn) : "—" },
    { label: "Órdenes", value: orders ? number(orders) : "—" },
    { label: "Compradores", value: live.buyers ? number(live.buyers) : "—" },
    { label: "Chat", value: hasChat ? number(live.chats) : "—" },
  ];
  const status = live.online ? (
    <Chip tone="border-st-live-line bg-st-live-soft text-st-live-ink">
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-st-live-dot" /> En vivo
    </Chip>
  ) : !hasChat || isTikTok ? null : d?.consolidatedAt ? (
    <Chip tone="border-st-border bg-st-hover text-st-subtle">Resumido</Chip>
  ) : (
    <Chip tone="border-st-warn-line bg-st-warn-soft text-st-warn-ink">{live.backlog ? `${number(live.backlog)} por resumir` : "Por resumir"}</Chip>
  );

  return (
    <div className="border-b border-st-border-soft last:border-b-0">
      <div className="flex items-center gap-3 px-3 py-3 sm:px-4">
        <Link href={href} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <div className="flex w-11 shrink-0 flex-col items-center rounded-st-sm border border-st-border bg-st-hover py-1">
            <span className="text-[10px] font-medium uppercase leading-none text-st-subtle">{weekdayFmt.format(when).replace(".", "")}</span>
            <span className="text-lg font-semibold leading-tight tabular-nums text-st-ink">{dayNumFmt.format(when)}</span>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <PlatformIcon platform={live.platform ?? "palmstreet"} className="h-3.5 w-3.5" />
              <span className="truncate text-sm font-semibold text-st-ink">{formatLongDay(live.startedAt)}</span>
              {live.title && live.title !== commonTitle ? <span className="truncate text-xs text-st-subtle">«{live.title}»</span> : null}
              {status}
              {tiny ? <Chip tone="border-st-border bg-st-muted text-st-subtle">De prueba</Chip> : null}
            </div>
            <span className="truncate text-xs tabular-nums text-st-subtle">
              {meta}
              {live.tipsMxn ? ` · ${mxn(live.tipsMxn)} en propinas` : ""}
              {tk
                ? [
                    tk.diamonds ? ` · ${number(tk.diamonds)} 💎` : tk.gifts ? ` · ${number(tk.gifts)} ${tk.gifts === 1 ? "regalo" : "regalos"}` : "",
                    tk.follows ? ` · ${number(tk.follows)} ${tk.follows === 1 ? "follow" : "follows"}` : "",
                    tk.viewerPeak ? ` · pico ${number(tk.viewerPeak)}` : "",
                  ].join("")
                : ""}
            </span>
            {!open && d?.summary ? <p className="line-clamp-1 text-xs text-st-subtle">{d.summary}</p> : null}
          </div>
          <div className="hidden shrink-0 gap-5 md:flex">
            {metrics.map((m) => (
              <span
                key={m.label}
                title={m.label}
                className={`w-[4.5rem] text-right text-sm tabular-nums ${m.value === "—" ? "text-st-subtle" : m.label === "Vendido" ? "font-semibold text-st-ink" : "text-st-text"}`}
              >
                {m.value}
              </span>
            ))}
          </div>
        </Link>
        <div className="hidden w-28 flex-col items-end gap-1 sm:flex">
          {isTikTok ? null : live.unshipped === null ? null : live.unshipped ? (
            <Chip tone="border-st-warn-line bg-st-warn-soft text-st-warn-ink">{live.unshipped} sin enviar</Chip>
          ) : (
            <Chip tone="border-st-ok-line bg-st-ok-soft text-st-ok-ink">Todo enviado</Chip>
          )}
          {isTikTok ? null : <VideoChip live={live} />}
        </div>
        {/* En una fila el botón es discreto: el blanco/negro solo para LA acción de la pantalla (v2.1). */}
        <Link href={href} className={studioButtonClass("ghost", "sm", "sm:w-[5.75rem]")}>
          <Play className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Revisar</span>
        </Link>
        {isTikTok ? (
          <span className="w-6" />
        ) : (
          <button type="button" onClick={() => setOpen((v) => !v)} aria-label={open ? "Cerrar" : "Abrir"} className="grid w-6 place-items-center rounded-md p-1 text-st-subtle hover:bg-st-muted">
            <ChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} />
          </button>
        )}
      </div>
      {video ? <RecordingDrawer live={live} isOpen={video} onClose={() => setVideo(false)} /> : null}

      {open ? (
        <div className="flex flex-col gap-4 border-t border-st-border-soft bg-st-hover/40 px-3 py-4 sm:px-4">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Stat label="Duración" value={sec ? hoursOf(sec) : "—"} hint={live.recording ? <VideoChip live={live} /> : "sin repetición"} />
            <Stat label="Órdenes" value={orders ? number(orders) : "—"} hint={live.sales?.mxn ? `${mxn(live.sales.mxn)} de lista` : undefined} />
            <Stat label="Mensajes" value={hasChat ? number(live.chats) : "—"} hint={hasChat ? `${number(live.chatters)} personas` : "sin chat"} />
            <Stat label="Resumen" value={d ? ago(d.updatedAt) : "—"} hint={d?.data.mood || undefined} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {live.recording ? (
              <Button size="sm" icon={Film} onClick={() => setVideo(true)}>
                Ver y descargar video
              </Button>
            ) : null}
            {hasChat ? (
              <Button size="sm" variant="soft" icon={MessagesSquare} onClick={() => setTalk(true)}>
                Ver conversación
              </Button>
            ) : null}
            {live.recording?.archived && live.recording.archiveGb ? (
              <span className="text-xs text-st-subtle">Respaldado en Ohara ({live.recording.archiveGb} GB): se ve aunque Palmstreet lo borre.</span>
            ) : null}
          </div>
          {hasChat ? <ConversationDrawer live={live} isOpen={talk} onClose={() => setTalk(false)} /> : null}

          {!hasChat ? (
            <p className="text-sm text-st-subtle">
              Este live fue antes de conectar el chat a Ohara: hay video y ventas, pero no mensajes ni resumen.
            </p>
          ) : d?.summary ? (
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-medium uppercase tracking-wide text-st-subtle">Qué pasó</span>
              <p className="block whitespace-pre-wrap text-sm leading-relaxed text-st-text">{d.summary}</p>
            </div>
          ) : (
            <p className="block text-sm text-st-subtle">Sin resumen todavía.</p>
          )}

          {d?.data.topics.length ? (
            <div className="flex flex-wrap gap-1.5">
              {d.data.topics.map((t) => (
                <Chip key={t}>{t}</Chip>
              ))}
            </div>
          ) : null}

          {d?.data.moments.length || live.topChatters.length || d?.data.openQuestions.length ? (
            <div className="grid gap-4 md:grid-cols-2">
              {d?.data.moments.length ? (
                <div className="flex flex-col gap-2">
                  <span className="text-[11px] font-medium uppercase tracking-wide text-st-subtle">Momentos</span>
                  <ul className="flex flex-col gap-1.5">
                    {d.data.moments.slice(-8).map((m, i) => (
                      <li key={i} className="flex gap-2 rounded-lg border border-st-border/80 bg-st-surface px-3 py-2 text-xs text-st-text">
                        <span>⭐</span>
                        <span className="min-w-0">{m.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="flex flex-col gap-4">
                {live.topChatters.length ? (
                  <div className="flex flex-col gap-2">
                    <span className="text-[11px] font-medium uppercase tracking-wide text-st-subtle">Los que más hablaron</span>
                    <div className="flex flex-wrap gap-1.5">
                      {live.topChatters.map((t, i) => (
                        <Chip key={t.username} tone={i === 0 ? "border-st-warn-line bg-st-warn-soft text-st-warn-ink" : undefined}>
                          {i === 0 ? "👑 " : ""}@{t.username} · {t.n}
                        </Chip>
                      ))}
                    </div>
                  </div>
                ) : null}

                {d?.data.openQuestions.length ? (
                  <div className="flex flex-col gap-2">
                    <span className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-st-subtle">
                      <HelpCircle className="h-3.5 w-3.5" /> Preguntas sin responder
                    </span>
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
              </div>
            </div>
          ) : null}

          {hasChat && !live.online && !d?.consolidatedAt ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-st-border-soft pt-3">
              <Button size="sm" variant="soft" icon={Play} busy={busy === `finish:${live.liveId}`} disabled={busy !== null} onClick={onFinish}>
                Generar resumen completo
              </Button>
              <span className="text-xs text-st-subtle">Resumen final, perfiles y lore de este live.</span>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
