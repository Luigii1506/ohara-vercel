"use client";

import {
  ExternalLink,
  Hash,
  Gamepad2,
  Megaphone,
  Layers,
  ListOrdered,
  MonitorPlay,
  Package,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  Swords,
  Tag,
  Vote,
  X,
  MessagesSquare,
  Users,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { StudioButton, StudioIconButton, StudioSegmented } from "@/components/studio/ui";
import type { LiveOverlayCard } from "@/lib/live-overlay/types";
import { OVERLAY_PRICE_LABEL, type OverlayPriceSource } from "@/lib/live-overlay/price";
import type { Act, QueueInfo } from "@/components/live-stream/OrdersPanel";
import type { Poll } from "@/components/live-stream/PollsPanel";

/**
 * Controlador único de TODO lo que afecta el OBS en /studio/en-vivo:
 *   - Carta en pantalla + qué precio sale (Market / Median)
 *   - Fila de compras (Oculta / Mini / Lista / Avatares + lado + Tablero completo)
 *   - Contadores (ON / OFF)
 *   - Encuesta activa (ON / OFF + Arriba / Abajo)
 *   - Juegos (Duelo 1vs1, Break de colores y Adivina la palabra ON / OFF)
 *
 * Un solo lugar, un solo patrón de controles para saber en 1 segundo qué está en OBS.
 */

const QUEUE_VIEWS = [
  { value: "off", label: "Oculta" },
  { value: "mini", label: "Mini" },
  { value: "list", label: "Lista" },
  { value: "avatars", label: "Avatares" },
  { value: "carousel", label: "Carrusel" },
] as const;

function SwitchRow({
  icon: Icon,
  label,
  sub,
  checked,
  disabled,
  onToggle,
}: {
  icon: typeof Hash;
  label: string;
  sub?: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <Icon className="h-3.5 w-3.5 shrink-0 text-st-subtle" />
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-xs font-medium text-st-ink">{label}</span>
          {sub ? <span className="truncate text-[11px] text-st-subtle">{sub}</span> : null}
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={onToggle}
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-45 ${
          checked ? "bg-st-ok-strong" : "bg-st-border"
        }`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-st-surface shadow-sm transition-all ${
            checked ? "left-[18px]" : "left-0.5"
          }`}
        />
      </button>
    </div>
  );
}

export default function ObsLayersPopover({
  liveCard,
  onClearCard,
  priceSource,
  onPriceSource,
  countersEnabled,
  countersCount,
  onToggleCounters,
  duelActive,
  onToggleDuel,
  colorBreakActive,
  onToggleColorBreak,
  wordGameActive = false,
  onToggleWordGame,
  chatOnScreen = false,
  onToggleChat,
  chests,
  onToggleChests,
  gameNotice = false,
  onToggleGameNotice,
  gameRoom = false,
  onToggleGameRoom,
  queue,
  streamAct,
  streamBusy,
  focusPoll,
  overlayUrl,
  actionLoading,
}: {
  liveCard: LiveOverlayCard | null;
  onClearCard: () => void;
  priceSource: OverlayPriceSource;
  onPriceSource: (source: OverlayPriceSource) => void;
  countersEnabled: boolean;
  countersCount: number;
  onToggleCounters: () => void;
  duelActive: boolean;
  onToggleDuel: () => void;
  colorBreakActive: boolean;
  onToggleColorBreak: () => void;
  wordGameActive?: boolean;
  onToggleWordGame?: () => void;
  /** Chat de Palmstreet + TikTok en pantalla (Efectos → Chat en pantalla). */
  chatOnScreen?: boolean;
  onToggleChat?: () => void;
  /** Juegos de Ohara chan: salen solas al jugar, y de quién es la que se ve ahora. */
  chests?: { follow: boolean; on: boolean };
  onToggleChests?: () => void;
  /** El aviso «¡Les toca!» / la invitación a jugar. */
  gameNotice?: boolean;
  onToggleGameNotice?: () => void;
  /** La sala de los juegos (quién está y quién falta), puesta en el stream. */
  gameRoom?: boolean;
  onToggleGameRoom?: () => void;
  queue: QueueInfo | null;
  streamAct?: Act;
  streamBusy?: string | null;
  focusPoll?: Poll | null;
  overlayUrl?: string | null;
  actionLoading: string | null;
}) {
  const queueView = queue?.view ?? "off";
  const boardOn = Boolean(queue?.boardUntil && Date.parse(queue.boardUntil) > Date.now());
  const pollOnScreen = Boolean(focusPoll?.showOnOverlay);

  const activeCount =
    (liveCard ? 1 : 0) +
    (queueView !== "off" || boardOn ? 1 : 0) +
    (countersEnabled && countersCount > 0 ? 1 : 0) +
    (pollOnScreen ? 1 : 0) +
    (duelActive ? 1 : 0) +
    (colorBreakActive ? 1 : 0) +
    (wordGameActive ? 1 : 0) +
    (chatOnScreen ? 1 : 0) +
    (chests?.on ? 1 : 0) +
    (gameNotice ? 1 : 0) +
    (gameRoom ? 1 : 0);

  const position =
    queueView === "mini"
      ? (queue?.strip ?? "top") === "top"
        ? { icon: PanelTop, label: "Arriba", other: "bottom" }
        : { icon: PanelBottom, label: "Abajo", other: "top" }
      : (queue?.side ?? "right") === "right"
        ? { icon: PanelRight, label: "Derecha", other: "left" }
        : { icon: PanelLeft, label: "Izquierda", other: "right" };

  const queueBusy = Boolean(streamBusy?.startsWith("queue"));

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
            activeCount > 0
              ? "border-st-ok-line bg-st-ok-soft/70 text-st-ok-ink hover:bg-st-ok-soft"
              : "border-st-border bg-st-surface text-st-text hover:bg-st-hover"
          }`}
          title="Ver y controlar todo lo que aparece en OBS"
        >
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
              activeCount > 0 ? "bg-st-ok-dot" : "bg-st-faint/50"
            }`}
          />
          <MonitorPlay className="h-3.5 w-3.5 shrink-0" />
          <span>En OBS</span>
          {activeCount > 0 ? (
            <span className="rounded bg-st-surface/80 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-st-ok-ink">
              {activeCount}
            </span>
          ) : null}
        </button>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-[340px] rounded-xl border-st-border p-0 shadow-lg">
        <div className="flex items-center justify-between border-b border-st-border-soft px-3.5 py-2.5">
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-st-ink">Capas en OBS</span>
            <span className="text-[11px] text-st-subtle">Todo lo que ven tus viewers en pantalla</span>
          </div>
          {overlayUrl ? (
            <a
              href={overlayUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-7 items-center gap-1 rounded-md border border-st-border bg-st-surface px-2 text-[11px] font-medium text-st-text hover:bg-st-hover"
            >
              Ver <ExternalLink className="h-3 w-3" />
            </a>
          ) : null}
        </div>

        <div className="divide-y divide-st-border-soft px-3.5 py-1">
          {/* 1. Carta en pantalla */}
          <div className="flex items-center justify-between gap-2 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <Layers className="h-3.5 w-3.5 shrink-0 text-st-subtle" />
              <div className="flex min-w-0 flex-col">
                <span className="text-xs font-medium text-st-ink">Carta en pantalla</span>
                <span className="truncate text-[11px] text-st-subtle">
                  {liveCard ? `${liveCard.code} · ${liveCard.name}` : "Ninguna"}
                </span>
              </div>
            </div>
            {liveCard ? (
              <StudioButton variant="danger-ghost" size="xs" onClick={onClearCard}>
                <X className="h-3 w-3" /> Quitar
              </StudioButton>
            ) : null}
          </div>

          {/* Qué precio sale con la carta (Live Desk, escáner y ¡HIT!) */}
          <div className="flex items-center justify-between gap-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <Tag className="h-3.5 w-3.5 shrink-0 text-st-subtle" />
              <div className="flex min-w-0 flex-col">
                <span className="text-xs font-medium text-st-ink">Precio de la carta</span>
                <span className="truncate text-[11px] text-st-subtle">
                  {priceSource === "market" ? "Market Price de TCGplayer" : "Listed Median de TCGplayer"}
                </span>
              </div>
            </div>
            <StudioSegmented
              size="xs"
              value={priceSource}
              onChange={(v) => onPriceSource(v as OverlayPriceSource)}
              options={(["market", "median"] as const).map((value) => ({ value, label: OVERLAY_PRICE_LABEL[value] }))}
            />
          </div>

          {/* 2. Fila de compras en OBS */}
          {queue && streamAct ? (
            <div className="flex flex-col gap-2 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-medium text-st-ink">
                  <Package className="h-3.5 w-3.5 text-st-subtle" />
                  Fila de compras
                </span>
                <div className="flex items-center gap-1">
                  {/* El carrusel siempre va hasta arriba: no tiene lado. */}
                  {queueView !== "off" && queueView !== "carousel" ? (
                    <StudioIconButton
                      label={`Posición: ${position.label}. Cambiar lado`}
                      title={`${position.label} · cambiar lado`}
                      variant="secondary"
                      size="icon-sm"
                      className="h-7 w-7"
                      disabled={queueBusy}
                      onClick={() =>
                        streamAct({ action: "queue_position", position: position.other }, `queue-pos-${position.other}`)
                      }
                    >
                      <position.icon className="h-3.5 w-3.5" />
                    </StudioIconButton>
                  ) : null}
                  <StudioButton
                    variant={boardOn ? "gold" : "secondary"}
                    size="xs"
                    disabled={queueBusy || (queue.total === 0 && !boardOn)}
                    onClick={() => streamAct({ action: "queue_board", show: !boardOn }, "queue-board")}
                    title="Mostrar toda la fila en pantalla"
                  >
                    <ListOrdered className="h-3 w-3" /> Toda
                  </StudioButton>
                </div>
              </div>
              <StudioSegmented
                fullWidth
                size="xs"
                value={queueView}
                onChange={(v) => streamAct({ action: "queue_view", view: v }, `queue-view-${v}`)}
                options={QUEUE_VIEWS.map((opt) => ({
                  ...opt,
                  disabled: queueBusy || queue.view === null,
                }))}
              />
            </div>
          ) : null}

          {/* 3. Contadores */}
          <SwitchRow
            icon={Hash}
            label="Contadores"
            sub={countersCount > 0 ? `${countersCount} configurados` : "Sin contadores creados"}
            checked={countersEnabled}
            disabled={actionLoading === "counters-enabled"}
            onToggle={onToggleCounters}
          />

          {/* Chat de las dos plataformas */}
          {onToggleChat ? (
            <SwitchRow
              icon={MessagesSquare}
              label="Chat en pantalla"
              sub={chatOnScreen ? "Palmstreet + TikTok en OBS" : "Oculto · ajustes en Efectos"}
              checked={chatOnScreen}
              disabled={actionLoading === "chat-visible"}
              onToggle={onToggleChat}
            />
          ) : null}

          {/* 4. Encuesta (si hay alguna activa o en pantalla) */}
          {focusPoll && streamAct ? (
            <div className="flex flex-col gap-2 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <Vote className="h-3.5 w-3.5 shrink-0 text-st-subtle" />
                  <div className="flex min-w-0 flex-col">
                    <span className="text-xs font-medium text-st-ink">Encuesta</span>
                    <span className="truncate text-[11px] text-st-subtle">{focusPoll.question}</span>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={focusPoll.showOnOverlay}
                  disabled={streamBusy === `poll-${focusPoll.id}-overlay`}
                  onClick={() =>
                    streamAct(
                      { pollId: focusPoll.id, action: "set_poll_overlay", show: !focusPoll.showOnOverlay },
                      `poll-${focusPoll.id}-overlay`
                    )
                  }
                  className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
                    focusPoll.showOnOverlay ? "bg-st-ok-strong" : "bg-st-border"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-4 w-4 rounded-full bg-st-surface shadow-sm transition-all ${
                      focusPoll.showOnOverlay ? "left-[18px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>
              {focusPoll.showOnOverlay ? (
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-st-subtle">Posición en pantalla</span>
                  <StudioSegmented
                    size="xs"
                    value={focusPoll.overlayPosition === "bottom" ? "bottom" : "top"}
                    onChange={(pos) =>
                      streamAct(
                        { pollId: focusPoll.id, action: "set_poll_overlay", show: true, position: pos },
                        `poll-${focusPoll.id}-pos`
                      )
                    }
                    options={[
                      { value: "top", label: "Arriba" },
                      { value: "bottom", label: "Abajo" },
                    ]}
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          {/* 5. Juegos */}
          <SwitchRow
            icon={Swords}
            label="Duelo 1vs1"
            sub={duelActive ? "Mostrando duelo en OBS" : "Oculto"}
            checked={duelActive}
            disabled={actionLoading === "duel-active"}
            onToggle={onToggleDuel}
          />
          <SwitchRow
            icon={Swords}
            label="Break de colores"
            sub={colorBreakActive ? "Mostrando break en OBS" : "Oculto"}
            checked={colorBreakActive}
            disabled={actionLoading === "cb-active"}
            onToggle={onToggleColorBreak}
          />
          {onToggleWordGame ? (
            <SwitchRow
              icon={Swords}
              label="Adivina la palabra"
              sub={wordGameActive ? "Mostrando juego en OBS" : "Oculto"}
              checked={wordGameActive}
              disabled={actionLoading === "word-active"}
              onToggle={onToggleWordGame}
            />
          ) : null}
          {chests && onToggleChests ? (
            <SwitchRow
              icon={Gamepad2}
              label="Juego de Ohara chan"
              sub={chests.on ? "Se ve ahorita" : chests.follow ? "Sale solo al empezar cada mesa" : "Oculto"}
              checked={chests.follow || chests.on}
              disabled={actionLoading === "chests-auto"}
              onToggle={onToggleChests}
            />
          ) : null}
          {onToggleGameNotice ? (
            <SwitchRow
              icon={Megaphone}
              label="Cómo entrar a jugar"
              sub={gameNotice ? "Se ve «oharatcg.com/jugar»" : "Oculto"}
              checked={gameNotice}
              disabled={actionLoading === "game-notice"}
              onToggle={onToggleGameNotice}
            />
          ) : null}
          {onToggleGameRoom ? (
            <SwitchRow
              icon={Users}
              label="Sala de juegos"
              sub={gameRoom ? "Se ve quién está y quién falta" : "Oculta"}
              checked={gameRoom}
              disabled={actionLoading === "game-room"}
              onToggle={onToggleGameRoom}
            />
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
