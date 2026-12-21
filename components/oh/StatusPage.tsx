import type React from "react";

import { cn } from "@/lib/utils";

/**
 * Página de estado (404, sin conexión, sin permiso). Misma pieza en celular y escritorio: en celular los botones
 * van uno sobre otro y a todo lo ancho (al alcance del pulgar); en escritorio, lado a lado.
 */
export function StatusPage({
  code,
  icon,
  title,
  description,
  actions,
  footnote,
}: {
  code?: string;
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  footnote?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-full w-full flex-1 items-center justify-center bg-oh-bg px-6 py-12 font-oh-sans text-oh-ink">
      <div className="flex w-full max-w-lg flex-col items-center text-center">
        {code ? (
          <span className="oh-rise font-oh-display text-[96px] font-bold leading-none tracking-[-0.04em] text-oh-heading md:text-[128px]">
            {code}
          </span>
        ) : null}
        {icon ? (
          <span className="oh-rise flex h-16 w-16 items-center justify-center rounded-oh-card bg-oh-gold-soft text-oh-gold-ink">
            {icon}
          </span>
        ) : null}
        <h1
          className="oh-rise mt-6 font-oh-display text-[28px] font-semibold leading-tight tracking-[-0.01em] md:text-4xl"
          style={{ "--i": 1 } as React.CSSProperties}
        >
          {title}
        </h1>
        {description ? (
          <p
            className="oh-rise mt-3 max-w-md text-[15px] leading-relaxed text-oh-subtle md:text-base"
            style={{ "--i": 2 } as React.CSSProperties}
          >
            {description}
          </p>
        ) : null}
        {actions ? (
          <div
            className="oh-rise mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:justify-center"
            style={{ "--i": 3 } as React.CSSProperties}
          >
            {actions}
          </div>
        ) : null}
        {footnote ? <p className="mt-10 text-xs text-oh-faint">{footnote}</p> : null}
      </div>
    </div>
  );
}

export const statusPrimary = cn(
  "oh-press inline-flex h-12 items-center justify-center gap-2 rounded-oh-control bg-oh-primary px-6 text-[15px] font-semibold text-oh-on-primary transition-opacity hover:opacity-90",
);
export const statusSecondary = cn(
  "oh-press inline-flex h-12 items-center justify-center gap-2 rounded-oh-control border border-oh-border-strong bg-oh-bg px-6 text-[15px] font-semibold text-oh-heading transition-colors hover:bg-oh-muted",
);
