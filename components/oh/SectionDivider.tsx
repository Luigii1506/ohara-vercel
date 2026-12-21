import { cn } from "@/lib/utils";

/**
 * Separador entre secciones (dueño 2026-12-21, Mi perfil; también para la Tienda): línea fina a todo el ancho del
 * contenedor con una cápsula al centro («RECOMPENSAS») y un punto dorado. La cápsula lleva el MISMO fondo de su banda
 * (`on`) para cortar la línea limpio.
 */
export function SectionDivider({
  label,
  on = "page",
  className,
}: {
  label: string;
  /** Fondo de la banda donde va: "page" (blanca) o "band" (gris azulado). */
  on?: "page" | "band";
  className?: string;
}) {
  return (
    <div className={cn("relative flex items-center justify-center", className)} role="separator" aria-label={label}>
      <span data-divider-line className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-oh-line" aria-hidden />
      <span
        className={cn(
          "relative inline-flex items-center gap-2 rounded-full border border-oh-line px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-oh-subtle",
          on === "band" ? "bg-oh-band" : "bg-oh-page",
        )}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-oh-gold" aria-hidden />
        {label}
      </span>
    </div>
  );
}
