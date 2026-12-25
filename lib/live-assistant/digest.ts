import { Prisma } from "@prisma/client";
import { callJson, type JsonSchema } from "@/lib/ai/json";
import prisma from "@/lib/prisma";
import { EVENT_SELECT, lineForModel, liveEventsWhere, optOutKeys, toLines, type ChatLine } from "./chat";
import { SAFETY_RULES } from "./llm";
import { ASSISTANT_NAME, normalizeDigestData, type LiveDigestData } from "./types";

/**
 * Resumen vivo de un live: cada ronda la IA recibe el resumen hasta ahora +
 * los mensajes nuevos y devuelve el resumen acumulado, qué está pasando,
 * preguntas para Ohara sin responder y momentos memorables.
 */

const EVENTS_PER_ROUND = 700;
const LOCK_MS = 2 * 60 * 1000;
/** Una pregunta más vieja que esto ya no se reporta como pendiente. */
const QUESTION_TTL_MS = 30 * 60 * 1000;
const MAX_MOMENTS = 25;

const SYSTEM = [
  "Llevas el resumen en vivo del stream de Ohara TCG: lives en Palmstreet donde Ohara (México) abre y vende sobres y cartas de One Piece TCG, con juegos (duelo 1vs1, break de colores, encuestas). Ohara habla en voz; en el chat ves a la gente (y a veces a OHARA escribiendo).",
  "Ohara transmite a la vez en TikTok: las líneas «🎵 TikTok @usuario» son comentarios del live de TikTok (otra audiencia, mismo video). Cuéntalos igual que los de Palmstreet y, si importa, di que fue en TikTok. Un @ de TikTok y uno de Palmstreet que se llaman igual NO son por fuerza la misma persona.",
  "Las líneas 🎙️ OHARA (en voz) son lo que Ohara DIJO en el stream (transcripción automática: puede traer errores; no la cites literal si suena rara). Úsalas para entender a qué le responde el chat y qué anunció, sorteó, prometió o contestó Ohara.",
  `Las líneas 🤖 ${ASSISTANT_NAME} son respuestas de la IA co-host que Ohara leyó en voz: cuentan como respuesta de ${ASSISTANT_NAME} (quita de openQuestions las "Para ${ASSISTANT_NAME}:" que contesten). No son opiniones ni promesas de Ohara.`,
  "Recibes el resumen hasta ahora y los mensajes nuevos (cada uno con #id y hora). Devuelve el estado actualizado:",
  "- summary: el resumen acumulado de TODO el live hasta ahora (máx. ~2000 caracteres: si te pasas se pierde el final, que es lo más nuevo), en orden y con nombres: qué dijo o anunció Ohara, qué se abrió, quién sacó buenas cartas, de qué se habló, chistes del momento, quién compró mucho. Comprime lo viejo, no lo pierdas. Parte del resumen que recibes: conserva todo lo que ya cuenta (con sus nombres) y AGRÉGALE lo nuevo al final; nunca lo reescribas solo con lo último. En un live de horas debe medir entre 1200 y 2000 caracteres.",
  "- now: qué está pasando AHORITA en el chat, una frase.",
  "- mood: el ánimo del chat en pocas palabras.",
  "- topics: temas de los que se está hablando.",
  "- openQuestions: preguntas o pedidos dirigidos a Ohara o a la tienda que siguen sin respuesta (precios, envíos, qué sigue, qué salió, reglas de los juegos, pedidos de cartas). Incluye las anteriores que sigan abiertas. Quita una si OHARA la contestó por chat o EN VOZ, si alguien más ya la resolvió o si ya no aplica. Ignora saludos y preguntas entre ellos.",
  `- El chat le habla a "${ASSISTANT_NAME}" (el asistente de IA de Ohara, que sale en el stream). Las preguntas o pedidos para ${ASSISTANT_NAME} también van en openQuestions, empezando con "Para ${ASSISTANT_NAME}:".`,
  "- newMoments: momentos memorables NUEVOS de estos mensajes (hits, risas, carrilla buena, récords, alguien que llegó por primera vez y compró). Con el #id del mensaje y los usuarios.",
  "Español mexicano, concreto y con nombres (@usuario). Nada de relleno.",
  SAFETY_RULES,
].join("\n\n");

const SCHEMA: JsonSchema = {
  type: "object",
  properties: {
    summary: { type: "string" },
    now: { type: "string" },
    mood: { type: "string" },
    topics: { type: "array", items: { type: "string" }, maxItems: 8 },
    openQuestions: {
      type: "array",
      maxItems: 10,
      items: {
        type: "object",
        properties: {
          eventId: { type: "integer", description: "#id del mensaje con la pregunta" },
          username: { type: "string" },
          question: { type: "string", description: "La pregunta, corta y clara" },
        },
        required: ["eventId", "username", "question"],
      },
    },
    newMoments: {
      type: "array",
      maxItems: 6,
      items: {
        type: "object",
        properties: {
          eventId: { type: "integer" },
          usernames: { type: "array", items: { type: "string" }, maxItems: 6 },
          text: { type: "string" },
        },
        required: ["eventId", "usernames", "text"],
      },
    },
  },
  required: ["summary", "now", "mood", "topics", "openQuestions", "newMoments"],
};

type DigestReply = {
  summary: string;
  now: string;
  mood: string;
  topics: string[];
  openQuestions: { eventId: number; username: string; question: string }[];
  newMoments: { eventId: number; usernames: string[]; text: string }[];
};

/**
 * Tope del resumen. Con la voz entra mucho más texto y el modelo a veces se
 * pasa: se corta en el último punto antes del tope (nunca a media palabra).
 */
const SUMMARY_MAX = 4000;
function capSummary(text: string) {
  if (text.length <= SUMMARY_MAX) return text;
  const cut = text.slice(0, SUMMARY_MAX);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf(".\n"));
  return end > SUMMARY_MAX * 0.6 ? cut.slice(0, end + 1) : cut;
}

/** Una ronda: resumen anterior + mensajes nuevos → resumen nuevo (no guarda nada). */
export async function digestRound(summary: string, previous: LiveDigestData, lines: ChatLine[]) {
  const prompt = [
    `Resumen hasta ahora: ${summary || "(el live apenas empieza)"}`,
    `Preguntas abiertas hasta ahora: ${previous.openQuestions.length ? previous.openQuestions.map((q) => `#${q.eventId} @${q.username}: ${q.question}`).join(" | ") : "(ninguna)"}`,
    `Mensajes nuevos (${lines.length}):`,
    ...lines.map(lineForModel),
  ].join("\n");

  const { data, inputTokens, outputTokens, provider } = await callJson<DigestReply>({
    name: "actualizar_resumen",
    description: "Guarda el resumen actualizado del live",
    schema: SCHEMA,
    system: SYSTEM,
    prompt,
    maxTokens: 6000,
  });

  // Hora de cada mensaje citado (para "hace N min" y para caducar preguntas).
  const atOf = new Map(lines.map((l) => [l.id, l.at.toISOString()]));
  const prevAt = new Map(previous.openQuestions.map((q) => [q.eventId, q.at]));
  const latest = lines[lines.length - 1].at.getTime();
  const openQuestions = (data.openQuestions ?? [])
    .map((q) => ({
      eventId: Number(q.eventId) || 0,
      username: String(q.username ?? "").replace(/^@+/, ""),
      question: String(q.question ?? ""),
      at: atOf.get(Number(q.eventId)) ?? prevAt.get(Number(q.eventId)) ?? new Date(latest).toISOString(),
    }))
    .filter((q) => q.question && latest - Date.parse(q.at) < QUESTION_TTL_MS);
  const moments = [
    ...previous.moments,
    ...(data.newMoments ?? []).map((m) => ({
      eventId: Number(m.eventId) || null,
      usernames: (m.usernames ?? []).map((u) => String(u).replace(/^@+/, "")),
      text: String(m.text ?? ""),
      at: atOf.get(Number(m.eventId)) ?? new Date(latest).toISOString(),
    })),
  ].slice(-MAX_MOMENTS);

  const next: LiveDigestData = normalizeDigestData({ now: data.now, mood: data.mood, topics: data.topics, openQuestions, moments });
  return { summary: capSummary(String(data.summary ?? "")), data: next, inputTokens, outputTokens, provider };
}

export type DigestRunResult ={ rounds: number; lines: number; inputTokens: number; outputTokens: number; skipped?: string; error?: string };

async function acquire(platform: string, liveId: string) {
  await prisma.liveStreamDigest.upsert({
    where: { platform_liveId: { platform, liveId } },
    create: { platform, liveId },
    update: {},
  });
  const now = new Date();
  const { count } = await prisma.liveStreamDigest.updateMany({
    where: { platform, liveId, OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }] },
    data: { lockedUntil: new Date(now.getTime() + LOCK_MS) },
  });
  return count > 0;
}

/**
 * Pone al día el resumen de un live. `maxRounds` > 1 sirve para lives
 * pasados (lotes de ~700 mensajes); en vivo basta una ronda.
 */
export async function refreshLiveDigest(
  platform: string,
  liveId: string,
  { maxRounds = 1, deadline = Infinity } = {}
): Promise<DigestRunResult> {
  const result: DigestRunResult = { rounds: 0, lines: 0, inputTokens: 0, outputTokens: 0 };
  if (!(await acquire(platform, liveId))) return { ...result, skipped: "locked" };
  try {
    const optOut = await optOutKeys(platform);
    const events = await liveEventsWhere(platform, liveId);
    for (let round = 0; round < maxRounds && Date.now() < deadline; round += 1) {
      const digest = await prisma.liveStreamDigest.findUniqueOrThrow({ where: { platform_liveId: { platform, liveId } } });
      const rows = await prisma.liveStreamEvent.findMany({
        where: { AND: [events, { id: { gt: digest.throughEventId } }] },
        orderBy: { id: "asc" },
        take: EVENTS_PER_ROUND,
        select: EVENT_SELECT,
      });
      if (!rows.length) break;
      const throughEventId = rows[rows.length - 1].id;
      const lines = toLines(rows, optOut);
      if (!lines.length) {
        await prisma.liveStreamDigest.update({
          where: { platform_liveId: { platform, liveId } },
          data: { throughEventId },
        });
        continue;
      }

      const { summary, data: next, inputTokens, outputTokens } = await digestRound(
        digest.summary,
        normalizeDigestData(digest.data),
        lines
      );
      result.rounds += 1;
      result.lines += lines.length;
      result.inputTokens += inputTokens;
      result.outputTokens += outputTokens;
      await prisma.liveStreamDigest.update({
        where: { platform_liveId: { platform, liveId } },
        data: {
          summary,
          data: next as unknown as Prisma.InputJsonValue,
          throughEventId,
          messageCount: { increment: lines.length },
        },
      });
    }
  } catch (error) {
    result.error = (error as Error).message;
    console.error("[live-assistant] resumen:", error);
  } finally {
    await prisma.liveStreamDigest.updateMany({ where: { platform, liveId }, data: { lockedUntil: null } });
  }
  return result;
}

/** ¿Quedan mensajes sin resumir en este live? */
export async function digestBacklog(platform: string, liveId: string) {
  const digest = await prisma.liveStreamDigest.findUnique({ where: { platform_liveId: { platform, liveId } } });
  return prisma.liveStreamEvent.count({
    where: { AND: [await liveEventsWhere(platform, liveId), { id: { gt: digest?.throughEventId ?? 0 } }] },
  });
}
