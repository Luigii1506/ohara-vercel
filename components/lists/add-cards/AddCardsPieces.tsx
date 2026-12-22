"use client";

import React from "react";
import { ChevronUp, Eye, Loader2, Minus, PackagePlus, Plus, RotateCcw, X } from "lucide-react";
import LazyImage from "@/components/LazyImage";
import { cn } from "@/lib/utils";
import { Button, EmptyState, Eyebrow, Sheet } from "@/components/oh";
import { useI18n } from "@/components/i18n/I18nProvider";
import { tx as txLang, type Lang } from "@/lib/i18n/lang";

/**
 * Piezas de «Agregar cartas a la carpeta» (Noir & Oro, F3/F6). Solo forma: los datos y las acciones los manda
 * `app/lists/[id]/add-cards/page.tsx`.
 *   · PickTile: mosaico del catálogo (misma forma en celular y escritorio, como CardTile/ProxyTile).
 *   · PendingRow: una fila de lo que está por agregarse (carta o sleeve).
 *   · PendingPanel: panel fijo a la derecha (escritorio), como «Elegidas» de /proxies.
 *   · PendingBar + PendingSheet: barra abajo «N por agregar · Agregar» y la hoja con la lista (celular).
 */

export const pendingLabel = (count: number, lang: Lang = "es") =>
  txLang(lang, `${count} por agregar`, `${count} to add`);

/* ─────────────── Mosaico del catálogo ─────────────── */

export const PickTile = React.memo(function PickTile({
  src,
  name,
  code,
  price,
  tag,
  detail,
  quantity = 0,
  highlighted,
  disabled,
  index = 0,
  priority,
  title,
  onAdd,
  onDecrement,
  onPreview,
  draggable,
  onDragStart,
}: {
  src?: string | null;
  name: string;
  code?: string | null;
  /** Precio ya formateado (null = sin precio, «—»). undefined = no se enseña la línea de precio. */
  price?: string | null;
  tag?: string | null;
  /** Línea extra en texto normal (sets…). */
  detail?: React.ReactNode;
  /** No se puede sumar (p. ej. sleeve sin casilla elegida). */
  disabled?: boolean;
  /** Copias por agregar (0 = sin elegir). */
  quantity?: number;
  /** Elegida por otro motivo (modo mover / asignar). */
  highlighted?: boolean;
  index?: number;
  priority?: boolean;
  title?: string;
  onAdd: () => void;
  onDecrement?: () => void;
  onPreview?: () => void;
  draggable?: boolean;
  onDragStart?: (event: React.DragEvent<HTMLDivElement>) => void;
}) {
  const { tx } = useI18n();
  const selected = quantity > 0 || Boolean(highlighted);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-disabled={disabled || undefined}
      aria-label={`${name}${code ? ` · ${code}` : ""}${quantity > 0 ? tx(` · ${quantity} por agregar`, ` · ${quantity} to add`) : ""}`}
      title={title}
      onClick={onAdd}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onAdd();
        }
      }}
      draggable={draggable}
      onDragStart={onDragStart}
      className={cn(
        "group relative flex min-w-0 select-none flex-col gap-1.5 outline-none",
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
        index < 24 && "oh-rise",
      )}
      style={index < 24 ? ({ "--i": index % 12 } as React.CSSProperties) : undefined}
    >
      <div className="oh-press oh-lift relative rounded-[10px]">
        <div
          className={cn(
            "oh-sheen relative overflow-hidden rounded-[10px] bg-oh-muted transition-shadow duration-300 ease-oh group-focus-visible:ring-2 group-focus-visible:ring-oh-gold",
            selected ? "shadow-[0_0_0_3px_rgb(var(--oh-gold-ink))]" : "shadow-oh-xs ring-1 ring-oh-border/70",
          )}
        >
          <LazyImage
            src={src ?? undefined}
            fallbackSrc="/assets/images/backcard.webp"
            alt={name}
            priority={priority}
            size="small"
            className="w-full"
          />
          {tag && quantity === 0 ? (
            <span className="pointer-events-none absolute right-1.5 top-1.5 rounded-oh-badge bg-oh-gold px-2 py-0.5 text-[10.5px] font-bold leading-4 text-oh-on-gold shadow-oh-xs">
              {tag}
            </span>
          ) : null}
          {quantity > 0 && onDecrement ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onDecrement();
              }}
              aria-label={
                quantity <= 1
                  ? tx(`Quitar ${name}`, `Remove ${name}`)
                  : tx(`Una copia menos de ${name}`, `One less copy of ${name}`)
              }
              className="absolute bottom-0 left-0 z-10 flex h-12 w-12 items-end justify-start p-1.5 outline-none animate-in fade-in duration-200 motion-reduce:animate-none"
            >
              <span className="oh-press flex h-9 w-9 items-center justify-center rounded-full border border-oh-border bg-oh-raised text-oh-ink shadow-oh-card hover:border-oh-ink/30">
                <Minus className="h-4 w-4" aria-hidden />
              </span>
            </button>
          ) : quantity === 0 && !highlighted && !disabled ? (
            <span
              aria-hidden
              className="pointer-events-none absolute bottom-1.5 right-1.5 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-oh-raised/95 text-oh-ink shadow-oh-card transition-transform duration-200 ease-oh group-hover:scale-110"
            >
              <Plus className="h-4 w-4" />
            </span>
          ) : null}
        </div>
      </div>

      {onPreview ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onPreview();
          }}
          aria-label={tx(`Ver ${name} en grande`, `View ${name} larger`)}
          title={tx("Ver carta en grande", "View card larger")}
          className="absolute left-0 top-0 z-10 flex h-11 w-11 items-start justify-start p-1.5 outline-none"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-oh-ink/70 text-oh-bg backdrop-blur-sm transition-colors hover:bg-oh-ink/90">
            <Eye className="h-3.5 w-3.5" aria-hidden />
          </span>
        </button>
      ) : null}

      {quantity > 0 ? (
        <span
          key={quantity}
          className="pointer-events-none absolute -right-1.5 -top-1.5 z-10 flex h-6 min-w-[2rem] items-center justify-center rounded-full bg-oh-primary px-2 font-oh-mono text-xs font-semibold tabular-nums text-oh-on-primary shadow-oh-card animate-in fade-in zoom-in-50 duration-200 motion-reduce:animate-none"
        >
          ×{quantity}
        </span>
      ) : null}

      <div className="flex min-w-0 flex-col gap-0.5 px-0.5">
        <span className="truncate text-[13px] font-semibold leading-tight text-oh-ink">{name}</span>
        <span className="flex min-w-0 flex-col font-oh-mono tabular-nums lg:flex-row lg:items-baseline lg:justify-between lg:gap-1.5">
          {price !== undefined ? (
            <span className={cn("text-[13px] font-semibold leading-tight", price ? "text-oh-gold-ink" : "text-oh-faint")}>
              {price ?? "—"}
            </span>
          ) : null}
          {code ? <span className="truncate text-[11.5px] leading-tight text-oh-subtle">{code}</span> : null}
        </span>
        {detail ? <span className="line-clamp-2 text-[11.5px] leading-tight text-oh-subtle">{detail}</span> : null}
      </div>
    </div>
  );
});

/** Cuadrícula del catálogo: 3 columnas en celular; en escritorio, las que quepan. */
export const PICK_GRID =
  "grid grid-cols-3 gap-x-2.5 gap-y-4 md:grid-cols-[repeat(auto-fill,minmax(132px,1fr))] md:gap-x-4 md:gap-y-5";

/* ─────────────── Lo que está por agregarse ─────────────── */

export function PendingRow({
  src,
  name,
  detail,
  quantity,
  index = 0,
  onDecrement,
  onIncrement,
  onRemove,
}: {
  src?: string | null;
  name: string;
  /** Código de la carta o «Sleeve». */
  detail?: string | null;
  quantity: number;
  index?: number;
  onDecrement: () => void;
  onIncrement: () => void;
  onRemove: () => void;
}) {
  const { tx } = useI18n();
  const step =
    "oh-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-oh-ink outline-none hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-gold md:h-9 md:w-9";
  return (
    <li
      className="oh-rise flex items-center gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-2 pr-1"
      style={{ "--i": index } as React.CSSProperties}
    >
      <div className="w-11 shrink-0 overflow-hidden rounded-[8px] bg-oh-muted ring-1 ring-oh-border/70">
        <LazyImage
          src={src ?? undefined}
          fallbackSrc="/assets/images/backcard.webp"
          alt={name}
          className="w-full"
          size="small"
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-semibold text-oh-ink">{name}</span>
        {detail ? <span className="truncate font-oh-mono text-xs tabular-nums text-oh-subtle">{detail}</span> : null}
      </div>
      <div className="flex shrink-0 items-center rounded-full border border-oh-border bg-oh-bg">
        <button type="button" onClick={onDecrement} aria-label={tx(`Una menos de ${name}`, `One less ${name}`)} className={step}>
          <Minus className="h-4 w-4" aria-hidden />
        </button>
        <span className="min-w-[1.5rem] text-center font-oh-mono text-sm font-semibold tabular-nums text-oh-ink">
          {quantity}
        </span>
        <button type="button" onClick={onIncrement} aria-label={tx(`Una más de ${name}`, `One more ${name}`)} className={step}>
          <Plus className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={tx(`Quitar ${name}`, `Remove ${name}`)}
        className="oh-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-oh-subtle outline-none hover:bg-oh-live-soft hover:text-oh-live focus-visible:ring-2 focus-visible:ring-oh-gold md:h-9 md:w-9"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </li>
  );
}

function PendingEmpty({ className }: { className?: string }) {
  const { tx } = useI18n();
  return (
    <EmptyState
      icon={<PackagePlus className="h-6 w-6" aria-hidden />}
      title={tx("Nada por agregar", "Nothing to add")}
      description={tx("Las cartas o los sleeves que elijas aparecerán aquí.", "The cards or sleeves you pick will show up here.")}
      className={className}
    />
  );
}

/** Botón principal «Agregar N cartas…» (mismo texto y acción en la barra, la hoja y el panel). */
export function ConfirmAddButton({
  label,
  busy,
  disabled,
  onConfirm,
  size = "lg",
  className,
}: {
  label: string;
  busy: boolean;
  disabled?: boolean;
  onConfirm: () => void;
  size?: "md" | "lg";
  className?: string;
}) {
  return (
    <Button size={size} block onClick={onConfirm} disabled={disabled} className={className}>
      {busy ? <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden /> : <Plus className="h-[18px] w-[18px]" aria-hidden />}
      <span className="truncate">{label}</span>
    </Button>
  );
}

/** Escritorio: panel fijo a la derecha del catálogo. */
export function PendingPanel({
  count,
  rows,
  onClear,
  confirm,
  className,
}: {
  count: number;
  rows: React.ReactNode;
  onClear: () => void;
  /** Botón principal (solo si hay algo). */
  confirm?: React.ReactNode;
  className?: string;
}) {
  const { tx } = useI18n();
  const empty = count === 0;
  return (
    <aside
      aria-label={tx("Por agregar a la carpeta", "To add to the folder")}
      className={cn("min-h-0 w-64 shrink-0 flex-col border-l border-oh-border bg-oh-surface lg:w-72 xl:w-80", className)}
    >
      <div className="flex shrink-0 items-end justify-between gap-3 border-b border-oh-border px-5 pb-4 pt-5">
        <div className="flex min-w-0 flex-col gap-1">
          <Eyebrow>{tx("Tu carpeta", "Your folder")}</Eyebrow>
          <span className="font-oh-display text-[26px] leading-none text-oh-ink">{tx("Por agregar", "To add")}</span>
        </div>
        <span className="pb-0.5 font-oh-mono text-sm tabular-nums text-oh-subtle">{count}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {empty ? <PendingEmpty className="py-12" /> : <ul className="flex flex-col gap-2">{rows}</ul>}
      </div>
      {!empty ? (
        <div className="flex shrink-0 flex-col gap-2 border-t border-oh-border px-5 pb-5 pt-4">
          {confirm}
          <Button variant="ghost" size="sm" onClick={onClear} className="self-center text-oh-subtle">
            <RotateCcw className="h-4 w-4" aria-hidden />
            {tx("Vaciar", "Clear")}
          </Button>
        </div>
      ) : null}
    </aside>
  );
}

/** Celular: barra abajo (en el flujo, no flotando). Resumen = abre la hoja; botón = agregar. */
export function PendingBar({
  count,
  busy,
  disabled,
  onOpen,
  onConfirm,
  className,
}: {
  count: number;
  busy: boolean;
  disabled?: boolean;
  onOpen: () => void;
  onConfirm: () => void;
  className?: string;
}) {
  const { tx, lang } = useI18n();
  return (
    <div className={cn("oh-safe-b shrink-0 border-t border-oh-border bg-oh-bg/95 px-3 pt-2.5 backdrop-blur-xl", className)}>
      <div className="oh-rise mb-2.5 flex items-center gap-2 rounded-oh-card bg-oh-primary p-2 text-oh-on-primary shadow-oh-pop">
        <button
          type="button"
          onClick={onOpen}
          aria-label={tx(`Ver las ${pendingLabel(count)}`, `View the ${pendingLabel(count, lang)}`)}
          className="oh-press flex min-h-[48px] min-w-0 flex-1 items-center gap-2 rounded-xl px-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-oh-gold"
        >
          <span
            key={count}
            className="truncate font-oh-mono text-[15px] font-semibold tabular-nums animate-in fade-in slide-in-from-bottom-1 duration-200 motion-reduce:animate-none"
          >
            {pendingLabel(count, lang)}
          </span>
          <ChevronUp className="h-4 w-4 shrink-0 opacity-70" aria-hidden />
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={disabled}
          className="oh-press flex h-12 shrink-0 items-center gap-2 rounded-xl bg-oh-on-primary px-5 text-[15px] font-semibold text-oh-primary outline-none focus-visible:ring-2 focus-visible:ring-oh-gold disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden /> : <Plus className="h-[18px] w-[18px]" aria-hidden />}
          {tx("Agregar", "Add")}
        </button>
      </div>
    </div>
  );
}

/** Celular: hoja de pantalla completa con todo lo que está por agregarse. */
export function PendingSheet({
  open,
  onOpenChange,
  count,
  rows,
  onClear,
  confirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  count: number;
  rows: React.ReactNode;
  onClear: () => void;
  confirm?: React.ReactNode;
}) {
  const { tx, lang } = useI18n();
  const empty = count === 0;
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={tx("Por agregar", "To add")}
      description={empty ? undefined : tx(`${pendingLabel(count)} a tu carpeta`, `${pendingLabel(count, lang)} to your folder`)}
      full
      footer={empty ? undefined : confirm}
    >
      {empty ? (
        <PendingEmpty />
      ) : (
        <div className="flex flex-col gap-3">
          <ul className="flex flex-col gap-2">{rows}</ul>
          <button
            type="button"
            onClick={onClear}
            className="oh-press -ml-2 flex h-11 items-center gap-1.5 self-start rounded-oh-control px-3 text-sm font-semibold text-oh-subtle hover:bg-oh-live-soft hover:text-oh-live"
          >
            <RotateCcw className="h-4 w-4" aria-hidden />
            {tx("Vaciar", "Clear")}
          </button>
        </div>
      )}
    </Sheet>
  );
}
