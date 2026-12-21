"use client";

import { forwardRef } from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Piezas básicas de Noir & Oro (docs/DESIGN_NOIR_ORO.md). Misma forma en celular y escritorio: solo cambian
 * de tamaño. Lo que cambia de FORMA (modales, menús, filtros) está en overlays.tsx.
 */

/* ─────────────── Botones ─────────────── */

type ButtonVariant = "primary" | "secondary" | "ghost" | "gold" | "danger";
type ButtonSize = "sm" | "md" | "lg";

const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-oh-primary text-oh-on-primary hover:brightness-110",
  secondary: "bg-oh-surface text-oh-ink border border-oh-border hover:border-oh-ink/30",
  ghost: "text-oh-ink hover:bg-oh-muted",
  gold: "bg-oh-gold text-oh-on-gold hover:brightness-105",
  danger: "bg-oh-live-soft text-oh-live hover:brightness-95",
};
const BUTTON_SIZE: Record<ButtonSize, string> = {
  sm: "h-9 px-3.5 text-[13px] gap-1.5",
  md: "h-11 px-5 text-[15px] gap-2",
  lg: "h-[52px] px-7 text-base gap-2",
};

export type OhButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, OhButtonProps>(function Button(
  { variant = "primary", size = "md", block, className, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "oh-press inline-flex select-none items-center justify-center whitespace-nowrap rounded-full font-semibold outline-none focus-visible:ring-2 focus-visible:ring-oh-gold focus-visible:ring-offset-2 focus-visible:ring-offset-oh-bg disabled:pointer-events-none disabled:opacity-45",
        BUTTON_VARIANT[variant],
        BUTTON_SIZE[size],
        block && "w-full",
        className,
      )}
      {...props}
    />
  );
});

/** Botón solo de ícono: SIEMPRE con aria-label. 44 px por defecto (toque cómodo). */
export const IconButton = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { "aria-label": string; tone?: "surface" | "ghost" | "primary"; size?: "sm" | "md" }
>(function IconButton({ tone = "surface", size = "md", className, type = "button", ...props }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "oh-press inline-flex shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-oh-gold disabled:opacity-45",
        size === "md" ? "h-11 w-11" : "h-9 w-9",
        tone === "surface" && "border border-oh-border bg-oh-surface text-oh-ink hover:border-oh-ink/30",
        tone === "ghost" && "text-oh-subtle hover:bg-oh-muted hover:text-oh-ink",
        tone === "primary" && "bg-oh-primary text-oh-on-primary",
        className,
      )}
      {...props}
    />
  );
});

/* ─────────────── Chips y segmentos ─────────────── */

export function Chip({
  active,
  onRemove,
  className,
  children,
  onClick,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean; onRemove?: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "oh-press inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-oh-gold",
        active
          ? "border-transparent bg-oh-gold-soft text-oh-gold-ink"
          : "border-oh-border bg-oh-surface text-oh-ink hover:border-oh-ink/30",
        className,
      )}
      {...props}
      onClick={(event) => {
        if (onRemove && active) onRemove();
        else onClick?.(event);
      }}
    >
      {children}
      {active && onRemove ? <X className="h-3.5 w-3.5" aria-hidden /> : null}
    </button>
  );
}

export type SegmentOption<T extends string> = { value: T; label: React.ReactNode; count?: number | string };

/** Pestañas en píldora. `full` = ocupa todo el ancho repartido (celular). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  full,
  size = "md",
  ariaLabel,
  className,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  full?: boolean;
  size?: "sm" | "md";
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn("inline-flex gap-1 rounded-full bg-oh-muted p-1", full && "flex w-full", className)}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "oh-press inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-semibold outline-none focus-visible:ring-2 focus-visible:ring-oh-gold",
              size === "md" ? "h-10 px-4 text-sm" : "h-8 px-3 text-[13px]",
              full && "flex-1",
              active ? "bg-oh-primary text-oh-on-primary shadow-oh-xs" : "text-oh-ink hover:bg-oh-surface/60",
            )}
          >
            {option.label}
            {option.count !== undefined ? (
              <span className={cn("font-oh-mono text-xs tabular-nums", active ? "opacity-80" : "text-oh-subtle")}>{option.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/* ─────────────── Buscador ─────────────── */

export const SearchField = forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & { onClear?: () => void; trailing?: React.ReactNode; wrapperClassName?: string }
>(function SearchField({ onClear, trailing, wrapperClassName, className, value, ...props }, ref) {
  return (
    <label
      className={cn(
        "group flex h-12 items-center gap-2.5 rounded-full border border-oh-border bg-oh-surface pl-4 pr-1.5 text-oh-subtle shadow-oh-xs transition-colors focus-within:border-oh-gold focus-within:ring-2 focus-within:ring-oh-gold/30",
        wrapperClassName,
      )}
    >
      <Search className="h-[18px] w-[18px] shrink-0" aria-hidden />
      <input
        ref={ref}
        type="search"
        value={value}
        className={cn(
          "h-full min-w-0 flex-1 bg-transparent text-base text-oh-ink outline-none placeholder:text-oh-subtle [&::-webkit-search-cancel-button]:hidden",
          className,
        )}
        {...props}
      />
      {onClear && value ? (
        <button
          type="button"
          onClick={onClear}
          aria-label="Borrar búsqueda"
          className="oh-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-oh-subtle hover:bg-oh-muted hover:text-oh-ink"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      ) : null}
      {trailing}
    </label>
  );
});

/* ─────────────── Superficies, insignias, textos ─────────────── */

export function Surface({
  as: Tag = "div",
  interactive,
  className,
  ...props
}: React.HTMLAttributes<HTMLElement> & { as?: React.ElementType; interactive?: boolean }) {
  return (
    <Tag
      className={cn(
        "rounded-2xl border border-oh-border bg-oh-surface shadow-oh-xs",
        interactive && "oh-press oh-lift cursor-pointer",
        className,
      )}
      {...props}
    />
  );
}

type BadgeTone = "neutral" | "gold" | "live" | "ok" | "warn" | "solid";
const BADGE_TONE: Record<BadgeTone, string> = {
  neutral: "bg-oh-muted text-oh-ink",
  gold: "bg-oh-gold-soft text-oh-gold-ink",
  live: "bg-oh-live-soft text-oh-live",
  ok: "bg-oh-ok-soft text-oh-ok",
  warn: "bg-oh-warn-soft text-oh-warn",
  solid: "bg-oh-gold text-oh-on-gold",
};

export function Badge({ tone = "neutral", className, ...props }: React.HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn("inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold", BADGE_TONE[tone], className)}
      {...props}
    />
  );
}

/** Texto pequeño en mayúsculas espaciadas arriba de un título. */
export function Eyebrow({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn("text-xs font-semibold uppercase tracking-[0.18em] text-oh-subtle", className)} {...props} />;
}

/** Título de sección (Bricolage gruesa). */
export function DisplayTitle({
  as: Tag = "h1",
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement> & { as?: "h1" | "h2" | "h3" }) {
  return <Tag className={cn("font-oh-display font-normal leading-[1.05] tracking-[-0.015em] text-oh-ink", className)} {...props} />;
}

/** Encabezado de una página: título + texto + acciones. En celular las acciones van a la derecha del título. */
export function PageHeader({
  eyebrow,
  title,
  meta,
  description,
  actions,
  className,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  meta?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("oh-rise flex flex-col gap-2", className)}>
      {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
      <div className="flex items-end justify-between gap-3">
        <div className="flex min-w-0 items-baseline gap-3">
          <DisplayTitle className="text-[34px] md:text-5xl">{title}</DisplayTitle>
          {meta ? <span className="shrink-0 font-oh-mono text-[13px] tabular-nums text-oh-subtle">{meta}</span> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
      {description ? <p className="max-w-2xl text-[15px] leading-relaxed text-oh-subtle md:text-base">{description}</p> : null}
    </header>
  );
}

/** Precio: mono, cifras del mismo ancho, en oro-texto. */
export function Price({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn("font-oh-mono font-semibold tabular-nums text-oh-gold-ink", className)} {...props} />;
}

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden className={cn("oh-skeleton rounded-xl", className)} {...props} />;
}

/** Estado vacío: ícono, texto claro y UNA acción. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("oh-rise flex flex-col items-center gap-3 px-6 py-14 text-center", className)}>
      {icon ? (
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-oh-gold-soft text-oh-gold-ink">{icon}</span>
      ) : null}
      <DisplayTitle as="h3" className="text-2xl">
        {title}
      </DisplayTitle>
      {description ? <p className="max-w-sm text-[15px] leading-relaxed text-oh-subtle">{description}</p> : null}
      {action}
    </div>
  );
}
