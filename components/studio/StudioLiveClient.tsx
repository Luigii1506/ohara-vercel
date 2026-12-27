"use client";

import { useState } from "react";
import { Gamepad2, Layers, Package, PanelRightOpen } from "lucide-react";
import { SalaPanel, SalaStrip } from "@/components/juegos/studio/SalaPanel";
import { useSalaBoard } from "@/components/juegos/studio/useSalaBoard";
import LiveDeskClient from "@/components/live-overlay/LiveDeskClient";
import SandboxPanel from "@/components/live-overlay/SandboxPanel";
import { LiveQueueRail, useStreamData } from "@/components/live-stream/LiveStreamClient";
import PollsPanel from "@/components/live-stream/PollsPanel";
import { STUDIO_FOCUS, StudioButton } from "@/components/studio/ui";
import { cn } from "@/lib/utils";

/**
 * Ohara Studio → En vivo: sala de control del stream.
 *  - Izquierda / centro (Mesa de control): todo lo que controla qué ven en
 *    pantalla — Cartas, Encuestas, Contadores, Juegos (Duelo, Break, Torneo,
 *    Batalla) y Escenas/SFX.
 *  - Derecha (colapsable), dos botones: Despacho (la fila de compras: quién
 *    sigue por abrir) y Sala (los juegos: la mesa de ahorita, las que siguen y
 *    su fila). Lo urgente de una sale en una franja de la otra.
 *  - Celular / tablet (< xl): Despacho · Sala · En pantalla.
 */

type Rail = "queue" | "games";

export default function StudioLiveClient({
  overlayToken,
  tokenEnvKey,
  sandbox,
}: {
  overlayToken: string | null;
  tokenEnvKey: string;
  sandbox: boolean;
}) {
  const [rail, setRail] = useState<Rail>("queue");
  /** Solo en celular: la mesa de control en lugar de la columna. */
  const [stage, setStage] = useState(false);
  const [queueOpen, setQueueOpen] = useState(true);
  const stream = useStreamData();
  const sala = useSalaBoard();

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
    <p className="py-16 text-center text-sm text-st-subtle">Cargando encuestas…</p>
  );

  const focusPoll =
    stream.activePoll ??
    stream.data?.polls.find(
      (p) => p.status === "CLOSED" && p.showOnOverlay && (!p.overlayUntil || Date.parse(p.overlayUntil) > Date.now())
    ) ??
    null;

  const next = stream.data?.orders.find((order) => order.queuePosition === 1) ?? null;
  const inside = sala.board?.line.filter((turn) => turn.here === "here").length ?? 0;
  const railTabs: { key: Rail; label: string; icon: typeof Package; count?: number | null; alert?: boolean }[] = [
    { key: "queue", label: "Despacho", icon: Package, count: stream.counts.active || null },
    { key: "games", label: "Sala", icon: Gamepad2, count: inside || null, alert: Boolean(sala.board?.playing.length) },
  ];

  return (
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden bg-st-hover xl:flex-row">
      {/* Celular y tablet: una vista a la vez */}
      <nav className="shrink-0 border-b border-st-border bg-st-surface px-3 py-1.5 xl:hidden" aria-label="Qué ver">
        <Tabs
          value={stage ? "stage" : rail}
          onChange={(next) => {
            setStage(next === "stage");
            if (next !== "stage") setRail(next);
          }}
          options={[...railTabs, { key: "stage", label: "En pantalla", icon: Layers }]}
        />
      </nav>

      {/* Mesa de control: Cartas · Encuestas · Contadores · Juegos · Efectos */}
      <div className={`${stage ? "flex" : "hidden"} min-h-0 min-w-0 flex-1 xl:flex`}>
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
                title="Mostrar Despacho y Sala"
                className="ml-1"
              >
                <PanelRightOpen className="h-3.5 w-3.5" />
                Despacho
                {stream.counts.active > 0 ? (
                  <span className="rounded bg-st-muted px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-st-text">
                    {stream.counts.active}
                  </span>
                ) : null}
              </StudioButton>
            ) : null
          }
        />
      </div>

      {/* Columna derecha: Despacho y Sala. La fila queda montada: imprime sola las etiquetas aunque se vea la sala. */}
      <aside
        className={cn(
          stage ? "hidden" : "flex",
          "min-h-0 w-full min-w-0 flex-1 flex-col bg-st-hover xl:w-[390px] xl:flex-none xl:border-l xl:border-st-border 2xl:w-[420px]",
          queueOpen ? "xl:flex" : "xl:hidden"
        )}
      >
        <div className="hidden shrink-0 border-b border-st-border bg-st-surface px-3 py-1.5 xl:block">
          <Tabs value={rail} onChange={setRail} options={railTabs} />
        </div>
        <div className={cn("min-h-0 flex-1 flex-col", rail === "queue" ? "flex" : "hidden")}>
          <SalaStrip sala={sala} onOpen={() => setRail("games")} />
          <LiveQueueRail
            stream={stream}
            onCollapse={() => setQueueOpen(false)}
            ordersExtra={sandbox ? <SandboxPanel overlayToken={overlayToken} onChanged={() => {}} /> : null}
          />
        </div>
        {rail === "games" ? (
          <div className="flex min-h-0 flex-1 flex-col">
            {next ? (
              <div className="flex shrink-0 items-center gap-2 border-b border-st-border bg-st-surface px-3 py-2">
                <button type="button" onClick={() => setRail("queue")} className={cn("flex min-w-0 flex-1 flex-col text-left", STUDIO_FOCUS)}>
                  <span className="truncate text-[13px] font-semibold text-st-ink">Sigue por abrir: @{next.username.replace(/^@+/, "")}</span>
                  <span className="truncate text-xs text-st-subtle">{next.productName}</span>
                </button>
                <StudioButton
                  size="sm"
                  disabled={stream.busy === "queue-dispatch"}
                  onClick={() => void stream.act({ action: "queue_dispatch", orderId: next.id, opened: next.openedCount }, "queue-dispatch")}
                >
                  Despachar
                </StudioButton>
              </div>
            ) : null}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 pb-6">
              <SalaPanel sala={sala} />
            </div>
          </div>
        ) : null}
      </aside>
    </div>
  );
}

function Tabs<T extends string>({ value, options, onChange }: { value: T; options: { key: T; label: string; icon: typeof Package; count?: number | null; alert?: boolean }[]; onChange: (next: T) => void }) {
  return (
    <div className="grid gap-0.5 rounded-lg border border-st-border/70 bg-st-muted p-0.5" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map(({ key, label, icon: Icon, count, alert }) => (
        <button
          key={key}
          type="button"
          onClick={() => onChange(key)}
          aria-pressed={value === key}
          className={cn(
            "flex h-9 items-center justify-center gap-1.5 rounded-md text-[13px] font-medium transition-colors",
            STUDIO_FOCUS,
            value === key ? "bg-st-surface font-semibold text-st-ink shadow-st-xs" : "text-st-subtle hover:text-st-ink"
          )}
        >
          <Icon className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{label}</span>
          {count ? <span className="rounded bg-st-muted px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-st-subtle">{count}</span> : null}
          {alert ? <i className="h-2 w-2 shrink-0 rounded-full bg-st-gold" /> : null}
        </button>
      ))}
    </div>
  );
}
