import { GoogleGenAI } from "@google/genai";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { sandboxLiveId } from "@/lib/live-stream/sandbox";
import { PALMSTREET_SELLER_ID } from "@/lib/live-stream/vips";
import { currentLive } from "./run";
import { ASSISTANT_PLATFORM } from "./types";

/**
 * Voz del dueño en el stream (/admin/live-voz): lo que dice Ohara, transcrito,
 * con su hora, junto al chat. Así el asistente sabe a qué le responde la gente.
 *
 * Se guarda como LiveStreamEvent `kind: "speech"` (source "mic"). `createdAt`
 * = cuando lo dijo + el retraso del stream (cuando el chat lo escuchó), para
 * que quede en la línea de tiempo justo antes de las reacciones del chat.
 * Las estadísticas y perfiles solo cuentan `chat`, así que esto no los toca.
 *
 * Dos motores (los elige la página):
 *  - "gemini": el audio viene al servidor y Gemini lo transcribe con la lista
 *    de usuarios como vocabulario (mejor calidad; ~US$0.25 por live de 4 h).
 *  - "whisper": Whisper corre en el navegador (gratis, privado) y solo llega
 *    el texto.
 */

export const SPEECH_KIND = "speech";
export const VOICE_ENGINES = ["gemini", "whisper"] as const;
export type VoiceEngine = (typeof VOICE_ENGINES)[number];

export const LIVE_VOICE_MODEL = process.env.LIVE_VOICE_MODEL || "gemini-3.5-flash-lite";
const P = ASSISTANT_PLATFORM;

/** Lo que Whisper (y a veces Gemini) "oye" en el silencio o el ruido. */
const HALLUCINATIONS = [
  /subt[ií]tulos? (realizados|por)/i,
  /amara\.org/i,
  /gracias por ver/i,
  /suscr[ií]bete/i,
  /^\[?(m[uú]sica|silencio|risas|aplausos|ruido|inaudible)\]?\.?$/i,
  /^(\.|…|-|\s)*$/,
];

/** Limpia y descarta transcripciones vacías o inventadas. */
export function cleanSpeech(text: string | null | undefined) {
  const clean = String(text ?? "")
    // Marcas que a veces mete Gemini junto a la voz ("[silencio] Ya te llegaron…").
    .replace(/\[(?:silencio|m[uú]sica|ruido|inaudible|risas?)\]/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 2000);
  if (clean.length < 2) return "";
  if (HALLUCINATIONS.some((re) => re.test(clean))) return "";
  // Whisper atorado: la misma palabra una y otra vez (">> >> >>", "no no no no…").
  const words = clean.toLowerCase().split(" ");
  if (words.length >= 8 && new Set(words).size / words.length < 0.2) return "";
  return clean;
}

// ─── Vocabulario para Gemini (usuarios + términos del stream) ──────────────
//
// Gemini no recuerda nada entre llamadas: la lista viaja con CADA frase, así
// que va corta. Quien escribe en este live (de quien más se habla) + los de
// siempre. Con 187 nombres eran ~1,100 tokens por frase (84 % del costo).

const TERMS = ["One Piece TCG", "Palmstreet", "Ohara chan", "alterna", "manga", "SP", "parallel", "líder", "DON!!", "break", "duelo", "VIP"];
const LIVE_NAMES = 45;
const REGULAR_NAMES = 25;
const vocabCache = new Map<string, { at: number; words: string[] }>();

export async function voiceVocabulary(liveId: string | null = null) {
  const cacheKey = liveId ?? "-";
  const cached = vocabCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 5 * 60 * 1000) return cached.words;

  const [inLive, regulars, optedOut] = await Promise.all([
    liveId
      ? prisma.liveStreamEvent.groupBy({
          by: ["username"],
          where: {
            platform: P,
            liveId,
            kind: "chat",
            username: { not: null },
            OR: [{ userId: null }, { userId: { not: PALMSTREET_SELLER_ID } }],
          },
          _count: { username: true },
          orderBy: { _count: { username: "desc" } },
          take: LIVE_NAMES + 10,
        })
      : Promise.resolve([]),
    prisma.liveViewer.findMany({
      where: { platform: P, optOut: false },
      orderBy: { messageCount: "desc" },
      take: REGULAR_NAMES,
      select: { username: true },
    }),
    prisma.liveViewer.findMany({ where: { platform: P, optOut: true }, select: { username: true } }),
  ]);

  const blocked = new Set(optedOut.map((v) => v.username.toLowerCase()));
  const names: string[] = [];
  const seen = new Set<string>();
  const add = (name: string | null | undefined, limit: number) => {
    const clean = String(name ?? "").trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key) || blocked.has(key) || names.length >= limit) return;
    seen.add(key);
    names.push(`@${clean}`);
  };
  inLive.forEach((row) => add(row.username, LIVE_NAMES));
  regulars.forEach((v) => add(v.username, LIVE_NAMES + REGULAR_NAMES));

  const words = [...names, ...TERMS];
  vocabCache.set(cacheKey, { at: Date.now(), words });
  return words;
}

// ─── Gemini ────────────────────────────────────────────────────────────────

let client: GoogleGenAI | null = null;
const geminiKey = () => process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || null;
export const geminiAvailable = () => Boolean(geminiKey());

export type Transcription = { text: string; inputTokens: number; outputTokens: number; model: string };

export async function transcribeWithGemini(wav: Buffer, liveId: string | null = null): Promise<Transcription> {
  const key = geminiKey();
  if (!key) throw new Error("Falta GEMINI_API_KEY");
  client ??= new GoogleGenAI({ apiKey: key });
  const vocab = await voiceVocabulary(liveId);
  const prompt = [
    "Transcribe palabra por palabra lo que dice la voz de este audio (español de México, un streamer abriendo sobres de One Piece TCG en vivo).",
    "Devuelve SOLO la transcripción, sin comillas, sin traducir, sin resumir y sin agregar nada.",
    "Si no hay voz clara (silencio, música, ruido), devuelve exactamente: [silencio]",
    "Si cuenta o dice varios números seguidos (poder de cartas, sumas), escríbelos separados por comas: 4, 8, 17, 21. Nunca pegados en un solo número.",
    "Nombres y palabras que pueden aparecer (escríbelos así): " + vocab.join(", "),
  ].join("\n");
  const response = await client.models.generateContent({
    model: LIVE_VOICE_MODEL,
    contents: [{ role: "user", parts: [{ text: prompt }, { inlineData: { mimeType: "audio/wav", data: wav.toString("base64") } }] }],
    // Los 2.x piensan si no se les dice; los 3.x lite no piensan y rechazan thinkingBudget.
    config: {
      temperature: 0,
      maxOutputTokens: 1024,
      ...(LIVE_VOICE_MODEL.startsWith("gemini-2") ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
    },
  });
  const usage = response.usageMetadata;
  return {
    text: cleanSpeech(response.text),
    inputTokens: usage?.promptTokenCount ?? 0,
    outputTokens: usage?.candidatesTokenCount ?? 0,
    model: LIVE_VOICE_MODEL,
  };
}

// ─── Guardar ───────────────────────────────────────────────────────────────

/** A qué live va la voz: el que está al aire (o el sandbox local). */
export async function voiceTarget() {
  const sandbox = sandboxLiveId();
  if (sandbox) return { liveId: sandbox, online: true, sandbox: true };
  const live = await currentLive(P);
  return { liveId: live?.online ? live.liveId : null, online: Boolean(live?.online), sandbox: false };
}

export type SpeechInput = {
  segmentId: string;
  text: string;
  spokenAt: number;
  durationMs: number;
  delayMs: number;
  engine: VoiceEngine;
};

/** Guarda una frase en el live al aire. Sin live: no guarda (modo prueba). */
export async function saveSpeech(input: SpeechInput, knownTarget?: Awaited<ReturnType<typeof voiceTarget>>) {
  const text = cleanSpeech(input.text);
  if (!text) return { saved: false as const, reason: "vacío" };
  const target = knownTarget ?? (await voiceTarget());
  if (!target.liveId) return { saved: false as const, reason: "sin live al aire" };
  const spokenAt = Number.isFinite(input.spokenAt) ? input.spokenAt : Date.now();
  const delayMs = Math.min(Math.max(Number(input.delayMs) || 0, 0), 60_000);
  const externalId = `speech:${String(input.segmentId).slice(0, 80)}`;
  try {
    const event = await prisma.liveStreamEvent.create({
      data: {
        platform: P,
        liveId: target.liveId,
        source: "mic",
        kind: SPEECH_KIND,
        externalId,
        username: "OHARA",
        userId: PALMSTREET_SELLER_ID,
        text,
        createdAt: new Date(spokenAt + delayMs),
        payload: {
          spokenAt: new Date(spokenAt).toISOString(),
          durationMs: Math.round(Number(input.durationMs) || 0),
          delayMs,
          engine: input.engine,
        } as Prisma.InputJsonValue,
      },
      select: { id: true },
    });
    return { saved: true as const, eventId: event.id, liveId: target.liveId, text };
  } catch (error) {
    // Reintento del mismo trozo: ya estaba guardado.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { saved: true as const, eventId: null, liveId: target.liveId, text, duplicate: true };
    }
    throw error;
  }
}

/** Últimas frases guardadas (para la página de voz). */
export async function recentSpeech(liveId: string | null, take = 40) {
  return prisma.liveStreamEvent.findMany({
    where: { platform: P, kind: SPEECH_KIND, ...(liveId ? { liveId } : {}) },
    orderBy: { id: "desc" },
    take,
    select: { id: true, text: true, createdAt: true, liveId: true, payload: true },
  });
}
