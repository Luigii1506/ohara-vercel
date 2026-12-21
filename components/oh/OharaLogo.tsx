import { cn } from "@/lib/utils";

/**
 * El logo de siempre de Ohara (`public/assets/images/LOGO_OHARA.svg`, el del NavBar negro de antes;
 * decisión del dueño 2026-12-20: nada de «OHARA.» escrito). El SVG es blanco: se usa como MÁSCARA y
 * se pinta con el color del texto (`bg-current`), así se ve en Marfil y en Noche. El alto se da con
 * `className` (h-[22px]…); el ancho sale solo de la proporción del logo.
 */
const LOGO = "url(/assets/images/LOGO_OHARA.svg)";

export function OharaLogo({ className, label = "Ohara TCG" }: { className?: string; label?: string | null }) {
  return (
    <span
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      className={cn("inline-block aspect-[869/157] h-[22px] shrink-0 bg-current", className)}
      style={{
        WebkitMaskImage: LOGO,
        maskImage: LOGO,
        WebkitMaskRepeat: "no-repeat",
        maskRepeat: "no-repeat",
        WebkitMaskSize: "contain",
        maskSize: "contain",
        WebkitMaskPosition: "center",
        maskPosition: "center",
      }}
    />
  );
}
