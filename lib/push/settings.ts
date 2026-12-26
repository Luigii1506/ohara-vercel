import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { normalizePushSettings, type PushSettings } from "@/lib/push/rules";

/** Ajustes de las notificaciones (PushSettings id=1). Sin fila = los valores por defecto de lib/push/rules.ts. */

export async function getPushSettings(): Promise<PushSettings> {
  const row = await prisma.pushSettings.findUnique({ where: { id: 1 } }).catch(() => null);
  return normalizePushSettings(row?.data);
}

/** Guarda lo que cambió (se junta con lo que ya había) y regresa los ajustes completos. */
export async function savePushSettings(patch: unknown): Promise<PushSettings> {
  const current = await getPushSettings();
  const p = (patch && typeof patch === "object" ? patch : {}) as Partial<Record<keyof PushSettings, Record<string, unknown>>>;
  const next = normalizePushSettings({
    berries: { ...current.berries, ...(p.berries ?? {}) },
    game: { ...current.game, ...(p.game ?? {}) },
    prompt: { ...current.prompt, ...(p.prompt ?? {}) },
  });
  const data = next as unknown as Prisma.InputJsonValue;
  await prisma.pushSettings.upsert({ where: { id: 1 }, create: { id: 1, data }, update: { data } });
  return next;
}
