import { SHOP_TZ } from "@/lib/time/shopZone";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { PALMSTREET_SELLER_ID } from "@/lib/live-stream/vips";
import { ASSISTANT_NAME, ASSISTANT_VOICE_USERNAME } from "./types";

/**
 * Lectura del chat guardado (LiveStreamEvent) para el asistente: filtra el
 * ruido de los juegos (mensajes que solo son números), a quien pidió
 * "!olvidame" y el live de prueba local.
 */

export type ChatLine = {
  id: number;
  at: Date;
  liveId: string | null;
  /** speech = lo que Ohara dijo en voz en el stream (transcrito). */
  kind: "chat" | "purchase" | "speech";
  /** Solo speech: "assistant" = Ohara leyó en voz una respuesta de la IA. */
  voice?: "owner" | "assistant";
  username: string;
  userId: string | null;
  text: string;
};

const squashName = (value: string) => value.toLowerCase().replace(/[^a-z0-9ñ]/g, "");
const ASSISTANT_KEY = squashName(ASSISTANT_NAME);

/** ¿El mensaje le habla al asistente? ("Ohara chan", "ohara-chan", "@OharaChan"…) */
export const mentionsAssistant = (text: string | null | undefined) =>
  Boolean(ASSISTANT_KEY && text && squashName(text).includes(ASSISTANT_KEY));

/** El dueño del stream escribe desde la cuenta de la tienda. */
export const isOwner = (userId: string | null | undefined) => Boolean(userId && userId === PALMSTREET_SELLER_ID);

export const viewerKeyOf = (row: { userId: string | null; username: string | null }) =>
  row.userId ? row.userId : `name:${(row.username ?? "").trim().replace(/^@+/, "").toLowerCase()}`;

// Construidas con RegExp() porque el target de TS no acepta el flag /u literal.
const NOISE_RE = new RegExp("^[\\d\\s\\p{P}\\p{S}]+$", "u");
const EMOJI_RE = new RegExp("\\p{Extended_Pictographic}", "u");

export const SHIPPING_CODE_RE = /^\s*!\s*env[ií]o\b/i;
/** «!cuenta 123456»: código para vincular su cuenta de Ohara (lib/profile/link.ts); no es plática. */
export const ACCOUNT_CODE_LINE_RE = /^\s*!\s*cuenta\b/i;

/** Solo números/puntuación (picks de juegos, votos) o una letra: no aporta. */
export const isNoise = (text: string | null | undefined) => {
  const t = (text ?? "").trim();
  return t.length < 2 || (NOISE_RE.test(t) && !EMOJI_RE.test(t));
};

/** Condición SQL equivalente (aprox.) para contar mensajes con contenido. */
export const MEANINGFUL_SQL = Prisma.sql`length(btrim(e.text)) >= 2 and e.text !~ '^[0-9[:space:][:punct:]]+$'`;

export const NOT_SANDBOX_SQL = Prisma.sql`coalesce(e."liveId", '') <> ${LIVE_SANDBOX_LIVE_ID}`;

/** viewerKeys que pidieron no ser recordados. */
export async function optOutKeys(platform: string): Promise<Set<string>> {
  const rows = await prisma.liveViewer.findMany({ where: { platform, optOut: true }, select: { viewerKey: true } });
  return new Set(rows.map((r) => r.viewerKey));
}

const formatterDay = new Intl.DateTimeFormat("es-MX", {
  timeZone: SHOP_TZ,
  day: "numeric",
  month: "short",
});
const formatterTime = new Intl.DateTimeFormat("es-MX", {
  timeZone: SHOP_TZ,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** "hace 3 min", "hace 2 h", o "9 dic" si es de otro día. */
export function ago(date: Date, now = new Date()) {
  const min = Math.max(0, Math.round((now.getTime() - date.getTime()) / 60000));
  if (min < 1) return "ahorita";
  if (min < 60) return `hace ${min} min`;
  if (min < 12 * 60) return `hace ${Math.round(min / 60)} h`;
  return formatterDay.format(date);
}

export const clock = (date: Date) => formatterTime.format(date);
export const dayLabel = (date: Date) => formatterDay.format(date);

export const at = (name: string) => `@${name.replace(/^@+/, "")}`;

/** Tipos de evento que lee el asistente: chat, compras y la voz de Ohara. */
export const ASSISTANT_EVENT_KINDS = ["chat", "purchase", "speech"];

/** Una línea para la IA (con id para citar de dónde salió algo). */
export function lineForModel(line: ChatLine) {
  if (line.kind === "speech") {
    const text = line.text.replace(/\s+/g, " ").slice(0, 400);
    return line.voice === "assistant"
      ? `#${line.id} ${clock(line.at)} 🤖 ${ASSISTANT_NAME} (respuesta de la IA que OHARA leyó en voz): ${text}`
      : `#${line.id} ${clock(line.at)} 🎙️ OHARA (en voz): ${text}`;
  }
  const who = isOwner(line.userId) ? "OHARA (el dueño)" : at(line.username);
  const text = line.text.replace(/\s+/g, " ").slice(0, 280);
  return line.kind === "purchase"
    ? `#${line.id} ${clock(line.at)} 🛒 ${who} compró: ${text}`
    : `#${line.id} ${clock(line.at)} ${who}: ${text}`;
}

/** Una línea para Muse (sin ids). */
export function lineForMuse(line: ChatLine, now = new Date()) {
  // Para Muse, "tú" es el asistente (Ohara chan); Ohara es Ohara.
  if (line.kind === "speech") {
    const text = line.text.replace(/\s+/g, " ").slice(0, 300);
    return line.voice === "assistant"
      ? `[${ago(line.at, now)}] 🤖 tú (${ASSISTANT_NAME}; Ohara leyó tu respuesta en voz): ${text}`
      : `[${ago(line.at, now)}] 🎙️ Ohara (en voz): ${text}`;
  }
  const who = isOwner(line.userId) ? "Ohara (en el chat)" : at(line.username);
  const text = line.text.replace(/\s+/g, " ").slice(0, 240);
  return line.kind === "purchase" ? `[${ago(line.at, now)}] 🛒 ${who} compró ${text}` : `[${ago(line.at, now)}] ${who}: ${text}`;
}

type EventRow = {
  id: number;
  createdAt: Date;
  liveId: string | null;
  kind: string;
  username: string | null;
  userId: string | null;
  text: string | null;
};

export function toLines(rows: EventRow[], optOut: Set<string>, { keepNoise = false } = {}): ChatLine[] {
  const lines: ChatLine[] = [];
  for (const row of rows) {
    if (row.kind === "speech") {
      if (row.text?.trim()) {
        const voice = row.username === ASSISTANT_VOICE_USERNAME ? ("assistant" as const) : ("owner" as const);
        lines.push({ id: row.id, at: row.createdAt, liveId: row.liveId, kind: "speech", voice, username: "OHARA", userId: row.userId, text: row.text.trim() });
      }
      continue;
    }
    if (row.kind !== "chat" && row.kind !== "purchase") continue;
    if (!row.username) continue;
    if (optOut.has(viewerKeyOf(row))) continue;
    const text = row.text ?? "";
    if (row.kind === "chat" && !keepNoise && isNoise(text)) continue;
    // "!envio 1234": código para confirmar una dirección de envío; no es plática.
    if (row.kind === "chat" && SHIPPING_CODE_RE.test(text)) continue;
    if (row.kind === "chat" && ACCOUNT_CODE_LINE_RE.test(text)) continue;
    lines.push({
      id: row.id,
      at: row.createdAt,
      liveId: row.liveId,
      kind: row.kind,
      username: row.username,
      userId: row.userId,
      text: text || "(compra)",
    });
  }
  // La voz llega unos segundos después de dicha (con hora anterior a su id): por hora.
  return lines.sort((a, b) => a.at.getTime() - b.at.getTime() || a.id - b.id);
}

export const EVENT_SELECT = {
  id: true,
  createdAt: true,
  liveId: true,
  kind: true,
  username: true,
  userId: true,
  text: true,
} as const;

/** Muestra pareja de N elementos (conserva el orden). */
export function evenSample<T>(items: T[], max: number): T[] {
  if (items.length <= max) return items;
  const step = items.length / max;
  return Array.from({ length: max }, (_, i) => items[Math.floor(i * step)]);
}
