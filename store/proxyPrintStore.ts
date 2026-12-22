import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  DEFAULT_PRINT_SETTINGS,
  sanitizeSettings,
  type ProxyPrintSettings,
} from "@/lib/print/proxyLayout";

/**
 * Ajustes de impresión de proxies (hoja, posición, espacio, escala, líneas de corte). Se guardan en ESTE navegador:
 * cada quien calibra su impresora una vez y ya queda (sin botón «Guardar»).
 */
interface ProxyPrintState {
  settings: ProxyPrintSettings;
  update: (patch: Partial<ProxyPrintSettings>) => void;
  reset: () => void;
}

export const useProxyPrintStore = create<ProxyPrintState>()(
  persist(
    (set, get) => ({
      settings: DEFAULT_PRINT_SETTINGS,
      update: (patch) => set({ settings: sanitizeSettings({ ...get().settings, ...patch }) }),
      reset: () => set({ settings: DEFAULT_PRINT_SETTINGS }),
    }),
    {
      name: "ohara-proxy-print-settings",
      version: 1,
      partialize: (state) => ({ settings: state.settings }),
      merge: (persisted, current) => ({
        ...current,
        settings: sanitizeSettings((persisted as { settings?: Partial<ProxyPrintSettings> } | undefined)?.settings),
      }),
    },
  ),
);

/** Una carta para imprimir (misma forma que `PrintableCard` de lib/print). */
export type ProxyPrintCard = {
  cardId: string | number;
  src: string;
  name: string;
  code: string;
  quantity: number;
  /** Imagen propia de la persona (solo en su navegador). */
  art?: { id: string; url: string } | null;
};

/**
 * Diálogo de impresión ÚNICO de la web (lo monta `ClientLayout`): /proxies y la cola de impresión lo abren con
 * `generateProxySheetPdf(cards, { language })`.
 */
interface ProxyPrintDialogState {
  open: boolean;
  cards: ProxyPrintCard[];
  language: "en" | "es";
  openDialog: (cards: ProxyPrintCard[], language: "en" | "es") => void;
  closeDialog: () => void;
}

export const useProxyPrintDialogStore = create<ProxyPrintDialogState>()((set) => ({
  open: false,
  cards: [],
  language: "en",
  openDialog: (cards, language) =>
    set({ open: true, cards: cards.filter((card) => card.quantity > 0), language }),
  closeDialog: () => set({ open: false }),
}));
