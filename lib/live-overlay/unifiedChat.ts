/**
 * Chat unificado en pantalla (Live Desk → Chat en pantalla; dueño 2026-12-24: «transmito en Palmstreet y TikTok a la vez y
 * quiero que las dos plataformas se lean»). El MISMO video va a las dos, así que los comentarios de Palmstreet y de
 * TikTok salen juntos en el overlay, cada uno con el ícono de su plataforma: la gente de TikTok lee a la de Palmstreet
 * y al revés. Sin cuentas bot.
 *
 * Los mensajes viven en `LiveOverlayState.chatFeed` (se agregan atómicos: appendLiveOverlayChatItems) y los ajustes en
 * la escena "chat" de `scenes` (`props` = ajustes, `visible` = en pantalla; como la ruleta y el carrusel). Con la escena
 * apagada no se guarda nada. Puro: lo usan el servidor, el panel y el overlay.
 */
import type { LiveOverlayChatItem, LiveOverlayScene } from "./types";

export const CHAT_SCENE_ID = "chat";

export type ChatPlatform = "palmstreet" | "tiktok";
export type ChatCorner = "tl" | "tr" | "bl" | "br";
export type ChatPlatforms = "both" | ChatPlatform;
/** Cómo se ve cada comentario (dueño 2026-12-24: «transparentes como cualquier chat en vivo, que no tapen»). */
export type ChatLook = "clear" | "shade" | "card";

export const CHAT_CORNERS: { id: ChatCorner; label: string }[] = [
  { id: "tl", label: "Arriba a la izquierda" },
  { id: "tr", label: "Arriba a la derecha" },
  { id: "bl", label: "Abajo a la izquierda" },
  { id: "br", label: "Abajo a la derecha" },
];
/** Tamaño de letra libre en px del lienzo (dueño 2026-12-24: «tamaño libre»); atajos para lo de siempre. */
export const CHAT_FONT_MIN = 12;
export const CHAT_FONT_MAX = 36;
export const CHAT_FONT_PRESETS: { label: string; px: number }[] = [
  { label: "Chica", px: 15 },
  { label: "Mediana", px: 18 },
  { label: "Grande", px: 22 },
  { label: "Enorme", px: 28 },
];
/** Los tamaños de antes (`size: "s" | "m" | "l"`), para leer lo que ya estaba guardado. */
const LEGACY_SIZES: Record<string, number> = { s: 15, m: 18, l: 22 };

/** Letra y foto a partir del tamaño de letra (la foto crece con ella: 18 px → 30 px). */
export const chatSizing = (fontPx: number) => ({ font: fontPx, avatar: Math.round(fontPx * 1.65) });
export const CHAT_LOOKS: { id: ChatLook; label: string; hint: string }[] = [
  { id: "clear", label: "Transparente", hint: "Sin fondo: letra blanca con contorno, casi no tapa." },
  { id: "shade", label: "Sombra", hint: "Franja oscura medio transparente: se lee sobre fondos claros." },
  { id: "card", label: "Burbuja", hint: "Tarjeta blanca: se ve mucho, tapa más." },
];
export const CHAT_PLATFORM_CHOICES: { id: ChatPlatforms; label: string }[] = [
  { id: "both", label: "Las dos" },
  { id: "tiktok", label: "Solo TikTok" },
  { id: "palmstreet", label: "Solo Palmstreet" },
];
/** Cada cuánto como máximo la tienda escribe en Palmstreet (dueño 2026-12-24: «¿no puede ser instantáneo?»). */
export const RELAY_SPEEDS: { sec: number; label: string }[] = [
  { sec: 2, label: "Rápido · 2 s" },
  { sec: 4, label: "Normal · 4 s" },
  { sec: 8, label: "Tranquilo · 8 s" },
];
/** 0 = se quedan hasta que los empuje uno nuevo. */
export const CHAT_LIFETIMES = [15, 30, 60, 0] as const;

export const CHAT_WIDTH_MIN = 220;
export const CHAT_WIDTH_MAX = 560;
export const CHAT_OFFSET_X_MAX = 400;
export const CHAT_OFFSET_Y_MAX = 900;
export const CHAT_VISIBLE_MIN = 2;
export const CHAT_VISIBLE_MAX = 8;
export const CHAT_LIFE_MAX = 120;

export type ChatSettings = {
  corner: ChatCorner;
  /** Separación de la orilla en px del lienzo (710 × 1265): de lado y de arriba/abajo. */
  offsetX: number;
  offsetY: number;
  /** Ancho de la columna (px del lienzo). */
  width: number;
  /** Cuántos mensajes a la vez. */
  maxVisible: number;
  /** Segundos que dura cada mensaje (0 = no se va solo). */
  lifeSec: number;
  /** Tamaño de letra (px del lienzo, CHAT_FONT_MIN–MAX). */
  fontPx: number;
  look: ChatLook;
  platforms: ChatPlatforms;
  /** Números sueltos («1», «2️⃣», «B»): votos de encuestas, picks del duelo. */
  hideNumbers: boolean;
  /** Mensajes que empiezan con «!» (!voto, !cambio…). */
  hideCommands: boolean;
  showAvatars: boolean;
  /**
   * Pasar los comentarios de TikTok al chat de Palmstreet desde la cuenta de la tienda (lib/tiktok/relay.ts; la
   * extensión los escribe en el Seller Hub). Va aparte de `visible`: puede estar prendido sin el chat en pantalla.
   */
  relay: boolean;
  /** Segundos mínimos entre mensajes de la tienda (uno de RELAY_SPEEDS). */
  relayGapSec: number;
};

export type LiveOverlayUnifiedChat = ChatSettings & { visible: boolean };

export const createDefaultChatSettings = (): ChatSettings => ({
  corner: "tl",
  offsetX: 24,
  offsetY: 250,
  width: 340,
  maxVisible: 5,
  lifeSec: 30,
  fontPx: 18,
  look: "clear",
  platforms: "both",
  hideNumbers: true,
  hideCommands: true,
  showAvatars: true,
  relay: false,
  relayGapSec: 2,
});

const intIn = (v: unknown, min: number, max: number, fallback: number) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};

const lifeIn = (v: unknown, fallback: number) => {
  const n = intIn(v, 0, CHAT_LIFE_MAX, fallback);
  return n === 0 ? 0 : Math.max(5, n);
};

/** Ajustes válidos desde lo guardado (o de un parche del panel, encima de `base`). */
export function normalizeChatSettings(raw: unknown, base: ChatSettings = createDefaultChatSettings()): ChatSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);
  return {
    corner: CHAT_CORNERS.some((c) => c.id === r.corner) ? (r.corner as ChatCorner) : base.corner,
    offsetX: intIn(r.offsetX, 0, CHAT_OFFSET_X_MAX, base.offsetX),
    offsetY: intIn(r.offsetY, 0, CHAT_OFFSET_Y_MAX, base.offsetY),
    width: intIn(r.width, CHAT_WIDTH_MIN, CHAT_WIDTH_MAX, base.width),
    maxVisible: intIn(r.maxVisible, CHAT_VISIBLE_MIN, CHAT_VISIBLE_MAX, base.maxVisible),
    lifeSec: lifeIn(r.lifeSec, base.lifeSec),
    fontPx: intIn(
      r.fontPx ?? (typeof r.size === "string" ? LEGACY_SIZES[r.size] : undefined),
      CHAT_FONT_MIN,
      CHAT_FONT_MAX,
      base.fontPx
    ),
    look: CHAT_LOOKS.some((l) => l.id === r.look) ? (r.look as ChatLook) : base.look,
    platforms: CHAT_PLATFORM_CHOICES.some((p) => p.id === r.platforms) ? (r.platforms as ChatPlatforms) : base.platforms,
    hideNumbers: bool(r.hideNumbers, base.hideNumbers),
    hideCommands: bool(r.hideCommands, base.hideCommands),
    showAvatars: bool(r.showAvatars, base.showAvatars),
    relay: bool(r.relay, base.relay),
    relayGapSec: RELAY_SPEEDS.some((s) => s.sec === Number(r.relayGapSec)) ? Number(r.relayGapSec) : base.relayGapSec,
  };
}

/** La escena "chat" del overlay → ajustes + si está en pantalla. */
export function unifiedChatFromScenes(scenes: LiveOverlayScene[] | null | undefined): LiveOverlayUnifiedChat {
  const scene = (scenes ?? []).find((s) => s.id === CHAT_SCENE_ID && s.type === "chat");
  return { ...normalizeChatSettings(scene?.props), visible: scene?.visible === true };
}

/** Comandos que NUNCA salen (traen códigos o datos personales), aunque «Ocultar comandos» esté apagado. */
const PRIVATE_COMMAND_RE = /^\s*!\s*(cuenta|envio|envío|olvidame|olvídame|recuerdame|recuérdame)\b/i;
/** Solo un número, una letra de opción o emojis-número: «1», «B», «2️⃣», «#3», «x2». */
const NUMBER_ONLY_RE = /^\s*[#x]?\s*(\d{1,4}|[a-dA-D])\s*[.)!]?\s*$|^\s*(\d\uFE0F?\u20E3\s*)+$/;

/** ¿Este mensaje sale en el chat de pantalla? */
export function passesChatFilter(
  item: { text: string; platform?: ChatPlatform },
  settings: Pick<ChatSettings, "platforms" | "hideNumbers" | "hideCommands">
): boolean {
  const text = item.text.trim();
  if (!text) return false;
  if (settings.platforms !== "both" && item.platform && item.platform !== settings.platforms) return false;
  if (PRIVATE_COMMAND_RE.test(text)) return false;
  if (settings.hideCommands && text.startsWith("!")) return false;
  if (settings.hideNumbers && NUMBER_ONLY_RE.test(text)) return false;
  return true;
}

/** Los mensajes que se ven AHORA (los más nuevos abajo), según los ajustes y la hora del servidor. */
export function visibleChatItems(
  feed: LiveOverlayChatItem[],
  settings: ChatSettings,
  nowMs: number
): LiveOverlayChatItem[] {
  const out: LiveOverlayChatItem[] = [];
  for (let i = feed.length - 1; i >= 0 && out.length < settings.maxVisible; i -= 1) {
    const item = feed[i];
    if (settings.lifeSec > 0) {
      const at = Date.parse(item.receivedAt);
      if (Number.isFinite(at) && nowMs - at > settings.lifeSec * 1000) break; // de aquí para atrás ya se fueron
    }
    if (passesChatFilter({ text: item.text, platform: item.platform ?? "tiktok" }, settings)) out.push(item);
  }
  return out.reverse();
}

/** Caja de la columna en px del lienzo (left/top/right/bottom según la esquina). */
export function chatBox(settings: Pick<ChatSettings, "corner" | "offsetX" | "offsetY" | "width">): {
  width: number;
  left?: number;
  right?: number;
  top?: number;
  bottom?: number;
  /** Arriba: el más nuevo entra abajo de la lista; abajo: la lista crece hacia arriba. */
  anchor: "top" | "bottom";
} {
  const left = settings.corner === "tl" || settings.corner === "bl";
  const top = settings.corner === "tl" || settings.corner === "tr";
  return {
    width: settings.width,
    left: left ? settings.offsetX : undefined,
    right: left ? undefined : settings.offsetX,
    top: top ? settings.offsetY : undefined,
    bottom: top ? undefined : settings.offsetY,
    anchor: top ? "top" : "bottom",
  };
}

/**
 * Arrastrar el chat en la vista previa (dueño 2026-12-24): de la caja suelta en px del lienzo (`left`/`top` de su orilla
 * de arriba a la izquierda, con su alto medido) a esquina + separaciones. La esquina es la del cuadrante donde cae su
 * centro, así queda pegada a la orilla más cercana y crece hacia el lado correcto (abajo crece hacia arriba).
 */
export function placeChatBox(
  rect: { left: number; top: number; width: number; height: number },
  canvas: { width: number; height: number }
): Pick<ChatSettings, "corner" | "offsetX" | "offsetY"> {
  const left = Math.min(Math.max(0, rect.left), Math.max(0, canvas.width - rect.width));
  const top = Math.min(Math.max(0, rect.top), Math.max(0, canvas.height - rect.height));
  const onLeft = left + rect.width / 2 < canvas.width / 2;
  const onTop = top + rect.height / 2 < canvas.height / 2;
  const offsetX = onLeft ? left : canvas.width - left - rect.width;
  const offsetY = onTop ? top : canvas.height - top - rect.height;
  return {
    corner: onTop ? (onLeft ? "tl" : "tr") : onLeft ? "bl" : "br",
    offsetX: Math.round(Math.min(CHAT_OFFSET_X_MAX, Math.max(0, offsetX))),
    offsetY: Math.round(Math.min(CHAT_OFFSET_Y_MAX, Math.max(0, offsetY))),
  };
}

/**
 * El cambio que mete la columna a la zona segura de Palmstreet (lo que la app no tapa con sus botones): en la misma
 * esquina, lo más cerca de donde está. null = ya está adentro. El alto no cuenta: depende de cuántos comentarios haya.
 */
export function chatIntoSafeZone(
  settings: Pick<ChatSettings, "corner" | "offsetX" | "offsetY" | "width">,
  zone: { left: number; top: number; width: number; height: number },
  canvas: { width: number; height: number }
): Pick<ChatSettings, "offsetX" | "offsetY" | "width"> | null {
  const { anchor, left } = chatBox(settings);
  const side = left !== undefined ? zone.left : canvas.width - zone.left - zone.width;
  const edge = anchor === "top" ? zone.top : canvas.height - zone.top - zone.height;
  const width = Math.min(settings.width, zone.width);
  const offsetX = Math.min(Math.max(settings.offsetX, side), side + zone.width - width);
  const offsetY = settings.offsetY < edge || settings.offsetY >= edge + zone.height ? edge : settings.offsetY;
  const same = width === settings.width && offsetX === settings.offsetX && offsetY === settings.offsetY;
  return same ? null : { offsetX, offsetY, width };
}
