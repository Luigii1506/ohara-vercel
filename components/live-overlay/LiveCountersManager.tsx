"use client";

import { useRef, useState, type ComponentType, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Minus,
  MoreHorizontal,
  Pencil,
  Plus,
  SmilePlus,
  Trash2,
  X,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { StudioBanner, StudioButton, StudioInput } from "@/components/studio/ui";
import {
  LIVE_OVERLAY_COUNTER_LABEL_MAX,
  LIVE_OVERLAY_MAX_COUNTERS,
  counterDisplayName,
  type LiveOverlayCounter,
} from "@/lib/live-overlay/types";

/**
 * CRUD de contadores del overlay (Live Desk).
 * - El nombre es solo texto; el ícono se elige con un selector (IconPicker).
 * - El número se puede escribir directo (EditableCount): tocas, escribes, Enter.
 * - variant "desktop": rejilla de tarjetas · "mobile": lista a todo el ancho.
 */

export type CounterActionResult = { ok: boolean; error?: string };

type RunAction = (
  payload: Record<string, unknown>,
  loadingKey: string
) => Promise<CounterActionResult>;

type Props = {
  counters: LiveOverlayCounter[];
  /** Interruptor general (state.countersEnabled). */
  enabled: boolean;
  runAction: RunAction;
  actionLoading: string | null;
  variant: "desktop" | "mobile";
  /** El móvil ya pinta el interruptor arriba de "Contar / Gestionar". */
  hideMasterToggle?: boolean;
};

/**
 * Interruptor general de contadores: prende/apaga TODOS en el overlay sin
 * tocar el ojo (visibilidad) de cada uno. Ideal para despejar la pantalla.
 */
export function CountersMasterToggle({
  enabled,
  runAction,
  actionLoading,
  size = "md",
}: {
  enabled: boolean;
  runAction: RunAction;
  actionLoading: string | null;
  size?: "md" | "lg";
}) {
  const loading = actionLoading === "counters-enabled";
  const big = size === "lg";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      disabled={loading}
      onClick={() =>
        runAction({ action: "set_counters_enabled", enabled: !enabled }, "counters-enabled")
      }
      className={`flex w-full items-center gap-3 rounded-xl border text-left transition-colors disabled:opacity-60 ${
        big ? "px-4 py-3" : "px-3.5 py-2.5"
      } ${
        enabled
          ? "border-st-ok-line bg-st-ok-soft/70"
          : "border-st-border bg-st-surface hover:border-st-subtle/40"
      }`}
    >
      <span
        className={`flex shrink-0 items-center justify-center rounded-lg ${
          big ? "h-10 w-10" : "h-8 w-8"
        } ${enabled ? "bg-st-ok-strong text-st-on-strong" : "bg-st-muted text-st-subtle"}`}
      >
        {enabled ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={`font-semibold text-st-ink ${big ? "text-sm" : "text-[13px]"}`}>
          {enabled ? "Visibles en el stream" : "Ocultos en el stream"}
        </span>
        <span className="text-xs text-st-subtle">
          {enabled
            ? "Los contadores se muestran en OBS."
            : "Enciende para mostrarlos en OBS."}
        </span>
      </span>
      <span
        aria-hidden
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
          enabled ? "bg-st-ok-strong" : "bg-st-border"
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-st-surface shadow-sm transition-all ${
            enabled ? "left-[22px]" : "left-0.5"
          }`}
        />
      </span>
    </button>
  );
}

const MAX_COUNTER_VALUE = 99999;

// Sin emojis verdes: el overlay va sobre chroma verde y se los comería.
const COUNTER_ICONS = [
  "🔥", "💎", "⭐", "✨", "⚡", "👑", "🏆", "🥇", "🥈", "🥉",
  "🃏", "📦", "🎁", "🎯", "🎲", "🎉", "🚀", "💥", "💯", "❤️",
  "💔", "😱", "😭", "🤯", "🥳", "🤑", "👀", "🙏", "💪", "💩",
  "💰", "💵", "🪙", "☠️", "🏴‍☠️", "👒", "🍖", "⚓", "⚔️", "🗡️",
  "🛡️", "🗺️", "🌊", "🍓", "🍩", "🐙", "🦀", "🦈",
];

export default function LiveCountersManager({
  counters,
  enabled,
  runAction,
  actionLoading,
  variant,
  hideMasterToggle = false,
}: Props) {
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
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
      {/* Encabezado: conteo + acciones globales */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto flex items-center gap-2">
          <h2 className="text-sm font-semibold text-st-ink">Contadores</h2>
          <span className="rounded bg-st-muted px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-st-subtle">
            {counters.length}/{LIVE_OVERLAY_MAX_COUNTERS}
          </span>
          {counters.length > 0 ? (
            <span className="hidden text-xs text-st-subtle sm:inline">· Toca un número para escribirlo directo</span>
          ) : null}
        </div>
        {counters.length > 0 ? (
          <StudioButton
            variant="secondary"
            size="sm"
            onClick={() => act({ action: "reset_counters" }, "reset-all")}
          >
            Todo a 0
          </StudioButton>
        ) : null}
        <StudioButton
          variant="primary"
          size="sm"
          disabled={atMax}
          onClick={() => setCreating(true)}
          title={atMax ? `Máximo ${LIVE_OVERLAY_MAX_COUNTERS} contadores` : undefined}
        >
          <Plus className="h-3.5 w-3.5" /> Nuevo contador
        </StudioButton>
      </div>

      {!hideMasterToggle ? (
        <div className={isDesktop ? "max-w-md" : undefined}>
          <CountersMasterToggle
            enabled={enabled}
            runAction={runAction}
            actionLoading={actionLoading}
          />
        </div>
      ) : null}

      {error ? (
        <StudioBanner tone="danger" onDismiss={() => setError(null)}>
          {error}
        </StudioBanner>
      ) : null}

      {creating && !atMax ? (
        <CounterForm
          title="Nuevo contador"
          submitLabel="Agregar"
          onCancel={() => setCreating(false)}
          onSubmit={async ({ label, icon }) => {
            const ok = await act({ action: "create_counter", label, icon }, "counter-create");
            if (ok) setCreating(false);
            return ok;
          }}
        />
      ) : null}

      {counters.length === 0 && !creating ? (
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="flex min-h-[140px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-st-subtle/40 bg-st-surface text-st-subtle transition-colors hover:border-st-subtle/40 hover:bg-st-hover"
        >
          <Plus className="h-5 w-5" />
          <span className="text-sm font-medium">Crea tu primer contador</span>
        </button>
      ) : null}

      <div
        className={
          isDesktop
            ? "grid grid-cols-[repeat(auto-fill,minmax(max(min(100%,220px),22%),1fr))] gap-3"
            : "grid grid-cols-1 gap-3 min-[480px]:grid-cols-2"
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
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tarjeta de un contador
// ---------------------------------------------------------------------------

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
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const name = counterDisplayName(counter);
  const stepping =
    actionLoading === `plus-${counter.id}` || actionLoading === `minus-${counter.id}`;

  if (editing) {
    return (
      <CounterForm
        title="Editar contador"
        submitLabel="Guardar"
        initialLabel={counter.label}
        initialIcon={counter.icon}
        onCancel={() => setEditing(false)}
        onSubmit={async ({ label, icon }) => {
          const ok = await act(
            { action: "update_counter", counterId: counter.id, label, icon },
            `edit-${counter.id}`
          );
          if (ok) setEditing(false);
          return ok;
        }}
      />
    );
  }

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-xl border shadow-st-xs transition-colors ${
        counter.visible
          ? "border-st-border bg-st-surface"
          : "border-dashed border-st-subtle/40 bg-st-hover/70"
      }`}
    >
      {/* Encabezado: ícono + nombre + visibilidad + menú */}
      <div className="flex items-center gap-2 px-3 pt-3">
        {counter.icon ? (
          <span className="text-xl leading-none">{counter.icon}</span>
        ) : null}
        <span className="min-w-0 flex-1 truncate text-xs font-semibold uppercase tracking-wide text-st-text">
          {counter.label}
        </span>
        <SmallButton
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
            <EyeOff className="h-4 w-4 text-st-warn-ink" />
          )}
        </SmallButton>
        <Popover
          open={menuOpen}
          onOpenChange={(open) => {
            setMenuOpen(open);
            if (!open) setConfirmDelete(false);
          }}
        >
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Más opciones"
              className="grid h-9 w-9 place-items-center rounded-lg text-st-subtle hover:bg-st-muted hover:text-st-text data-[state=open]:bg-st-muted"
            >
              <MoreHorizontal className="h-5 w-5" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-56 rounded-xl p-1.5">
            <MenuItem
              icon={Pencil}
              label="Editar nombre / ícono"
              onSelect={() => {
                setMenuOpen(false);
                setEditing(true);
              }}
            />
            <MenuItem
              icon={ArrowLeft}
              label={isDesktop ? "Mover a la izquierda" : "Mover antes"}
              disabled={isFirst}
              onSelect={() => {
                setMenuOpen(false);
                onMove(-1);
              }}
            />
            <MenuItem
              icon={ArrowRight}
              label={isDesktop ? "Mover a la derecha" : "Mover después"}
              disabled={isLast}
              onSelect={() => {
                setMenuOpen(false);
                onMove(1);
              }}
            />
            <div className="my-1 h-px bg-st-muted" />
            {confirmDelete ? (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  act({ action: "delete_counter", counterId: counter.id }, `delete-${counter.id}`);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg bg-st-live-strong px-3 py-2.5 text-left text-sm font-bold text-st-on-strong hover:bg-st-live-strong"
              >
                <Trash2 className="h-4 w-4" /> Sí, borrar
              </button>
            ) : (
              <MenuItem
                icon={Trash2}
                label="Borrar contador"
                destructive
                onSelect={() => setConfirmDelete(true)}
              />
            )}
          </PopoverContent>
        </Popover>
      </div>

      {/* Número (toca para escribirlo) */}
      <div
        className={`flex flex-1 flex-col items-center justify-center px-3 ${
          isDesktop ? "py-5" : "py-3"
        }`}
      >
        <EditableCount
          value={counter.value}
          ariaLabel={`Valor de ${name}`}
          onCommit={(value) =>
            act({ action: "set_counter", counterId: counter.id, value }, `set-${counter.id}`)
          }
          className={`font-black leading-none tabular-nums text-st-ink ${
            isDesktop ? "text-7xl" : "text-6xl"
          }`}
        />
        {!counter.visible ? (
          <span className="mt-2 rounded-full bg-st-warn-soft px-2 py-0.5 text-[11px] font-semibold text-st-warn-ink">
            Oculto en el stream
          </span>
        ) : null}
      </div>

      {/* − / + */}
      <div className="grid grid-cols-2 gap-px border-t border-st-border bg-st-border">
        <button
          type="button"
          aria-label={`Restar ${name}`}
          disabled={counter.value <= 0 || stepping}
          onClick={() =>
            act({ action: "decrement_counter", counterId: counter.id, amount: 1 }, `minus-${counter.id}`)
          }
          className="flex h-12 items-center justify-center bg-st-surface text-st-subtle transition-colors hover:bg-st-hover hover:text-st-ink active:scale-95 disabled:opacity-25"
        >
          <Minus className="h-5 w-5" strokeWidth={2.25} />
        </button>
        <button
          type="button"
          aria-label={`Sumar ${name}`}
          disabled={stepping}
          onClick={() =>
            act({ action: "increment_counter", counterId: counter.id, amount: 1 }, `plus-${counter.id}`)
          }
          className="flex h-12 items-center justify-center bg-st-primary text-st-on-primary transition-colors hover:bg-st-primary-hover active:scale-95 disabled:opacity-50"
        >
          <Plus className="h-5 w-5" strokeWidth={2.25} />
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Formulario (crear / editar): ícono con selector + nombre en texto
// ---------------------------------------------------------------------------

function CounterForm({
  title,
  submitLabel,
  initialLabel = "",
  initialIcon = "",
  onCancel,
  onSubmit,
}: {
  title: string;
  submitLabel: string;
  initialLabel?: string;
  initialIcon?: string;
  onCancel: () => void;
  onSubmit: (values: { label: string; icon: string }) => Promise<boolean>;
}) {
  const [label, setLabel] = useState(initialLabel);
  const [icon, setIcon] = useState(initialIcon);
  const [saving, setSaving] = useState(false);
  const canSubmit = Boolean(label.trim() || icon) && !saving;

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!canSubmit) return;
        setSaving(true);
        await onSubmit({ label: label.trim(), icon });
        setSaving(false);
      }}
      className="flex flex-col gap-3 rounded-xl border border-st-subtle/40 bg-st-surface p-4 shadow-st-xs"
    >
      <p className="text-sm font-semibold text-st-ink">{title}</p>
      <div className="flex gap-2">
        <IconPicker value={icon} onChange={setIcon} />
        <StudioInput
          autoFocus
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          maxLength={LIVE_OVERLAY_COUNTER_LABEL_MAX}
          placeholder="Nombre (ej. Packs, AA, SR)"
          aria-label="Nombre del contador"
          className="min-w-0 flex-1"
        />
      </div>
      <p className="text-[11px] text-st-subtle">Pon un nombre, un ícono o los dos.</p>
      <div className="flex gap-2">
        <StudioButton type="submit" variant="primary" size="md" disabled={!canSubmit} className="flex-1">
          <Check className="h-4 w-4" /> {submitLabel}
        </StudioButton>
        <StudioButton variant="secondary" size="md" onClick={onCancel}>
          Cancelar
        </StudioButton>
      </div>
    </form>
  );
}

/** Botón "Ícono" que abre la galería de emojis. */
export function IconPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (icon: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={value ? `Ícono ${value}, cambiar` : "Elegir ícono"}
          className={`flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors data-[state=open]:border-st-subtle/40 ${
            value
              ? "w-12 border-st-border bg-st-hover text-lg"
              : "border-dashed border-st-subtle/40 text-st-subtle hover:bg-st-hover"
          }`}
        >
          {value ? (
            value
          ) : (
            <>
              <SmilePlus className="h-4 w-4" /> Ícono
            </>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={12} className="w-[19rem] rounded-xl border-st-border p-3">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wide text-st-subtle">
            Elige un ícono
          </p>
          {value ? (
            <button
              type="button"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              className="text-xs font-medium text-st-subtle hover:text-st-ink hover:underline"
            >
              Quitar ícono
            </button>
          ) : null}
        </div>
        <div className="grid grid-cols-8 gap-1">
          {COUNTER_ICONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-label={`Usar ${emoji}`}
              onClick={() => {
                onChange(emoji);
                setOpen(false);
              }}
              className={`grid aspect-square place-items-center rounded-lg text-xl transition-colors hover:bg-st-muted ${
                value === emoji ? "bg-st-primary/10 ring-1 ring-st-focus/40" : ""
              }`}
            >
              {emoji}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * Número editable: se ve como texto; al tocarlo se vuelve un input numérico.
 * Enter o salir del campo guarda; Esc cancela.
 */
export function EditableCount({
  value,
  onCommit,
  className = "",
  ariaLabel,
}: {
  value: number;
  onCommit: (value: number) => void;
  className?: string;
  ariaLabel: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const cancelled = useRef(false);

  const start = () => {
    cancelled.current = false;
    setDraft(String(value));
    setEditing(true);
  };

  const finish = () => {
    setEditing(false);
    if (cancelled.current) return;
    const parsed = Number(draft);
    if (draft.trim() === "" || !Number.isFinite(parsed)) return;
    const next = Math.min(MAX_COUNTER_VALUE, Math.max(0, Math.trunc(parsed)));
    if (next !== value) onCommit(next);
  };

  if (editing) {
    return (
      <input
        autoFocus
        type="number"
        inputMode="numeric"
        min={0}
        max={MAX_COUNTER_VALUE}
        value={draft}
        aria-label={ariaLabel}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={finish}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            cancelled.current = true;
            e.currentTarget.blur();
          }
        }}
        className={`${className} w-full max-w-[6ch] rounded-xl border-2 border-st-primary bg-st-surface text-center outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
      />
    );
  }

  return (
    <button
      type="button"
      onClick={start}
      aria-label={`${ariaLabel}: ${value}. Toca para escribir otro número`}
      title="Toca para escribir el número"
      className={`${className} cursor-text rounded-xl px-2 transition hover:bg-st-muted active:bg-st-border`}
    >
      {value}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Piezas pequeñas
// ---------------------------------------------------------------------------

function SmallButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid h-9 w-9 place-items-center rounded-lg text-st-subtle hover:bg-st-muted hover:text-st-text"
    >
      {children}
    </button>
  );
}

function MenuItem({
  icon: Icon,
  label,
  destructive,
  disabled,
  onSelect,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  destructive?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onSelect}
      className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition disabled:opacity-30 ${
        destructive ? "text-st-live-ink hover:bg-st-live-soft" : "text-st-text hover:bg-st-muted"
      }`}
    >
      <Icon className={`h-4 w-4 ${destructive ? "text-st-live-ink" : "text-st-subtle"}`} />
      {label}
    </button>
  );
}
