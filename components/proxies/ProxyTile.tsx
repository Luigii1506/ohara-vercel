"use client";

import React from "react";
import { Eye, Minus, Plus } from "lucide-react";
import LazyImage from "@/components/LazyImage";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * Mosaico del catálogo de proxies (Noir & Oro, F4). Misma forma en celular y escritorio:
 *   · Tocar la carta suma una copia.
 *   · Elegida: anillo oro de 3 px + «×N» arriba a la derecha + «−» abajo a la izquierda para quitar una.
 *   · Sin elegir: «+» abajo a la derecha.
 *   · El ojo (arriba a la izquierda) la muestra en grande.
 * Escritorio: se levanta y le cruza un brillo al pasar el mouse. Celular: se hunde al tocarla.
 * Con mouse, el ojo y el «+» salen SOLO al pasar encima (dueño 2026-12-20: tapaban el costo y la esquina de la carta);
 * en pantallas táctiles siempre se ven.
 */
const HOVER_ONLY =
  "transition-opacity duration-200 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-visible:opacity-100 focus-visible:opacity-100";
export const ProxyTile = React.memo(function ProxyTile({
  src,
  name,
  code,
  quantity,
  priority,
  index = 0,
  onAdd,
  onDecrement,
  onPreview,
}: {
  src: string;
  name: string;
  code?: string | null;
  quantity: number;
  priority?: boolean;
  index?: number;
  onAdd: (event: React.MouseEvent<HTMLDivElement>) => void;
  onDecrement: () => void;
  onPreview: () => void;
}) {
  const selected = quantity > 0;
  const { tx } = useI18n();
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={tx(
        `${name}${code ? ` · ${code}` : ""}${selected ? ` · ${quantity} en tu hoja` : ""}. Sumar una copia`,
        `${name}${code ? ` · ${code}` : ""}${selected ? ` · ${quantity} in your sheet` : ""}. Add a copy`,
      )}
      onClick={onAdd}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          (event.currentTarget as HTMLDivElement).click();
        }
      }}
      className="oh-rise group relative cursor-pointer select-none outline-none"
      style={{ "--i": index < 12 ? index : 0 } as React.CSSProperties}
    >
      <div className="oh-press oh-lift rounded-xl">
        <div
          className={cn(
            "oh-sheen relative rounded-xl bg-oh-muted transition-shadow duration-300 ease-oh group-focus-visible:ring-2 group-focus-visible:ring-oh-primary",
            selected ? "shadow-[0_0_0_3px_rgb(var(--oh-gold-ink))]" : "shadow-oh-xs",
          )}
        >
          <LazyImage
            src={src}
            fallbackSrc="/assets/images/backcard.webp"
            alt={name}
            priority={priority}
            size="small"
            className="w-full overflow-hidden rounded-xl"
          />
          {/* «−» (elegida) y pista de «+» (sin elegir) van DENTRO de la carta: antes quedaban montados entre la carta y su código. */}
          {selected ? (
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
              className="absolute bottom-0 left-0 z-10 flex h-11 w-11 items-end justify-start p-1.5 outline-none animate-in fade-in duration-200 motion-reduce:animate-none"
            >
              <span className="oh-press flex h-8 w-8 items-center justify-center rounded-oh-control border border-oh-border-strong bg-oh-surface text-oh-heading shadow-oh-card hover:bg-oh-muted">
                <Minus className="h-4 w-4" aria-hidden />
              </span>
            </button>
          ) : (
            <span
              aria-hidden
              className={cn(
                "pointer-events-none absolute bottom-1.5 right-1.5 z-10 flex h-7 w-7 items-center justify-center rounded-oh-control bg-oh-primary text-oh-on-primary shadow-oh-card",
                HOVER_ONLY,
              )}
            >
              <Plus className="h-4 w-4" />
            </span>
          )}
        </div>
      </div>

      {/* Ver en grande (área de toque de 44 px, círculo visible chico). */}
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onPreview();
        }}
        aria-label={tx(`Ver ${name} en grande`, `View ${name} larger`)}
        className={cn("absolute left-0 top-0 z-10 flex h-11 w-11 items-start justify-start p-1.5 outline-none", HOVER_ONLY)}
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-oh-control bg-black/60 text-white transition-colors hover:bg-black/80">
          <Eye className="h-3.5 w-3.5" aria-hidden />
        </span>
      </button>

      {/* ×N */}
      {selected ? (
        <span
          key={quantity}
          className="pointer-events-none absolute -right-1.5 -top-1.5 z-10 flex h-6 min-w-[2rem] items-center justify-center rounded-oh-badge bg-oh-primary px-2 text-xs font-bold tabular-nums text-oh-on-primary shadow-oh-card animate-in fade-in zoom-in-50 duration-200 motion-reduce:animate-none"
        >
          ×{quantity}
        </span>
      ) : null}

      {code ? (
        <span className="mt-1.5 hidden truncate text-center text-[12px] font-medium tabular-nums text-oh-subtle md:block">{code}</span>
      ) : null}
    </div>
  );
});
