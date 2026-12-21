"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { DisplayTitle } from "@/components/oh/primitives";

/**
 * Encabezado de las VITRINAS (Tienda, Mystery, Cameos): el mismo `PageHeader` pero en banda azul marino pegada a la
 * barra de arriba. Título, dato chico al lado,
 * una línea de explicación, acciones a la derecha (usar Button `onBar` / `onBarSecondary`) y, abajo, lo que vaya
 * pegado a la banda (pestañas `BandTabs`). Lo de abajo (buscador, filtros, contenido) va sobre el crema.
 */
export function PageBand({
  title,
  meta,
  description,
  actions,
  back,
  children,
  maxWidth = "max-w-7xl",
  className,
}: {
  title: ReactNode;
  meta?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** Link de regreso arriba del título (p. ej. «← Tienda»). */
  back?: ReactNode;
  children?: ReactNode;
  maxWidth?: string;
  className?: string;
}) {
  return (
    <section className={cn("border-t border-white/10 bg-oh-bar text-oh-on-bar", className)}>
      <div className={cn("mx-auto flex flex-col px-4 pt-6 md:px-8 md:pt-9", maxWidth, children ? "pb-0" : "pb-6 md:pb-8")}>
        {back ? <div className="-mt-2 mb-2 md:-mt-4">{back}</div> : null}
        <div className="flex items-end justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex min-w-0 items-baseline gap-3">
              <DisplayTitle className="text-[30px] text-oh-on-bar md:text-[40px]">{title}</DisplayTitle>
              {meta ? <span className="shrink-0 text-[13px] tabular-nums text-oh-bar-subtle">{meta}</span> : null}
            </div>
            {description ? <div className="max-w-2xl text-[15px] leading-relaxed text-oh-bar-subtle md:text-base">{description}</div> : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
        </div>
        {children ? <div className="mt-5 md:mt-7">{children}</div> : null}
      </div>
    </section>
  );
}

/** Pestañas pegadas al borde de abajo de la banda: texto claro y raya dorada en la elegida (como el menú de arriba). */
export function BandTabs<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: { value: T; label: ReactNode; count?: number }[];
  onChange: (value: T) => void;
  ariaLabel: string;
}) {
  return (
    <div role="tablist" aria-label={ariaLabel} className="oh-scroll-x -mx-4 flex gap-6 px-4 md:mx-0 md:px-0">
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
              "relative flex h-12 shrink-0 items-center gap-2 text-[15px] font-semibold outline-none transition-colors focus-visible:text-oh-on-bar",
              active ? "text-oh-on-bar" : "text-oh-bar-subtle hover:text-oh-on-bar",
            )}
          >
            {option.label}
            {typeof option.count === "number" ? (
              <span
                className={cn(
                  "rounded-oh-badge px-1.5 text-[12px] font-bold tabular-nums",
                  active ? "bg-oh-gold text-oh-on-gold" : "bg-white/10 text-oh-bar-subtle",
                )}
              >
                {option.count}
              </span>
            ) : null}
            <span
              aria-hidden
              className={cn("absolute inset-x-0 bottom-0 h-[3px] rounded-t-sm bg-oh-gold transition-opacity", active ? "opacity-100" : "opacity-0")}
            />
          </button>
        );
      })}
    </div>
  );
}
