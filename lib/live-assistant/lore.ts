import { callJson, type JsonSchema } from "@/lib/ai/json";
import prisma from "@/lib/prisma";
import { at, dayLabel } from "./chat";
import { SAFETY_RULES } from "./llm";
import { LORE_KINDS, normalizeDigestData, type LoreKind } from "./types";

/**
 * Lore de la comunidad: al terminar un live, la IA lee su resumen y momentos
 * y agrega/actualiza chistes recurrentes, apodos, momentos y datos. Lo que el
 * dueño fija u oculta no se toca.
 */

const MAX_LORE_IN_PROMPT = 150;

const SYSTEM = [
  "Eres la memoria de la comunidad del stream de Ohara TCG (lives en Palmstreet abriendo y vendiendo One Piece TCG, en México).",
  "Te paso el resumen de un live que acaba de terminar, sus momentos y el lore que ya existe. Actualiza el lore:",
  "- gag: chistes recurrentes o bromas internas de la comunidad (las que se repiten o que seguro se van a repetir).",
  "- nickname: apodos (de la gente, de Ohara, de cartas o cosas del stream).",
  "- moment: momentos memorables (hits enormes, rachas, duelos épicos, algo que dio mucha risa). Solo los mejores, no todo.",
  "- fact: datos útiles de la comunidad (quién es fan de qué, rivalidades amistosas, tradiciones del stream).",
  "Prefiere actualizar un registro existente (update, por id) a duplicarlo. Sé selectivo: 0 a 6 cosas nuevas por live. Título corto y texto de 1–2 frases con @usuarios.",
  SAFETY_RULES,
].join("\n\n");

const SCHEMA: JsonSchema = {
  type: "object",
  properties: {
    add: {
      type: "array",
      maxItems: 6,
      items: {
        type: "object",
        properties: {
          kind: { type: "string", enum: [...LORE_KINDS] },
          title: { type: "string" },
          text: { type: "string" },
          usernames: { type: "array", items: { type: "string" }, maxItems: 6 },
          evidence: { type: "array", items: { type: "integer" }, maxItems: 4 },
        },
        required: ["kind", "title", "text", "usernames", "evidence"],
      },
    },
    update: {
      type: "array",
      maxItems: 6,
      items: {
        type: "object",
        properties: {
          id: { type: "integer" },
          text: { type: "string" },
          usernames: { type: "array", items: { type: "string" }, maxItems: 6 },
        },
        required: ["id", "text", "usernames"],
      },
    },
  },
  required: ["add", "update"],
};

type LoreReply = {
  add: { kind: LoreKind; title: string; text: string; usernames: string[]; evidence: number[] }[];
  update: { id: number; text: string; usernames: string[] }[];
};

/** Quita las referencias a mensajes (#123) que la IA a veces deja en el texto. */
export const cleanLoreText = (text: unknown) =>
  String(text ?? "")
    .replace(/\s*\(\s*(?:#?\d+[\s,;y]*)*\)/g, "")
    .replace(/\s*#\d{2,}/g, "")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 500);

const cleanNames = (names: unknown) =>
  (Array.isArray(names) ? names : []).map((n) => String(n).replace(/^@+/, "").slice(0, 60)).filter(Boolean).slice(0, 6);

/** Pasada final de un live: lore nuevo + marca el resumen como consolidado. */
export async function consolidateLiveLore(platform: string, liveId: string) {
  const digest = await prisma.liveStreamDigest.findUnique({ where: { platform_liveId: { platform, liveId } } });
  if (!digest?.summary) {
    await prisma.liveStreamDigest.updateMany({ where: { platform, liveId }, data: { consolidatedAt: new Date() } });
    return { added: 0, updated: 0, skipped: "sin resumen" };
  }
  const data = normalizeDigestData(digest.data);
  const lore = await prisma.liveCommunityLore.findMany({
    where: { platform, hidden: false },
    orderBy: { updatedAt: "desc" },
    take: MAX_LORE_IN_PROMPT,
  });
  const started = digest.createdAt;
  const prompt = [
    `Live del ${dayLabel(started)} (${digest.messageCount} mensajes).`,
    `Resumen: ${digest.summary}`,
    `Momentos: ${data.moments.length ? data.moments.map((m) => `#${m.eventId ?? "?"} ${m.text}`).join(" | ") : "(ninguno)"}`,
    `Lore existente (${lore.length}):`,
    ...lore.map((l) => `id ${l.id} [${l.kind}${l.pinned ? ", fijado por Ohara" : ""}] ${l.title}: ${l.text} (${l.usernames.map(at).join(", ")})`),
  ].join("\n");

  const { data: reply } = await callJson<LoreReply>({
    name: "actualizar_lore",
    description: "Agrega o actualiza el lore de la comunidad",
    schema: SCHEMA,
    system: SYSTEM,
    prompt,
    maxTokens: 5000,
  });

  const editable = new Set(lore.filter((l) => !l.pinned).map((l) => l.id));
  let added = 0;
  let updated = 0;
  for (const item of reply.add ?? []) {
    const kind = LORE_KINDS.includes(item.kind) ? item.kind : "fact";
    if (!item.title || !item.text) continue;
    await prisma.liveCommunityLore.create({
      data: {
        platform,
        kind,
        title: String(item.title).slice(0, 120),
        text: cleanLoreText(item.text),
        usernames: cleanNames(item.usernames),
        liveId,
        evidence: (item.evidence ?? []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 4),
      },
    });
    added += 1;
  }
  for (const item of reply.update ?? []) {
    if (!editable.has(Number(item.id)) || !item.text) continue;
    await prisma.liveCommunityLore.update({
      where: { id: Number(item.id) },
      data: { text: cleanLoreText(item.text), usernames: cleanNames(item.usernames) },
    });
    updated += 1;
  }
  await prisma.liveStreamDigest.update({
    where: { platform_liveId: { platform, liveId } },
    data: { consolidatedAt: new Date() },
  });
  return { added, updated };
}
