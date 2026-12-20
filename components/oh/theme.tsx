"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

/**
 * Modo claro «Marfil» / oscuro «Noche» de la web pública (docs/DESIGN_NOIR_ORO.md §6).
 * La preferencia vive en localStorage["ohara-theme"]: "marfil" | "noche" | "system" (por defecto).
 * THEME_SCRIPT corre en <head> ANTES de pintar (sin parpadeo); ThemeProvider lo mantiene al día.
 */

import { THEME_COLOR, THEME_KEY, type ThemeMode, type ThemePref } from "@/components/oh/themeScript";

export { THEME_COLOR, THEME_KEY, THEME_SCRIPT, type ThemeMode, type ThemePref } from "@/components/oh/themeScript";

type ThemeCtx = {
  pref: ThemePref;
  mode: ThemeMode;
  setPref: (pref: ThemePref) => void;
  toggle: () => void;
  /** La página está fija en Marfil (/admin): el botón de modo no se muestra. */
  paused: boolean;
};

const Ctx = createContext<ThemeCtx | null>(null);

const systemMode = (): ThemeMode =>
  typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches ? "noche" : "marfil";

function readPref(): ThemePref {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === "marfil" || value === "noche" ? value : "system";
  } catch {
    return "system";
  }
}

function apply(mode: ThemeMode, animate: boolean) {
  const root = document.documentElement;
  if (animate) {
    root.classList.add("oh-theme-fade");
    window.setTimeout(() => root.classList.remove("oh-theme-fade"), 300);
  }
  root.setAttribute("data-theme", mode);
  root.style.colorScheme = mode === "noche" ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[mode]);
}

/**
 * `paused`: la página se queda en Marfil sin cambiar la preferencia (/admin: herramientas internas que no siguen el
 * diseño nuevo). Al salir se vuelve a poner el modo elegido.
 */
export function ThemeProvider({ children, paused = false }: { children: React.ReactNode; paused?: boolean }) {
  // El script ya puso el modo: arrancar con lo que dice <html> para no cambiarlo al hidratar.
  const [pref, setPrefState] = useState<ThemePref>("system");
  const [mode, setMode] = useState<ThemeMode>("marfil");
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    const root = document.documentElement;
    if (paused) {
      root.removeAttribute("data-theme");
      root.style.colorScheme = "light";
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR.marfil);
      return;
    }
    const current = readPref();
    const currentMode = current === "system" ? systemMode() : current;
    if (root.getAttribute("data-theme") !== currentMode) apply(currentMode, false);
  }, [paused]);

  useEffect(() => {
    // Normalmente el script ya lo puso; si se llegó navegando desde Studio (sin script), ponerlo aquí.
    const initial = readPref();
    const initialMode = initial === "system" ? systemMode() : initial;
    setPrefState(initial);
    setMode(initialMode);
    if (!pausedRef.current && document.documentElement.getAttribute("data-theme") !== initialMode) apply(initialMode, false);
  }, []);

  // Con «system», seguir al sistema si cambia mientras la página está abierta.
  useEffect(() => {
    if (pref !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      const next = media.matches ? "noche" : "marfil";
      setMode(next);
      if (!pausedRef.current) apply(next, true);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [pref]);

  const setPref = useCallback((next: ThemePref) => {
    try {
      if (next === "system") localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, next);
    } catch {
      /* modo privado: solo esta visita */
    }
    const nextMode = next === "system" ? systemMode() : next;
    setPrefState(next);
    setMode(nextMode);
    if (!pausedRef.current) apply(nextMode, true);
  }, []);

  const toggle = useCallback(() => setPref(mode === "noche" ? "marfil" : "noche"), [mode, setPref]);

  const value = useMemo(() => ({ pref, mode, setPref, toggle, paused }), [pref, mode, setPref, toggle, paused]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme(): ThemeCtx {
  const ctx = useContext(Ctx);
  if (!ctx) return { pref: "system", mode: "marfil", setPref: () => undefined, toggle: () => undefined, paused: false };
  return ctx;
}
