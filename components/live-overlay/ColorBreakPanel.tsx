"use client";

import { useState } from "react";
import { Crown, Flame, Loader2, Minus, Pencil, Plus, RotateCcw, Sparkles, Undo2, UserX, X } from "lucide-react";
import {
  COLOR_BREAK_COLORS,
  COLOR_BREAK_FIRE_STREAK,
  COLOR_BREAK_META,
  COLOR_BREAK_WARM_STREAK,
  colorBreakStatus,
  createEmptyColorBreak,
  type ColorBreakColor,
  type ColorBreakSeat,
  type LiveOverlayColorBreak,
} from "@/lib/live-overlay/colorBreak";
import type { CounterActionResult } from "@/components/live-overlay/LiveCountersManager";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioIconButton,
  StudioInput,
} from "@/components/studio/ui";

/**
 * Break de colores (Juegos → Break de colores):
 *   1. Los 6 lugares se llenan solos con órdenes "Break <color>" (o a mano).
 *   2. Enciende "Visible en OBS" para mostrar el tablero del juego.
 *   3. Suma +1 sobre al color que salió en cada pack de la caja.
 */

type RunAction = (payload: Record<string, unknown>, loadingKey: string) => Promise<CounterActionResult>;

export default function ColorBreakPanel({
  colorBreak,
  runAction,
  actionLoading,
  variant,
}: {
  colorBreak: LiveOverlayColorBreak | null;
  runAction: RunAction;
  actionLoading: string | null;
  variant: "desktop" | "mobile";
}) {
  const cb = colorBreak ?? createEmptyColorBreak();
  const status = colorBreakStatus(cb);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ColorBreakColor | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const last = cb.packs[cb.packs.length - 1];

  const act = async (payload: Record<string, unknown>, key: string) => {
    setError(null);
    const result = await runAction(payload, key);
    if (!result.ok) setError(result.error ?? "No se pudo guardar el cambio");
    return result.ok;
  };

  const phaseLabel =
    status.phase === "finished"
      ? "Caja terminada"
      : status.phase === "playing"
        ? `Jugando · ${status.opened}/${cb.boxSize} sobres`
        : `Vendiendo · ${status.claimed}/6 colores ocupados`;

  return (
    <StudioCard className="w-full">
      {/* Encabezado estándar de juego */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-st-border-soft px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[conic-gradient(#FF3B3B,#FFD60A,#22C55E,#2F7BFF,#7C4DFF,#2A2A2E,#FF3B3B)] text-sm">
            🎨
          </span>
          <div className="flex min-w-0 flex-col">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-st-ink">Break de colores</h2>
              <StudioBadge tone={cb.active ? "success" : "neutral"} dot>
                {cb.active ? "En pantalla" : "Oculto"}
              </StudioBadge>
            </div>
            <span className="truncate text-xs text-st-subtle">{phaseLabel}</span>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={cb.active}
          disabled={actionLoading === "cb-active"}
          onClick={() => act({ action: "color_break_active", active: !cb.active }, "cb-active")}
          className={`flex items-center gap-3 rounded-lg border px-3 py-1.5 text-left transition-colors disabled:opacity-50 ${
            cb.active ? "border-st-ok-line bg-st-ok-soft/70" : "border-st-border bg-st-hover hover:border-st-subtle/40"
          }`}
        >
          <span className="text-xs font-medium text-st-text">
            {cb.active ? "Visible en OBS" : "Mostrar en OBS"}
          </span>
          <span
            aria-hidden
            className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${cb.active ? "bg-st-ok-strong" : "bg-st-faint/50"}`}
          >
            <span
              className={`absolute top-0.5 h-4 w-4 rounded-full bg-st-surface shadow-sm transition-all ${
                cb.active ? "left-[18px]" : "left-0.5"
              }`}
            />
          </span>
        </button>
      </div>

      {/* Guía rápida paso a paso */}
      <div className="border-b border-st-border-soft bg-st-hover/80 px-4 py-2 text-xs text-st-subtle">
        <b className="font-medium text-st-text">Cómo funciona:</b> 1) Los 6 colores se asignan solos con órdenes{" "}
        {COLOR_BREAK_COLORS.map((c, i) => (
          <span key={c}>
            {i ? ", " : ""}
            <span className="font-medium text-st-text">Break {COLOR_BREAK_META[c].label}</span>
          </span>
        ))}{" "}
        (o edítalos con el lápiz) · 2) Enciende «Mostrar en OBS» · 3) Pulsa <b className="font-medium text-st-text">+1</b> en el color que salga en cada sobre.
      </div>

      {/* Cuerpo */}
      <div className="flex flex-col gap-4 p-4">
        {/* Progreso de la caja */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-st-subtle">
            <span>Progreso de la caja</span>
            <span className="tabular-nums text-st-text">
              {status.opened}/{cb.boxSize} sobres
            </span>
          </div>
          <div className="grid grid-cols-12 gap-1">
            {Array.from({ length: cb.boxSize }, (_, i) => {
              const pack = cb.packs[i];
              return (
                <span
                  key={i}
                  title={pack ? `Sobre ${i + 1}: ${COLOR_BREAK_META[pack.color].label}` : `Sobre ${i + 1}`}
                  className={`h-3.5 rounded ${pack ? "" : "border border-dashed border-st-border bg-st-hover"}`}
                  style={pack ? { background: COLOR_BREAK_META[pack.color].hex } : undefined}
                />
              );
            })}
          </div>
        </div>

        {/* Lugares */}
        <div className={`grid gap-3 ${variant === "desktop" ? "grid-cols-[repeat(auto-fill,minmax(max(200px,30%),1fr))]" : "grid-cols-2"}`}>
          {cb.seats.map((seat) => (
            <SeatCard
              key={seat.color}
              seat={seat}
              leader={status.leaders.includes(seat.color)}
              streak={!status.finished && status.streak?.color === seat.color ? status.streak.length : 0}
              finished={status.finished}
              compact={variant === "mobile"}
              editing={editing === seat.color}
              onEdit={(on) => setEditing(on ? seat.color : null)}
              loading={actionLoading}
              act={act}
            />
          ))}
        </div>

        {error ? (
          <StudioBanner tone="danger" onDismiss={() => setError(null)}>
            {error}
          </StudioBanner>
        ) : null}

        {/* Acciones generales */}
        <div className="flex flex-wrap items-center gap-2 border-t border-st-border-soft pt-3">
          <StudioButton
            variant="secondary"
            size="md"
            disabled={!last || actionLoading === "cb-undo"}
            onClick={() => act({ action: "color_break_undo" }, "cb-undo")}
          >
            {actionLoading === "cb-undo" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Undo2 className="h-3.5 w-3.5" />}
            Deshacer último
            {last ? (
              <span className="h-2.5 w-2.5 rounded-full ring-1 ring-black/10" style={{ background: COLOR_BREAK_META[last.color].hex }} />
            ) : null}
          </StudioButton>
          <div className="ml-auto">
            {confirmReset ? (
              <span className="flex items-center gap-2">
                <span className="text-xs font-medium text-st-subtle">¿Borrar lugares y sobres?</span>
                <StudioButton variant="secondary" size="sm" onClick={() => setConfirmReset(false)}>
                  No
                </StudioButton>
                <StudioButton
                  variant="danger"
                  size="sm"
                  disabled={actionLoading === "cb-reset"}
                  onClick={async () => {
                    if (await act({ action: "color_break_reset" }, "cb-reset")) setConfirmReset(false);
                  }}
                >
                  {actionLoading === "cb-reset" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  Sí, nuevo break
                </StudioButton>
              </span>
            ) : (
              <StudioButton variant="ghost" size="md" onClick={() => setConfirmReset(true)}>
                <RotateCcw className="h-3.5 w-3.5" /> Nuevo break
              </StudioButton>
            )}
          </div>
        </div>
      </div>
    </StudioCard>
  );
}

function SeatCard({
  seat,
  leader,
  streak,
  finished,
  compact,
  editing,
  onEdit,
  loading,
  act,
}: {
  seat: ColorBreakSeat;
  leader: boolean;
  streak: number;
  finished: boolean;
  compact: boolean;
  editing: boolean;
  onEdit: (on: boolean) => void;
  loading: string | null;
  act: (payload: Record<string, unknown>, key: string) => Promise<boolean>;
}) {
  const meta = COLOR_BREAK_META[seat.color];
  const [name, setName] = useState("");
  const fire = streak >= COLOR_BREAK_FIRE_STREAK;
  const warm = streak === COLOR_BREAK_WARM_STREAK;
  const addKey = `cb-add-${seat.color}`;

  return (
    <div
      className={`relative flex flex-col overflow-hidden rounded-xl border bg-st-surface transition-colors ${
        seat.username ? "border-st-border" : "border-dashed border-st-subtle/40"
      }`}
    >
      {/* Banda de color */}
      <div
        className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide"
        style={{
          background: seat.username ? meta.hex : "rgb(var(--st-muted))",
          color: seat.username ? meta.text : "rgb(var(--st-subtle))",
        }}
      >
        {seat.username ? null : <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: meta.hex }} />}
        {meta.label}
        <span className="ml-auto flex items-center gap-1">
          {leader ? <Crown className="h-3.5 w-3.5 fill-current" /> : null}
          {fire ? (
            <span className="flex items-center gap-0.5 rounded bg-black/25 px-1.5 py-0.5 text-[10px]">
              <Flame className="h-3 w-3 fill-current" /> ×{streak}
            </span>
          ) : warm ? (
            <span className="flex items-center gap-0.5 rounded bg-black/20 px-1.5 py-0.5 text-[10px]">
              <Sparkles className="h-3 w-3" /> racha
            </span>
          ) : null}
        </span>
      </div>

      <div className={`flex flex-1 flex-col gap-2.5 ${compact ? "p-2.5" : "p-3"}`}>
        {/* Dueño */}
        {editing ? (
          <form
            className="flex flex-col gap-1.5"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!name.trim()) return;
              if (await act({ action: "color_break_seat", color: seat.color, username: name.trim() }, `cb-seat-${seat.color}`)) {
                setName("");
                onEdit(false);
              }
            }}
          >
            <StudioInput
              autoFocus
              value={name}
              maxLength={60}
              onChange={(event) => setName(event.target.value)}
              placeholder="Usuario de Palmstreet"
              className="h-8 text-xs"
            />
            <div className="flex gap-1.5">
              <StudioButton type="submit" variant="primary" size="xs" disabled={!name.trim()} className="flex-1">
                Asignar
              </StudioButton>
              {seat.username ? (
                <StudioButton
                  variant="danger-ghost"
                  size="xs"
                  onClick={async () => {
                    if (await act({ action: "color_break_seat", color: seat.color, username: null }, `cb-seat-${seat.color}`)) onEdit(false);
                  }}
                  title="Liberar el lugar"
                >
                  <UserX className="h-3.5 w-3.5" />
                </StudioButton>
              ) : null}
              <StudioIconButton label="Cancelar" variant="secondary" size="icon-sm" className="h-7 w-7" onClick={() => onEdit(false)}>
                <X className="h-3.5 w-3.5" />
              </StudioIconButton>
            </div>
          </form>
        ) : (
          <div className="flex min-w-0 items-center gap-2">
            {seat.username ? (
              seat.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={seat.avatarUrl} alt="" className="h-7 w-7 shrink-0 rounded-full object-cover ring-2" style={{ ["--tw-ring-color" as string]: meta.hex }} />
              ) : (
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
                  style={{ background: meta.hex, color: meta.text }}
                >
                  {seat.username.slice(0, 1).toUpperCase()}
                </span>
              )
            ) : null}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className={`truncate text-xs font-semibold ${seat.username ? "text-st-ink" : "text-st-subtle"}`}>
                {seat.username ? `@${seat.username}` : "Disponible"}
              </span>
              {!seat.username ? (
                <span className="truncate text-[11px] text-st-subtle">“Break {meta.label}”</span>
              ) : null}
            </span>
            <StudioIconButton
              label={`Editar lugar ${meta.label}`}
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                setName(seat.username ?? "");
                onEdit(true);
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
            </StudioIconButton>
          </div>
        )}

        {/* Contador */}
        <div className="flex items-center gap-1.5">
          <StudioIconButton
            label={`Quitar un sobre a ${meta.label}`}
            variant="secondary"
            size="icon"
            disabled={seat.count === 0 || loading === `cb-sub-${seat.color}`}
            onClick={() => act({ action: "color_break_unpack", color: seat.color }, `cb-sub-${seat.color}`)}
          >
            <Minus className="h-4 w-4" />
          </StudioIconButton>
          <span className={`min-w-0 flex-1 text-center font-semibold leading-none tabular-nums text-st-ink ${compact ? "text-2xl" : "text-3xl"}`}>
            {seat.count}
          </span>
          <button
            type="button"
            disabled={finished || loading === addKey}
            onClick={() => act({ action: "color_break_pack", color: seat.color }, addKey)}
            className={`flex h-9 shrink-0 items-center justify-center gap-0.5 rounded-lg font-semibold transition active:scale-95 disabled:opacity-45 ${compact ? "w-11 text-xs" : "w-14 text-sm"}`}
            style={{ background: meta.hex, color: meta.text }}
            aria-label={`Sumar un sobre a ${meta.label}`}
          >
            {loading === addKey ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}1
          </button>
        </div>
      </div>
    </div>
  );
}
