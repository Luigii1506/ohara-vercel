"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2, Info, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Ohara Studio — Primitivas de control (v2 «Marfil y Tinta» + modo «Noche»: tokens `st-*`).
 * Reglas y tokens en docs/STUDIO_DESIGN_SYSTEM.md.
 */

export const STUDIO_FOCUS =
  "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-st-focus/35 focus-visible:border-st-gold";

export const studioControlClass =
  "h-9 w-full rounded-st border border-st-border bg-st-surface px-3 text-sm text-st-ink shadow-st-xs transition-colors placeholder:text-st-faint hover:border-st-subtle/40 disabled:cursor-not-allowed disabled:bg-st-muted disabled:text-st-faint " +
  STUDIO_FOCUS;

export type StudioButtonVariant = "primary" | "secondary" | "ghost" | "gold" | "danger" | "danger-ghost";
export type StudioButtonSize = "xs" | "sm" | "md" | "lg" | "icon" | "icon-sm";

const BUTTON_VARIANTS: Record<StudioButtonVariant, string> = {
  primary: "bg-st-primary text-st-on-primary border border-st-primary font-semibold hover:bg-st-primary-hover shadow-st-xs",
  secondary: "bg-st-surface text-st-text border border-st-border hover:bg-st-hover hover:text-st-ink hover:border-st-subtle/40 shadow-st-xs",
  ghost: "bg-transparent text-st-subtle border border-transparent hover:bg-st-hover hover:text-st-ink",
  gold: "bg-st-gold-soft text-st-gold-ink border border-transparent font-semibold hover:brightness-95",
  danger: "bg-st-live-strong text-st-on-strong border border-st-live-strong font-semibold hover:brightness-95 shadow-st-xs",
  "danger-ghost": "bg-transparent text-st-live-ink border border-transparent hover:bg-st-live-soft",
};

const BUTTON_SIZES: Record<StudioButtonSize, string> = {
  xs: "h-7 px-2 text-xs gap-1 rounded-md",
  sm: "h-8 px-2.5 text-xs gap-1.5 rounded-st-sm",
  md: "h-9 px-3.5 text-sm gap-1.5 rounded-st",
  lg: "h-10 px-4 text-sm gap-2 rounded-st",
  icon: "h-9 w-9 p-0 rounded-st",
  "icon-sm": "h-8 w-8 p-0 rounded-st-sm",
};

export function studioButtonClass(
  variant: StudioButtonVariant = "secondary",
  size: StudioButtonSize = "md",
  className?: string
) {
  return cn(
    "inline-flex shrink-0 items-center justify-center whitespace-nowrap font-medium transition-[background-color,color,border-color,transform] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 motion-reduce:transition-none motion-reduce:active:scale-100 [&>svg]:shrink-0",
    STUDIO_FOCUS,
    BUTTON_VARIANTS[variant],
    BUTTON_SIZES[size],
    className
  );
}

export interface StudioButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: StudioButtonVariant;
  size?: StudioButtonSize;
}

export const StudioButton = React.forwardRef<HTMLButtonElement, StudioButtonProps>(
  ({ className, variant = "secondary", size = "md", type = "button", ...props }, ref) => (
    <button ref={ref} type={type} className={studioButtonClass(variant, size, className)} {...props} />
  )
);
StudioButton.displayName = "StudioButton";

export interface StudioIconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label?: string;
  variant?: StudioButtonVariant;
  size?: "icon" | "icon-sm" | "sm";
  active?: boolean;
}

export const StudioIconButton = React.forwardRef<HTMLButtonElement, StudioIconButtonProps>(
  ({ label, variant = "ghost", size = "icon-sm", active, className, title, "aria-label": ariaLabel, ...props }, ref) => {
    const resolvedSize: StudioButtonSize = size === "sm" ? "icon-sm" : size;
    const accessibleLabel = ariaLabel ?? label;
    return (
      <button
        ref={ref}
        type="button"
        aria-label={accessibleLabel}
        title={title ?? accessibleLabel}
        className={studioButtonClass(active ? "gold" : variant, resolvedSize, className)}
        {...props}
      />
    );
  }
);
StudioIconButton.displayName = "StudioIconButton";

export interface StudioInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  controlSize?: "sm" | "md";
}

export const StudioInput = React.forwardRef<HTMLInputElement, StudioInputProps>(
  ({ className, controlSize = "md", ...props }, ref) => (
    <input
      ref={ref}
      className={cn(studioControlClass, controlSize === "sm" && "h-8 px-2.5 text-xs", className)}
      {...props}
    />
  )
);
StudioInput.displayName = "StudioInput";

export interface StudioSearchInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange"> {
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
  controlSize?: "sm" | "md";
  containerClassName?: string;
}

export const StudioSearchInput = React.forwardRef<HTMLInputElement, StudioSearchInputProps>(
  ({ value, onChange, onClear, controlSize = "md", className, containerClassName, placeholder = "Buscar…", ...props }, ref) => (
    <div className={cn("relative flex min-w-0 items-center", containerClassName)}>
      <Search className={cn("pointer-events-none absolute left-3 text-st-faint", controlSize === "sm" ? "h-3.5 w-3.5" : "h-4 w-4")} />
      <input
        ref={ref}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cn(
          studioControlClass,
          controlSize === "sm" ? "h-8 pl-8 text-xs" : "pl-9",
          value ? "pr-8" : "pr-3",
          className
        )}
        {...props}
      />
      {value ? (
        <button
          type="button"
          onClick={() => (onClear ? onClear() : onChange(""))}
          aria-label="Borrar búsqueda"
          className="absolute right-1.5 grid h-6 w-6 place-items-center rounded-md text-st-faint transition-colors hover:bg-st-muted hover:text-st-text"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  )
);
StudioSearchInput.displayName = "StudioSearchInput";

export interface StudioSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  controlSize?: "sm" | "md";
}

export const StudioSelect = React.forwardRef<HTMLSelectElement, StudioSelectProps>(
  ({ className, controlSize = "md", ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        studioControlClass,
        "cursor-pointer pr-7 font-medium",
        controlSize === "sm" && "h-8 px-2.5 text-xs",
        className
      )}
      {...props}
    />
  )
);
StudioSelect.displayName = "StudioSelect";

export const StudioTextarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea ref={ref} className={cn(studioControlClass, "h-auto min-h-[80px] py-2", className)} {...props} />
  )
);
StudioTextarea.displayName = "StudioTextarea";

export type StudioTone = "neutral" | "live" | "success" | "warning" | "danger" | "info" | "gold";

const BADGE_TONES: Record<StudioTone, string> = {
  neutral: "bg-st-muted text-st-text border-st-border",
  live: "bg-st-live-soft text-st-live-ink border-st-live-line",
  success: "bg-st-ok-soft text-st-ok-ink border-st-ok-line",
  warning: "bg-st-warn-soft text-st-warn-ink border-st-warn-line",
  danger: "bg-st-live-soft text-st-live-ink border-st-live-line",
  info: "bg-st-info-soft text-st-info-ink border-st-info-line",
  gold: "bg-st-gold-soft text-st-gold-ink border-transparent",
};

const DOT_TONES: Record<StudioTone, string> = {
  neutral: "bg-st-faint",
  live: "bg-st-live-dot st-pulse",
  success: "bg-st-ok-dot",
  warning: "bg-st-warn-dot",
  danger: "bg-st-live-dot",
  info: "bg-st-info-dot",
  gold: "bg-st-gold",
};

export function StudioBadge({
  tone = "neutral",
  dot = false,
  className,
  children,
  title,
}: {
  tone?: StudioTone;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-4 whitespace-nowrap",
        BADGE_TONES[tone],
        className
      )}
    >
      {dot ? <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT_TONES[tone])} /> : null}
      {children}
    </span>
  );
}

const BANNER_TONES: Record<Exclude<StudioTone, "live">, string> = {
  neutral: "border-st-border bg-st-surface text-st-text",
  success: "border-st-ok-line bg-st-ok-soft text-st-ok-ink",
  warning: "border-st-warn-line bg-st-warn-soft text-st-warn-ink",
  danger: "border-st-live-line bg-st-live-soft text-st-live-ink",
  info: "border-st-info-line bg-st-info-soft text-st-info-ink",
  gold: "border-transparent bg-st-gold-soft text-st-gold-ink",
};

export function StudioBanner({
  tone = "neutral",
  action,
  onDismiss,
  className,
  children,
}: {
  tone?: Exclude<StudioTone, "live">;
  action?: React.ReactNode;
  onDismiss?: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  const Icon = tone === "danger" || tone === "warning" ? AlertTriangle : tone === "success" ? CheckCircle2 : Info;
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-st-md border px-3.5 py-2 text-[13px] leading-snug",
        BANNER_TONES[tone],
        className
      )}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 basis-[220px]">{children}</div>
      {action ? <div className="shrink-0">{action}</div> : null}
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Cerrar"
          className="grid h-5 w-5 shrink-0 place-items-center rounded opacity-60 transition-opacity hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  );
}

/**
 * Avisos de una sección (v2.1, §8.5): se ve SOLO el más importante en una línea con su acción; los demás se abren
 * desde «+N avisos». Nunca varias franjas apiladas empujando el contenido. Pásalos en orden de importancia.
 */
export function StudioAlerts({
  alerts,
  className,
}: {
  alerts: { key: string; tone: Exclude<StudioTone, "live">; content: React.ReactNode; action?: React.ReactNode }[];
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  if (!alerts.length) return null;
  const [first, ...rest] = alerts;
  const more = rest.length ? (
    <button
      type="button"
      onClick={() => setOpen((v) => !v)}
      aria-expanded={open}
      className="rounded px-1 text-[12px] font-semibold underline-offset-2 opacity-80 transition-opacity hover:underline hover:opacity-100"
    >
      {open ? "Ver menos" : `+${rest.length} aviso${rest.length === 1 ? "" : "s"}`}
    </button>
  ) : null;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <StudioBanner
        tone={first.tone}
        action={
          first.action || more ? (
            <span className="flex items-center gap-2">
              {more}
              {first.action}
            </span>
          ) : undefined
        }
      >
        {first.content}
      </StudioBanner>
      {open
        ? rest.map((a) => (
            <StudioBanner key={a.key} tone={a.tone} action={a.action}>
              {a.content}
            </StudioBanner>
          ))
        : null}
    </div>
  );
}
