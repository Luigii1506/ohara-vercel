"use client";

import React from "react";
import { ArrowUpToLine, FilterX, Layers, ShieldCheck } from "lucide-react";
import type { ShowToggle } from "@/components/oh/cardFilterPickers";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * Celular, al bajar por las cartas (dueño 2026-12-22): arriba se queda fija la fila del buscador con Ordenar y Filtros
 * (Filtros abre TODOS los filtros), y abajo flota esta barra marina con lo que se usa sin regresar: Limpiar (todos los
 * filtros), Solo base (esconde alternas), Legales (solo Standard) y Subir. Los dos interruptores se pintan de dorado
 * cuando están filtrando. Cambiar un filtro regresa la lista hasta arriba (se esconde la barra y se ve el conteo). Solo
 * en celular, encima de las pestañas de abajo (`--oh-tabbar-h`).
 */
export function CardsMobileBar({
  visible,
  canClear,
  onClear,
  legal,
  baseOnly,
  onScrollTop,
}: {
  visible: boolean;
  /** Hay algo que limpiar (filtros, legales o solo base). */
  canClear: boolean;
  onClear: () => void;
  legal: ShowToggle;
  baseOnly: ShowToggle;
  onScrollTop: () => void;
}) {
  const { tx } = useI18n();
  const tab = visible ? 0 : -1;

  return (
    <div
      aria-hidden={!visible || undefined}
      className={cn(
        "fixed inset-x-3 bottom-[calc(var(--oh-tabbar-h,64px)+env(safe-area-inset-bottom)+11px)] z-40 transition-[transform,opacity] duration-300 ease-oh motion-reduce:transition-none md:hidden",
        visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-[calc(100%+24px)] opacity-0",
      )}
    >
      <nav
        aria-label={tx("Atajos de la lista", "List shortcuts")}
        className="grid w-full grid-cols-4 gap-1 rounded-[14px] bg-oh-bar p-1 text-oh-on-bar shadow-[0_10px_30px_-8px_rgb(16_38_66/0.55),0_2px_6px_rgb(0_0_0/0.12)]"
      >
        <BarButton
          icon={<FilterX className="h-5 w-5" aria-hidden />}
          label={tx("Limpiar", "Clear")}
          disabled={!canClear}
          onClick={onClear}
          tabIndex={tab}
        />
        <BarButton
          icon={<Layers className="h-5 w-5" aria-hidden />}
          label={tx("Solo base", "Base only")}
          active={baseOnly.on}
          aria-pressed={baseOnly.on}
          onClick={() => baseOnly.onChange(!baseOnly.on)}
          tabIndex={tab}
        />
        <BarButton
          icon={<ShieldCheck className="h-5 w-5" aria-hidden />}
          label={tx("Legales", "Legal")}
          active={legal.on}
          aria-pressed={legal.on}
          onClick={() => legal.onChange(!legal.on)}
          tabIndex={tab}
        />
        <BarButton icon={<ArrowUpToLine className="h-5 w-5" aria-hidden />} label={tx("Subir", "Top")} onClick={onScrollTop} tabIndex={tab} />
      </nav>
    </div>
  );
}

const BarButton = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: React.ReactNode; label: string; active?: boolean }
>(function BarButton({ icon, label, active, className, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      className={cn(
        "oh-press relative flex h-14 flex-col items-center justify-center gap-1 rounded-[10px] text-[11px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-oh-gold disabled:opacity-40",
        active ? "bg-oh-gold text-oh-on-gold" : "text-oh-on-bar active:bg-white/10",
        className,
      )}
      {...props}
    >
      {icon}
      {label}
    </button>
  );
});
