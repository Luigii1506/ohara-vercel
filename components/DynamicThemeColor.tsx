"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { THEME_COLOR } from "@/components/oh/themeScript";

// Tema Ohara: la web pública pinta la barra del navegador en azul marino (los dos modos); Studio y el overlay, negro.
const DEFAULT_COLOR = "#1a1a1a";

export function DynamicThemeColor() {
  const pathname = usePathname();

  useEffect(() => {
    const isPublic = !(pathname?.startsWith("/studio") || pathname?.startsWith("/overlay"));
    const mode = document.documentElement.getAttribute("data-theme") === "noche" ? "noche" : "marfil";
    const themeColor = isPublic ? THEME_COLOR[mode] : DEFAULT_COLOR;

    // Actualizar meta tag theme-color
    let metaThemeColor = document.querySelector('meta[name="theme-color"]');

    if (!metaThemeColor) {
      metaThemeColor = document.createElement("meta");
      metaThemeColor.setAttribute("name", "theme-color");
      document.head.appendChild(metaThemeColor);
    }

    metaThemeColor.setAttribute("content", themeColor);

    // También actualizar para iOS Safari
    let appleStatusBar = document.querySelector(
      'meta[name="apple-mobile-web-app-status-bar-style"]'
    );
    if (appleStatusBar) {
      // Determinar si usar black o black-translucent basado en el color
      const brightness = getBrightness(themeColor);
      appleStatusBar.setAttribute(
        "content",
        brightness > 128 ? "default" : "black-translucent"
      );
    }
  }, [pathname]);

  return null; // Este componente no renderiza nada
}

// Helper para calcular brillo de un color hex
function getBrightness(hexColor: string): number {
  // Remover #
  const hex = hexColor.replace("#", "");

  // Convertir a RGB
  const r = parseInt(hex.substr(0, 2), 16);
  const g = parseInt(hex.substr(2, 2), 16);
  const b = parseInt(hex.substr(4, 2), 16);

  // Calcular brillo (fórmula de luminancia)
  return (r * 299 + g * 587 + b * 114) / 1000;
}
