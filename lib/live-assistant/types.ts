/** Memoria del asistente del live (Muse). Ver lib/live-assistant/README en AGENTS.md. */

export const ASSISTANT_PLATFORM = "palmstreet";

/** Cómo le dice el chat al asistente (el Muse Charm en el stream). */
export const ASSISTANT_NAME = process.env.LIVE_ASSISTANT_NAME || "Ohara chan";
/**
 * Voz guardada (kind "speech"): "OHARA" = lo que dijo Ohara; este usuario =
 * respuesta de la IA (Muse) que Ohara leyó en voz en el stream.
 */
export const ASSISTANT_VOICE_USERNAME = "OHARA_CHAN";

/** Perfil de un espectador armado por la IA con lo que ha escrito en el chat. */
export type LiveViewerProfile = {
  /** Quién es, en 1–2 frases. */
  summary: string;
  /** Cómo escribe / su energía en el chat. */
  vibe: string;
  likes: string[];
  collects: string[];
  catchphrases: string[];
  /** Material para echarle carrilla con cariño. */
  jokeMaterial: string[];
  moments: { text: string; eventId: number | null }[];
  /** Con quién se lleva en el chat (usuarios). */
  friends: string[];
  facts: { text: string; eventIds: number[] }[];
  /** Temas que NO tocar con esta persona. */
  avoid: string[];
};

export type LiveDigestQuestion = { eventId: number; username: string; question: string; at: string };
export type LiveDigestMoment = { eventId: number | null; usernames: string[]; text: string; at: string };

/** Datos del resumen vivo de un live. */
export type LiveDigestData = {
  /** Qué está pasando ahorita, en una frase. */
  now: string;
  mood: string;
  topics: string[];
  openQuestions: LiveDigestQuestion[];
  moments: LiveDigestMoment[];
};

export const LORE_KINDS = ["gag", "nickname", "moment", "fact"] as const;
export type LoreKind = (typeof LORE_KINDS)[number];
export const LORE_KIND_LABEL: Record<LoreKind, string> = {
  gag: "Chiste recurrente",
  nickname: "Apodo",
  moment: "Momento",
  fact: "Dato",
};

const strings = (value: unknown, max: number, len = 160) =>
  Array.isArray(value)
    ? value
        .map((v) => String(v ?? "").trim().slice(0, len))
        .filter(Boolean)
        .slice(0, max)
    : [];

const ids = (value: unknown, max = 5) =>
  Array.isArray(value)
    ? value.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0).slice(0, max)
    : [];

const text = (value: unknown, len: number) => String(value ?? "").trim().slice(0, len);

export function normalizeViewerProfile(raw: unknown): LiveViewerProfile | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  return {
    summary: text(r.summary, 400),
    vibe: text(r.vibe, 200),
    likes: strings(r.likes, 8),
    collects: strings(r.collects, 6),
    catchphrases: strings(r.catchphrases, 6),
    jokeMaterial: strings(r.jokeMaterial, 6, 220),
    moments: (Array.isArray(r.moments) ? r.moments : [])
      .map((m) => {
        const o = (m ?? {}) as Record<string, unknown>;
        const id = Number(o.eventId);
        return { text: text(o.text, 220), eventId: Number.isInteger(id) && id > 0 ? id : null };
      })
      .filter((m) => m.text)
      .slice(0, 8),
    friends: strings(r.friends, 8, 60),
    facts: (Array.isArray(r.facts) ? r.facts : [])
      .map((f) => {
        const o = (f ?? {}) as Record<string, unknown>;
        return { text: text(o.text, 220), eventIds: ids(o.eventIds) };
      })
      .filter((f) => f.text)
      .slice(0, 10),
    // El cumpleaños se guarda aparte (Customer.birthMonth/birthDay) y Muse SÍ felicita: fuera de «NO tocar» (dueño 2026-12-18).
    avoid: strings(r.avoid, 5).filter((item) => !/cumple|birthday/i.test(item)),
  };
}

export function normalizeDigestData(raw: unknown): LiveDigestData {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    now: text(r.now, 300),
    mood: text(r.mood, 120),
    topics: strings(r.topics, 8, 80),
    openQuestions: (Array.isArray(r.openQuestions) ? r.openQuestions : [])
      .map((q) => {
        const o = (q ?? {}) as Record<string, unknown>;
        return {
          eventId: Number(o.eventId) || 0,
          username: text(o.username, 120),
          question: text(o.question, 300),
          at: text(o.at, 40),
        };
      })
      .filter((q) => q.question)
      .slice(0, 12),
    moments: (Array.isArray(r.moments) ? r.moments : [])
      .map((m) => {
        const o = (m ?? {}) as Record<string, unknown>;
        const id = Number(o.eventId);
        return {
          eventId: Number.isInteger(id) && id > 0 ? id : null,
          usernames: strings(o.usernames, 6, 60),
          text: text(o.text, 300),
          at: text(o.at, 40),
        };
      })
      .filter((m) => m.text)
      .slice(-25),
  };
}
