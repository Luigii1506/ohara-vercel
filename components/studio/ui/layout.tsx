"use client";

import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { STUDIO_FOCUS } from "./primitives";

/**
 * Ohara Studio — Primitivas de layout y composición.
 * Reglas en docs/STUDIO_DESIGN_SYSTEM.md.
 */

const PAGE_WIDTH = {
  full: "max-w-none",
  default: "max-w-[1440px]",
  narrow: "max-w-4xl",
} as const;

export function StudioPage({
  size = "default",
  className,
  children,
}: {
  size?: keyof typeof PAGE_WIDTH;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "mx-auto flex h-fit w-full min-w-0 flex-col gap-4 self-start px-4 pb-20 pt-4 sm:px-6 sm:py-5",
        PAGE_WIDTH[size],
        className
      )}
    >
      {children}
    </div>
  );
}

export function StudioToolbar({
  left,
  right,
  children,
  className,
  sticky = false,
}: {
  left?: React.ReactNode;
  right?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  sticky?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-2",
        sticky && "sticky top-0 z-20 -mx-4 border-b border-zinc-200/80 bg-zinc-50/95 px-4 py-2.5 backdrop-blur sm:-mx-6 sm:px-6",
        className
      )}
    >
      {children ? (
        children
      ) : (
        <>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{left}</div>
          {right ? <div className="flex shrink-0 flex-wrap items-center gap-2">{right}</div> : null}
        </>
      )}
    </div>
  );
}

export function StudioCard({
  className,
  padded = false,
  children,
}: {
  className?: string;
  padded?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        "overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]",
        padded && "p-4",
        className
      )}
    >
      {children}
    </section>
  );
}

export function StudioCardHeader({
  title,
  description,
  icon: Icon,
  actions,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: LucideIcon;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3", className)}>
      <div className="flex min-w-0 items-center gap-2">
        {Icon ? <Icon className="h-4 w-4 shrink-0 text-zinc-500" /> : null}
        <div className="flex min-w-0 flex-col">
          <h2 className="truncate text-sm font-semibold text-zinc-950">{title}</h2>
          {description ? <span className="truncate text-xs text-zinc-500">{description}</span> : null}
        </div>
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
    </div>
  );
}

export function StudioCardBody({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("p-4", className)}>{children}</div>;
}

export function StudioCardFooter({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2 border-t border-zinc-100 bg-zinc-50/70 px-4 py-2.5", className)}>
      {children}
    </div>
  );
}

export interface StudioSegmentedOption<T extends string | number | null> {
  value: T;
  label: React.ReactNode;
  count?: number | null;
  dot?: string;
  disabled?: boolean;
}

export function StudioSegmented<T extends string | number | null>({
  value,
  options,
  onChange,
  size = "sm",
  fullWidth = false,
  className,
}: {
  value: T;
  options: StudioSegmentedOption<T>[];
  onChange: (value: T) => void;
  size?: "xs" | "sm";
  fullWidth?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-0.5 rounded-lg bg-zinc-100 p-0.5 border border-zinc-200/70",
        fullWidth && "grid w-full",
        className
      )}
      style={fullWidth ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` } : undefined}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            disabled={opt.disabled}
            onClick={() => onChange(opt.value)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors disabled:opacity-45",
              STUDIO_FOCUS,
              size === "xs" ? "h-6 px-2 text-[11px]" : "h-7 px-2.5 text-xs",
              active ? "bg-white text-zinc-950 shadow-[0_1px_2px_rgba(0,0,0,0.06)]" : "text-zinc-500 hover:text-zinc-900"
            )}
          >
            <span className="truncate">{opt.label}</span>
            {opt.count != null && opt.count > 0 ? (
              <span className={cn("tabular-nums text-[11px]", active ? "text-zinc-500" : "text-zinc-400")}>
                {opt.count}
              </span>
            ) : null}
            {opt.dot ? <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", opt.dot)} /> : null}
          </button>
        );
      })}
    </div>
  );
}

export interface StudioTabItem<T extends string> {
  key: T;
  label: string;
  icon?: LucideIcon;
  badge?: number | string | null;
  dot?: string;
}

export function StudioTabs<T extends string>({
  value,
  items,
  onChange,
  className,
}: {
  value: T;
  items: StudioTabItem<T>[];
  onChange: (key: T) => void;
  className?: string;
}) {
  return (
    <nav role="tablist" className={cn("flex items-center gap-0.5 overflow-x-auto border-b border-zinc-200 bg-white", className)}>
      {items.map((item) => {
        const Icon = item.icon;
        const active = item.key === value;
        return (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.key)}
            className={cn(
              "relative inline-flex h-10 shrink-0 items-center gap-1.5 px-3 text-xs font-medium transition-colors sm:text-[13px]",
              STUDIO_FOCUS,
              active ? "text-zinc-950" : "text-zinc-500 hover:text-zinc-900"
            )}
          >
            {Icon ? <Icon className={cn("h-3.5 w-3.5", active ? "text-zinc-900" : "text-zinc-400")} /> : null}
            <span>{item.label}</span>
            {item.badge != null && item.badge !== 0 && item.badge !== "" ? (
              <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-600">
                {item.badge}
              </span>
            ) : null}
            {item.dot ? <span className={cn("h-1.5 w-1.5 rounded-full", item.dot)} /> : null}
            <span
              className={cn(
                "absolute inset-x-2 -bottom-px h-0.5 rounded-full transition-colors",
                active ? "bg-zinc-950" : "bg-transparent"
              )}
            />
          </button>
        );
      })}
    </nav>
  );
}

export function StudioStat({
  label,
  value,
  sub,
  icon: Icon,
  active,
  onClick,
  className,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon?: LucideIcon;
  active?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  const cls = cn(
    "flex min-w-0 flex-col items-start gap-0.5 rounded-xl border px-3.5 py-3 text-left transition-colors",
    active
      ? "border-zinc-900 bg-zinc-900 text-white"
      : "border-zinc-200 bg-white text-zinc-950 hover:border-zinc-300",
    onClick && "cursor-pointer " + STUDIO_FOCUS,
    className
  );
  const content = (
    <>
      <span className={cn("flex items-center gap-1.5 text-xs font-medium", active ? "text-zinc-300" : "text-zinc-500")}>
        {Icon ? <Icon className="h-3.5 w-3.5 shrink-0" /> : null}
        <span className="truncate">{label}</span>
      </span>
      <span className="w-full truncate text-xl font-semibold tabular-nums tracking-tight sm:text-2xl">{value}</span>
      {sub ? <span className={cn("truncate text-[11px]", active ? "text-zinc-400" : "text-zinc-400")}>{sub}</span> : null}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className={cls}>
      {content}
    </button>
  ) : (
    <div className={cls}>{content}</div>
  );
}

export function StudioEmpty({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 px-4 py-10 text-center", className)}>
      <span className="grid h-10 w-10 place-items-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-400">
        <Icon className="h-5 w-5" />
      </span>
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-semibold text-zinc-800">{title}</span>
        {description ? <span className="max-w-xs text-xs text-zinc-500">{description}</span> : null}
      </div>
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}

export function StudioField({
  label,
  hint,
  className,
  children,
}: {
  label: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <span className="text-xs font-medium text-zinc-600">{label}</span>
      {children}
      {hint ? <span className="text-[11px] text-zinc-400">{hint}</span> : null}
    </label>
  );
}
