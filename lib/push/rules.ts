/**
 * Notificaciones push de la PWA: reglas PURAS (sin base ni navegador), compartidas por el servidor y la página.
 * Dueño 2026-12-24: v1 = mensajes escritos en Studio + recordatorio de Berries por reclamar. Cualquiera puede
 * activarlas; lo personal (Berries) solo llega con cuenta. El permiso se pide en el momento justo, nunca al entrar.
 */

export type PushTopic = "news" | "berries";
export const PUSH_TOPICS: PushTopic[] = ["news", "berries"];
export type PushDevice = "ios" | "android" | "desktop";
export type PushAudience = "all" | "accounts" | "test";

export const TITLE_MAX = 60;
export const BODY_MAX = 180;

/** Lo que viaja al service worker (worker/index.ts lo pinta). */
export type PushPayload = {
  title: string;
  body: string;
  /** Ruta de Ohara que abre al tocarla (siempre relativa). */
  url: string;
  image?: string | null;
  /** Misma etiqueta = la nueva reemplaza a la anterior en el teléfono. */
  tag?: string;
  /** Campaña (para contar quién la abrió). */
  c?: number;
};

/**
 * Solo los servicios de notificaciones de verdad: el servidor manda un POST a esta URL, así que nadie puede registrar
 * una URL cualquiera (Google = Chrome/Android/Samsung/Edge nuevo, Mozilla = Firefox, Apple = Safari/iPhone, Microsoft).
 */
const PUSH_HOST_RE = /^([a-z0-9-]+\.)*(fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/i;

export function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1000) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && PUSH_HOST_RE.test(url.hostname);
  } catch {
    return false;
  }
}

/** Llave de navegador en base64url (p256dh ~87 letras, auth ~22). */
export const isPushKey = (value: unknown, max = 200): value is string =>
  typeof value === "string" && value.length >= 16 && value.length <= max && /^[A-Za-z0-9_-]+=*$/.test(value);

export function cleanTopics(value: unknown): PushTopic[] | null {
  if (!Array.isArray(value)) return null;
  return PUSH_TOPICS.filter((topic) => value.includes(topic));
}

export function deviceOf(ua: string): PushDevice {
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

/**
 * A dónde lleva la notificación: solo rutas de Ohara («/tienda», «/perfil#ganar»). Un link completo de oharatcg.com
 * se vuelve ruta; cualquier otro sitio = null (nadie manda a la gente fuera de Ohara por error).
 */
export function cleanPushUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw) return "/";
  try {
    const url = new URL(raw, "https://www.oharatcg.com");
    if (!/(^|\.)oharatcg\.com$/i.test(url.hostname)) return null;
    const path = `${url.pathname}${url.search}${url.hash}`;
    return path.startsWith("/") && !path.startsWith("//") ? path.slice(0, 300) : null;
  } catch {
    return null;
  }
}

/** Imagen grande (solo Android y computadora): https y nada más. */
export function cleanPushImage(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" ? url.toString().slice(0, 500) : null;
  } catch {
    return null;
  }
}

/** El texto que le toca a cada teléfono: inglés si lo tiene en inglés y el mensaje trae versión en inglés. */
export function messageFor(
  lang: string,
  msg: { title: string; body: string; titleEn?: string | null; bodyEn?: string | null },
): { title: string; body: string } {
  if (lang === "en" && msg.titleEn?.trim() && msg.bodyEn?.trim()) return { title: msg.titleEn.trim(), body: msg.bodyEn.trim() };
  return { title: msg.title.trim(), body: msg.body.trim() };
}

// ─────────────── Recordatorio de Berries ───────────────

/** A qué hora de CADA quien sale el recordatorio normal (18:00–20:59) y el urgente (9:00–21:59). */
export const BERRY_HOURS = { from: 18, to: 20 } as const;
export const BERRY_URGENT_HOURS = { from: 9, to: 21 } as const;
/** Lives por perderse: urgente si les quedan ≤ 12 h. */
export const BERRY_URGENT_MS = 12 * 60 * 60 * 1000;

export type BerryPending = {
  linked: boolean;
  total: number;
  items: { kind: "daily" | "lives" | "link" | "address"; amount: number; count?: number; until?: string | null }[];
};

export type BerryReminder = { urgent: boolean; title: string; body: string };

/**
 * Máximo UNA al día por persona (eso lo cuida la llave `berries:<userId>:<día>`). Sale en la tarde de su hora; si
 * sus lives se pierden en ≤ 12 h, sale desde la mañana. Nunca dice cuánto valen en pesos (regla de Berries).
 */
export function berryReminder(pending: BerryPending, localHour: number, now: number, lang: string): BerryReminder | null {
  if (!pending.linked || pending.total <= 0) return null;
  const en = lang === "en";
  const lives = pending.items.find((item) => item.kind === "lives" && item.amount > 0);
  const untilMs = lives?.until ? Date.parse(lives.until) : NaN;
  const leftMs = Number.isFinite(untilMs) ? untilMs - now : Infinity;
  const urgent = Boolean(lives) && leftMs > 0 && leftMs <= BERRY_URGENT_MS;
  const inWindow = (w: { from: number; to: number }) => localHour >= w.from && localHour <= w.to;
  if (!(urgent ? inWindow(BERRY_URGENT_HOURS) : inWindow(BERRY_HOURS))) return null;

  if (urgent && lives) {
    const hours = Math.max(1, Math.ceil(leftMs / 3_600_000));
    const n = lives.count ?? 1;
    return {
      urgent: true,
      title: en ? "Your Berries expire soon ⏳" : "Tus Berries se pierden pronto ⏳",
      body: en
        ? `You have +${lives.amount} ฿ from ${n} ${n === 1 ? "live" : "lives"} to claim. They expire in ${hours} h.`
        : `Tienes +${lives.amount} ฿ de ${n} ${n === 1 ? "live" : "lives"} por reclamar. Se pierden en ${hours} h.`,
    };
  }
  const parts = pending.items.map((item) => {
    if (item.kind === "daily") return en ? `Today +${item.amount}` : `Hoy +${item.amount}`;
    if (item.kind === "lives") {
      const n = item.count ?? 1;
      return `${n} ${n === 1 ? "live" : "lives"} +${item.amount}`;
    }
    if (item.kind === "link") return en ? `Linking +${item.amount}` : `Vincular +${item.amount}`;
    return en ? `Address +${item.amount}` : `Dirección +${item.amount}`;
  });
  return {
    urgent: false,
    title: en ? `You have +${pending.total} ฿ to claim` : `Tienes +${pending.total} ฿ por reclamar`,
    body: `${parts.join(" · ")}. ${en ? "Claim them in your profile." : "Reclámalos en tu perfil."}`,
  };
}

/** Hora (0–23) en una zona horaria. */
export function hourIn(timeZone: string, at: Date | number = Date.now()): number {
  const text = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).format(at);
  const hour = Number.parseInt(text, 10);
  return Number.isFinite(hour) ? hour % 24 : 12;
}

// ─────────────── Cuándo se ofrece activarlas solo ───────────────

export type PushPromptMemory = { dismissals: number; lastDismissAt: number | null; lastShownAt: number | null };
export const emptyPromptMemory = (): PushPromptMemory => ({ dismissals: 0, lastDismissAt: null, lastShownAt: null });

export function parsePromptMemory(raw: string | null): PushPromptMemory {
  if (!raw) return emptyPromptMemory();
  try {
    const r = JSON.parse(raw) as Record<string, unknown>;
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
    return { dismissals: num(r.dismissals) ?? 0, lastDismissAt: num(r.lastDismissAt), lastShownAt: num(r.lastShownAt) };
  } catch {
    return emptyPromptMemory();
  }
}

const DAY = 24 * 60 * 60 * 1000;
/** «Ahora no» = 7 días; el 2.º = 30 días; al 3.º ya no se ofrece solo (sigue en el menú y el perfil). */
export const PUSH_COOLDOWN_DAYS = [7, 30] as const;
export const PUSH_MAX_DISMISSALS = 3;
/** Tiempo con la app a la vista antes de ofrecerlas. */
export const PUSH_PROMPT_WAIT_MS = 15_000;

export type PushPromptInput = {
  memory: PushPromptMemory;
  /** Abierta como app instalada (en iPhone es la ÚNICA forma de recibirlas). */
  standalone: boolean;
  /** Permiso del navegador. Solo se ofrece con "default": un «no» del navegador es para siempre. */
  permission: NotificationPermission | "unsupported";
  subscribed: boolean;
  quietPath: boolean;
  shownThisSession: boolean;
  activeMs: number;
  now: number;
};

export type PushPromptDecision = { show: true } | { show: false; retry: boolean };

/** Solo dentro de la app instalada (el «momento justo»: ya decidió quedarse con Ohara). */
export function shouldOfferPush(input: PushPromptInput): PushPromptDecision {
  const { memory, now } = input;
  if (input.permission !== "default" || input.subscribed || !input.standalone) return { show: false, retry: false };
  if (input.shownThisSession) return { show: false, retry: false };
  if (memory.dismissals >= PUSH_MAX_DISMISSALS) return { show: false, retry: false };
  if (memory.dismissals > 0 && memory.lastDismissAt) {
    const days = PUSH_COOLDOWN_DAYS[Math.min(memory.dismissals, PUSH_COOLDOWN_DAYS.length) - 1];
    if (now - memory.lastDismissAt < days * DAY) return { show: false, retry: false };
  }
  if (input.quietPath) return { show: false, retry: true };
  if (input.activeMs < PUSH_PROMPT_WAIT_MS) return { show: false, retry: true };
  return { show: true };
}
