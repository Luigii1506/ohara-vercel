"use client";

import { create } from "zustand";
import { track } from "@vercel/analytics";
import { timeZoneHeaders } from "@/lib/time/localZone";
import { cleanTopics, PUSH_TOPICS, type PushTopic } from "@/lib/push/rules";

/**
 * Notificaciones en el navegador (reglas puras en lib/push/rules.ts, servidor en lib/push/). Un solo estado para el
 * menú, el perfil y el aviso «¿Te avisamos?».
 *
 *   unconfigured = faltan las llaves VAPID en el build (todo se esconde)
 *   unsupported  = este navegador no tiene notificaciones
 *   needs-install = iPhone/iPad en Safari (o Chrome) sin instalar: en iOS solo llegan a la app instalada
 *   denied        = las bloqueó en el navegador (ya no se le puede volver a preguntar; se cambia en sus ajustes)
 *   ready         = se pueden activar / ya están activadas (`subscribed`)
 */

export type PushSupport = "loading" | "unconfigured" | "unsupported" | "needs-install" | "denied" | "ready";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
/** Último guardado en el servidor: `<cuenta|anon>:<día>` (se vuelve a guardar al cambiar de cuenta o una vez al día). */
const SYNC_KEY = "ohara-push-sync";

const safeTrack = (name: string, props?: Record<string, string>) => {
  try {
    track(name, props);
  } catch {
    /* sin analytics no pasa nada */
  }
};

function base64UrlToBytes(value: string): Uint8Array {
  const padded = `${value}${"=".repeat((4 - (value.length % 4)) % 4)}`.replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(padded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

const isIos = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/i.test(navigator.userAgent));

const hasPushApi = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** El service worker listo, sin esperar para siempre (en desarrollo o si falló el registro). */
async function registration(timeoutMs = 8000): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => window.setTimeout(() => resolve(null), timeoutMs)),
  ]);
}

async function postSubscription(sub: PushSubscription, body: Record<string, unknown>): Promise<{ topics: PushTopic[]; hasAccount: boolean } | null> {
  const lang = document.documentElement.lang?.startsWith("en") ? "en" : "es";
  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...timeZoneHeaders() },
    body: JSON.stringify({ subscription: sub.toJSON(), standalone: isStandalone(), lang, ...body }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { topics?: unknown; hasAccount?: boolean };
  return { topics: cleanTopics(data.topics) ?? [], hasAccount: Boolean(data.hasAccount) };
}

const today = () => new Date().toISOString().slice(0, 10);

type PushState = {
  support: PushSupport;
  standalone: boolean;
  subscribed: boolean;
  topics: PushTopic[];
  busy: boolean;
  /** Qué falló (la página lo dice en su idioma). */
  error: "enable" | "save" | null;
  /** El aviso «¿Te avisamos?» (auto = salió solo; manual = desde el menú). */
  promptOpen: boolean;
  promptMode: "auto" | "manual";
  init: () => Promise<void>;
  /** Guarda la suscripción con la cuenta actual (al cambiar de sesión y una vez al día). */
  sync: (userKey: string) => Promise<void>;
  /** OJO: llamarlo DIRECTO desde el toque (Safari pide el permiso solo dentro del gesto). */
  enable: (topics?: PushTopic[]) => Promise<boolean>;
  disable: () => Promise<void>;
  setTopic: (topic: PushTopic, on: boolean) => Promise<void>;
  openPrompt: (mode?: "auto" | "manual") => void;
  closePrompt: () => void;
};

let started = false;

export const usePush = create<PushState>((set, get) => ({
  support: "loading",
  standalone: false,
  subscribed: false,
  topics: PUSH_TOPICS,
  busy: false,
  error: null,
  promptOpen: false,
  promptMode: "manual",

  init: async () => {
    if (started || typeof window === "undefined") return;
    started = true;
    const standalone = isStandalone();
    set({ standalone });
    if (!VAPID_PUBLIC_KEY) return set({ support: "unconfigured" });
    if (!hasPushApi()) return set({ support: isIos() && !standalone ? "needs-install" : "unsupported" });
    if (Notification.permission === "denied") return set({ support: "denied" });
    set({ support: "ready" });
    const reg = await registration();
    const sub = await reg?.pushManager.getSubscription().catch(() => null);
    set({ subscribed: Boolean(sub) && Notification.permission === "granted" });
  },

  sync: async (userKey) => {
    if (get().support !== "ready") return;
    const reg = await registration();
    const sub = await reg?.pushManager.getSubscription().catch(() => null);
    if (!sub || Notification.permission !== "granted") return;
    const stamp = `${userKey}:${today()}`;
    try {
      if (window.localStorage.getItem(SYNC_KEY) === stamp) return;
    } catch {
      /* sin almacenamiento: guarda cada vez */
    }
    const saved = await postSubscription(sub, {}).catch(() => null);
    if (!saved) return;
    set({ subscribed: true, topics: saved.topics });
    try {
      window.localStorage.setItem(SYNC_KEY, stamp);
    } catch {
      /* nada */
    }
  },

  enable: async (topics) => {
    if (!hasPushApi() || !VAPID_PUBLIC_KEY) return false;
    set({ busy: true, error: null });
    try {
      // Primero el permiso, sin esperar nada antes (Safari lo pide solo dentro del toque).
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        set({ busy: false, support: permission === "denied" ? "denied" : get().support });
        safeTrack("push_permission", { result: permission });
        return false;
      }
      const reg = await registration(15_000);
      if (!reg) throw new Error("sw");
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(VAPID_PUBLIC_KEY) as BufferSource }));
      const saved = await postSubscription(sub, topics ? { topics } : {});
      if (!saved) throw new Error("save");
      // El aviso se queda abierto: ahora enseña los interruptores («Activadas»).
      set({ subscribed: true, topics: saved.topics, busy: false, support: "ready" });
      safeTrack("push_enabled", { standalone: String(isStandalone()) });
      return true;
    } catch {
      set({ busy: false, error: "enable" });
      return false;
    }
  },

  disable: async () => {
    set({ busy: true, error: null });
    try {
      const reg = await registration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push/unsubscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        }).catch(() => undefined);
        await sub.unsubscribe().catch(() => undefined);
      }
      set({ subscribed: false, busy: false });
      safeTrack("push_disabled");
    } catch {
      set({ busy: false, error: "save" });
    }
  },

  setTopic: async (topic, on) => {
    const previous = get().topics;
    const next = on ? Array.from(new Set([...previous, topic])) : previous.filter((t) => t !== topic);
    set({ topics: next, error: null });
    try {
      const reg = await registration();
      const sub = await reg?.pushManager.getSubscription();
      if (!sub) throw new Error("sin suscripción");
      const saved = await postSubscription(sub, { topics: next });
      if (!saved) throw new Error("save");
      set({ topics: saved.topics });
    } catch {
      set({ topics: previous, error: "save" });
    }
  },

  openPrompt: (mode = "manual") => set({ promptOpen: true, promptMode: mode }),
  closePrompt: () => set({ promptOpen: false }),
}));
