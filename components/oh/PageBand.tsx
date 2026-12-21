"use client";

import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { DisplayTitle, PageMeta } from "@/components/oh/primitives";
import { SheetCap } from "@/components/oh/PageSheet";

/**
 * Encabezado de TODA la web pública (dueño 2026-12-21: «mismo diseño en todas»): banda azul marino pegada a la barra
 * de arriba con título, dato chico al lado, una línea de explicación, acciones a la derecha (Button `onBar`) y, abajo,
 * lo que vaya pegado a la banda (pestañas `BandTabs`). Termina en la «hoja» (`SheetCap`): el contenido sube en el gris
 * suave con esquinas redondeadas. Movimiento: un resplandor dorado muy lento detrás y el texto entra escalonado
 * (`oh-rise`); con «reducir movimiento» no se mueve nada.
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
  sheet = true,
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
  /** Termina en la hoja (por defecto). */
  sheet?: boolean;
}) {
  return (
    <section className={cn("relative border-t border-white/10 bg-oh-bar text-oh-on-bar", className)}>
      <BandGlow />
      <div
        className={cn(
          "relative mx-auto flex flex-col px-4 pt-6 md:px-8 md:pt-9",
          maxWidth,
          // Con hoja la banda reserva el alto de su inicio (20/28 px) + 6 px: la raya dorada de la pestaña nunca la tapa la curva.
          children ? (sheet ? "pb-[26px] md:pb-[34px]" : "pb-0") : sheet ? "pb-11 md:pb-[60px]" : "pb-6 md:pb-8",
        )}
      >
        {back ? <div className="oh-rise -mt-2 mb-2 md:-mt-4">{back}</div> : null}
        <div className="flex items-end justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1.5 md:gap-2">
            <div className="oh-rise flex min-w-0 items-center gap-2.5 md:gap-3" style={{ "--i": 1 } as CSSProperties}>
              <DisplayTitle className="truncate text-[30px] text-oh-on-bar md:text-[40px]">{title}</DisplayTitle>
              {meta ? <PageMeta onBar>{meta}</PageMeta> : null}
            </div>
            {description ? (
              <div className="oh-rise max-w-2xl text-[15px] leading-relaxed text-oh-bar-subtle md:text-base" style={{ "--i": 2 } as CSSProperties}>
                {description}
              </div>
            ) : null}
          </div>
          {actions ? (
            <div className="oh-rise flex shrink-0 items-center gap-2" style={{ "--i": 2 } as CSSProperties}>
              {actions}
            </div>
          ) : null}
        </div>
        {children ? (
          <div className="oh-rise mt-5 md:mt-7" style={{ "--i": 3 } as CSSProperties}>
            {children}
          </div>
        ) : null}
      </div>
      {sheet ? <SheetCap /> : null}
    </section>
  );
}

/** Resplandor dorado muy lento detrás del encabezado (decorativo; su propia capa recorta lo que se sale). */
export function BandGlow() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="oh-glow absolute -left-40 -top-48 h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgb(var(--oh-gold)/0.14),transparent_62%)] md:h-[520px] md:w-[520px]" />
      <div className="oh-glow oh-glow-b absolute -bottom-64 -right-40 h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgb(255_255_255/0.06),transparent_60%)]" />
    </div>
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
