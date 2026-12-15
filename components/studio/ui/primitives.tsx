"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2, Info, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Ohara Studio — Primitivas de control (Linear / Vercel neutral zinc).
 * Reglas y tokens en docs/STUDIO_DESIGN_SYSTEM.md.
 */

export const STUDIO_FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/15 focus-visible:border-zinc-400";

export const studioControlClass =
  "h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-950 shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition-colors placeholder:text-zinc-400 hover:border-zinc-300 disabled:cursor-not-allowed disabled:bg-zinc-50 disabled:text-zinc-400 " +
  STUDIO_FOCUS;

export type StudioButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "danger-ghost";
export type StudioButtonSize = "xs" | "sm" | "md" | "lg" | "icon" | "icon-sm";

const BUTTON_VARIANTS: Record<StudioButtonVariant, string> = {
  primary: "bg-zinc-900 text-white border border-zinc-900 hover:bg-zinc-800 shadow-[0_1px_2px_rgba(0,0,0,0.06)]",
  secondary: "bg-white text-zinc-700 border border-zinc-200 hover:bg-zinc-50 hover:text-zinc-950 hover:border-zinc-300 shadow-[0_1px_2px_rgba(0,0,0,0.02)]",
  ghost: "bg-transparent text-zinc-600 border border-transparent hover:bg-zinc-100 hover:text-zinc-950",
  danger: "bg-rose-600 text-white border border-rose-600 hover:bg-rose-700 shadow-[0_1px_2px_rgba(0,0,0,0.06)]",
  "danger-ghost": "bg-transparent text-rose-600 border border-transparent hover:bg-rose-50 hover:text-rose-700",
};

const BUTTON_SIZES: Record<StudioButtonSize, string> = {
  xs: "h-7 px-2 text-xs gap-1 rounded-md",
  sm: "h-8 px-2.5 text-xs gap-1.5 rounded-lg",
  md: "h-9 px-3.5 text-sm gap-1.5 rounded-lg",
  lg: "h-10 px-4 text-sm gap-2 rounded-lg",
  icon: "h-9 w-9 p-0 rounded-lg",
  "icon-sm": "h-8 w-8 p-0 rounded-lg",
};

export function studioButtonClass(
  variant: StudioButtonVariant = "secondary",
  size: StudioButtonSize = "md",
  className?: string
) {
  return cn(
    "inline-flex shrink-0 items-center justify-center whitespace-nowrap font-medium transition-colors disabled:pointer-events-none disabled:opacity-45",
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
        className={studioButtonClass(active ? "primary" : variant, resolvedSize, className)}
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
      <Search className={cn("pointer-events-none absolute left-3 text-zinc-400", controlSize === "sm" ? "h-3.5 w-3.5" : "h-4 w-4")} />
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
          className="absolute right-1.5 grid h-6 w-6 place-items-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700"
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

export type StudioTone = "neutral" | "live" | "success" | "warning" | "danger" | "info";

const BADGE_TONES: Record<StudioTone, string> = {
  neutral: "bg-zinc-100 text-zinc-700 border-zinc-200/80",
  live: "bg-rose-50 text-rose-700 border-rose-200",
  success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  warning: "bg-amber-50 text-amber-800 border-amber-200",
  danger: "bg-rose-50 text-rose-700 border-rose-200",
  info: "bg-sky-50 text-sky-700 border-sky-200",
};

const DOT_TONES: Record<StudioTone, string> = {
  neutral: "bg-zinc-400",
  live: "bg-rose-500 animate-pulse",
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-rose-500",
  info: "bg-sky-500",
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
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap",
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
  neutral: "border-zinc-200 bg-white text-zinc-700",
  success: "border-emerald-200 bg-emerald-50/90 text-emerald-900",
  warning: "border-amber-200 bg-amber-50/90 text-amber-950",
  danger: "border-rose-200 bg-rose-50/90 text-rose-900",
  info: "border-sky-200 bg-sky-50/90 text-sky-900",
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
        "flex items-center gap-2.5 rounded-lg border px-3 py-2 text-xs leading-relaxed sm:text-sm",
        BANNER_TONES[tone],
        className
      )}
    >
      <Icon className="h-4 w-4 shrink-0 opacity-75" />
      <div className="min-w-0 flex-1">{children}</div>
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
