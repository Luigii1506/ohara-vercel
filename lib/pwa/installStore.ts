"use client";

import { create } from "zustand";
import { track } from "@vercel/analytics";
import { detectDevice, emptyMemory, parseMemory, type DeviceInfo, type InstallMemory } from "@/lib/pwa/install";
import { INSTALL_MEMORY_KEY as MEMORY_KEY } from "@/lib/pwa/installScript";

/**
 * Estado de «Instalar la app» en el navegador (reglas puras en lib/pwa/install.ts).
 *
 * El evento `beforeinstallprompt` (Android / Chrome de computadora) sale UNA vez por carga y puede llegar antes de que
 * React monte: un script en <head> (`PWA_INSTALL_SCRIPT`) lo guarda en `window.__ohInstallPrompt` y aquí se recoge.
 * Al guardarlo se evita la barrita automática de Chrome: el aviso sale cuando Ohara decide (installPolicy).
 */

export type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    __ohInstallPrompt?: InstallPromptEvent | null;
  }
}



export function readInstallMemory(): InstallMemory {
  try {
    return parseMemory(window.localStorage.getItem(MEMORY_KEY));
  } catch {
    return emptyMemory();
  }
}
export function writeInstallMemory(patch: Partial<InstallMemory>) {
  try {
    const next = { ...readInstallMemory(), ...patch };
    window.localStorage.setItem(MEMORY_KEY, JSON.stringify(next));
    return next;
  } catch {
    return { ...emptyMemory(), ...patch };
  }
}

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  window.matchMedia("(display-mode: fullscreen)").matches ||
  window.matchMedia("(display-mode: minimal-ui)").matches ||
  (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

type SheetMode = "auto" | "manual";

type InstallState = {
  ready: boolean;
  device: DeviceInfo | null;
  /** Abierta como app ahora mismo. */
  standalone: boolean;
  /** El navegador ofrece instalar con un toque. */
  canPrompt: boolean;
  /** Ya la instaló (en este navegador o el navegador lo sabe por `getInstalledRelatedApps`). */
  installed: boolean;
  open: boolean;
  mode: SheetMode;
  /** Se acaba de instalar: aviso «¡Listo!». */
  justInstalled: boolean;
  init: () => void;
  openSheet: (mode?: SheetMode) => void;
  closeSheet: () => void;
  promptInstall: () => Promise<"accepted" | "dismissed" | "unavailable">;
  clearJustInstalled: () => void;
};

let started = false;

const safeTrack = (name: string, props?: Record<string, string>) => {
  try {
    track(name, props);
  } catch {
    /* sin analytics no pasa nada */
  }
};

export const usePwaInstall = create<InstallState>((set, get) => ({
  ready: false,
  device: null,
  standalone: false,
  canPrompt: false,
  installed: false,
  open: false,
  mode: "manual",
  justInstalled: false,

  init: () => {
    if (started || typeof window === "undefined") return;
    started = true;
    const device = detectDevice(navigator.userAgent, navigator.maxTouchPoints > 1);
    const standalone = isStandalone();
    let memory = readInstallMemory();
    // Se abrió como app = la tiene instalada (también si la instaló antes de que existiera este registro).
    if (standalone && !memory.installedAt) memory = writeInstallMemory({ installedAt: Date.now() });
    set({ ready: true, device, standalone, installed: Boolean(memory.installedAt), canPrompt: Boolean(window.__ohInstallPrompt) });

    window.addEventListener("oh-install-ready", () => set({ canPrompt: Boolean(window.__ohInstallPrompt) }));
    // Por si el script de <head> no corrió (no debería): también se escucha aquí.
    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      window.__ohInstallPrompt = event as InstallPromptEvent;
      set({ canPrompt: true });
    });
    window.addEventListener("oh-installed", () => {
      set({ installed: true, canPrompt: false, justInstalled: true, open: false });
      safeTrack("pwa_installed", { platform: get().device?.platform ?? "unknown" });
    });
    window.matchMedia("(display-mode: standalone)").addEventListener?.("change", (e) => {
      if (e.matches) {
        writeInstallMemory({ installedAt: readInstallMemory().installedAt ?? Date.now() });
        set({ standalone: true, installed: true, open: false });
      }
    });
    // Chrome sabe si la PWA de este sitio ya está instalada (manifest → related_applications «webapp»).
    const nav = navigator as Navigator & { getInstalledRelatedApps?: () => Promise<unknown[]> };
    if (!standalone && nav.getInstalledRelatedApps) {
      nav
        .getInstalledRelatedApps()
        .then((apps) => {
          if (apps.length) set({ installed: true });
        })
        .catch(() => undefined);
    }
  },

  openSheet: (mode = "manual") => {
    set({ open: true, mode });
    if (mode === "auto") writeInstallMemory({ lastShownAt: Date.now() });
    safeTrack("pwa_install_sheet", { mode, platform: get().device?.platform ?? "unknown" });
  },

  closeSheet: () => {
    const { mode, open, installed } = get();
    if (!open) return;
    set({ open: false });
    // Solo cuenta como «Ahora no» el aviso que salió solo (abrirlo desde el menú y cerrarlo no castiga).
    if (mode === "auto" && !installed) {
      const memory = readInstallMemory();
      writeInstallMemory({ dismissals: memory.dismissals + 1, lastDismissAt: Date.now() });
      safeTrack("pwa_install_dismissed", { platform: get().device?.platform ?? "unknown" });
    }
  },

  promptInstall: async () => {
    const event = window.__ohInstallPrompt;
    if (!event) return "unavailable";
    // Un evento solo se puede usar UNA vez: se suelta antes de preguntar.
    window.__ohInstallPrompt = null;
    set({ canPrompt: false });
    try {
      await event.prompt();
      const { outcome } = await event.userChoice;
      safeTrack("pwa_install_prompt", { outcome, platform: get().device?.platform ?? "unknown" });
      if (outcome === "accepted") {
        writeInstallMemory({ installedAt: Date.now() });
        set({ installed: true, open: false, justInstalled: true });
      }
      return outcome;
    } catch {
      return "unavailable";
    }
  },

  clearJustInstalled: () => set({ justInstalled: false }),
}));
