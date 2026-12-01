"use client";

import { useState, type ReactNode } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Minus,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  LIVE_OVERLAY_COUNTER_ICON_MAX,
  LIVE_OVERLAY_COUNTER_LABEL_MAX,
  LIVE_OVERLAY_MAX_COUNTERS,
  counterDisplayName,
  type LiveOverlayCounter,
} from "@/lib/live-overlay/types";

/**
 * CRUD de contadores del overlay (Live Desk): crear, renombrar, cambiar ícono,
 * mostrar/ocultar en el stream, reordenar, borrar y sumar/restar.
 * - variant "desktop": rejilla de tarjetas grandes.
 * - variant "mobile": lista compacta para gestionar desde el teléfono.
 */

export type CounterActionResult = { ok: boolean; error?: string };

type Props = {
  counters: LiveOverlayCounter[];
  runAction: (
    payload: Record<string, unknown>,
    loadingKey: string
  ) => Promise<CounterActionResult>;
  actionLoading: string | null;
  variant: "desktop" | "mobile";
};

const QUICK_ICONS = ["🔥", "💎", "⭐", "🃏", "📦", "🎁", "🏆", "❤️", "😱", "💩"];

export default function LiveCountersManager({
  counters,
  runAction,
  actionLoading,
  variant,
}: Props) {
  const [error, setError] = useState<string | null>(null);
  const isDesktop = variant === "desktop";
  const atMax = counters.length >= LIVE_OVERLAY_MAX_COUNTERS;

  const act = async (payload: Record<string, unknown>, key: string) => {
    setError(null);
    const result = await runAction(payload, key);
    if (!result.ok) setError(result.error ?? "No se pudo guardar el cambio");
    return result.ok;
  };

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= counters.length) return;
    const ids = counters.map((c) => c.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    act({ action: "reorder_counters", counterIds: ids }, "counters-reorder");
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          {counters.length}/{LIVE_OVERLAY_MAX_COUNTERS} contadores
        </p>
        {counters.length > 0 ? (
          <button
            type="button"
            onClick={() => act({ action: "reset_counters" }, "reset-all")}
            className="text-xs font-semibold text-slate-500 hover:underline"
          >
            Poner todos en 0
          </button>
        ) : null}
      </div>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <div
        className={
          isDesktop
            ? "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
            : "flex flex-col gap-3"
        }
      >
        {counters.map((counter, index) => (
          <CounterCard
            key={counter.id}
            counter={counter}
            isFirst={index === 0}
            isLast={index === counters.length - 1}
            isDesktop={isDesktop}
            actionLoading={actionLoading}
            act={act}
            onMove={(direction) => move(index, direction)}
          />
        ))}

        <NewCounterForm disabled={atMax} isDesktop={isDesktop} act={act} />
      </div>
    </div>
  );
}

type CardProps = {
  counter: LiveOverlayCounter;
  isFirst: boolean;
  isLast: boolean;
  isDesktop: boolean;
  actionLoading: string | null;
  act: (payload: Record<string, unknown>, key: string) => Promise<boolean>;
  onMove: (direction: -1 | 1) => void;
};

function CounterCard({
  counter,
  isFirst,
  isLast,
  isDesktop,
  actionLoading,
  act,
  onMove,
}: CardProps) {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [label, setLabel] = useState(counter.label);
  const [icon, setIcon] = useState(counter.icon);
  const saving = actionLoading === `edit-${counter.id}`;

  const startEdit = () => {
    setLabel(counter.label);
    setIcon(counter.icon);
    setEditing(true);
  };

  const save = async () => {
    const ok = await act(
      { action: "update_counter", counterId: counter.id, label, icon },
      `edit-${counter.id}`
    );
    if (ok) setEditing(false);
  };

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-3xl border bg-white shadow-sm ${
        counter.visible ? "border-slate-200" : "border-dashed border-slate-300"
      }`}
    >
      {/* Barra de herramientas */}
      <div className="flex items-center gap-1 border-b border-slate-100 px-2 py-1.5">
        <IconButton
          label={isDesktop ? "Mover a la izquierda" : "Subir"}
          disabled={isFirst}
          onClick={() => onMove(-1)}
        >
          <ChevronUp className={`h-4 w-4 ${isDesktop ? "-rotate-90" : ""}`} />
        </IconButton>
        <IconButton
          label={isDesktop ? "Mover a la derecha" : "Bajar"}
          disabled={isLast}
          onClick={() => onMove(1)}
        >
          <ChevronDown className={`h-4 w-4 ${isDesktop ? "-rotate-90" : ""}`} />
        </IconButton>
        <div className="flex-1" />
        <IconButton
          label={counter.visible ? "Ocultar del stream" : "Mostrar en el stream"}
          onClick={() =>
            act(
              { action: "update_counter", counterId: counter.id, visible: !counter.visible },
              `visible-${counter.id}`
            )
          }
        >
          {counter.visible ? (
            <Eye className="h-4 w-4" />
          ) : (
            <EyeOff className="h-4 w-4 text-amber-600" />
          )}
        </IconButton>
        <IconButton label="Editar" onClick={startEdit}>
          <Pencil className="h-4 w-4" />
        </IconButton>
        {confirmDelete ? (
          <>
            <button
              type="button"
              onClick={() =>
                act({ action: "delete_counter", counterId: counter.id }, `delete-${counter.id}`)
              }
              className="h-8 rounded-lg bg-red-600 px-2.5 text-xs font-bold text-white hover:bg-red-700"
            >
              Borrar
            </button>
            <IconButton label="Cancelar" onClick={() => setConfirmDelete(false)}>
              <X className="h-4 w-4" />
            </IconButton>
          </>
        ) : (
          <IconButton label="Borrar contador" onClick={() => setConfirmDelete(true)}>
            <Trash2 className="h-4 w-4 text-red-500" />
          </IconButton>
        )}
      </div>

      {editing ? (
        <form
          className="flex flex-col gap-3 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <CounterFields icon={icon} label={label} onIcon={setIcon} onLabel={setLabel} />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={(!label.trim() && !icon.trim()) || saving}
              className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 text-sm font-bold text-white disabled:opacity-40"
            >
              <Check className="h-4 w-4" /> Guardar
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-600"
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <>
          <div
            className={`flex flex-col items-center justify-center px-3 ${
              isDesktop ? "py-6" : "py-3"
            }`}
          >
            <span className="max-w-full truncate text-xl font-black uppercase tracking-wide text-slate-400">
              {counterDisplayName(counter)}
            </span>
            <span
              className={`font-black leading-none tabular-nums text-slate-900 ${
                isDesktop ? "text-7xl" : "text-5xl"
              }`}
            >
              {counter.value}
            </span>
            {!counter.visible ? (
              <span className="mt-2 text-[11px] font-semibold text-amber-600">
                Oculto en el stream
              </span>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-px bg-slate-200">
            <button
              type="button"
              aria-label={`Restar ${counterDisplayName(counter)}`}
              disabled={counter.value <= 0}
              onClick={() =>
                act(
                  { action: "decrement_counter", counterId: counter.id, amount: 1 },
                  `minus-${counter.id}`
                )
              }
              className="flex h-14 items-center justify-center bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-25"
            >
              <Minus className="h-7 w-7" strokeWidth={2.5} />
            </button>
            <button
              type="button"
              aria-label={`Sumar ${counterDisplayName(counter)}`}
              onClick={() =>
                act(
                  { action: "increment_counter", counterId: counter.id, amount: 1 },
                  `plus-${counter.id}`
                )
              }
              className="flex h-14 items-center justify-center bg-amber-400 text-slate-900 hover:bg-amber-300"
            >
              <Plus className="h-8 w-8" strokeWidth={2.5} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function NewCounterForm({
  disabled,
  isDesktop,
  act,
}: {
  disabled: boolean;
  isDesktop: boolean;
  act: (payload: Record<string, unknown>, key: string) => Promise<boolean>;
}) {
  const [label, setLabel] = useState("");
  const [icon, setIcon] = useState("");
  const canSubmit = !disabled && (label.trim() || icon.trim());

  const submit = async () => {
    if (!canSubmit) return;
    const ok = await act({ action: "create_counter", label, icon }, "counter-create");
    if (ok) {
      setLabel("");
      setIcon("");
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className={`flex flex-col gap-3 rounded-3xl border-2 border-dashed border-slate-300 bg-slate-50/60 p-4 ${
        isDesktop ? "min-h-[220px] justify-center" : ""
      }`}
    >
      <p className="text-sm font-bold text-slate-700">Nuevo contador</p>
      {disabled ? (
        <p className="text-xs text-slate-500">
          Llegaste al máximo de {LIVE_OVERLAY_MAX_COUNTERS}. Borra uno para agregar otro.
        </p>
      ) : (
        <>
          <CounterFields icon={icon} label={label} onIcon={setIcon} onLabel={setLabel} />
          <button
            type="submit"
            disabled={!canSubmit}
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-amber-400 text-sm font-bold text-slate-900 hover:bg-amber-300 disabled:opacity-40"
          >
            <Plus className="h-4 w-4" /> Agregar
          </button>
        </>
      )}
    </form>
  );
}

function CounterFields({
  icon,
  label,
  onIcon,
  onLabel,
}: {
  icon: string;
  label: string;
  onIcon: (value: string) => void;
  onLabel: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <input
          value={icon}
          onChange={(e) => onIcon(e.target.value)}
          maxLength={LIVE_OVERLAY_COUNTER_ICON_MAX}
          placeholder="🙂"
          aria-label="Ícono (emoji)"
          className="h-10 w-16 rounded-xl border border-slate-200 bg-white text-center text-xl outline-none placeholder:opacity-30 placeholder:grayscale focus:border-slate-400"
        />
        <input
          value={label}
          onChange={(e) => onLabel(e.target.value)}
          maxLength={LIVE_OVERLAY_COUNTER_LABEL_MAX}
          placeholder="Nombre (ej. Packs, AA, SR)"
          aria-label="Nombre del contador"
          className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-400"
        />
      </div>
      <div className="flex flex-wrap gap-1">
        {QUICK_ICONS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onIcon(icon === emoji ? "" : emoji)}
            aria-label={`Usar ${emoji}`}
            className={`grid h-8 w-8 place-items-center rounded-lg text-lg transition ${
              icon === emoji ? "bg-slate-900/10 ring-2 ring-slate-900/30" : "hover:bg-slate-200/70"
            }`}
          >
            {emoji}
          </button>
        ))}
      </div>
      <p className="text-[11px] text-slate-400">Pon un nombre, un ícono o los dos.</p>
    </div>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-25"
    >
      {children}
    </button>
  );
}
