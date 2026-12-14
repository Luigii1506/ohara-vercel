"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, type ComponentType } from "react";
import {
  ArrowLeft,
  Bot,
  Clapperboard,
  History,
  Mic,
  MonitorPlay,
  MoreHorizontal,
  Package,
  Puzzle,
  Radio,
  Settings,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import LiveVoiceClient from "@/components/live-voice/LiveVoiceClient";
import { STUDIO_HOME, STUDIO_SECTIONS, STUDIO_VOICE_PATH, studioSectionOf, studioTabOf, type StudioSectionKey } from "@/lib/studio/nav";

/**
 * Marco de Ohara Studio (/studio): barra lateral (abajo en celular), estado del
 * stream arriba y la voz del live siempre montada: una vez prendido, el micrófono
 * sigue transcribiendo aunque cambies de sección.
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
const TONE: Record<Tone, { dot: string; text: string }> = {
  live: { dot: "bg-rose-500 animate-pulse", text: "text-rose-700" },
  ok: { dot: "bg-emerald-500", text: "text-emerald-700" },
  warn: { dot: "bg-amber-500", text: "text-amber-700" },
  off: { dot: "bg-slate-300", text: "text-slate-400" },
};

function Pill({ icon: Icon, tone, label, title, href }: { icon: Icon; tone: Tone; label: string; title: string; href?: string }) {
  const body = (
    <>
      <span className={`hidden h-1.5 w-1.5 shrink-0 rounded-full sm:block ${TONE[tone].dot}`} />
      {/* En celular solo el ícono, con el color del estado (no cabe el punto). */}
      <Icon className={`h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5 sm:text-slate-400 ${TONE[tone].text}`} />
      <span className={`hidden truncate xl:inline ${TONE[tone].text}`}>{label}</span>
    </>
  );
  const cls =
    "flex h-8 min-w-0 items-center gap-1.5 rounded-full bg-white px-1.5 text-xs font-semibold transition sm:border sm:border-slate-200 sm:px-2.5 sm:hover:border-slate-300";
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

function StatusPills({ status, now, micOn }: { status: Status | null; now: number; micOn: boolean }) {
  const live = status?.live;
  const ext = status?.extension;
  const extAge = ext?.seenAt ? now - Date.parse(ext.seenAt) : Infinity;
  const obsAge = status?.obs.seenAt ? now - Date.parse(status.obs.seenAt) : Infinity;

  const liveTone: Tone = live?.online ? "live" : "off";
  const liveLabel = status?.sandbox
    ? "Sandbox local"
    : live?.online
      ? `En vivo${live.viewerCount != null ? ` · ${live.viewerCount}` : ""}`
      : "Sin live";
  const extTone: Tone = extAge > EXT_OK_MS ? "off" : ext?.outdated || ext?.olderAlso ? "warn" : "ok";
  const extLabel = ext?.version ? `Extensión ${ext.version}` : "Extensión";
  const obsTone: Tone = obsAge < OBS_OK_MS ? "ok" : "off";

  return (
    <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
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
      <Pill
        icon={Mic}
        tone={micOn ? "live" : "off"}
        label={micOn ? "Mic" : "Mic apagado"}
        href={STUDIO_VOICE_PATH}
        title={micOn ? "Transcribiendo tu voz para Ohara chan" : "La voz del live está apagada (tócalo para prenderla)"}
      />
    </div>
  );
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href={STUDIO_HOME} className="flex min-w-0 items-center gap-2.5">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-amber-300 to-rose-500 text-slate-950 shadow-[0_0_0_1px_rgba(255,255,255,0.15)_inset]">
        <Clapperboard className="h-4 w-4" />
      </span>
      {compact ? null : (
        <span className="flex min-w-0 flex-col leading-none">
          <span className="text-[15px] font-black tracking-tight text-white">Ohara Studio</span>
          <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">Panel del stream</span>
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
  const [moreOpen, setMoreOpen] = useState(false);

  // La voz se monta la primera vez que abres su página y ya no se desmonta.
  const onVoice = pathname === STUDIO_VOICE_PATH;
  const [voiceMounted, setVoiceMounted] = useState(onVoice);
  useEffect(() => {
    if (onVoice) setVoiceMounted(true);
  }, [onVoice]);
  useEffect(() => setMoreOpen(false), [pathname]);

  // Pantalla de trabajo (En vivo): barra lateral angosta y, en celular, menú en
  // vez de barra de abajo (la mesa del overlay trae la suya).
  const immersive = Boolean(section?.immersive);
  const mobileMain = STUDIO_SECTIONS.filter((s) => s.mobile);
  const mobileMore = immersive ? STUDIO_SECTIONS : STUDIO_SECTIONS.filter((s) => !s.mobile);
  const moreActive = Boolean(section && !section.mobile);

  return (
    <div className="flex h-[100dvh] w-full min-w-0 bg-[#f0ecdc] text-slate-900">
      {/* Barra lateral (escritorio) */}
      <aside className={`hidden ${immersive ? "w-16" : "w-60"} shrink-0 flex-col bg-slate-950 text-slate-300 lg:flex`}>
        <div className={`flex h-16 items-center ${immersive ? "justify-center" : "px-4"}`}>
          <Brand compact={immersive} />
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-3" aria-label="Secciones de Ohara Studio">
          {STUDIO_SECTIONS.map((item, index) => {
            const Icon = ICONS[item.key];
            const active = section?.key === item.key;
            return (
              <div key={item.key} className="flex flex-col">
                {index === 4 ? <div className={`${immersive ? "mx-2" : "mx-3"} my-2 h-px bg-white/10`} /> : null}
                <Link
                  href={item.href}
                  title={immersive ? `${item.label} · ${item.hint}` : item.hint}
                  aria-label={item.label}
                  aria-current={active ? "page" : undefined}
                  className={`group relative flex items-center gap-3 rounded-xl py-2.5 text-sm font-semibold transition ${
                    immersive ? "justify-center px-0" : "px-3"
                  } ${active ? "bg-white text-slate-950 shadow-sm" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}
                >
                  <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? "text-rose-500" : "text-slate-500 group-hover:text-slate-300"}`} />
                  {immersive ? null : <span className="truncate">{item.label}</span>}
                  {item.key === "en-vivo" && status?.live?.online ? (
                    <span className={`${immersive ? "absolute right-2 top-2" : "ml-auto"} h-2 w-2 shrink-0 animate-pulse rounded-full bg-rose-500`} />
                  ) : null}
                  {item.key === "ajustes" && micOn ? (
                    immersive ? (
                      <span className="absolute right-2 top-2 h-2 w-2 animate-pulse rounded-full bg-rose-400" />
                    ) : (
                      <Mic className="ml-auto h-3.5 w-3.5 shrink-0 animate-pulse text-rose-400" />
                    )
                  ) : null}
                </Link>
              </div>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-2">
          <Link
            href="/admin"
            title="Volver a Ohara TCG"
            className={`flex items-center gap-3 rounded-xl py-2.5 text-sm font-semibold text-slate-500 transition hover:bg-white/5 hover:text-white ${
              immersive ? "justify-center" : "px-3"
            }`}
          >
            <ArrowLeft className="h-[18px] w-[18px]" />
            {immersive ? null : "Volver a Ohara TCG"}
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Encabezado: sección + pestañas + estado */}
        <header className="z-30 shrink-0 border-b border-slate-200 bg-white">
          <div className="flex h-14 items-center gap-2 px-2 sm:gap-3 sm:px-4">
            {immersive ? (
              <button
                type="button"
                onClick={() => setMoreOpen(true)}
                aria-label="Secciones de Ohara Studio"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-950 text-white lg:hidden"
              >
                <MoreHorizontal className="h-5 w-5" />
              </button>
            ) : (
              <div className="flex min-w-0 items-center gap-2.5 lg:hidden">
                <span className="rounded-xl bg-slate-950 p-1.5">
                  <Brand compact />
                </span>
              </div>
            )}
            <div className={`${immersive ? "hidden shrink-0 sm:flex" : "flex flex-1"} min-w-0 flex-col leading-tight`}>
              <span className="truncate text-base font-black tracking-tight text-slate-950">{section?.label ?? "Ohara Studio"}</span>
              {section && !immersive ? <span className="hidden truncate text-xs text-slate-500 sm:block">{section.hint}</span> : null}
            </div>
            {immersive && section?.tabs ? (
              // Pantalla de trabajo: las pestañas van en la misma línea (más alto para la mesa).
              <nav className="flex min-w-0 flex-1 gap-1 overflow-x-auto" aria-label={`Pestañas de ${section.label}`}>
                {section.tabs.map((tab) => {
                  const active = activeTab?.href === tab.href;
                  return (
                    <Link
                      key={tab.href}
                      href={tab.href}
                      aria-current={active ? "page" : undefined}
                      className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition sm:text-sm ${
                        active ? "bg-slate-900 text-white" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                    >
                      <span className="sm:hidden">{tab.short ?? tab.label}</span>
                      <span className="hidden sm:inline">{tab.label}</span>
                    </Link>
                  );
                })}
              </nav>
            ) : null}
            <StatusPills status={status} now={now} micOn={micOn} />
          </div>
          {section?.tabs && !immersive ? (
            <nav className="-mb-px flex gap-1 overflow-x-auto px-2 sm:px-3" aria-label={`Pestañas de ${section.label}`}>
              {section.tabs.map((tab) => {
                const active = activeTab?.href === tab.href;
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    aria-current={active ? "page" : undefined}
                    className={`shrink-0 border-b-2 px-3 pb-2.5 pt-1 text-sm font-semibold transition ${
                      active ? "border-rose-500 text-slate-950" : "border-transparent text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                  </Link>
                );
              })}
            </nav>
          ) : null}
        </header>

        {/* Contenido: igual que el área del sitio (las páginas de hoy entran tal cual). */}
        <section className="flex min-h-0 w-full min-w-0 flex-1 overflow-auto">
          {onVoice ? null : children}
          {voiceMounted ? (
            <div className={onVoice ? "flex w-full min-w-0" : "hidden"}>
              <LiveVoiceClient onRunningChange={setMicOn} />
            </div>
          ) : null}
        </section>

        {/* Barra de abajo (celular) */}
        <nav
          className={`${immersive ? "hidden" : "grid"} shrink-0 grid-cols-5 border-t border-slate-800 bg-slate-950 pb-[env(safe-area-inset-bottom)] lg:hidden`}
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
                className={`flex h-14 min-w-0 flex-col items-center justify-center gap-1 text-[10px] font-semibold ${
                  active ? "text-white" : "text-slate-500"
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? "text-rose-400" : ""}`} />
                <span className="max-w-full truncate px-0.5">{item.label.replace(" 24/7", "")}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={`flex h-14 min-w-0 flex-col items-center justify-center gap-1 text-[10px] font-semibold ${
              moreActive ? "text-white" : "text-slate-500"
            }`}
          >
            <MoreHorizontal className={`h-5 w-5 ${moreActive ? "text-rose-400" : ""}`} />
            Más
          </button>
        </nav>
      </div>

      {/* «Más» en celular */}
      {moreOpen ? (
        <div className="fixed inset-0 z-50 flex items-end bg-slate-950/60 lg:hidden" onClick={() => setMoreOpen(false)}>
          <div
            className="w-full rounded-t-3xl bg-slate-950 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] text-slate-300"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between px-2 pb-2">
              <Brand />
              <button type="button" onClick={() => setMoreOpen(false)} className="rounded-full p-2 text-slate-400 hover:bg-white/10" aria-label="Cerrar">
                <X className="h-5 w-5" />
              </button>
            </div>
            {[...mobileMore, { key: "back" as const, href: "/admin", label: "Volver a Ohara TCG", hint: "La web de cartas" }].map((item) => {
              const Icon = item.key === "back" ? ArrowLeft : ICONS[item.key];
              const active = section?.key === item.key;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  className={`flex items-center gap-3 rounded-2xl px-3 py-3 ${active ? "bg-white text-slate-950" : "hover:bg-white/5"}`}
                >
                  <Icon className={`h-5 w-5 shrink-0 ${active ? "text-rose-500" : "text-slate-500"}`} />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-sm font-bold">{item.label}</span>
                    <span className={`truncate text-xs ${active ? "text-slate-500" : "text-slate-500"}`}>{item.hint}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
