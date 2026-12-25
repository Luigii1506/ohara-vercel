import { Prisma } from "@prisma/client";
import { callJson, type JsonSchema } from "@/lib/ai/json";
import prisma from "@/lib/prisma";
import { EVENT_SELECT, MEANINGFUL_SQL, NOT_SANDBOX_SQL, at, dayLabel, evenSample, lineForModel, toLines } from "./chat";
import { SAFETY_RULES } from "./llm";
import { normalizeViewerProfile, type LiveViewerProfile } from "./types";
import { pendingProfileViewers, purchaseStats } from "./viewers";

/**
 * Perfil por espectador: la IA lee lo nuevo que escribió cada quien y
 * actualiza su perfil (gustos, frases, material para bromear…), citando de qué
 * mensaje sale cada cosa. Va por lotes de varias personas por llamada.
 */

const PER_CALL = 5;
/** Máximo de mensajes por persona en una pasada (muestra pareja si hay más). */
const MAX_LINES = 180;
const RECENT_KEEP = 60;

const SYSTEM = [
  "Eres la memoria de la comunidad del stream de Ohara TCG: lives en Palmstreet donde Ohara (México) abre y vende sobres y cartas de One Piece TCG, con juegos (duelo 1vs1, break de colores, encuestas).",
  "Tu trabajo: mantener un perfil corto y útil de cada espectador para que el asistente de voz de Ohara pueda platicar de ellos como un amigo que conoce a la comunidad, y echarles carrilla con cariño.",
  "Escribe en español mexicano, natural y concreto (nada genérico tipo 'es muy activo'). Prefiere detalles específicos: qué personajes/colores/sets le gustan, qué cartas busca, cómo le fue en sus sobres, sus frases, con quién se lleva.",
  "Actualiza el perfil anterior con los mensajes nuevos: conserva lo que siga siendo cierto, corrige lo que cambió, quita lo débil. Respeta los límites de cada lista.",
  "Cada dato (facts) y momento (moments) lleva el #id del mensaje de donde sale. Si no hay evidencia, no lo pongas.",
  "Si casi no hay información útil, deja el perfil corto; está bien.",
  "El cumpleaños NO va en el perfil (ni en facts ni en avoid): Ohara lo guarda aparte y le dice al asistente cuándo felicitar.",
  SAFETY_RULES,
].join("\n\n");

const listOf = (description: string, maxItems: number): JsonSchema => ({
  type: "array",
  items: { type: "string" },
  maxItems,
  description,
});

const SCHEMA: JsonSchema = {
  type: "object",
  properties: {
    profiles: {
      type: "array",
      items: {
        type: "object",
        properties: {
          viewerKey: { type: "string", description: "La clave que viene en el encabezado de la persona" },
          summary: { type: "string", description: "Quién es en 1–2 frases (máx. 300 caracteres)" },
          vibe: { type: "string", description: "Cómo escribe / su energía, una frase corta" },
          likes: listOf("Personajes, colores, sets, temas que le gustan", 8),
          collects: listOf("Lo que colecciona o busca", 6),
          catchphrases: listOf("Frases o muletillas que repite (textuales y cortas)", 6),
          jokeMaterial: listOf("Material para echarle carrilla con cariño", 6),
          moments: {
            type: "array",
            maxItems: 8,
            items: {
              type: "object",
              properties: { text: { type: "string" }, eventId: { type: "integer" } },
              required: ["text", "eventId"],
            },
          },
          friends: listOf("Usuarios con los que platica o se lleva (sin @)", 8),
          facts: {
            type: "array",
            maxItems: 10,
            items: {
              type: "object",
              properties: { text: { type: "string" }, eventIds: { type: "array", items: { type: "integer" }, maxItems: 4 } },
              required: ["text", "eventIds"],
            },
          },
          avoid: listOf("Temas que NO tocar con esta persona", 5),
        },
        required: ["viewerKey", "summary", "vibe", "likes", "collects", "catchphrases", "jokeMaterial", "moments", "friends", "facts", "avoid"],
      },
    },
  },
  required: ["profiles"],
};

type ViewerRow = Prisma.LiveViewerGetPayload<object>;

async function viewerBlock(platform: string, viewer: ViewerRow, maxId: number) {
  const rows = await prisma.liveStreamEvent.findMany({
    where: {
      platform,
      kind: "chat",
      id: { gt: viewer.profiledThroughId, lte: maxId },
      ...(viewer.userId ? { userId: viewer.userId } : { username: { equals: viewer.username, mode: "insensitive" } }),
    },
    orderBy: { id: "asc" },
    select: EVENT_SELECT,
    take: 5000,
  });
  const lines = toLines(rows, new Set());
  const older = lines.slice(0, -RECENT_KEEP);
  const recent = lines.slice(-RECENT_KEEP);
  const picked = [...evenSample(older, MAX_LINES - recent.length), ...recent];
  const buys = await purchaseStats(platform, viewer);
  const header = [
    `### viewerKey: ${viewer.viewerKey} — ${at(viewer.username)}${viewer.aliases.length > 1 ? ` (también: ${viewer.aliases.filter((a) => a !== viewer.username).map(at).join(", ")})` : ""}`,
    `Stats: ${viewer.messageCount} mensajes en ${viewer.livesCount} lives, desde ${dayLabel(viewer.firstSeenAt)}. Compras: ${buys.orders} órdenes${buys.recent.length ? ` (últimas: ${buys.recent.join("; ")})` : ""}.`,
    viewer.ownerNotes ? `Notas de Ohara (mandan sobre todo): ${viewer.ownerNotes}` : null,
    `Perfil anterior: ${viewer.profile ? JSON.stringify(viewer.profile) : "(nuevo)"}`,
    `Mensajes nuevos (${lines.length}${lines.length > picked.length ? `, muestra de ${picked.length}` : ""}):`,
    ...picked.map((line) => `${line.liveId ? `[${dayLabel(line.at)}] ` : ""}${lineForModel(line)}`),
  ].filter(Boolean);
  return { text: header.join("\n"), hasLines: lines.length > 0 };
}

/** Pide a la IA el perfil de un lote de personas (no guarda nada). */
export async function generateProfiles(platform: string, viewers: ViewerRow[], maxIdOf: Map<number, number>) {
  const blocks = await Promise.all(viewers.map((v) => viewerBlock(platform, v, maxIdOf.get(v.id) ?? 0)));
  const prompt = [
    `Actualiza el perfil de estas ${viewers.length} personas del chat. Devuelve un perfil por viewerKey.`,
    ...blocks.map((b) => b.text),
  ].join("\n\n");
  const { data, inputTokens, outputTokens, provider } = await callJson<{ profiles: (LiveViewerProfile & { viewerKey: string })[] }>({
    name: "guardar_perfiles",
    description: "Guarda el perfil actualizado de cada espectador",
    schema: SCHEMA,
    system: SYSTEM,
    prompt,
    // ~2k por persona (frases, momentos, datos…): con 6000 fijos un lote de 5 se cortaba.
    maxTokens: Math.max(6000, viewers.length * 2_000),
  });
  const profiles = new Map<string, LiveViewerProfile>();
  for (const raw of data.profiles ?? []) {
    const profile = normalizeViewerProfile(raw);
    if (profile) profiles.set(String(raw.viewerKey), profile);
  }
  return { profiles, inputTokens, outputTokens, provider };
}

export type ProfileRunResult ={ viewers: number; calls: number; inputTokens: number; outputTokens: number; errors: string[] };

/**
 * Actualiza los perfiles de quienes tengan al menos `minNew` mensajes nuevos.
 * `deadline` (epoch ms) corta antes de empezar un lote nuevo.
 */
export async function refreshViewerProfiles(
  platform: string,
  { minNew = 5, maxViewers = 15, liveId = null as string | null, concurrency = 3, deadline = Infinity } = {}
): Promise<ProfileRunResult> {
  const result: ProfileRunResult = { viewers: 0, calls: 0, inputTokens: 0, outputTokens: 0, errors: [] };
  const pending = await pendingProfileViewers(platform, { minNew, limit: maxViewers, liveId });
  if (!pending.length) return result;

  const batches: typeof pending[] = [];
  for (let i = 0; i < pending.length; i += PER_CALL) batches.push(pending.slice(i, i + PER_CALL));

  const runBatch = async (batch: typeof pending) => {
    if (Date.now() > deadline) return;
    const viewers = await prisma.liveViewer.findMany({ where: { id: { in: batch.map((b) => b.id) } } });
    const maxIdOf = new Map(batch.map((b) => [b.id, b.maxId]));
    try {
      const { profiles, inputTokens, outputTokens } = await generateProfiles(platform, viewers, maxIdOf);
      result.calls += 1;
      result.inputTokens += inputTokens;
      result.outputTokens += outputTokens;
      for (const viewer of viewers) {
        const profile = profiles.get(viewer.viewerKey);
        // Sin perfil de vuelta: no se marca como leído (se reintenta luego).
        if (!profile) continue;
        await prisma.liveViewer.updateMany({
          where: { id: viewer.id, optOut: false },
          data: {
            profile: profile as unknown as Prisma.InputJsonValue,
            profiledThroughId: maxIdOf.get(viewer.id) ?? viewer.profiledThroughId,
            profiledAt: new Date(),
          },
        });
        result.viewers += 1;
      }
    } catch (error) {
      result.errors.push((error as Error).message);
      console.error("[live-assistant] perfiles:", error);
    }
  };

  // Pocas llamadas a la vez.
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, batches.length) }, async () => {
      while (next < batches.length) await runBatch(batches[next++]);
    })
  );
  return result;
}

/** Cuántos espectadores tienen mensajes que la IA todavía no lee. */
export async function countPendingProfiles(platform: string) {
  const rows = await prisma.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS n FROM (
      SELECT v.id FROM "LiveViewer" v
      JOIN "LiveStreamEvent" e ON e.platform = v.platform AND e.kind = 'chat'
       AND coalesce(e."userId", 'name:' || lower(e.username)) = v."viewerKey" AND e.id > v."profiledThroughId"
      WHERE v.platform = ${platform} AND v."optOut" = false AND ${MEANINGFUL_SQL} AND ${NOT_SANDBOX_SQL}
      GROUP BY v.id
    ) t
  `;
  return rows[0]?.n ?? 0;
}
