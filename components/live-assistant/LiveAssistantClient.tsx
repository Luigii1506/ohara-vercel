"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, BookOpen, Bot, Brain, Eye, RefreshCw, Tv, Users } from "lucide-react";
import { StudioIconButton, StudioPage, StudioTabs } from "@/components/studio/ui";
import LivesTab from "./LivesTab";
import LoreTab from "./LoreTab";
import MuseTab from "./MuseTab";
import PreviewTab from "./PreviewTab";
import { ago, ErrorNote, formatDay, formatTime, number, useApi, type Overview } from "./shared";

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
  { key: "preview", label: "Probar", icon: Eye },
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
  status = true,
}: {
  tabs?: Tab[];
  /** Tarjetas de estado (live, Muse, memoria, comunidad): en Muse sí, en Historial no. */
  status?: boolean;
} = {}) {
  const router = useRouter();
  // En el orden que pide la página (la primera es la que abre).
  const shown = tabs.map((key) => TABS.find((t) => t.key === key)).filter((t): t is (typeof TABS)[number] => Boolean(t));
  const isTab = useCallback((value: string | null): value is Tab => shown.some((t) => t.key === value), [shown]);
  const [tab, setTabState] = useState<Tab>(shown[0]?.key ?? "lives");
  // Solo pedimos overview cuando se muestran las tarjetas de estado o la pestaña Muse (en /studio/historial no se usa).
  const overview = useApi<Overview>(status || tabs.includes("muse") ? "view=overview" : null);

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
    <StudioPage size="default">
      {/* Sin título: la barra de Ohara Studio ya lo dice. */}
      {status ? (
        <>
          {overview.error ? <ErrorNote onRetry={overview.reload}>{overview.error}</ErrorNote> : null}
          <div className="flex items-start gap-2.5">
            <div className="min-w-0 flex-1">
              <StatusStrip overview={o} onOpen={setTab} onCommunity={() => router.push("/studio/clientes?filter=chat")} />
            </div>
            <StudioIconButton variant="secondary" aria-label="Actualizar" title="Actualizar" onClick={overview.reload} disabled={overview.loading}>
              <RefreshCw className={`h-4 w-4 ${overview.loading ? "animate-spin" : ""}`} />
            </StudioIconButton>
          </div>
        </>
      ) : null}

      {shown.length > 1 ? (
        <StudioTabs
          value={tab}
          onChange={setTab}
          items={shown.map(({ key, label, icon }) => ({ key, label, icon }))}
        />
      ) : null}

      {tab === "lives" ? <LivesTab onChanged={overview.reload} /> : null}
      {tab === "lore" ? <LoreTab onChanged={overview.reload} /> : null}
      {tab === "muse" ? o ? <MuseTab overview={o} onChanged={overview.reload} /> : null : null}
      {tab === "preview" ? <PreviewTab /> : null}
    </StudioPage>
  );
}

/** Tres tarjetas propias de Muse: conexión, memoria y comunidad (el estado Live ya está en el header de Studio). */
function StatusStrip({
  overview: o,
  onOpen,
  onCommunity,
}: {
  overview: Overview | null;
  onOpen: (tab: Tab) => void;
  onCommunity: () => void;
}) {
  const tile = "flex min-w-0 flex-col gap-0.5 rounded-xl border border-st-border bg-st-surface px-3.5 py-3 text-left transition-colors hover:border-st-subtle/40";
  const label = "flex items-center justify-between gap-1.5 text-[11px] font-medium text-st-subtle";
  if (!o) {
    return (
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[78px] animate-pulse rounded-xl border border-st-border bg-st-surface" />
        ))}
      </div>
    );
  }

  const connected = o.config.callCount > 0;
  const hasKey = Boolean(o.config.keyHint || o.config.envKey);
  const rejected = Boolean(
    o.config.lastRejectAt && (!o.config.lastCallAt || Date.parse(o.config.lastRejectAt) > Date.parse(o.config.lastCallAt))
  );

  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
      <button type="button" onClick={() => onOpen("muse")} className={tile}>
        <span className={label}>
          <span className="flex items-center gap-1.5">
            <Bot className="h-3.5 w-3.5" /> Muse
          </span>
        </span>
        <span
          className={`text-base font-semibold ${rejected ? "text-st-live-ink" : connected ? "text-st-ok-ink" : hasKey ? "text-st-warn-ink" : "text-st-ink"}`}
        >
          {rejected ? "Llave rechazada" : connected ? "Conectado" : hasKey ? "Falta conectar" : "Sin conectar"}
        </span>
        <span className="truncate text-xs text-st-subtle">
          {rejected
            ? `intento ${ago(o.config.lastRejectAt)} · ver por qué`
            : connected
              ? `usado ${ago(o.config.lastCallAt)} · ${number(o.config.callCount)} llamadas`
              : hasKey
                ? "agrega el conector en Muse"
                : "crea la llave"}
        </span>
      </button>

      <button type="button" onClick={() => onOpen("lives")} className={tile} title="Ir a Historial de lives">
        <span className={label}>
          <span className="flex items-center gap-1.5">
            <Brain className="h-3.5 w-3.5" /> Memoria
          </span>
          <ArrowUpRight className="h-3.5 w-3.5 text-st-subtle" />
        </span>
        <span className="text-base font-semibold tabular-nums text-st-ink">{o.stats.digests} lives</span>
        <span className="truncate text-xs text-st-subtle">
          {o.memoryUpdatedAt ? `al día ${ago(o.memoryUpdatedAt)}` : "sin procesar"}
          {o.stats.pendingProfiles ? ` · ${o.stats.pendingProfiles} por leer` : ""}
        </span>
      </button>

      <button type="button" onClick={onCommunity} className={tile} title="Ver comunidad en Clientes">
        <span className={label}>
          <span className="flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5" /> Comunidad
          </span>
          <ArrowUpRight className="h-3.5 w-3.5 text-st-subtle" />
        </span>
        <span className="text-base font-semibold tabular-nums text-st-ink">{number(o.stats.viewers)} personas</span>
        <span className="truncate text-xs text-st-subtle">
          {o.stats.profiled} perfiles · {o.stats.lore} de lore
          {o.stats.optOut ? ` · ${o.stats.optOut} !olvidame` : ""}
        </span>
      </button>
    </div>
  );
}
