"use client";

import { useRef } from "react";
import { UserMinus, X } from "lucide-react";
import { StudioIconButton } from "@/components/studio/ui";
import BaseDrawer from "@/components/ui/BaseDrawer";
import type { Turn } from "@/lib/chests/tables";

/**
 * La ✕ de un lugar (dueño 2026-12-26: «la eliminé y le sigue diciendo que está en la fila»): quitar a alguien de la tanda NO le quita su
 * ficha, así que se pregunta cuál de las dos cosas quiere.
 */
export function RemoveDrawer({ turn, busy, onClose, onSkip, onExpel }: { turn: Turn | null; busy: boolean; onClose: () => void; onSkip: () => void; onExpel: () => void }) {
  // Al cerrarse sigue enseñando lo mismo hasta que termina de irse.
  const last = useRef<Turn | null>(null);
  if (turn) last.current = turn;
  const done = (run: () => void) => () => {
    run();
    onClose();
  };
  return (
    <BaseDrawer isOpen={turn !== null} onClose={onClose} desktopModal desktopMaxWidth="max-w-md">
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 truncate text-lg font-semibold text-st-ink">¿Quitar a @{last.current?.name}?</h2>
          <StudioIconButton label="Cerrar" onClick={onClose}>
            <X className="h-4 w-4" />
          </StudioIconButton>
        </div>
        <LeaveOptions busy={busy} fichas={last.current?.fichas} onSkip={done(onSkip)} onExpel={done(onExpel)} />
      </div>
    </BaseDrawer>
  );
}

/** Las dos formas de quitar a alguien, con lo que pasa en cada una. */
export function LeaveOptions({ busy, fichas, onSkip, onExpel }: { busy: boolean; /** Cuántas tiene, si se sabe. */ fichas?: number; onSkip: () => void; onExpel: () => void }) {
  const row = "flex min-h-14 w-full items-center gap-3 rounded-st-md border border-st-border px-3.5 py-2.5 text-left transition-colors hover:bg-st-hover disabled:opacity-50";
  return (
    <div className="flex flex-col gap-2">
      <button type="button" disabled={busy} onClick={onSkip} className={row}>
        <X className="h-5 w-5 shrink-0 text-st-subtle" aria-hidden />
        <span className="flex min-w-0 flex-col">
          <span className="text-sm font-semibold text-st-ink">Solo de esta tanda</span>
          <span className="text-xs text-st-subtle">Conserva su ficha y sigue en la fila.</span>
        </span>
      </button>
      <button type="button" disabled={busy} onClick={onExpel} className={row}>
        <UserMinus className="h-5 w-5 shrink-0 text-st-live-ink" aria-hidden />
        <span className="flex min-w-0 flex-col">
          <span className="text-sm font-semibold text-st-live-ink">Sacar de la fila</span>
          <span className="text-xs text-st-subtle">{fichas === 1 ? "Le quitas su ficha" : fichas ? `Le quitas sus ${fichas} fichas` : "Le quitas todas sus fichas sin usar"}. Se puede deshacer.</span>
        </span>
      </button>
    </div>
  );
}
