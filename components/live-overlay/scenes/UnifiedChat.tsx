"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Palmtree } from "lucide-react";
import type { LiveOverlayChatItem, LiveOverlayScene } from "@/lib/live-overlay/types";
import { PALM } from "@/components/live-overlay/overlayTheme";
import { overlayNow } from "@/lib/live-overlay/clock";
import { TikTokGlyph } from "@/components/live-stream/PlatformIcon";
import {
  chatSizing,
  chatBox,
  unifiedChatFromScenes,
  visibleChatItems,
  type ChatPlatform,
  type ChatSettings,
} from "@/lib/live-overlay/unifiedChat";

/**
 * Chat unificado en pantalla (Live Desk → Chat en pantalla): los comentarios de Palmstreet y de TikTok juntos,
 * cada uno con el ícono de su plataforma, en la esquina que diga el dueño. El más nuevo entra deslizándose y cada uno se
 * desvanece al cumplir su tiempo (hora del servidor: recargar OBS sigue igual). Fondo chroma magenta: todo opaco y nada
 * verde (la palmera va en lima, como el resto del HUD).
 */

const IN_L = "uchat-in-left";
const IN_R = "uchat-in-right";
const OUT = "uchat-out";
const FADE_MS = 600;

export function UnifiedChatKeyframes() {
  return (
    <style>{`
      @keyframes ${IN_L} { from { opacity: 0; transform: translateX(-40px) scale(.92); } to { opacity: 1; transform: none; } }
      @keyframes ${IN_R} { from { opacity: 0; transform: translateX(40px) scale(.92); } to { opacity: 1; transform: none; } }
      @keyframes ${OUT} { from { opacity: 1; } to { opacity: 0; transform: translateY(-6px); } }
    `}</style>
  );
}

/** Insignia de la plataforma (sobre la foto o sola). */
export function ChatPlatformBadge({ platform, size }: { platform: ChatPlatform; size: number }) {
  const tiktok = platform === "tiktok";
  return (
    <span
      aria-label={tiktok ? "TikTok" : "Palmstreet"}
      style={{
        width: size,
        height: size,
        borderRadius: 999,
        display: "grid",
        placeItems: "center",
        background: tiktok ? PALM.ink : PALM.lime,
        color: tiktok ? PALM.white : PALM.ink,
        border: `2px solid ${PALM.white}`,
        boxShadow: `0 0 0 1.5px ${PALM.ink}`,
        flexShrink: 0,
      }}
    >
      {tiktok ? (
        <span style={{ width: size * 0.56, height: size * 0.56, display: "block", filter: "drop-shadow(-1px -1px 0 #25F4EE) drop-shadow(1px 1px 0 #FE2C55)" }}>
          <TikTokGlyph className="block h-full w-full" />
        </span>
      ) : (
        <Palmtree style={{ width: size * 0.6, height: size * 0.6 }} strokeWidth={2.6} />
      )}
    </span>
  );
}

function Avatar({ item, size }: { item: LiveOverlayChatItem; size: number }) {
  const [broken, setBroken] = useState(false);
  const initial = (item.user || "?").replace(/^@+/, "").charAt(0).toUpperCase() || "?";
  return item.avatar && !broken ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={item.avatar}
      alt=""
      onError={() => setBroken(true)}
      style={{ width: size, height: size, borderRadius: 999, objectFit: "cover", border: `2.5px solid ${PALM.ink}`, background: PALM.ink, display: "block" }}
    />
  ) : (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: 999,
        display: "grid",
        placeItems: "center",
        background: PALM.yellow,
        color: PALM.ink,
        border: `2.5px solid ${PALM.ink}`,
        fontWeight: 900,
        fontSize: size * 0.48,
      }}
    >
      {initial}
    </span>
  );
}

/** Color del @ sobre el video (sin fondo o con sombra): cian de TikTok / lima de la palmera. */
const NAME_ON_VIDEO: Record<ChatPlatform, string> = { tiktok: "#25F4EE", palmstreet: PALM.lime };

/** Contorno de letra que se lee sobre cualquier cámara (crece con la letra). */
const videoTextShadow = (font: number) => {
  const w = Math.max(1, Math.round(font / 12));
  return [
    `${w}px 0 0 ${PALM.ink}`,
    `-${w}px 0 0 ${PALM.ink}`,
    `0 ${w}px 0 ${PALM.ink}`,
    `0 -${w}px 0 ${PALM.ink}`,
    `${w}px ${w}px 0 ${PALM.ink}`,
    `-${w}px -${w}px 0 ${PALM.ink}`,
    `${w}px -${w}px 0 ${PALM.ink}`,
    `-${w}px ${w}px 0 ${PALM.ink}`,
    `0 ${w * 2}px ${w * 4}px rgba(0,0,0,.55)`,
  ].join(", ");
};

/** Un comentario (sin posición): lo usan el overlay y la vista previa del panel. */
export function ChatBubble({
  item,
  settings,
  ageMs,
  fromLeft,
}: {
  item: LiveOverlayChatItem;
  settings: ChatSettings;
  ageMs: number;
  fromLeft: boolean;
}) {
  const size = chatSizing(settings.fontPx);
  const platform: ChatPlatform = item.platform ?? "tiktok";
  const lifeMs = settings.lifeSec * 1000;
  // La edad AL APARECER: los retrasos no deben cambiar después (cambiarlos mueve la animación a la mitad).
  const [bornAge] = useState(ageMs);
  // Todo en el shorthand (con su retraso): mezclar animation + animationDelay confunde a React al cambiar.
  const animations = [`${fromLeft ? IN_L : IN_R} .45s cubic-bezier(.2,.9,.25,1.15) ${-Math.min(bornAge, 450)}ms both`];
  if (lifeMs > 0) animations.push(`${OUT} ${FADE_MS}ms ease ${lifeMs - FADE_MS - bornAge}ms forwards`);
  const card = settings.look === "card";
  // Sobre el video (transparente / sombra) la foto va un poco más chica: tapa menos.
  const avatar = card ? size.avatar : Math.round(size.avatar * 0.85);
  const badge = Math.round(avatar * 0.62);

  const look: CSSProperties = card
    ? {
        padding: `${Math.round(size.font * 0.42)}px ${Math.round(size.font * 0.6)}px`,
        background: PALM.white,
        color: PALM.ink,
        border: `3px solid ${PALM.ink}`,
        borderRadius: Math.round(size.font * 0.8),
        boxShadow: `0 0 0 3px ${PALM.white}, 4px 4px 0 3px ${PALM.ink}`,
      }
    : settings.look === "shade"
      ? {
          padding: `${Math.round(size.font * 0.3)}px ${Math.round(size.font * 0.55)}px`,
          background: "rgba(14,14,14,.55)",
          color: PALM.white,
          borderRadius: Math.round(size.font * 0.6),
          textShadow: `0 1px 2px rgba(0,0,0,.7)`,
        }
      : { padding: `${Math.round(size.font * 0.12)}px 0`, color: PALM.white, textShadow: videoTextShadow(size.font) };

  const icon = settings.showAvatars ? (
    <span style={{ position: "relative", flexShrink: 0 }}>
      <Avatar item={item} size={avatar} />
      <span style={{ position: "absolute", right: -badge * 0.3, bottom: -badge * 0.25 }}>
        <ChatPlatformBadge platform={platform} size={badge} />
      </span>
    </span>
  ) : (
    <span style={{ paddingTop: Math.round(size.font * 0.08), flexShrink: 0 }}>
      <ChatPlatformBadge platform={platform} size={Math.round(size.font * 1.25)} />
    </span>
  );

  return (
    <div
      style={{
        display: "flex",
        alignItems: card ? "flex-start" : "center",
        gap: Math.round(size.font * 0.5),
        maxWidth: "100%",
        alignSelf: fromLeft ? "flex-start" : "flex-end",
        boxSizing: "border-box",
        ...look,
        animation: animations.join(", "),
      }}
    >
      {icon}
      {card ? (
        <span style={{ minWidth: 0, display: "flex", flexDirection: "column", lineHeight: 1.15 }}>
          {item.user ? (
            <span
              style={{
                fontSize: Math.round(size.font * 0.78),
                fontWeight: 900,
                fontStyle: "italic",
                color: platform === "tiktok" ? "#E8264A" : PALM.ink,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              @{item.user}
            </span>
          ) : null}
          <span style={{ fontSize: size.font, fontWeight: 700, overflowWrap: "anywhere", ...clamp3 }}>{item.text}</span>
        </span>
      ) : (
        // Como cualquier chat en vivo: «@usuario  mensaje» en el mismo renglón (ocupa menos alto). SIN overflow: hidden
        // (recortaría el contorno de la letra): el texto se acorta antes, a lo que cabe en ~3 renglones.
        <span style={{ minWidth: 0, fontSize: size.font, fontWeight: 800, lineHeight: 1.2, overflowWrap: "anywhere" }}>
          {item.user ? (
            <>
              <span style={{ color: NAME_ON_VIDEO[platform], fontWeight: 900, marginRight: Math.round(size.font * 0.1) }}>@{item.user}</span>
              {/* Espacio de verdad: sin él «@usuario» y la primera palabra son una sola y se parte a la mitad. */}{" "}
            </>
          ) : null}
          {fitText(item.text, (item.user ? item.user.length + 2 : 0), settings.width, size.font, showIcon(settings, avatar, size.font))}
        </span>
      )}
    </div>
  );
}

/** Ancho que ocupa la foto o el ícono (más su separación), para saber cuánto texto cabe. */
const showIcon = (settings: ChatSettings, avatar: number, font: number) =>
  (settings.showAvatars ? avatar : Math.round(font * 1.25)) + Math.round(font * 0.5);

/**
 * Acorta el mensaje a lo que cabe en ~3 renglones (con «…»), sin recortar con CSS: el contorno de la letra se sale de
 * su caja y `overflow: hidden` lo cortaba (orilla de la primera letra y abajo del último renglón).
 */
function fitText(text: string, used: number, width: number, font: number, icon: number) {
  const perLine = Math.max(8, Math.floor((width - icon) / (font * 0.56)));
  const max = Math.max(12, perLine * 3 - used);
  const chars = Array.from(text); // no partir emojis a la mitad
  return chars.length <= max ? text : `${chars.slice(0, max - 1).join("").trimEnd()}…`;
}

const clamp3: CSSProperties = { display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" };

/** La columna de comentarios (sin posición absoluta: el overlay y la vista previa la colocan). */
export function ChatColumn({ items, settings, now }: { items: LiveOverlayChatItem[]; settings: ChatSettings; now: number }) {
  const box = chatBox(settings);
  const fromLeft = settings.corner === "tl" || settings.corner === "bl";
  return (
    <div
      style={{
        width: box.width,
        display: "flex",
        flexDirection: "column",
        justifyContent: box.anchor === "top" ? "flex-start" : "flex-end",
        gap: settings.look === "card" ? 8 : 5,
      }}
    >
      {items.map((item) => {
        const at = Date.parse(item.receivedAt);
        return <ChatBubble key={item.id} item={item} settings={settings} ageMs={Number.isFinite(at) ? Math.max(0, now - at) : 0} fromLeft={fromLeft} />;
      })}
    </div>
  );
}

/** Revisa cada segundo qué comentarios siguen vivos (solo si se van solos). */
export function useChatNow(active: boolean, lifeSec: number, clock: () => number) {
  const [now, setNow] = useState(() => clock());
  useEffect(() => {
    setNow(clock());
    if (!active || lifeSec <= 0) return;
    const t = window.setInterval(() => setNow(clock()), 1000);
    return () => window.clearInterval(t);
  }, [active, lifeSec, clock]);
  return now;
}

export default function UnifiedChatScene({
  scenes,
  feed,
  hidden,
  className,
}: {
  scenes: LiveOverlayScene[];
  feed: LiveOverlayChatItem[];
  hidden?: boolean;
  className?: string;
}) {
  const chat = useMemo(() => unifiedChatFromScenes(scenes), [scenes]);
  const now = useChatNow(chat.visible, chat.lifeSec, overlayNow);
  // `feed` cambia con cada mensaje: vuelve a calcular con la hora de ahora (el intervalo solo cubre los que se van).
  const items = useMemo(() => visibleChatItems(feed, chat, Math.max(now, overlayNow())), [feed, chat, now]);
  if (!chat.visible || hidden || !items.length) return null;
  const box = chatBox(chat);
  return (
    <div
      className={className}
      style={{
        position: "absolute",
        left: box.left,
        right: box.right,
        top: box.top,
        bottom: box.bottom,
        zIndex: 13,
        pointerEvents: "none",
      }}
    >
      <UnifiedChatKeyframes />
      <ChatColumn items={items} settings={chat} now={Math.max(now, overlayNow())} />
    </div>
  );
}
