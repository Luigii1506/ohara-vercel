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

/**
 * Break de colores en el Live Desk (pestaña Contadores).
 *   · Interruptor "En el stream": con el juego prendido el overlay solo muestra el juego.
 *   · Un lugar por color: se llena solo con la orden "Break <color>" de
 *     Palmstreet; aquí también se pone o libera a mano.
 *   · +1 al color de la primera carta del sobre (o con el Logitech).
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
        ? `Jugando · ${status.opened}/${cb.boxSize}`
        : `Vendiendo · ${status.claimed}/6 colores`;

  return (
    <section className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
      {/* Encabezado */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto flex flex-col">
          <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[conic-gradient(#FF3B3B,#FFD60A,#22C55E,#2F7BFF,#7C4DFF,#2A2A2E,#FF3B3B)] text-sm">
              🎨
            </span>
            Break de colores
          </h2>
          <span className="text-xs font-semibold text-slate-500">{phaseLabel}</span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={cb.active}
          disabled={actionLoading === "cb-active"}
          onClick={() => act({ action: "color_break_active", active: !cb.active }, "cb-active")}
          className={`flex items-center gap-3 rounded-2xl border px-3 py-2 text-left transition disabled:opacity-60 ${
            cb.active ? "border-violet-300 bg-violet-50" : "border-slate-200 bg-slate-50"
          }`}
        >
          <span className="flex flex-col">
            <span className="text-sm font-bold text-slate-900">{cb.active ? "En el stream" : "Oculto"}</span>
            <span className="text-[11px] text-slate-500">
              {cb.active ? "El overlay solo muestra el juego" : "Préndelo para mostrar el juego"}
            </span>
          </span>
          <span
            aria-hidden
            className={`relative h-7 w-12 shrink-0 rounded-full transition ${cb.active ? "bg-violet-500" : "bg-slate-300"}`}
          >
            <span
              className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${
                cb.active ? "left-[22px]" : "left-0.5"
              }`}
            />
          </span>
        </button>
      </div>

      {/* Caja: un cuadrito por sobre, pintado del color que se lo llevó */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
          <span>Sobres de la caja</span>
          <span className="tabular-nums">
            {status.opened}/{cb.boxSize}
          </span>
        </div>
        <div className="grid grid-cols-12 gap-1">
          {Array.from({ length: cb.boxSize }, (_, i) => {
            const pack = cb.packs[i];
            return (
              <span
                key={i}
                title={pack ? `Sobre ${i + 1}: ${COLOR_BREAK_META[pack.color].label}` : `Sobre ${i + 1}`}
                className={`h-4 rounded ${pack ? "" : "border border-dashed border-slate-300 bg-slate-50"}`}
                style={pack ? { background: COLOR_BREAK_META[pack.color].hex } : undefined}
              />
            );
          })}
        </div>
      </div>

      {/* Lugares */}
      <div className={`grid gap-3 ${variant === "desktop" ? "grid-cols-2 lg:grid-cols-3" : "grid-cols-2"}`}>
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

      {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600">{error}</p> : null}

      {/* Acciones generales */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!last || actionLoading === "cb-undo"}
          onClick={() => act({ action: "color_break_undo" }, "cb-undo")}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {actionLoading === "cb-undo" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Undo2 className="h-4 w-4" />}
          Deshacer último
          {last ? (
            <span className="h-3 w-3 rounded-full ring-1 ring-black/10" style={{ background: COLOR_BREAK_META[last.color].hex }} />
          ) : null}
        </button>
        <div className="ml-auto">
          {confirmReset ? (
            <span className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-600">¿Borrar lugares y sobres?</span>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="h-10 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-600"
              >
                No
              </button>
              <button
                type="button"
                disabled={actionLoading === "cb-reset"}
                onClick={async () => {
                  if (await act({ action: "color_break_reset" }, "cb-reset")) setConfirmReset(false);
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-red-600 px-3 text-sm font-bold text-white disabled:opacity-60"
              >
                {actionLoading === "cb-reset" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Sí, nuevo break
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" /> Nuevo break
            </button>
          )}
        </div>
      </div>
      <p className="text-[11px] leading-relaxed text-slate-500">
        Los lugares se llenan solos con las órdenes de Palmstreet llamadas{" "}
        {COLOR_BREAK_COLORS.map((c, i) => (
          <span key={c}>
            {i ? ", " : ""}
            <b>Break {COLOR_BREAK_META[c].label}</b>
          </span>
        ))}{" "}
        (la primera de cada color). Esas órdenes no entran a la fila de sobres. En el Logitech: página{" "}
        <b>Ohara · Break</b>.
      </p>
    </section>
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
      className={`relative flex flex-col overflow-hidden rounded-2xl border-2 bg-white transition ${
        seat.username ? "" : "border-dashed"
      }`}
      style={{ borderColor: seat.username ? meta.hex : "#CBD5E1" }}
    >
      {/* Banda de color */}
      <div
        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-black uppercase tracking-wide"
        style={{
          background: seat.username ? `linear-gradient(135deg, ${meta.hex}, ${meta.deep})` : "#F1F5F9",
          color: seat.username ? meta.text : "#64748B",
        }}
      >
        {seat.username ? null : <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: meta.hex }} />}
        {meta.label}
        <span className="ml-auto flex items-center gap-1">
          {leader ? <Crown className="h-4 w-4 fill-current" /> : null}
          {fire ? (
            <span className="flex items-center gap-0.5 rounded-full bg-black/25 px-1.5 py-0.5 text-[10px]">
              <Flame className="h-3 w-3 fill-current" /> x{streak}
            </span>
          ) : warm ? (
            <span className="flex items-center gap-0.5 rounded-full bg-black/20 px-1.5 py-0.5 text-[10px]">
              <Sparkles className="h-3 w-3" /> calor
            </span>
          ) : null}
        </span>
      </div>

      <div className={`flex flex-1 flex-col gap-2 ${compact ? "p-2" : "p-3"}`}>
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
            <input
              autoFocus
              value={name}
              maxLength={60}
              onChange={(event) => setName(event.target.value)}
              placeholder="Usuario de Palmstreet"
              className="h-9 w-full rounded-lg border border-slate-300 px-2 text-sm"
            />
            <div className="flex gap-1.5">
              <button
                type="submit"
                disabled={!name.trim()}
                className="h-8 flex-1 rounded-lg bg-slate-900 text-xs font-bold text-white disabled:opacity-50"
              >
                Poner
              </button>
              {seat.username ? (
                <button
                  type="button"
                  onClick={async () => {
                    if (await act({ action: "color_break_seat", color: seat.color, username: null }, `cb-seat-${seat.color}`)) onEdit(false);
                  }}
                  className="flex h-8 items-center gap-1 rounded-lg border border-red-200 px-2 text-xs font-bold text-red-600"
                  title="Liberar el lugar"
                >
                  <UserX className="h-3.5 w-3.5" /> Liberar
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => onEdit(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500"
                aria-label="Cancelar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </form>
        ) : (
          <div className="flex min-w-0 items-center gap-2">
            {seat.username ? (
              seat.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={seat.avatarUrl} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover ring-2" style={{ ["--tw-ring-color" as string]: meta.hex }} />
              ) : (
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-black"
                  style={{ background: meta.hex, color: meta.text }}
                >
                  {seat.username.slice(0, 1).toUpperCase()}
                </span>
              )
            ) : null}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className={`truncate text-sm font-bold ${seat.username ? "text-slate-900" : "text-slate-400"}`}>
                {seat.username ? `@${seat.username}` : "Disponible"}
              </span>
              {!seat.username ? (
                <span className="truncate text-[11px] text-slate-400">Esperando “Break {meta.label}”</span>
              ) : null}
            </span>
            <button
              type="button"
              onClick={() => {
                setName(seat.username ?? "");
                onEdit(true);
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label={`Editar lugar ${meta.label}`}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Contador */}
        <div className={`flex items-center ${compact ? "gap-1" : "gap-2"}`}>
          <button
            type="button"
            disabled={seat.count === 0 || loading === `cb-sub-${seat.color}`}
            onClick={() => act({ action: "color_break_unpack", color: seat.color }, `cb-sub-${seat.color}`)}
            className={`flex h-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 ${compact ? "w-9" : "w-11"}`}
            aria-label={`Quitar un sobre a ${meta.label}`}
          >
            <Minus className="h-5 w-5" />
          </button>
          <span className={`min-w-0 flex-1 text-center font-black leading-none tabular-nums text-slate-900 ${compact ? "text-3xl" : "text-4xl"}`}>
            {seat.count}
          </span>
          <button
            type="button"
            disabled={finished || loading === addKey}
            onClick={() => act({ action: "color_break_pack", color: seat.color }, addKey)}
            className={`flex h-12 shrink-0 items-center justify-center gap-0.5 rounded-xl font-black shadow-sm transition active:scale-95 disabled:opacity-50 ${compact ? "w-12 text-base" : "w-16 text-lg"}`}
            style={{ background: meta.hex, color: meta.text }}
            aria-label={`Sumar un sobre a ${meta.label}`}
          >
            {loading === addKey ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className={compact ? "h-4 w-4" : "h-5 w-5"} />}1
          </button>
        </div>
      </div>
    </div>
  );
}
