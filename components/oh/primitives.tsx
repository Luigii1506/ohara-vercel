"use client";

import { forwardRef } from "react";
import Link from "next/link";
import { ArrowLeft, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * Piezas básicas del Tema Ohara (docs/diseno.md). Misma forma en celular y escritorio: solo cambian de tamaño.
 * Botones e inputs rectangulares (radio 8), tarjetas 12, insignias 6; nada de píldoras como patrón general.
 * Lo que cambia de FORMA (modales, menús, filtros) está en overlays.tsx.
 */

/* ─────────────── Botones ─────────────── */

/** primary = azul marino (la acción principal) · secondary = blanco con borde · ghost = terciario (cancelar, volver)
 *  · gold = acento comercial («Pagar», «Comprar»), con moderación · danger
 *  · onBar / onBarSecondary = principal y secundario SOBRE la banda azul marino (PageBand). */
type ButtonVariant = "primary" | "secondary" | "ghost" | "gold" | "danger" | "onBar" | "onBarSecondary";
type ButtonSize = "sm" | "md" | "lg";

const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  // Desactivado = gris neutro, no el color apagado (docs/diseno.md: «disabled claramente diferenciados»).
  primary: "bg-oh-primary text-oh-on-primary hover:brightness-110 disabled:bg-oh-muted disabled:text-oh-faint disabled:opacity-100",
  secondary: "bg-oh-surface text-oh-heading border border-oh-border-strong hover:bg-oh-muted",
  ghost: "text-oh-heading hover:bg-oh-muted",
  gold: "bg-oh-gold text-oh-on-gold hover:brightness-105 disabled:bg-oh-muted disabled:text-oh-faint disabled:opacity-100",
  danger: "bg-oh-live-soft text-oh-live hover:brightness-95",
  onBar: "bg-oh-on-bar text-oh-navy hover:bg-white/90",
  onBarSecondary: "border border-white/20 bg-white/5 text-oh-on-bar hover:border-white/35 hover:bg-white/10",
};
const BUTTON_SIZE: Record<ButtonSize, string> = {
  sm: "h-9 px-3.5 text-[13px] gap-1.5",
  md: "h-11 px-[18px] text-[15px] gap-2",
  lg: "h-12 px-6 text-base gap-2",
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
        "oh-press inline-flex select-none items-center justify-center whitespace-nowrap rounded-oh-control font-semibold outline-none focus-visible:ring-2 focus-visible:ring-oh-gold focus-visible:ring-offset-2 focus-visible:ring-offset-oh-bg disabled:pointer-events-none disabled:opacity-45",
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
  React.ButtonHTMLAttributes<HTMLButtonElement> & { "aria-label": string; tone?: "surface" | "ghost" | "primary" | "onBar"; size?: "sm" | "md" }
>(function IconButton({ tone = "surface", size = "md", className, type = "button", ...props }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "oh-press inline-flex shrink-0 items-center justify-center rounded-oh-control outline-none focus-visible:ring-2 focus-visible:ring-oh-gold disabled:opacity-45",
        size === "md" ? "h-11 w-11" : "h-9 w-9",
        tone === "surface" && "border border-oh-border-strong bg-oh-surface text-oh-ink hover:bg-oh-muted",
        tone === "ghost" && "text-oh-subtle hover:bg-oh-muted hover:text-oh-ink",
        tone === "primary" && "bg-oh-primary text-oh-on-primary",
        tone === "onBar" && "border border-white/20 bg-white/5 text-oh-on-bar hover:border-white/35 hover:bg-white/10",
        className,
      )}
      {...props}
    />
  );
});

/* ─────────────── Chips y segmentos ─────────────── */

export const Chip = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean; onRemove?: () => void; count?: number }
>(function Chip({ active, onRemove, count, className, children, onClick, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={active}
      className={cn(
        "oh-press inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-oh-control border px-3.5 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-oh-gold",
        // Filtro activo = azul marino; inactivo = blanco con borde (dueño 2026-12-20: todos los controles blancos sobre el crema).
        active
          ? "border-transparent bg-oh-primary text-oh-on-primary"
          : "border-oh-border-strong bg-oh-surface text-oh-ink hover:bg-oh-muted",
        className,
      )}
      {...props}
      onClick={(event) => {
        if (onRemove && active) onRemove();
        else onClick?.(event);
      }}
    >
      {children}
      {count !== undefined ? <span className="text-xs tabular-nums opacity-70">{count}</span> : null}
      {active && onRemove ? <X className="h-3.5 w-3.5" aria-hidden /> : null}
    </button>
  );
});

export type SegmentOption<T extends string> = { value: T; label: React.ReactNode; count?: number | string };

/** Selector de vistas (control segmentado, radio 8). `full` = ocupa todo el ancho repartido (celular). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  full,
  size = "md",
  ariaLabel,
  className,
  onBar,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  full?: boolean;
  size?: "sm" | "md";
  ariaLabel: string;
  className?: string;
  /** Sobre la banda azul marino. */
  onBar?: boolean;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn("inline-flex gap-1 rounded-oh-control p-1", onBar ? "bg-white/10" : "bg-oh-muted", full && "flex w-full", className)}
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
              "oh-press inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-semibold outline-none focus-visible:ring-2 focus-visible:ring-oh-gold",
              size === "md" ? "h-10 px-4 text-sm" : "h-8 px-3 text-[13px]",
              full && "flex-1",
              onBar
                ? active
                  ? "bg-oh-on-bar text-oh-navy shadow-oh-xs"
                  : "text-oh-bar-subtle hover:text-oh-on-bar"
                : active
                  ? "bg-oh-surface text-oh-heading shadow-oh-xs"
                  : "text-oh-subtle hover:text-oh-ink",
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
  const { tx } = useI18n();
  return (
    <label
      className={cn(
        "group flex h-12 items-center gap-2.5 rounded-oh-control border border-oh-border-strong bg-oh-surface pl-4 pr-1.5 text-oh-subtle transition-colors focus-within:border-oh-primary focus-within:ring-2 focus-within:ring-oh-primary/15",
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
          aria-label={tx("Borrar búsqueda", "Clear search")}
          className="oh-press flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-oh-subtle hover:bg-oh-muted hover:text-oh-ink"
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
        "rounded-oh-card border border-oh-border bg-oh-surface",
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
  solid: "bg-oh-primary text-oh-on-primary",
};

export function Badge({ tone = "neutral", className, ...props }: React.HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn("inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-oh-badge px-2 text-xs font-semibold", BADGE_TONE[tone], className)}
      {...props}
    />
  );
}

/** Texto pequeño en mayúsculas espaciadas arriba de un título. */
export function Eyebrow({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn("text-xs font-semibold uppercase tracking-[0.18em] text-oh-subtle", className)} {...props} />;
}

/** Título (Plus Jakarta Sans 700, azul marino: la identidad). */
export function DisplayTitle({
  as: Tag = "h1",
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement> & { as?: "h1" | "h2" | "h3" }) {
  // El interlineado va DESPUÉS del className: cn (tailwind-merge) borra un «leading-*» que va antes de un «text-[NNpx]».
  const leading = className?.includes("leading-") ? null : "leading-[1.1]";
  return <Tag className={cn("font-oh-display font-bold tracking-[-0.02em] text-oh-heading", className, leading)} {...props} />;
}

/** El dato junto al título («7,494 cartas», «17»): etiqueta chica, no texto suelto. `onBar` = sobre la banda. */
export function PageMeta({ children, onBar }: { children: React.ReactNode; onBar?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-oh-badge px-2.5 text-[13px] font-semibold tabular-nums",
        onBar ? "bg-white/10 text-oh-bar-subtle" : "border border-oh-border bg-oh-surface text-oh-subtle",
      )}
    >
      {children}
    </span>
  );
}

/**
 * Encabezado ÚNICO de las páginas-herramienta (Cartas, Carpetas, Proxies, Intercambios, Mis compras…): título 30/40,
 * dato chico al lado, una línea de explicación y acciones a la derecha. Las vitrinas (Tienda, Mystery, Cameos) usan
 * `PageBand` (lo mismo, en la banda azul marino). Nada de títulos de otro tamaño.
 */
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
    <header className={cn("oh-rise flex flex-col gap-1.5 md:gap-2", className)}>
      {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5 md:gap-3">
          {/* Un solo renglón siempre (dueño: «odio los títulos partidos»). */}
          <DisplayTitle className="truncate text-[30px] md:text-[40px]">{title}</DisplayTitle>
          {meta ? <PageMeta>{meta}</PageMeta> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
      {description ? <div className="max-w-2xl text-[15px] leading-relaxed text-oh-subtle md:text-base">{description}</div> : null}
    </header>
  );
}

/** Cifra con su etiqueta arriba (apilado). `gold` = la cifra estrella · `good` = ganancia. Una sola en toda la web. */
export function StatCard({
  label,
  value,
  sub,
  tone = "default",
  className,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: "default" | "gold" | "good";
  className?: string;
}) {
  const box =
    tone === "gold" ? "border-transparent bg-oh-gold-soft" : tone === "good" ? "border-transparent bg-oh-ok-soft" : "border-oh-border bg-oh-surface shadow-oh-xs";
  const muted = tone === "gold" ? "text-oh-gold-ink/80" : tone === "good" ? "text-oh-ok" : "text-oh-subtle";
  const ink = tone === "gold" ? "text-oh-gold-ink" : tone === "good" ? "text-oh-ok" : "text-oh-ink";
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5 rounded-oh-card border px-4 py-3", box, className)}>
      <span className={cn("text-[11px] font-semibold uppercase tracking-[0.14em]", muted)}>{label}</span>
      <span className={cn("truncate text-2xl font-bold tabular-nums", ink)}>{value}</span>
      {sub ? <span className={cn("text-xs", muted)}>{sub}</span> : null}
    </div>
  );
}

/** «← Regresar a…»: el mismo link de regreso en toda la web. `onBar` = sobre la banda azul marino. */
export function BackLink({ href, label, onBar, className }: { href: string; label: React.ReactNode; onBar?: boolean; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "oh-press -ml-2.5 inline-flex h-10 w-fit items-center gap-1.5 rounded-oh-control px-2.5 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-oh-gold",
        onBar ? "text-oh-bar-subtle hover:bg-white/10 hover:text-oh-on-bar" : "text-oh-heading hover:bg-oh-muted",
        className,
      )}
    >
      <ArrowLeft className="h-4 w-4" aria-hidden />
      {label}
    </Link>
  );
}

/** Precio: 700, cifras del mismo ancho, en carbón (docs/diseno.md). */
export function Price({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn("font-bold tabular-nums text-oh-ink", className)} {...props} />;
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
        <span className="flex h-14 w-14 items-center justify-center rounded-oh-card bg-oh-gold-soft text-oh-gold-ink">{icon}</span>
      ) : null}
      <DisplayTitle as="h3" className="text-2xl">
        {title}
      </DisplayTitle>
      {description ? <p className="max-w-sm text-[15px] leading-relaxed text-oh-subtle">{description}</p> : null}
      {action}
    </div>
  );
}
