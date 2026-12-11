import { Prisma } from "@prisma/client";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import prisma from "@/lib/prisma";
import { ASSISTANT_PLATFORM } from "./types";

/** Configuración del asistente (cómo es el stream + llave del conector de Muse). */

export const DEFAULT_PERSONA = [
  "Ohara TCG: lives en Palmstreet desde México abriendo y vendiendo sobres y cartas de One Piece TCG.",
  "Juegos del stream: Duelo 1vs1 (dos compradores eligen un número y gana el que quede más cerca sumando el poder de sus cartas en miles), Break de colores (6 lugares por color, gana el color con más sobres), encuestas por emoji y la fila de sobres (los VIP/suscriptores van primero).",
  "El ambiente es de cuates: carrilla sana, emoción con los hits (alternas, mangas, SP) y mucho cotorreo.",
].join("\n");

/**
 * LIVE_ASSISTANT_READONLY=1 (solo para pruebas locales contra la base real):
 * el conector solo lee; no actualiza resúmenes ni guarda estadísticas.
 */
export const isAssistantReadOnly = () => process.env.LIVE_ASSISTANT_READONLY === "1";

export async function getAssistantConfig(platform = ASSISTANT_PLATFORM) {
  if (isAssistantReadOnly()) {
    const row = await prisma.liveAssistantConfig.findUnique({ where: { platform } });
    return row ?? { platform, persona: "", connectorKeyHash: null, connectorKeyHint: null, connectorKeyAt: null, lastCallAt: null, lastTool: null, callCount: 0, lastRejectAt: null, lastReject: null, updatedAt: new Date() };
  }
  return prisma.liveAssistantConfig.upsert({
    where: { platform },
    create: { platform },
    update: {},
  });
}

export const personaOf = (config: { persona: string }) => config.persona.trim() || DEFAULT_PERSONA;

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** Llave nueva para el conector (solo se muestra esta vez; se guarda su sha256). */
export async function rotateConnectorKey(platform = ASSISTANT_PLATFORM) {
  const key = `ohl_${randomBytes(24).toString("base64url")}`;
  await prisma.liveAssistantConfig.upsert({
    where: { platform },
    create: { platform, connectorKeyHash: sha256(key), connectorKeyHint: key.slice(-4), connectorKeyAt: new Date() },
    update: { connectorKeyHash: sha256(key), connectorKeyHint: key.slice(-4), connectorKeyAt: new Date() },
  });
  return key;
}

export async function revokeConnectorKey(platform = ASSISTANT_PLATFORM) {
  await prisma.liveAssistantConfig.updateMany({
    where: { platform },
    data: { connectorKeyHash: null, connectorKeyHint: null, connectorKeyAt: null },
  });
}

const sameHex = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** ¿La llave que mandó el conector es válida? (la del panel o LIVE_ASSISTANT_KEY). */
export async function verifyConnectorKey(key: string | null | undefined, platform = ASSISTANT_PLATFORM) {
  if (!key || key.length < 16) return false;
  const hash = sha256(key);
  const envKey = process.env.LIVE_ASSISTANT_KEY;
  if (envKey && sameHex(hash, sha256(envKey))) return true;
  const config = await prisma.liveAssistantConfig.findUnique({ where: { platform }, select: { connectorKeyHash: true } });
  return Boolean(config?.connectorKeyHash && sameHex(hash, config.connectorKeyHash));
}

/** Guarda el último intento rechazado (sin la llave) para verlo en el panel. */
export async function recordConnectorReject(info: Record<string, unknown>, platform = ASSISTANT_PLATFORM) {
  if (isAssistantReadOnly()) return;
  await prisma.liveAssistantConfig
    .update({ where: { platform }, data: { lastRejectAt: new Date(), lastReject: info as Prisma.InputJsonValue } })
    .catch(() => {});
}

export async function recordConnectorCall(tool: string, platform = ASSISTANT_PLATFORM) {
  if (isAssistantReadOnly()) return;
  await prisma.liveAssistantConfig
    .update({ where: { platform }, data: { lastCallAt: new Date(), lastTool: tool.slice(0, 60), callCount: { increment: 1 } } })
    .catch(() => {});
}
