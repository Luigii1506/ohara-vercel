import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * La «hoja» (dueño 2026-12-21, estándar de la web pública): bajo la banda azul el contenido sube como una hoja gris
 * suave (`oh-bg`) con esquinas redondeadas, y todo va en tarjetas blancas encima. Sin franjas, rayas ni cápsulas entre
 * secciones: separa el ritmo (mismo espacio) y el título de cada una. En Noche la hoja es más oscura que el azul y lleva
 * solo un filo casi invisible (nada de dorado).
 */
const SHEET_TOP = "rounded-t-[20px] md:rounded-t-[28px]";
const NOCHE_EDGE = "[[data-theme=noche]_&]:shadow-[0_-1px_0_0_rgb(255_255_255/0.06)]";

/** Inicio de la hoja pegado al fondo de una banda azul (`PageBand` ya lo trae). La banda reserva su alto (20/28 px). */
export function SheetCap({ className }: { className?: string }) {
  return <span aria-hidden className={cn("pointer-events-none absolute inset-x-0 -bottom-px h-5 bg-oh-bg md:h-7", SHEET_TOP, NOCHE_EDGE, className)} />;
}

/**
 * Hoja que se monta sobre la portada cuando algo cuelga de ella (la tarjeta del perfil): sube 28 px sobre el azul y
 * `hang` reserva lo que cuelga para que nada se encime.
 */
export function PageSheet({ children, hang = false, className }: { children: ReactNode; hang?: boolean; className?: string }) {
  return (
    <div
      className={cn(
        "relative -mt-5 bg-oh-bg shadow-[0_-20px_40px_-30px_rgb(16_38_66/0.6)] md:-mt-7",
        SHEET_TOP,
        NOCHE_EDGE,
        hang ? "pt-[88px] md:pt-24 lg:pt-28" : "pt-2",
        className,
      )}
    >
      {children}
    </div>
  );
}
