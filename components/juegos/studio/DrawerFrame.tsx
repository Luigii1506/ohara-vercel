"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { StudioIconButton } from "@/components/studio/ui";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { cn } from "@/lib/utils";

/** El marco de los cajones de la sala: título, lo que se desplaza y, abajo, el botón que siempre se ve. */
export function DrawerFrame({ open, title, lead, footer, onClose, children, width = "max-w-lg", tall, body, step }: { open: boolean; title: React.ReactNode; /** Antes del título (la foto). */ lead?: React.ReactNode; footer?: React.ReactNode; onClose: () => void; children: React.ReactNode; width?: string; /** En computadora mide siempre lo mismo: no brinca al cambiar lo de adentro. */ tall?: boolean; body?: string; /** Los pasos de un mismo cajón: cada uno empieza desde arriba. */ step?: string }) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);
  return (
    <BaseDrawer isOpen={open} onClose={onClose} desktopModal desktopMaxWidth={width}>
      <div className={cn("flex max-h-[85vh] flex-col", tall && "md:h-[min(85vh,780px)]")}>
        <div className="flex items-center gap-3 px-5 pb-3 pt-5">
          {lead}
          <div className="min-w-0 flex-1 text-lg font-semibold text-st-ink">{title}</div>
          <StudioIconButton label="Cerrar" onClick={onClose}>
            <X className="h-4 w-4" />
          </StudioIconButton>
        </div>
        <div key={step} className={cn("flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-5 pb-5 pt-1", body)}>{children}</div>
        {footer ? <div className="flex flex-col gap-2 border-t border-st-border-soft px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div> : null}
      </div>
    </BaseDrawer>
  );
}

/** Mientras el cajón se va, sigue enseñando lo último: no se vacía a la vista. */
export function useLast<T>(value: T | null) {
  const last = useRef<T | null>(null);
  if (value !== null) last.current = value;
  return value ?? last.current;
}
