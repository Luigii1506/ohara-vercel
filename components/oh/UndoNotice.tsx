"use client";

import { useEffect } from "react";
import { Undo2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * Aviso de abajo con «Deshacer» (dueño 2026-12-22: un toque a «Limpiar» sin querer no debe costar todos los filtros).
 * Sale abajo al centro (en celular, encima de las pestañas), se va solo a los `durationMs` y se reinicia con cada
 * aviso nuevo (cambia `id`). Marino en claro y en Noche; la acción va en dorado.
 */
export function UndoNotice({
  notice,
  onUndo,
  onDismiss,
  actionLabel: actionLabelProp,
  durationMs = 8000,
  className,
}: {
  /** null = no se ve. `id` distinto = aviso nuevo (vuelve a contar). */
  notice: { id: number; message: string } | null;
  onUndo: () => void;
  onDismiss: () => void;
  actionLabel?: string;
  durationMs?: number;
  /** Para mover el aviso (p. ej. más arriba si hay otra barra flotante). */
  className?: string;
}) {
  const { tx } = useI18n();
  const actionLabel = actionLabelProp ?? tx("Deshacer", "Undo");
  const id = notice?.id;
  useEffect(() => {
    if (id == null) return;
    const timer = window.setTimeout(onDismiss, durationMs);
    return () => window.clearTimeout(timer);
    // `onDismiss` cambia en cada render del padre: el reloj solo se reinicia con un aviso nuevo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, durationMs]);

  if (!notice) return null;
  return (
    // Centrado por fuera: `oh-rise` anima `transform` y le quitaría un translate de centrado.
    <div
      className={cn(
        "pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4",
        "bottom-[calc(var(--oh-tabbar-h,64px)+env(safe-area-inset-bottom)+16px)] md:bottom-8",
        className,
      )}
    >
    <div
      key={notice.id}
      role="status"
      aria-live="polite"
      className="oh-rise pointer-events-auto flex w-full max-w-[420px] items-center gap-1 rounded-oh-card bg-oh-bar py-1.5 pl-4 pr-1.5 font-oh-sans text-oh-on-bar shadow-oh-pop"
    >
      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{notice.message}</span>
      <button
        type="button"
        onClick={onUndo}
        className="oh-press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-oh-control px-3 text-sm font-bold text-oh-gold outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-oh-gold"
      >
        <Undo2 className="h-4 w-4" aria-hidden />
        {actionLabel}
      </button>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={tx("Cerrar aviso", "Dismiss")}
        className="oh-press inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-oh-control text-oh-on-bar/70 outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-oh-gold"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
    </div>
  );
}
