import { GoogleGenAI, Type } from "@google/genai";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { sandboxLiveId } from "@/lib/live-stream/sandbox";
import { PALMSTREET_SELLER_ID } from "@/lib/live-stream/vips";
import { currentLive } from "./run";
import { ASSISTANT_NAME, ASSISTANT_PLATFORM, ASSISTANT_VOICE_USERNAME } from "./types";

/**
 * Voz del dueño en el stream (/studio/ajustes/voz): lo que dice Ohara, transcrito,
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
const CONTROL_CHARS = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\uFFFD]/g;

export function cleanSpeech(text: string | null | undefined) {
  const clean = String(text ?? "")
    // Gemini atorado escupe caracteres de control (\u0090\u0090…, \u0098\u0080…): fuera.
    .replace(CONTROL_CHARS, "")
    // Marcas que a veces mete Gemini junto a la voz ("[silencio] Ya te llegaron…").
    .replace(/\[(?:silencio|m[uú]sica|ruido|inaudible|risas?)\]/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 2000);
  if (clean.length < 2) return "";
  // Nunca guardar la respuesta cruda de Gemini como si él la hubiera dicho.
  if (/^\s*[{[]/.test(clean) && /"(?:partes|texto)"\s*:/.test(clean)) return "";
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

/**
 * Una parte del trozo: `t` = segundo del audio (ya sin silencios) donde empieza.
 * `voice`: "owner" = Ohara hablando; "assistant" = Ohara leyendo en voz la
 * respuesta de la IA (Muse no suena en el cuarto: él la lee).
 */
export type SpeechPiece = { t: number; text: string; voice?: "owner" | "assistant" };
export type Transcription = { text: string; pieces: SpeechPiece[]; inputTokens: number; outputTokens: number; model: string };

/**
 * Mapa audio → reloj: [ms del audio, ms reales desde que empezó el trozo] en
 * cada pausa recortada (la página quita los silencios largos antes de mandar).
 */
export type TimeMap = [number, number][];

export function parseTimeMap(raw: unknown): TimeMap {
  let value = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return [[0, 0]];
    }
  }
  if (!Array.isArray(value)) return [[0, 0]];
  const points = value
    .filter((p): p is [number, number] => Array.isArray(p) && p.length === 2 && p.every((n) => Number.isFinite(Number(n))))
    .map(([a, w]) => [Math.max(0, Number(a)), Math.max(0, Number(w))] as [number, number])
    .sort((x, y) => x[0] - y[0])
    .slice(0, 400);
  return points.length && points[0][0] === 0 ? points : [[0, 0], ...points];
}

/** Segundo del audio → ms reales desde el inicio del trozo. */
export function wallOffsetMs(tSec: number, map: TimeMap) {
  const audioMs = Math.max(0, tSec * 1000);
  let point = map[0] ?? [0, 0];
  for (const p of map) {
    if (p[0] <= audioMs) point = p;
    else break;
  }
  return Math.round(point[1] + (audioMs - point[0]));
}

const PIECES_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    partes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          t: { type: Type.NUMBER },
          texto: { type: Type.STRING },
          voz: { type: Type.STRING, enum: ["ohara", "ohara_chan"] },
        },
        required: ["t", "texto"],
      },
    },
  },
  required: ["partes"],
};

/**
 * "Ohara chan dice: …" / "dice Ohara chan: …" / "Ohara chan me dice …": lo que
 * sigue es la respuesta de la IA que Ohara lee. Es seguro (lo dijo él), así
 * que no depende de Gemini.
 */
const nameRe = ASSISTANT_NAME.trim()
  .split(/\s+/)
  .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  .join("[\\s-]*");
const CUE_RE = new RegExp(`(^|[.!?¡¿]\\s+)(?:(?:${nameRe})\\s*(?:me\\s+|nos\\s+|les\\s+)?dice\\b|dice\\s+(?:${nameRe}))\\s*[:,.]?\\s*(?:que\\s+)?`, "i");

export function splitAssistantCue(pieces: SpeechPiece[]): SpeechPiece[] {
  const out: SpeechPiece[] = [];
  for (const piece of pieces) {
    const match = CUE_RE.exec(piece.text);
    if (!match) {
      out.push(piece);
      continue;
    }
    const before = piece.text.slice(0, match.index + match[1].length).trim();
    const after = piece.text.slice(match.index + match[0].length).trim();
    if (before) out.push({ ...piece, text: before, voice: piece.voice ?? "owner" });
    if (after) out.push({ t: before ? piece.t + 0.1 : piece.t, text: after.charAt(0).toUpperCase() + after.slice(1), voice: "assistant" });
  }
  return out;
}

type RawPart = { t?: unknown; texto?: unknown; voz?: unknown };

/**
 * Respuesta cortada (llegó al tope de tokens: Gemini partió palabra por palabra
 * o se atoró repitiendo basura): se rescatan las partes que sí llegaron completas.
 */
function salvageParts(text: string): RawPart[] {
  const parts: RawPart[] = [];
  const re = /\{\s*"t"\s*:\s*(-?[\d.]+)\s*,\s*"texto"\s*:\s*("(?:[^"\\]|\\.)*")(?:\s*,\s*"voz"\s*:\s*"(\w+)")?\s*\}/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    try {
      parts.push({ t: Number(m[1]), texto: JSON.parse(m[2]), voz: m[3] });
    } catch {
      // parte ilegible: se salta
    }
  }
  return parts;
}

const ENDS_SENTENCE = /[.!?…]["»”)]?$/;

/**
 * A veces Gemini parte palabra por palabra ("banana,", "ChatGPT,", …): se juntan
 * las piezas seguidas de la misma voz hasta el fin de la oración.
 */
export function mergeFragments(pieces: SpeechPiece[]): SpeechPiece[] {
  const out: SpeechPiece[] = [];
  let lastT = -Infinity; // segundo de la última pieza juntada (no del inicio de la oración)
  for (const piece of pieces) {
    const prev = out[out.length - 1];
    if (prev && prev.voice === piece.voice && !ENDS_SENTENCE.test(prev.text) && piece.t - lastT < 3 && prev.text.length < 400) {
      prev.text = `${prev.text} ${piece.text}`;
    } else {
      out.push({ ...piece });
    }
    lastT = piece.t;
  }
  return out;
}

/** Lee la respuesta de Gemini; si no viene en JSON, todo es una sola parte. */
export function readPieces(raw: string | undefined): SpeechPiece[] {
  const text = String(raw ?? "").trim();
  let parts: RawPart[] | null = null;
  try {
    const data = JSON.parse(text);
    parts = Array.isArray(data?.partes) ? data.partes : Array.isArray(data) ? data : null;
  } catch {
    parts = /^\s*[{[]/.test(text) && /"texto"\s*:/.test(text) ? salvageParts(text) : null;
  }
  if (!parts) {
    const clean = cleanSpeech(text);
    return clean ? [{ t: 0, text: clean }] : [];
  }
  const pieces: SpeechPiece[] = [];
  for (const part of parts) {
    // Limpieza ligera por pieza (una palabra suelta como "y" cuenta); la completa va después de juntar.
    const clean = String(part.texto ?? "").replace(CONTROL_CHARS, "").replace(/\s+/g, " ").trim();
    if (!clean) continue;
    const t = Number(part.t);
    pieces.push({
      t: Number.isFinite(t) && t >= 0 ? t : (pieces[pieces.length - 1]?.t ?? 0),
      text: clean,
      voice: part.voz === "ohara_chan" ? "assistant" : "owner",
    });
  }
  // Por si vienen desordenadas: nunca antes que la anterior.
  for (let i = 1; i < pieces.length; i += 1) if (pieces[i].t < pieces[i - 1].t) pieces[i].t = pieces[i - 1].t;
  const merged = mergeFragments(pieces)
    .map((p) => ({ ...p, text: cleanSpeech(p.text) }))
    .filter((p) => p.text);
  return splitAssistantCue(merged);
}

export async function transcribeWithGemini(wav: Buffer, liveId: string | null = null): Promise<Transcription> {
  const key = geminiKey();
  if (!key) throw new Error("Falta GEMINI_API_KEY");
  client ??= new GoogleGenAI({ apiKey: key });
  const vocab = await voiceVocabulary(liveId);
  const prompt = [
    "Transcribe fielmente todo lo que dice la voz de este audio (español de México, un streamer abriendo sobres de One Piece TCG en vivo).",
    "Sin traducir, sin resumir y sin agregar nada. Solo texto normal (sin caracteres raros ni símbolos de control).",
    "Divide la transcripción en partes. Empieza una parte nueva cada vez que cambie de tema, cuando le hable a otra persona (por ejemplo responde a un @usuario o lee un mensaje del chat) o cuando haga una pausa. Cada parte de 1 a 3 oraciones completas; NUNCA una parte por palabra; no mezcles dos temas en una parte.",
    "En cada parte, t = el segundo del audio donde empieza (con un decimal) y texto = lo que dice.",
    `Tiene una co-host de IA, "${ASSISTANT_NAME}", que solo él escucha; a veces él lee en voz alta lo que ella le contesta. voz = "ohara_chan" SOLO en las partes donde él está leyendo la respuesta de ${ASSISTANT_NAME}: cuando lo anuncia ("${ASSISTANT_NAME} dice…", "dice ${ASSISTANT_NAME}…", "me dice…") o cuando acaba de preguntarle algo a ${ASSISTANT_NAME} y enseguida lee una respuesta que suena a ella (habla como co-host o como IA, se dirige a la tripulación o al chat como asistente). Lo demás, incluida la pregunta que él le hace, va con voz = "ohara". Si dudas, "ohara". Pon el anuncio ("${ASSISTANT_NAME} dice") en la parte de "ohara" y lo que ella dijo en una parte aparte con "ohara_chan".`,
    "Si no hay voz clara (silencio, música, ruido), devuelve partes vacías.",
    "Si cuenta o dice varios números seguidos (poder de cartas, sumas), escríbelos separados por comas: 4, 8, 17, 21. Nunca pegados en un solo número.",
    "Nombres y palabras que pueden aparecer (escríbelos así): " + vocab.join(", "),
  ].join("\n");
  const response = await client.models.generateContent({
    model: LIVE_VOICE_MODEL,
    contents: [{ role: "user", parts: [{ text: prompt }, { inlineData: { mimeType: "audio/wav", data: wav.toString("base64") } }] }],
    // Los 2.x piensan si no se les dice; los 3.x lite no piensan y rechazan thinkingBudget.
    config: {
      temperature: 0,
      // Holgura para un trozo con mucho habla; si aun así se corta, readPieces rescata lo completo.
      maxOutputTokens: 2048,
      responseMimeType: "application/json",
      responseSchema: PIECES_SCHEMA,
      ...(LIVE_VOICE_MODEL.startsWith("gemini-2") ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
    },
  });
  const usage = response.usageMetadata;
  const pieces = readPieces(response.text);
  return {
    text: pieces.map((p) => (p.voice === "assistant" ? `🤖 ${p.text}` : p.text)).join("\n"),
    pieces,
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
  /** Duración del audio mandado (sin los silencios recortados). */
  durationMs: number;
  delayMs: number;
  engine: VoiceEngine;
  /** Partes del trozo con su segundo (Gemini). Sin partes: todo es una frase. */
  pieces?: SpeechPiece[];
  timeMap?: TimeMap;
};

/**
 * Guarda lo que dijo en el live al aire. Cada parte (tema / a quién le habla)
 * queda como su propia frase con su hora real. Sin live: no guarda.
 */
export async function saveSpeech(input: SpeechInput, knownTarget?: Awaited<ReturnType<typeof voiceTarget>>) {
  const pieces = (input.pieces?.length ? input.pieces : [{ t: 0, text: input.text, voice: "owner" as const }])
    .map((p) => ({ t: p.t, text: cleanSpeech(p.text), voice: p.voice === "assistant" ? ("assistant" as const) : ("owner" as const) }))
    .filter((p) => p.text);
  if (!pieces.length) return { saved: false as const, reason: "vacío" };
  const text = pieces.map((p) => (p.voice === "assistant" ? `🤖 ${p.text}` : p.text)).join("\n");
  const target = knownTarget ?? (await voiceTarget());
  if (!target.liveId) return { saved: false as const, reason: "sin live al aire" };
  const spokenAt = Number.isFinite(input.spokenAt) ? input.spokenAt : Date.now();
  const delayMs = Math.min(Math.max(Number(input.delayMs) || 0, 0), 60_000);
  const map = input.timeMap?.length ? input.timeMap : ([[0, 0]] as TimeMap);
  const audioMs = Math.max(0, Math.round(Number(input.durationMs) || 0));
  const totalWallMs = wallOffsetMs(audioMs / 1000, map);
  const baseId = `speech:${String(input.segmentId).slice(0, 80)}`;

  const ids: number[] = [];
  let duplicate = false;
  for (let i = 0; i < pieces.length; i += 1) {
    const piece = pieces[i];
    const offset = Math.min(wallOffsetMs(piece.t, map), totalWallMs);
    const nextOffset = i + 1 < pieces.length ? Math.min(wallOffsetMs(pieces[i + 1].t, map), totalWallMs) : totalWallMs;
    const at = spokenAt + offset;
    try {
      const event = await prisma.liveStreamEvent.create({
        data: {
          platform: P,
          liveId: target.liveId,
          source: "mic",
          kind: SPEECH_KIND,
          // Una sola parte conserva el id de siempre (reintentos del mismo trozo).
          externalId: pieces.length === 1 ? baseId : `${baseId}:${i}`,
          username: piece.voice === "assistant" ? ASSISTANT_VOICE_USERNAME : "OHARA",
          userId: PALMSTREET_SELLER_ID,
          text: piece.text,
          createdAt: new Date(at + delayMs),
          payload: {
            spokenAt: new Date(at).toISOString(),
            durationMs: Math.max(0, nextOffset - offset),
            delayMs,
            engine: input.engine,
            ...(piece.voice === "assistant" ? { voice: "assistant" } : {}),
            ...(pieces.length > 1 ? { segment: String(input.segmentId).slice(0, 80), part: i } : {}),
          } as Prisma.InputJsonValue,
        },
        select: { id: true },
      });
      ids.push(event.id);
    } catch (error) {
      // Reintento del mismo trozo: ya estaba guardado.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        duplicate = true;
        continue;
      }
      throw error;
    }
  }
  return { saved: true as const, eventId: ids[0] ?? null, eventIds: ids, parts: pieces.length, liveId: target.liveId, text, ...(duplicate ? { duplicate } : {}) };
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
