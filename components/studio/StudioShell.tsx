"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import {
  ArrowLeft,
  Bot,
  Clapperboard,
  History,
  Loader2,
  Menu,
  Mic,
  MicOff,
  MonitorPlay,
  MoreHorizontal,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Puzzle,
  Radio,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import LiveVoiceClient, { type LiveVoiceHandle } from "@/components/live-voice/LiveVoiceClient";
import { STUDIO_HOME, STUDIO_SECTIONS, STUDIO_VOICE_PATH, studioSectionOf, studioTabOf, type StudioSectionKey } from "@/lib/studio/nav";
import { cn } from "@/lib/utils";

/**
 * Marco de Ohara Studio (/studio): barra lateral neutra colapsable (barra inferior
 * en celular), encabezado compacto de una línea con estado del stream y la voz del
 * live siempre montada: una vez prendido, el micrófono sigue transcribiendo aunque
 * cambies de sección.
 */

type Icon = ComponentType<{ className?: string }>;

const ICONS: Record<StudioSectionKey, Icon> = {
  "en-vivo": Radio,
  mystery: Sparkles,
  pedidos: Package,
  clientes: Users,
  historial: History,
  muse: Bot,
  ajustes: Settings,
};

type Status = {
  now: string;
  sandbox: boolean;
  live: { liveId: string; online: boolean; viewerCount: number | null; lastSeenAt: string; endedAt: string | null } | null;
  extension: { version: string | null; latest: string; outdated: boolean; olderAlso: string | null; seenAt: string | null };
  obs: { seenAt: string | null };
};

const EXT_OK_MS = 3 * 60_000;
const OBS_OK_MS = 2 * 60_000;

function agoText(iso: string | null, now: number) {
  if (!iso) return "nunca";
  const sec = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (sec < 60) return "ahora";
  const min = Math.round(sec / 60);
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} d`;
}

function useStudioStatus() {
  const [status, setStatus] = useState<Status | null>(null);
  const [offset, setOffset] = useState(0);
  const load = useCallback(async () => {
    if (document.visibilityState === "hidden") return;
    try {
      const res = await fetch("/api/admin/studio/status", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as Status;
      setStatus(json);
      // Reloj del servidor: una compu con la hora mal no pinta "hace 3 h".
      setOffset(Date.parse(json.now) - Date.now());
    } catch {
      /* sin red: se queda lo último */
    }
  }, []);
  useEffect(() => {
    load();
    const t = window.setInterval(load, 20_000);
    document.addEventListener("visibilitychange", load);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", load);
    };
  }, [load]);
  return { status, now: Date.now() + offset };
}

type Tone = "live" | "ok" | "warn" | "off";
const TONE: Record<Tone, { dot: string; text: string; icon: string; border: string }> = {
  live: { dot: "bg-rose-500 animate-pulse", text: "text-rose-700", icon: "text-rose-600", border: "sm:border-rose-200 sm:bg-rose-50/70" },
  ok: { dot: "bg-emerald-500", text: "text-zinc-700", icon: "text-emerald-600", border: "sm:border-zinc-200 sm:bg-white" },
  warn: { dot: "bg-amber-500", text: "text-amber-800", icon: "text-amber-600", border: "sm:border-amber-200 sm:bg-amber-50/70" },
  off: { dot: "bg-zinc-300", text: "text-zinc-400", icon: "text-zinc-400", border: "sm:border-zinc-200/80 sm:bg-white" },
};

function Pill({ icon: Icon, tone, label, title, href }: { icon: Icon; tone: Tone; label: string; title: string; href?: string }) {
  const t = TONE[tone];
  const body = (
    <>
      <span className={cn("hidden h-1.5 w-1.5 shrink-0 rounded-full sm:block", t.dot)} />
      <Icon className={cn("h-3.5 w-3.5 shrink-0 sm:text-zinc-400", t.icon)} />
      <span className={cn("hidden truncate tabular-nums xl:inline", t.text)}>{label}</span>
    </>
  );
  const cls = cn(
    "inline-flex h-7 min-w-0 items-center gap-1.5 rounded-md px-1.5 text-xs font-medium transition-colors sm:border sm:px-2 sm:hover:border-zinc-300",
    t.border
  );
  return href ? (
    <Link href={href} title={title} className={cls}>
      {body}
    </Link>
  ) : (
    <span title={title} className={cls}>
      {body}
    </span>
  );
}

function StatusPills({
  status,
  now,
  micOn,
  micStarting,
  onToggleMic,
}: {
  status: Status | null;
  now: number;
  micOn: boolean;
  micStarting: boolean;
  onToggleMic: () => void;
}) {
  const live = status?.live;
  const ext = status?.extension;
  const extAge = ext?.seenAt ? now - Date.parse(ext.seenAt) : Infinity;
  const obsAge = status?.obs.seenAt ? now - Date.parse(status.obs.seenAt) : Infinity;

  const liveTone: Tone = live?.online ? "live" : "off";
  const liveLabel = status?.sandbox
    ? "Sandbox"
    : live?.online
      ? `En vivo${live.viewerCount != null ? ` · ${live.viewerCount}` : ""}`
      : "Sin live";
  const extTone: Tone = extAge > EXT_OK_MS ? "off" : ext?.outdated || ext?.olderAlso ? "warn" : "ok";
  const extLabel = ext?.version ? `Ext ${ext.version}` : "Extensión";
  const obsTone: Tone = obsAge < OBS_OK_MS ? "ok" : "off";

  return (
    <div className="flex shrink-0 items-center gap-1">
      <Pill
        icon={Radio}
        tone={liveTone}
        label={liveLabel}
        href="/studio/en-vivo"
        title={
          live?.online
            ? `Live al aire${live.viewerCount != null ? ` · ${live.viewerCount} viendo` : ""}`
            : live
              ? `Sin live · el último se vio ${agoText(live.endedAt ?? live.lastSeenAt, now)}`
              : "Sin lives todavía"
        }
      />
      <Pill
        icon={Puzzle}
        tone={extTone}
        label={extLabel}
        href="/studio/ajustes"
        title={
          extAge > EXT_OK_MS
            ? `Extensión sin señal (último aviso ${agoText(ext?.seenAt ?? null, now)}). Abre Palmstreet en Chrome.`
            : ext?.outdated
              ? `Extensión ${ext.version}: hay una nueva (${ext.latest}). Actualízala.`
              : ext?.olderAlso
                ? `Extensión ${ext.version} al día, pero otra pestaña o compu sigue mandando con la ${ext.olderAlso}: ciérrala o actualízala.`
                : `Extensión leyendo Palmstreet (${agoText(ext?.seenAt ?? null, now)})`
        }
      />
      <Pill
        icon={MonitorPlay}
        tone={obsTone}
        label="OBS"
        href="/studio/ajustes"
        title={obsTone === "ok" ? "El overlay está abierto en OBS" : `El overlay no está abierto en OBS (último aviso ${agoText(status?.obs.seenAt ?? null, now)})`}
      />

      {/* Botón 1-clic de Voz del live (prender/apagar directo desde el header sin ir a Ajustes) */}
      <div className="inline-flex h-7 items-center overflow-hidden rounded-md border border-zinc-200 bg-white">
        <button
          type="button"
          disabled={micStarting}
          onClick={onToggleMic}
          title={micOn ? "Voz prendida — clic para pausar" : "Prender voz del live (Ohara chan) en 1 clic"}
          aria-pressed={micOn}
          className={cn(
            "inline-flex h-full items-center gap-1.5 px-2 text-xs font-medium transition-colors disabled:opacity-60",
            micOn ? "bg-rose-50 text-rose-700 hover:bg-rose-100" : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950"
          )}
        >
          {micStarting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-500" />
          ) : micOn ? (
            <>
              <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-rose-500" />
              <Mic className="h-3.5 w-3.5 shrink-0 text-rose-600" />
            </>
          ) : (
            <MicOff className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
          )}
          <span className="hidden sm:inline">{micStarting ? "Voz…" : micOn ? "Voz ON" : "Voz"}</span>
        </button>
        <Link
          href={STUDIO_VOICE_PATH}
          title="Ajustes y transcripción de la voz del live"
          aria-label="Abrir ajustes de voz"
          className="grid h-full w-6 place-items-center border-l border-zinc-200 text-zinc-400 transition-colors hover:bg-zinc-50 hover:text-zinc-700"
        >
          <SlidersHorizontal className="h-3 w-3" />
        </Link>
      </div>
    </div>
  );
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href={STUDIO_HOME} className="flex min-w-0 items-center gap-2.5">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-zinc-900 text-white shadow-[0_1px_2px_rgba(0,0,0,0.12)]">
        <Clapperboard className="h-3.5 w-3.5" />
      </span>
      {compact ? null : (
        <span className="flex min-w-0 flex-col leading-none">
          <span className="truncate text-[13px] font-semibold tracking-tight text-zinc-950">Ohara Studio</span>
          <span className="mt-0.5 truncate text-[10px] font-medium text-zinc-400">Stream Workspace</span>
        </span>
      )}
    </Link>
  );
}

export default function StudioShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const section = studioSectionOf(pathname);
  const activeTab = section ? studioTabOf(section, pathname) : null;
  const { status, now } = useStudioStatus();
  const [micOn, setMicOn] = useState(false);
  const [micStarting, setMicStarting] = useState(false);
  const [voiceAutoStart, setVoiceAutoStart] = useState(false);
  const voiceRef = useRef<LiveVoiceHandle>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  // null = automático (colapsada en En vivo, expandida en el resto).
  const [sidebarOverride, setSidebarOverride] = useState<boolean | null>(null);

  // La voz se monta al abrir su página o al darle clic directo al botón «Voz» del header.
  const onVoice = pathname === STUDIO_VOICE_PATH;
  const [voiceMounted, setVoiceMounted] = useState(onVoice);
  useEffect(() => {
    if (onVoice) setVoiceMounted(true);
  }, [onVoice]);
  useEffect(() => setMoreOpen(false), [pathname]);

  const handleToggleMic = useCallback(() => {
    if (!voiceMounted) {
      setVoiceAutoStart(true);
      setVoiceMounted(true);
      return;
    }
    voiceRef.current?.toggle();
  }, [voiceMounted]);

  const immersive = Boolean(section?.immersive);
  const collapsed = sidebarOverride ?? immersive;
  const mobileMain = STUDIO_SECTIONS.filter((s) => s.mobile);
  const mobileMore = immersive ? STUDIO_SECTIONS : STUDIO_SECTIONS.filter((s) => !s.mobile);
  const moreActive = Boolean(section && !section.mobile);

  return (
    <div className="flex h-[100dvh] w-full min-w-0 bg-zinc-50 text-zinc-950">
      {/* Barra lateral neutra (escritorio) */}
      <aside
        className={cn(
          "hidden shrink-0 flex-col border-r border-zinc-200 bg-zinc-50 text-zinc-600 transition-[width] duration-150 lg:flex",
          collapsed ? "w-14" : "w-56"
        )}
      >
        <div className={cn("flex h-12 shrink-0 items-center border-b border-zinc-200/80", collapsed ? "justify-center px-2" : "px-3.5")}>
          <Brand compact={collapsed} />
        </div>

        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-2 py-2.5" aria-label="Secciones de Ohara Studio">
          {!collapsed ? (
            <span className="px-2 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Operación
            </span>
          ) : null}
          {STUDIO_SECTIONS.map((item, index) => {
            const Icon = ICONS[item.key];
            const active = section?.key === item.key;
            return (
              <div key={item.key} className="flex flex-col">
                {index === 4 ? (
                  collapsed ? (
                    <div className="mx-1.5 my-2 h-px bg-zinc-200" />
                  ) : (
                    <span className="mt-3 px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      Sistema
                    </span>
                  )
                ) : null}
                <Link
                  href={item.href}
                  title={collapsed ? `${item.label} — ${item.hint}` : item.hint}
                  aria-label={item.label}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group relative flex h-8 items-center gap-2.5 rounded-lg text-[13px] transition-colors",
                    collapsed ? "justify-center px-0" : "px-2.5",
                    active
                      ? "bg-zinc-200/75 font-semibold text-zinc-950"
                      : "font-medium text-zinc-600 hover:bg-zinc-200/45 hover:text-zinc-950"
                  )}
                >
                  <Icon className={cn("h-4 w-4 shrink-0", active ? "text-zinc-950" : "text-zinc-400 group-hover:text-zinc-700")} />
                  {collapsed ? null : <span className="truncate">{item.label}</span>}
                  {item.key === "en-vivo" && status?.live?.online ? (
                    <span
                      className={cn(
                        "h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-rose-500",
                        collapsed ? "absolute right-2 top-2" : "ml-auto"
                      )}
                    />
                  ) : null}
                  {item.key === "ajustes" && micOn ? (
                    collapsed ? (
                      <span className="absolute right-2 top-2 h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500" />
                    ) : (
                      <Mic className="ml-auto h-3.5 w-3.5 shrink-0 animate-pulse text-rose-500" />
                    )
                  ) : null}
                </Link>
              </div>
            );
          })}
        </nav>

        <div className="flex flex-col gap-0.5 border-t border-zinc-200/80 p-2">
          <button
            type="button"
            onClick={() => setSidebarOverride(!collapsed)}
            title={collapsed ? "Expandir barra lateral" : "Colapsar barra lateral"}
            className={cn(
              "flex h-8 items-center gap-2.5 rounded-lg text-xs font-medium text-zinc-500 transition-colors hover:bg-zinc-200/45 hover:text-zinc-900",
              collapsed ? "justify-center px-0" : "px-2.5"
            )}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4 shrink-0" /> : <PanelLeftClose className="h-4 w-4 shrink-0" />}
            {collapsed ? null : <span className="truncate">Colapsar</span>}
          </button>
          <Link
            href="/admin"
            title="Volver a Ohara TCG"
            className={cn(
              "flex h-8 items-center gap-2.5 rounded-lg text-xs font-medium text-zinc-500 transition-colors hover:bg-zinc-200/45 hover:text-zinc-900",
              collapsed ? "justify-center px-0" : "px-2.5"
            )}
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            {collapsed ? null : <span className="truncate">Ohara TCG</span>}
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Encabezado único compacto (48px): sección + pestañas inline + estado */}
        <header className="z-30 flex h-12 shrink-0 items-center gap-2 border-b border-zinc-200 bg-white px-3 sm:gap-3 sm:px-4">
          {immersive ? (
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-label="Secciones de Ohara Studio"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-50 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
          ) : (
            <div className="flex shrink-0 items-center lg:hidden">
              <Brand compact />
            </div>
          )}

          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate text-sm font-semibold tracking-tight text-zinc-950">
              {section?.label ?? "Ohara Studio"}
            </h1>
            {section && !section.tabs ? (
              <span className="hidden truncate text-xs text-zinc-400 md:inline">— {section.hint}</span>
            ) : null}
          </div>

          {section?.tabs ? (
            <>
              <span className="hidden h-4 w-px shrink-0 bg-zinc-200 sm:block" />
              <nav className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto" aria-label={`Pestañas de ${section.label}`}>
                {section.tabs.map((tab) => {
                  const active = activeTab?.href === tab.href;
                  return (
                    <Link
                      key={tab.href}
                      href={tab.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "inline-flex h-7 shrink-0 items-center rounded-md px-2.5 text-xs font-medium transition-colors",
                        active ? "bg-zinc-100 font-semibold text-zinc-950" : "text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900"
                      )}
                    >
                      <span className="sm:hidden">{tab.short ?? tab.label}</span>
                      <span className="hidden sm:inline">{tab.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </>
          ) : (
            <div className="flex-1" />
          )}

          <StatusPills status={status} now={now} micOn={micOn} micStarting={micStarting} onToggleMic={handleToggleMic} />
        </header>

        {/* Área de contenido */}
        <section className="flex min-h-0 w-full min-w-0 flex-1 overflow-auto bg-zinc-50">
          {onVoice ? null : children}
          {voiceMounted ? (
            <div className={onVoice ? "flex w-full min-w-0" : "hidden"}>
              <LiveVoiceClient
                ref={voiceRef}
                autoStart={voiceAutoStart}
                onStateChange={({ running, starting }) => {
                  setMicOn(running);
                  setMicStarting(starting);
                }}
              />
            </div>
          ) : null}
        </section>

        {/* Barra inferior (celular) */}
        <nav
          className={cn(
            "shrink-0 grid-cols-5 border-t border-zinc-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden",
            immersive ? "hidden" : "grid"
          )}
          aria-label="Secciones de Ohara Studio"
        >
          {mobileMain.map((item) => {
            const Icon = ICONS[item.key];
            const active = section?.key === item.key;
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-14 min-w-0 flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors",
                  active ? "font-semibold text-zinc-950" : "text-zinc-400"
                )}
              >
                <Icon className={cn("h-4 w-4", active ? "text-zinc-950" : "text-zinc-400")} />
                <span className="max-w-full truncate px-0.5">{item.label.replace(" 24/7", "")}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={cn(
              "flex h-14 min-w-0 flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors",
              moreActive ? "font-semibold text-zinc-950" : "text-zinc-400"
            )}
          >
            <MoreHorizontal className="h-4 w-4" />
            Más
          </button>
        </nav>
      </div>

      {/* Menú «Más» en celular */}
      {moreOpen ? (
        <div className="fixed inset-0 z-50 flex items-end bg-zinc-950/40 backdrop-blur-[1px] lg:hidden" onClick={() => setMoreOpen(false)}>
          <div
            className="w-full rounded-t-2xl border-t border-zinc-200 bg-white p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] text-zinc-700 shadow-lg"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between border-b border-zinc-100 px-2 pb-2.5">
              <Brand />
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-col gap-0.5">
              {[...mobileMore, { key: "back" as const, href: "/admin", label: "Volver a Ohara TCG", hint: "La web de cartas" }].map((item) => {
                const Icon = item.key === "back" ? ArrowLeft : ICONS[item.key];
                const active = section?.key === item.key;
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors",
                      active ? "bg-zinc-100 text-zinc-950" : "hover:bg-zinc-50"
                    )}
                  >
                    <Icon className={cn("h-4 w-4 shrink-0", active ? "text-zinc-950" : "text-zinc-400")} />
                    <span className="flex min-w-0 flex-col">
                      <span className="text-sm font-semibold">{item.label}</span>
                      <span className="truncate text-xs text-zinc-500">{item.hint}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
