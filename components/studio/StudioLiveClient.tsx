"use client";

import { useState } from "react";
import { Layers, Package, PanelRightOpen } from "lucide-react";
import LiveDeskClient from "@/components/live-overlay/LiveDeskClient";
import SandboxPanel from "@/components/live-overlay/SandboxPanel";
import { LiveQueueRail, useStreamData } from "@/components/live-stream/LiveStreamClient";
import PollsPanel from "@/components/live-stream/PollsPanel";
import { StudioButton } from "@/components/studio/ui";
import { cn } from "@/lib/utils";

/**
 * Ohara Studio → En vivo: sala de control del stream.
 *  - Izquierda / centro (Mesa de control): todo lo que controla qué ven en
 *    pantalla — Cartas, Encuestas, Contadores, Juegos (Duelo, Break, Torneo,
 *    Batalla) y Escenas/SFX.
 *  - Derecha (Fila de compras, colapsable): quién sigue por abrir + Despachar.
 *    El chat no roba espacio fijo; se abre en vista rápida desde el ícono de
 *    mensaje si alguna vez necesitas buscar algo.
 *  - Celular / tablet (< xl): selector simple de 2 vistas (Fila · En pantalla).
 */

type MobileView = "queue" | "stage";

export default function StudioLiveClient({
  overlayToken,
  tokenEnvKey,
  sandbox,
}: {
  overlayToken: string | null;
  tokenEnvKey: string;
  sandbox: boolean;
}) {
  const [mobileView, setMobileView] = useState<MobileView>("queue");
  const [queueOpen, setQueueOpen] = useState(true);
  const stream = useStreamData();

  const pollsPanel = stream.data ? (
    <PollsPanel
      polls={stream.data.polls}
      templates={stream.data.templates ?? []}
      durations={stream.data.pollDurations ?? [30, 60, 120, 300]}
      act={stream.act}
      busy={stream.busy}
      liveId={stream.data.liveId}
    />
  ) : (
    <p className="py-16 text-center text-sm text-zinc-400">Cargando encuestas…</p>
  );

  const focusPoll =
    stream.activePoll ??
    stream.data?.polls.find(
      (p) => p.status === "CLOSED" && p.showOnOverlay && (!p.overlayUntil || Date.parse(p.overlayUntil) > Date.now())
    ) ??
    null;

  return (
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden bg-zinc-50 xl:flex-row">
      {/* Selector simple (celular y tablet): Fila vs En pantalla */}
      <nav
        className="shrink-0 border-b border-zinc-200 bg-white px-3 py-1.5 xl:hidden"
        aria-label="Qué ver"
      >
        <div className="grid grid-cols-2 gap-0.5 rounded-lg border border-zinc-200/70 bg-zinc-100 p-0.5">
          {(
            [
              { key: "queue", label: "Fila de compras", icon: Package, count: stream.counts.active || null },
              { key: "stage", label: "En pantalla", icon: Layers, count: null },
            ] as const
          ).map(({ key, label, icon: Icon, count }) => (
            <button
              key={key}
              type="button"
              onClick={() => setMobileView(key)}
              aria-pressed={mobileView === key}
              className={cn(
                "flex h-8 items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors",
                mobileView === key
                  ? "bg-white font-semibold text-zinc-950 shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                  : "text-zinc-500 hover:text-zinc-900"
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{label}</span>
              {count ? (
                <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-600">
                  {count}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      </nav>

      {/* Mesa de control: Cartas · Encuestas · Contadores · Juegos · Efectos */}
      <div className={`${mobileView === "stage" ? "flex" : "hidden"} min-h-0 min-w-0 flex-1 xl:flex`}>
        <LiveDeskClient
          overlayToken={overlayToken}
          tokenEnvKey={tokenEnvKey}
          sandbox={sandbox}
          embedded
          pollsPanel={pollsPanel}
          activePollVotes={stream.activePoll ? stream.activePoll.totalVotes : null}
          streamQueue={stream.data?.queue ?? null}
          streamAct={stream.act}
          streamBusy={stream.busy}
          focusPoll={focusPoll}
          headerExtra={
            !queueOpen ? (
              <StudioButton
                variant="secondary"
                size="sm"
                onClick={() => setQueueOpen(true)}
                title="Mostrar fila de compras"
                className="ml-1"
              >
                <PanelRightOpen className="h-3.5 w-3.5" />
                Fila
                {stream.counts.active > 0 ? (
                  <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-700">
                    {stream.counts.active}
                  </span>
                ) : null}
              </StudioButton>
            ) : null
          }
        />
      </div>

      {/* Riel derecho: Fila de compras (100% enfocada, colapsable en desktop) */}
      <aside
        className={cn(
          mobileView === "queue" ? "flex" : "hidden",
          "min-h-0 w-full min-w-0 flex-1 flex-col bg-zinc-50 xl:w-[390px] xl:flex-none xl:border-l xl:border-zinc-200 2xl:w-[420px]",
          queueOpen ? "xl:flex" : "xl:hidden"
        )}
      >
        <LiveQueueRail
          stream={stream}
          onCollapse={() => setQueueOpen(false)}
          ordersExtra={sandbox ? <SandboxPanel overlayToken={overlayToken} onChanged={() => {}} /> : null}
        />
      </aside>
    </div>
  );
}
