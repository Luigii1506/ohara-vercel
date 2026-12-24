import prisma from "@/lib/prisma";
import { appendLiveOverlayChatItems, updateLiveOverlayScene } from "@/lib/live-overlay/store";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";
import {
  CHAT_SCENE_ID,
  normalizeChatSettings,
  passesChatFilter,
  unifiedChatFromScenes,
  type ChatPlatform,
  type ChatSettings,
} from "@/lib/live-overlay/unifiedChat";

/**
 * Chat unificado en pantalla (servidor). Reglas en lib/live-overlay/unifiedChat.ts. Los ajustes viven en la escena
 * "chat" del overlay; los mensajes en `chatFeed` (append atómico).
 */

function updateChat(token: string, mutate: (settings: ChatSettings, view: { visible: boolean }) => ChatSettings) {
  return updateLiveOverlayScene(token, CHAT_SCENE_ID, (existing) => {
    const wasVisible = existing?.visible === true;
    const view = { visible: wasVisible };
    const settings = mutate(normalizeChatSettings(existing?.props), view);
    const scene: LiveOverlayScene = {
      id: CHAT_SCENE_ID,
      type: "chat",
      z: 24,
      visible: view.visible,
      props: settings as unknown as Record<string, unknown>,
      triggeredAt: view.visible && !wasVisible ? new Date().toISOString() : (existing?.triggeredAt ?? null),
      ttlMs: null,
    };
    return scene;
  });
}

export function setChatVisible(token: string, visible: boolean | "toggle") {
  return updateChat(token, (settings, view) => {
    view.visible = visible === "toggle" ? !view.visible : visible;
    return settings;
  });
}

export function setChatSettings(token: string, patch: Record<string, unknown>) {
  return updateChat(token, (settings) => normalizeChatSettings(patch, settings));
}

export type IncomingChat = { user: string; avatar?: string | null; text: string };

/**
 * Mete al chat de pantalla los mensajes nuevos de una plataforma. Solo si el chat está en pantalla y el mensaje pasa
 * los filtros (votos, comandos, la plataforma elegida). Regresa cuántos entraron (0 = no hay que avisar al overlay).
 * Nunca lanza: el chat de pantalla no puede tumbar la lectura del live.
 */
export async function appendChatMessages(token: string, platform: ChatPlatform, items: IncomingChat[]): Promise<number> {
  if (!items.length) return 0;
  try {
    const row = await prisma.liveOverlayState.findUnique({ where: { token }, select: { scenes: true } });
    const chat = unifiedChatFromScenes(Array.isArray(row?.scenes) ? (row!.scenes as unknown as LiveOverlayScene[]) : []);
    if (!chat.visible) return 0;
    const rows = items
      .map((item) => ({
        user: String(item.user ?? "").replace(/^@+/, "").trim(),
        avatar: typeof item.avatar === "string" && /^https:\/\//.test(item.avatar) ? item.avatar.slice(0, 600) : "",
        text: String(item.text ?? "").replace(/\s+/g, " ").trim(),
        platform,
      }))
      .filter((item) => item.text && passesChatFilter(item, chat));
    return await appendLiveOverlayChatItems(token, rows);
  } catch (error) {
    console.error("[unified-chat] no se pudo agregar", platform, String(error));
    return 0;
  }
}
