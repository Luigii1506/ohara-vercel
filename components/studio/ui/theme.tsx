"use client";

import * as React from "react";

/**
 * Modo de Ohara Studio: «Marfil» (claro, por defecto) o «Noche» (oscuro).
 * El color vive en variables CSS de `[data-studio]` (app/globals.css); el modo solo cambia
 * `data-studio-theme`. Ver docs/STUDIO_DESIGN_SYSTEM.md §2 y §10.
 */
export type StudioThemeChoice = "marfil" | "noche" | "sistema";
export type StudioThemeMode = "marfil" | "noche";

export const STUDIO_THEME_KEY = "ohara-studio-theme";

/** Corre antes de pintar (script en línea de app/studio/layout.tsx): sin parpadeo. */
export const STUDIO_THEME_SCRIPT =
  `try{var t=localStorage.getItem("${STUDIO_THEME_KEY}")||"marfil";` +
  `if(t==="sistema")t=matchMedia("(prefers-color-scheme: dark)").matches?"noche":"marfil";` +
  `if(t!=="noche")t="marfil";` +
  `document.currentScript.parentElement.setAttribute("data-studio-theme",t)}catch(e){}`;

function readChoice(): StudioThemeChoice {
  try {
    const v = window.localStorage.getItem(STUDIO_THEME_KEY);
    return v === "noche" || v === "sistema" ? v : "marfil";
  } catch {
    return "marfil";
  }
}

function systemDark(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function resolve(choice: StudioThemeChoice): StudioThemeMode {
  if (choice === "sistema") return systemDark() ? "noche" : "marfil";
  return choice;
}

type Ctx = {
  choice: StudioThemeChoice;
  mode: StudioThemeMode;
  setChoice: (c: StudioThemeChoice) => void;
  toggle: () => void;
};

const StudioThemeContext = React.createContext<Ctx | null>(null);

/** Aplica el modo a la raíz de Studio y a <body> (para los portales: menús, diálogos, cajones). */
function apply(mode: StudioThemeMode, animate: boolean, bodyClass?: string) {
  if (bodyClass) document.body.classList.add(...bodyClass.split(/\s+/).filter(Boolean));
  const targets = [document.body, ...Array.from(document.querySelectorAll<HTMLElement>("[data-studio-root]"))];
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fade = animate && !reduce;
  for (const el of targets) {
    if (fade) el.classList.add("st-theme-fade");
    el.setAttribute("data-studio", "");
    el.setAttribute("data-studio-theme", mode);
  }
  if (fade) window.setTimeout(() => targets.forEach((el) => el.classList.remove("st-theme-fade")), 260);
}

export function StudioThemeProvider({ children, fontClass }: { children: React.ReactNode; fontClass?: string }) {
  const [choice, setChoiceState] = React.useState<StudioThemeChoice>("marfil");
  const [mode, setMode] = React.useState<StudioThemeMode>("marfil");
  const ready = React.useRef(false);

  React.useLayoutEffect(() => {
    const c = readChoice();
    const m = resolve(c);
    setChoiceState(c);
    setMode(m);
    apply(m, false, fontClass);
    ready.current = true;
    return () => {
      document.body.removeAttribute("data-studio");
      document.body.removeAttribute("data-studio-theme");
      if (fontClass) document.body.classList.remove(...fontClass.split(/\s+/).filter(Boolean));
    };
  }, [fontClass]);

  React.useEffect(() => {
    if (choice !== "sistema") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      const m: StudioThemeMode = mq.matches ? "noche" : "marfil";
      setMode(m);
      apply(m, true);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [choice]);

  const setChoice = React.useCallback((c: StudioThemeChoice) => {
    try {
      window.localStorage.setItem(STUDIO_THEME_KEY, c);
    } catch {
      /* sin almacenamiento: solo esta visita */
    }
    const m = resolve(c);
    setChoiceState(c);
    setMode(m);
    apply(m, ready.current);
  }, []);

  const toggle = React.useCallback(() => setChoice(mode === "noche" ? "marfil" : "noche"), [mode, setChoice]);

  const value = React.useMemo(() => ({ choice, mode, setChoice, toggle }), [choice, mode, setChoice, toggle]);
  return <StudioThemeContext.Provider value={value}>{children}</StudioThemeContext.Provider>;
}

export function useStudioTheme(): Ctx {
  const ctx = React.useContext(StudioThemeContext);
  if (!ctx) {
    return { choice: "marfil", mode: "marfil", setChoice: () => {}, toggle: () => {} };
  }
  return ctx;
}
