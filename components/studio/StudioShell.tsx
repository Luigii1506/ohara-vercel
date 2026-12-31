"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import {
  BellRing,
  ArrowLeft,
  Bot,
  Moon,
  Sun,
  Coins,
  Crown,
  FolderOpen,
  History,
  Gamepad2,
  Gift,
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
  Truck,
  Users,
  X,
} from "lucide-react";
import LiveVoiceClient, { type LiveVoiceHandle } from "@/components/live-voice/LiveVoiceClient";
import { STUDIO_GROUPS, STUDIO_HOME, STUDIO_SECTIONS, STUDIO_VOICE_PATH, studioSectionOf, studioTabOf, type StudioSectionKey } from "@/lib/studio/nav";
import { useStudioTheme } from "@/components/studio/ui/theme";
import { cn } from "@/lib/utils";

const SIDEBAR_KEY = "ohara-studio-sidebar-collapsed";

/**
 * Marco de Ohara Studio (/studio), v2.1 (docs/STUDIO_DESIGN_SYSTEM.md §7): barra lateral agrupada y colapsable
 * (barra inferior en celular) y UNA sola barra de arriba de 56 px: título · pestañas de la sección (raya dorada) ·
 * estado del stream, voz y modo. La descripción de la sección va como tooltip del título. La voz del live sigue
 * montada: una vez prendida, el micrófono transcribe aunque cambies de sección.
 */

type Icon = ComponentType<{ className?: string }>;

const ICONS: Record<StudioSectionKey, Icon> = {
  "en-vivo": Radio,
  mystery: Sparkles,
  pedidos: Package,
  guia: Truck,
  clientes: Users,
  ranking: Crown,
  juegos: Gamepad2,
  giveaway: Gift,
  berries: Coins,
  notificaciones: BellRing,
  archivos: FolderOpen,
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
const TONE: Record<Tone, { dot: string; text: string; icon: string; box: string }> = {
  live: { dot: "bg-st-live-dot st-pulse", text: "text-st-live-ink", icon: "text-st-live-ink", box: "sm:border-st-live-line sm:bg-st-live-soft" },
  ok: { dot: "bg-st-ok-dot", text: "text-st-text", icon: "text-st-ok-ink", box: "sm:border-st-border sm:bg-st-surface" },
  warn: { dot: "bg-st-warn-dot", text: "text-st-warn-ink", icon: "text-st-warn-ink", box: "sm:border-st-warn-line sm:bg-st-warn-soft" },
  off: { dot: "bg-st-faint", text: "text-st-subtle", icon: "text-st-faint", box: "sm:border-st-border sm:bg-st-surface" },
};

function Pill({ icon: Icon, tone, label, title, href }: { icon: Icon; tone: Tone; label: string; title: string; href?: string }) {
  const t = TONE[tone];
  const body = (
    <>
      <span className={cn("hidden h-[7px] w-[7px] shrink-0 rounded-full sm:block", t.dot)} />
      <Icon className={cn("h-3.5 w-3.5 shrink-0 lg:hidden", t.icon)} />
      <span className={cn("hidden truncate tabular-nums lg:inline", t.text)}>{label}</span>
    </>
  );
  const cls = cn(
    "inline-flex h-[30px] min-w-0 items-center gap-1.5 rounded-full px-1.5 text-[13px] font-medium transition-colors sm:border sm:px-3 sm:hover:border-st-subtle/40",
    t.box
  );
  return href ? (
    <Link href={href} title={title} aria-label={title} className={cls}>
      {body}
    </Link>
  ) : (
    <span title={title} className={cls}>
      {body}
    </span>
  );
}

function ThemeButton() {
  const { mode, toggle } = useStudioTheme();
  const night = mode === "noche";
  const label = night ? "Cambiar a modo Marfil (claro)" : "Cambiar a modo Noche (oscuro)";
  return (
    <button
      type="button"
      onClick={toggle}
      title={label}
      aria-label={label}
      className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full border border-st-border bg-st-surface text-st-subtle transition-colors hover:border-st-subtle/40 hover:text-st-ink"
    >
      {night ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
    </button>
  );
}

function StatusPills({
  status,
  now,
  micOn,
  micStarting,
  micHeard,
  onToggleMic,
}: {
  status: Status | null;
  now: number;
  micOn: boolean;
  micStarting: boolean;
  micHeard: number | null;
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
  const extLabel = ext?.version ? `Extensión ${ext.version}` : "Extensión";
  const obsTone: Tone = obsAge < OBS_OK_MS ? "ok" : "off";

  return (
    <div className="flex shrink-0 items-center gap-1.5">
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

      {/* Voz del live en 1 clic (sin ir a Ajustes) + sus ajustes */}
      <div
        className={cn(
          "inline-flex h-[30px] items-center overflow-hidden rounded-full border transition-colors",
          micOn ? "border-st-primary bg-st-primary text-st-on-primary" : "border-st-border bg-st-surface text-st-text"
        )}
      >
        <button
          type="button"
          disabled={micStarting}
          onClick={onToggleMic}
          title={micOn ? `Voz prendida — clic para pausar${micHeard === null ? "" : ` · te oyen ${micHeard} en los juegos`}` : "Prender voz del live (Ohara chan y los juegos) en 1 clic"}
          aria-pressed={micOn}
          className={cn(
            "inline-flex h-full items-center gap-1.5 pl-2.5 pr-2 text-[13px] font-medium transition-colors disabled:opacity-60",
            micOn ? "hover:bg-st-primary-hover" : "hover:bg-st-hover hover:text-st-ink"
          )}
        >
          {micStarting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : micOn ? (
            <>
              <span className="h-[7px] w-[7px] shrink-0 rounded-full bg-st-live-dot st-pulse" />
              <Mic className="h-3.5 w-3.5 shrink-0" />
            </>
          ) : (
            <MicOff className="h-3.5 w-3.5 shrink-0 text-st-faint" />
          )}
          <span className="hidden lg:inline">{micStarting ? "Voz…" : micOn ? (micHeard === null ? "Voz encendida" : `Voz · te oyen ${micHeard}`) : "Voz"}</span>
        </button>
        <Link
          href={STUDIO_VOICE_PATH}
          title="Ajustes y transcripción de la voz del live"
          aria-label="Abrir ajustes de voz"
          className={cn(
            "grid h-full w-7 place-items-center border-l transition-colors",
            micOn ? "border-st-on-primary/20 hover:bg-st-primary-hover" : "border-st-border text-st-faint hover:bg-st-hover hover:text-st-ink"
          )}
        >
          <SlidersHorizontal className="h-3 w-3" />
        </Link>
      </div>
      <ThemeButton />
    </div>
  );
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href={STUDIO_HOME} className="flex min-w-0 items-center gap-2.5" aria-label="Ohara Studio">
      {/* El mismo ícono que la pestaña del navegador (favicon), dueño 2026-12-22. */}
      <Image src="/icons/icon-96x96.png" alt="" width={32} height={32} className="h-8 w-8 shrink-0" priority />
      {compact ? null : (
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="truncate text-[15px] font-bold tracking-tight text-st-ink">Ohara Studio</span>
          <span className="truncate text-xs text-st-subtle">Panel del stream</span>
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
  /** Cuántos lo oyen en los juegos (null = no va al aire ahí). */
  const [micHeard, setMicHeard] = useState<number | null>(null);
  const [voiceAutoStart, setVoiceAutoStart] = useState(false);
  const voiceRef = useRef<LiveVoiceHandle>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  // Colapsado o no lo decide el dueño y se recuerda (dueño 2026-12-20: «cuando entre en vivo no quiero que se
  // colapse automático»). Abierto por defecto en TODAS las secciones, también las «immersive».
  const [collapsedPref, setCollapsedPref] = useState(false);
  useEffect(() => {
    try {
      setCollapsedPref(window.localStorage.getItem(SIDEBAR_KEY) === "1");
    } catch {
      /* sin almacenamiento */
    }
  }, []);
  const setSidebarCollapsed = useCallback((value: boolean) => {
    setCollapsedPref(value);
    try {
      window.localStorage.setItem(SIDEBAR_KEY, value ? "1" : "0");
    } catch {
      /* sin almacenamiento */
    }
  }, []);

  // La voz se monta al abrir su página o al darle clic directo al botón «Voz» del header.
  const onVoice = pathname === STUDIO_VOICE_PATH;
  const [voiceMounted, setVoiceMounted] = useState(onVoice);
  useEffect(() => {
    if (onVoice) setVoiceMounted(true);
  }, [onVoice]);
  useEffect(() => setMoreOpen(false), [pathname]);
  // Si las pestañas no caben, la que está abierta siempre queda a la vista (Pedidos tiene 7).
  const activeTabHref = activeTab?.href;
  useEffect(() => {
    document
      .querySelectorAll('[data-studio-tab][aria-current="page"]')
      .forEach((tab) => tab.scrollIntoView({ inline: "center", block: "nearest" }));
  }, [activeTabHref]);

  const handleToggleMic = useCallback(() => {
    if (!voiceMounted) {
      setVoiceAutoStart(true);
      setVoiceMounted(true);
      return;
    }
    voiceRef.current?.toggle();
  }, [voiceMounted]);

  const immersive = Boolean(section?.immersive);
  const collapsed = collapsedPref;
  const mobileMain = STUDIO_SECTIONS.filter((s) => s.mobile);
  const mobileMore = immersive ? STUDIO_SECTIONS : STUDIO_SECTIONS.filter((s) => !s.mobile);
  const moreActive = Boolean(section && !section.mobile);

  // Pestañas de la sección: UN solo estilo en todo Studio (texto + raya dorada abajo, §7.3).
  const renderTabs = (where: "bar" | "row") =>
    section?.tabs ? (
      <nav
        className={cn("flex min-w-0 items-stretch gap-5 overflow-x-auto", where === "bar" ? "h-full" : "h-11")}
        aria-label={`Pestañas de ${section.label}`}
      >
        {section.tabs.map((tab) => {
          const active = activeTab?.href === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              data-studio-tab=""
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative inline-flex shrink-0 items-center text-[13px] transition-colors",
                active ? "font-semibold text-st-ink" : "font-medium text-st-subtle hover:text-st-ink"
              )}
            >
              <span className={tab.short ? "xl:hidden" : "hidden"}>{tab.short}</span>
              <span className={tab.short ? "hidden xl:inline" : ""}>{tab.label}</span>
              <span className={cn("absolute inset-x-0 bottom-0 h-0.5 rounded-full", active ? "bg-st-gold" : "bg-transparent")} />
            </Link>
          );
        })}
      </nav>
    ) : null;
  const hasTabs = Boolean(section?.tabs?.length);

  return (
    <div className="flex h-[100dvh] w-full min-w-0 bg-st-canvas text-st-ink">
      {/* Barra lateral agrupada (escritorio) */}
      <aside
        className={cn(
          "hidden shrink-0 flex-col border-r border-st-border bg-st-sidebar text-st-text transition-[width] duration-150 lg:flex",
          collapsed ? "w-16" : "w-[236px]"
        )}
      >
        <div className={cn("flex h-14 shrink-0 items-center", collapsed ? "justify-center px-2" : "px-4")}>
          <Brand compact={collapsed} />
        </div>

        <nav className="flex flex-1 flex-col gap-4 overflow-y-auto px-2.5 pb-3 pt-2" aria-label="Secciones de Ohara Studio">
          {STUDIO_GROUPS.map((group, gi) => (
            <div key={group.key} className="flex flex-col gap-0.5">
              {collapsed ? (
                gi > 0 ? <div className="mx-2 mb-1.5 h-px bg-st-border" /> : null
              ) : (
                <span className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-st-subtle">
                  {group.label}
                </span>
              )}
              {STUDIO_SECTIONS.filter((item) => item.group === group.key).map((item) => {
                const Icon = ICONS[item.key];
                const active = section?.key === item.key;
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    title={collapsed ? `${item.label} — ${item.hint}` : item.hint}
                    aria-label={item.label}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative flex h-[38px] items-center gap-2.5 rounded-st-sm text-sm font-medium transition-colors",
                      collapsed ? "justify-center px-0" : "px-2.5",
                      active ? "st-nav-active" : "text-st-text hover:bg-st-hover hover:text-st-ink"
                    )}
                  >
                    {active && !collapsed ? (
                      <span aria-hidden className="absolute -left-2.5 bottom-2 top-2 w-[3px] rounded-r-full bg-st-gold" />
                    ) : null}
                    <Icon className={cn("h-[18px] w-[18px] shrink-0", active ? "" : "text-st-subtle group-hover:text-st-ink")} />
                    {collapsed ? null : <span className="truncate">{item.label}</span>}
                    {item.key === "en-vivo" && status?.live?.online ? (
                      <span
                        className={cn(
                          "h-[7px] w-[7px] shrink-0 rounded-full bg-st-live-dot st-pulse",
                          collapsed ? "absolute right-2 top-2" : "ml-auto"
                        )}
                      />
                    ) : null}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="flex flex-col gap-0.5 border-t border-st-border p-2.5">
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!collapsed)}
            title={collapsed ? "Expandir barra lateral" : "Colapsar barra lateral"}
            aria-label={collapsed ? "Expandir barra lateral" : "Colapsar barra lateral"}
            className={cn(
              "flex h-9 items-center gap-2.5 rounded-st-sm text-[13px] font-medium text-st-subtle transition-colors hover:bg-st-hover hover:text-st-ink",
              collapsed ? "justify-center px-0" : "px-2.5"
            )}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4 shrink-0" /> : <PanelLeftClose className="h-4 w-4 shrink-0" />}
            {collapsed ? null : <span className="truncate">Colapsar</span>}
          </button>
          <Link
            href="/card-list"
            title="Volver a Ohara TCG"
            aria-label="Volver a Ohara TCG"
            className={cn(
              "flex h-9 items-center gap-2.5 rounded-st-sm text-[13px] font-medium text-st-subtle transition-colors hover:bg-st-hover hover:text-st-ink",
              collapsed ? "justify-center px-0" : "px-2.5"
            )}
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            {collapsed ? null : <span className="truncate">Ohara TCG</span>}
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* UNA barra de arriba (56 px): título · pestañas · estado · voz · modo */}
        <header className="z-30 flex h-14 shrink-0 items-center gap-2 border-b border-st-border bg-st-surface px-3 sm:gap-3 sm:px-5 lg:px-6">
          {immersive ? (
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-label="Secciones de Ohara Studio"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-st-sm border border-st-border bg-st-surface text-st-text transition-colors hover:bg-st-hover lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
          ) : (
            <div className="flex shrink-0 items-center lg:hidden">
              <Brand compact />
            </div>
          )}

          <h1
            title={section?.hint}
            className={cn("min-w-0 truncate text-base font-semibold tracking-tight text-st-ink", hasTabs ? "shrink-0" : "flex-1")}
          >
            {section?.label ?? "Ohara Studio"}
            {section ? <span className="sr-only"> — {section.hint}</span> : null}
          </h1>

          {hasTabs ? (
            <>
              <span className={cn("h-[18px] w-px shrink-0 bg-st-border", immersive ? "block" : "hidden md:block")} />
              <div className={cn("h-full min-w-0 flex-1", immersive ? "flex" : "hidden md:flex")}>{renderTabs("bar")}</div>
              {immersive ? null : <div className="flex-1 md:hidden" />}
            </>
          ) : null}

          <StatusPills status={status} now={now} micOn={micOn} micStarting={micStarting} micHeard={micHeard} onToggleMic={handleToggleMic} />
        </header>

        {/* Celular: las pestañas no caben junto al título → renglón propio, mismo estilo */}
        {!immersive && hasTabs ? (
          <div className="shrink-0 border-b border-st-border bg-st-surface px-3 md:hidden">{renderTabs("row")}</div>
        ) : null}

        {/* Área de contenido */}
        <section className="flex min-h-0 w-full min-w-0 flex-1 overflow-auto bg-st-canvas">
          {onVoice ? null : children}
          {voiceMounted ? (
            <div className={onVoice ? "flex w-full min-w-0" : "hidden"}>
              <LiveVoiceClient
                ref={voiceRef}
                autoStart={voiceAutoStart}
                onStateChange={({ running, starting, oyen }) => {
                  setMicOn(running);
                  setMicStarting(starting);
                  setMicHeard(oyen);
                }}
              />
            </div>
          ) : null}
        </section>

        {/* Barra inferior (celular) */}
        <nav
          className={cn(
            "shrink-0 grid-cols-5 border-t border-st-border bg-st-sidebar pb-[env(safe-area-inset-bottom)] lg:hidden",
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
                  "flex h-14 min-w-0 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                  active ? "font-semibold text-st-ink" : "text-st-subtle"
                )}
              >
                <span
                  className={cn(
                    "grid h-7 w-11 place-items-center rounded-full transition-colors",
                    active ? "st-nav-active" : ""
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="max-w-full truncate px-0.5">{item.label.replace(" 24/7", "")}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={cn(
              "flex h-14 min-w-0 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
              moreActive ? "font-semibold text-st-ink" : "text-st-subtle"
            )}
          >
            <span className={cn("grid h-7 w-11 place-items-center rounded-full", moreActive ? "st-nav-active" : "")}>
              <MoreHorizontal className="h-4 w-4" />
            </span>
            Más
          </button>
        </nav>
      </div>

      {/* Menú «Más» en celular */}
      {moreOpen ? (
        <div className="fixed inset-0 z-50 flex items-end bg-st-ink/30 backdrop-blur-[1px] lg:hidden" onClick={() => setMoreOpen(false)}>
          <div
            className="max-h-[85dvh] w-full overflow-y-auto rounded-t-[20px] border-t border-st-border bg-st-raised p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] text-st-text shadow-st-pop"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between border-b border-st-border-soft px-2 pb-2.5">
              <Brand />
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="grid h-9 w-9 place-items-center rounded-st-sm text-st-subtle hover:bg-st-hover hover:text-st-ink"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-col gap-0.5">
              {[...mobileMore, { key: "back" as const, href: "/card-list", label: "Volver a Ohara TCG", hint: "La web de cartas" }].map((item) => {
                const Icon = item.key === "back" ? ArrowLeft : ICONS[item.key];
                const active = section?.key === item.key;
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-3 rounded-st-md px-3 py-2.5 transition-colors",
                      active ? "bg-st-muted text-st-ink" : "hover:bg-st-hover"
                    )}
                  >
                    <Icon className={cn("h-[18px] w-[18px] shrink-0", active ? "text-st-gold" : "text-st-subtle")} />
                    <span className="flex min-w-0 flex-col">
                      <span className="text-sm font-semibold text-st-ink">{item.label}</span>
                      <span className="truncate text-xs text-st-subtle">{item.hint}</span>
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
