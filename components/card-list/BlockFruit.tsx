import React from "react";
import { cn } from "@/lib/utils";
import type { Lang } from "@/lib/i18n/lang";

/**
 * El bloque como lo trae la carta: una fruta del diablo con el número (dueño 2026-12-21: «usa el ícono que tiene la
 * carta, que es una fruta del diablo»). Dibujo propio (no es el arte de Bandai): fruta con espirales, tallo y hoja; el
 * número va encima. Negra = se juega · roja = ya no (rotó o baneada).
 */
export function BlockFruit({
  label,
  out = false,
  className,
  lang = "es",
}: {
  /** «1»…«5» o «X». */
  label: string;
  out?: boolean;
  className?: string;
  /** Idioma de la página (para el texto que leen los lectores de pantalla). */
  lang?: Lang;
}) {
  const body = out ? "#b91c1c" : "#111317";
  const swirl = out ? "#dc4a4a" : "#3a3f48";
  return (
    <svg
      viewBox="0 0 24 24"
      // En Noche la fruta negra se perdía en el fondo azul (solo se veía el número): un filo claro la dibuja completa,
      // igual que la roja (dueño 2026-12-21: «debe verse igual para todas»).
      className={cn("shrink-0 noche:drop-shadow-[0_0_1px_rgba(255,255,255,0.9)]", className)}
      role="img"
      aria-label={lang === "en" ? `Block ${label}` : `Bloque ${label}`}
    >
      {/* Hoja y tallo */}
      <path d="M12.4 5.6c.2-1.5 1.1-2.7 2.6-3.3" fill="none" stroke={body} strokeWidth="1.5" strokeLinecap="round" />
      <path d="M13.2 4.2c1.9-1.6 4.6-1.5 5.9-.4-1.4 1.6-4 2.2-5.9.4Z" fill={body} />
      {/* Fruta */}
      <path
        d="M12 5.4c-1.3-.9-3.6-.9-5.3.2C4.4 7 3.3 9.8 3.6 12.9c.4 4.4 3.9 8 8.4 8s8-3.6 8.4-8c.3-3.1-.8-5.9-3.1-7.3-1.7-1.1-4-1.1-5.3-.2Z"
        fill={body}
      />
      {/* Espirales de la fruta */}
      <g fill="none" stroke={swirl} strokeWidth="1.1" strokeLinecap="round">
        <path d="M6.2 10.2c.4-1.4 2-1.9 3-.9.8.8.3 2.1-.7 2" />
        <path d="M15 8.4c1-.9 2.7-.5 3 .8.3 1.1-.8 1.9-1.6 1.3" />
        <path d="M5.8 15.6c.6-1.2 2.2-1.3 2.9-.2.5.9-.2 1.9-1.1 1.6" />
        <path d="M16.2 15.8c.3-1.3 1.9-1.6 2.6-.6" />
      </g>
      <text
        x="12"
        y="16.6"
        textAnchor="middle"
        fontSize="10"
        fontWeight="800"
        fill="#fff"
        fontFamily="inherit"
        style={{ paintOrder: "stroke" }}
        stroke={body}
        strokeWidth="1.6"
      >
        {label}
      </text>
    </svg>
  );
}
