"use client";

import { useEffect, useMemo, useState } from "react";
import { Palmtree } from "lucide-react";
import type { LiveOverlayChatItem, LiveOverlayScene } from "@/lib/live-overlay/types";
import { PALM } from "@/components/live-overlay/overlayTheme";
import { overlayNow } from "@/lib/live-overlay/clock";
import { TikTokGlyph } from "@/components/live-stream/PlatformIcon";
import {
  CHAT_SIZES,
  chatBox,
  unifiedChatFromScenes,
  visibleChatItems,
  type ChatPlatform,
  type ChatSettings,
} from "@/lib/live-overlay/unifiedChat";

/**
 * Chat unificado en pantalla (Live Desk → Efectos → Chat en pantalla): los comentarios de Palmstreet y de TikTok juntos,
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
  const size = CHAT_SIZES.find((s) => s.id === settings.size) ?? CHAT_SIZES[1];
  const platform: ChatPlatform = item.platform ?? "tiktok";
  const lifeMs = settings.lifeSec * 1000;
  // La edad AL APARECER: los retrasos no deben cambiar después (cambiarlos mueve la animación a la mitad).
  const [bornAge] = useState(ageMs);
  // Todo en el shorthand (con su retraso): mezclar animation + animationDelay confunde a React al cambiar.
  const animations = [`${fromLeft ? IN_L : IN_R} .45s cubic-bezier(.2,.9,.25,1.15) ${-Math.min(bornAge, 450)}ms both`];
  if (lifeMs > 0) animations.push(`${OUT} ${FADE_MS}ms ease ${lifeMs - FADE_MS - bornAge}ms forwards`);
  const badge = Math.round(size.avatar * 0.62);
  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: Math.round(size.font * 0.5),
        maxWidth: "100%",
        alignSelf: fromLeft ? "flex-start" : "flex-end",
        boxSizing: "border-box",
        padding: `${Math.round(size.font * 0.42)}px ${Math.round(size.font * 0.6)}px`,
        background: PALM.white,
        color: PALM.ink,
        border: `3px solid ${PALM.ink}`,
        borderRadius: Math.round(size.font * 0.8),
        boxShadow: `0 0 0 3px ${PALM.white}, 4px 4px 0 3px ${PALM.ink}`,
        animation: animations.join(", "),
      }}
    >
      {settings.showAvatars ? (
        <span style={{ position: "relative", flexShrink: 0 }}>
          <Avatar item={item} size={size.avatar} />
          <span style={{ position: "absolute", right: -badge * 0.3, bottom: -badge * 0.25 }}>
            <ChatPlatformBadge platform={platform} size={badge} />
          </span>
        </span>
      ) : (
        <span style={{ paddingTop: Math.round(size.font * 0.08) }}>
          <ChatPlatformBadge platform={platform} size={Math.round(size.font * 1.25)} />
        </span>
      )}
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
        <span
          style={{
            fontSize: size.font,
            fontWeight: 700,
            overflowWrap: "anywhere",
            display: "-webkit-box",
            WebkitLineClamp: 3,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {item.text}
        </span>
      </span>
    </div>
  );
}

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
        gap: 8,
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
