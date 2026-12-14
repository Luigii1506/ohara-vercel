"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Bot, Brain, Eye, Radio, RefreshCw, Tv, Users } from "lucide-react";
import LivesTab from "./LivesTab";
import LoreTab from "./LoreTab";
import MuseTab from "./MuseTab";
import PreviewTab from "./PreviewTab";
import { ago, ErrorNote, formatDay, formatTime, IconButton, number, useApi, type Overview } from "./shared";

/**
 * Asistente del live (Muse / Muse Charm): conexión, cómo es el stream, lore,
 * resúmenes de cada live y vista previa de lo que recibe Muse. Ver
 * lib/live-assistant/. Los perfiles de cada persona (la Comunidad) viven en
 * Clientes (/studio/clientes): ficha → pestaña Muse.
 */

const TABS = [
  { key: "lives", label: "Lives", icon: Tv },
  { key: "lore", label: "Lore", icon: BookOpen },
  { key: "muse", label: "Muse", icon: Bot },
  { key: "preview", label: "Vista previa", icon: Eye },
] as const;
export type AssistantTab = (typeof TABS)[number]["key"];
type Tab = AssistantTab;

/** En Ohara Studio: «lives» es Historial de lives; lo demás, Muse. */
const STUDIO_HREF = (tab: Tab) => (tab === "lives" ? "/studio/historial" : `/studio/muse?tab=${tab}`);

/**
 * tabs: las pestañas que muestra (Ohara Studio parte el panel en Historial y
 * Muse); una pestaña que no está aquí se abre en su sección.
 */
export default function LiveAssistantClient({
  tabs = TABS.map((t) => t.key),
  title = "Asistente del live",
  subtitle = "La memoria del chat para que Ohara chan (tu Muse) sepa todo del live y de tu comunidad.",
}: { tabs?: Tab[]; title?: string; subtitle?: string } = {}) {
  const router = useRouter();
  // En el orden que pide la página (la primera es la que abre).
  const shown = tabs.map((key) => TABS.find((t) => t.key === key)).filter((t): t is (typeof TABS)[number] => Boolean(t));
  const isTab = useCallback((value: string | null): value is Tab => shown.some((t) => t.key === value), [shown]);
  const [tab, setTabState] = useState<Tab>(shown[0]?.key ?? "lives");
  const overview = useApi<Overview>("view=overview");

  // La pestaña vive en la URL (?tab=…) para recargar o compartir sin perderla.
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("tab");
    if (isTab(fromUrl)) setTabState(fromUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const setTab = useCallback(
    (next: Tab) => {
      if (!isTab(next)) {
        router.push(STUDIO_HREF(next));
        return;
      }
      setTabState(next);
      const url = new URL(window.location.href);
      url.searchParams.set("tab", next);
      window.history.replaceState(null, "", url);
    },
    [isTab, router]
  );

  const o = overview.data;

  return (
    <div className="mx-auto flex h-fit w-full max-w-6xl flex-col gap-4 self-start p-3 pb-24 sm:p-6">
      <header className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white">
          <Bot className="h-6 w-6" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="text-xl font-black text-slate-900 sm:text-2xl">{title}</h1>
          <p className="hidden text-sm text-slate-500 sm:block">{subtitle}</p>
        </div>
        <IconButton icon={RefreshCw} label="Actualizar" onClick={overview.reload} disabled={overview.loading} />
      </header>

      {overview.error ? <ErrorNote onRetry={overview.reload}>{overview.error}</ErrorNote> : null}

      <StatusStrip overview={o} onOpen={setTab} onCommunity={() => router.push("/studio/clientes?filter=chat")} />

      {shown.length > 1 ? (
      <nav
        className="sticky top-2 z-20 grid shrink-0 gap-1 rounded-2xl border border-slate-200 bg-white/90 p-1 shadow-sm backdrop-blur"
        style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}
      >
        {shown.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            aria-current={tab === key ? "page" : undefined}
            className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-center text-[11px] font-bold leading-tight transition sm:flex-row sm:gap-1.5 sm:px-3 sm:text-sm ${
              tab === key ? "bg-slate-900 text-white shadow-sm" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </nav>
      ) : null}

      {tab === "lives" ? <LivesTab onChanged={overview.reload} /> : null}
      {tab === "lore" ? <LoreTab onChanged={overview.reload} /> : null}
      {tab === "muse" ? o ? <MuseTab overview={o} onChanged={overview.reload} /> : null : null}
      {tab === "preview" ? <PreviewTab /> : null}
    </div>
  );
}

/** Cuatro tarjetas: live, Muse, memoria y comunidad. */
function StatusStrip({
  overview: o,
  onOpen,
  onCommunity,
}: {
  overview: Overview | null;
  onOpen: (tab: Tab) => void;
  onCommunity: () => void;
}) {
  const tile = "flex min-w-0 flex-col gap-0.5 rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-sm transition hover:border-slate-300";
  const label = "flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-400";
  if (!o) return <div className="grid h-[86px] grid-cols-2 gap-2 sm:grid-cols-4"><div className="col-span-full animate-pulse rounded-2xl bg-white/60" /></div>;

  const connected = o.config.callCount > 0;
  const hasKey = Boolean(o.config.keyHint || o.config.envKey);
  const rejected = Boolean(
    o.config.lastRejectAt && (!o.config.lastCallAt || Date.parse(o.config.lastRejectAt) > Date.parse(o.config.lastCallAt))
  );

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <button type="button" onClick={() => onOpen("lives")} className={tile}>
        <span className={label}>
          <Radio className="h-3.5 w-3.5" /> Live
        </span>
        {o.live?.online ? (
          <>
            <span className="flex items-center gap-1.5 text-base font-black text-rose-600">
              <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" /> En vivo
            </span>
            <span className="truncate text-xs text-slate-500">
              desde {formatTime(o.live.startedAt)}
              {o.live.viewerCount != null ? ` · ${o.live.viewerCount} viendo` : ""}
            </span>
          </>
        ) : (
          <>
            <span className="text-base font-black text-slate-900">Apagado</span>
            <span className="truncate text-xs text-slate-500">{o.live ? `último: ${formatDay(o.live.lastSeenAt)}` : "sin lives"}</span>
          </>
        )}
      </button>

      <button type="button" onClick={() => onOpen("muse")} className={tile}>
        <span className={label}>
          <Bot className="h-3.5 w-3.5" /> Muse
        </span>
        <span
          className={`text-base font-black ${rejected ? "text-rose-600" : connected ? "text-emerald-600" : hasKey ? "text-amber-600" : "text-slate-900"}`}
        >
          {rejected ? "Llave rechazada" : connected ? "Conectado" : hasKey ? "Falta conectar" : "Sin conectar"}
        </span>
        <span className="truncate text-xs text-slate-500">
          {rejected
            ? `intento ${ago(o.config.lastRejectAt)} · ver por qué`
            : connected
              ? `usado ${ago(o.config.lastCallAt)}`
              : hasKey
                ? "agrega el conector en Muse"
                : "crea la llave"}
        </span>
      </button>

      <button type="button" onClick={() => onOpen("lives")} className={tile}>
        <span className={label}>
          <Brain className="h-3.5 w-3.5" /> Memoria
        </span>
        <span className="text-base font-black text-slate-900">{o.stats.digests} lives</span>
        <span className="truncate text-xs text-slate-500">
          {o.memoryUpdatedAt ? `al día ${ago(o.memoryUpdatedAt)}` : "sin procesar"}
          {o.stats.pendingProfiles ? ` · ${o.stats.pendingProfiles} por leer` : ""}
        </span>
      </button>

      <button type="button" onClick={onCommunity} className={tile} title="Cada persona está en Clientes">
        <span className={label}>
          <Users className="h-3.5 w-3.5" /> Comunidad
        </span>
        <span className="text-base font-black text-slate-900">{number(o.stats.viewers)} personas</span>
        <span className="truncate text-xs text-slate-500">
          {o.stats.profiled} perfiles · {o.stats.lore} de lore
          {o.stats.optOut ? ` · ${o.stats.optOut} !olvidame` : ""}
        </span>
      </button>
    </div>
  );
}
