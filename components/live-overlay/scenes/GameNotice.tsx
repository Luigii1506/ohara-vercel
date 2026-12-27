"use client";

import { useEffect, useRef, useState } from "react";
import { PALM, SAFE_ZONE, stickerShadow } from "@/components/live-overlay/overlayTheme";
import { CHESTS_SCENE_ID, GAMES, GAME_NOTICE_SCENE_ID, OVERLAY_SIZE, SALA_URL, readNotice, readOnAir, type GameNoticeOnAir } from "@/lib/chests/rules";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";

/**
 * El aviso de los juegos (lib/chests/notice.ts): por dónde se entra («oharatcg.com/jugar») o «¿Quién juega?» mientras un juego rápido tenga lugar.
 * Va pegado abajo de la zona segura; con una partida en pantalla se pone debajo de su ventana para no taparla.
 */

const WIDTH = 526;
const OUT_MS = 300;

export default function GameNoticeScene({ scenes, hidden, className }: { scenes: LiveOverlayScene[]; hidden: boolean; className?: string }) {
  const scene = scenes.find((s) => s.id === GAME_NOTICE_SCENE_ID);
  const visible = scene?.visible === true && !hidden;
  // Al quitarlo se va con lo que decía.
  const last = useRef<GameNoticeOnAir | null>(null);
  if (scene?.visible) last.current = readNotice(scene.props);
  const [mounted, setMounted] = useState(false);
  const [inside, setInside] = useState(false);
  useEffect(() => {
    if (visible) {
      setMounted(true);
      const timer = window.setTimeout(() => setInside(true), 30);
      return () => window.clearTimeout(timer);
    }
    setInside(false);
    const timer = window.setTimeout(() => setMounted(false), OUT_MS);
    return () => window.clearTimeout(timer);
  }, [visible]);

  const notice = last.current;
  if (!mounted || !notice) return null;
  const game = scenes.find((s) => s.id === CHESTS_SCENE_ID);
  const onAir = game?.visible ? readOnAir(game.props) : null;
  const box = onAir && !onAir.hold ? onAir.box : null;
  const { offer } = notice;
  const safeBottom = OVERLAY_SIZE.height - (SAFE_ZONE.top + SAFE_ZONE.height);
  const below = box ? box.y + box.height + 22 : null;
  return (
    <div
      className={className}
      style={{
        position: "absolute",
        left: SAFE_ZONE.left,
        width: WIDTH,
        ...(below !== null && below < OVERLAY_SIZE.height - 220 ? { top: below } : { bottom: safeBottom + 10 }),
        zIndex: 27,
        pointerEvents: "none",
        opacity: inside ? 1 : 0,
        transform: inside ? "none" : "translateY(26px) scale(0.94)",
        transition: `opacity ${OUT_MS}ms ease-out, transform ${OUT_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
        borderRadius: 20,
        border: `5px solid ${PALM.ink}`,
        background: PALM.white,
        boxShadow: stickerShadow(7),
        color: PALM.ink,
        overflow: "hidden",
        textAlign: "center",
      }}
    >
      <div style={{ background: PALM.yellow, borderBottom: `5px solid ${PALM.ink}`, padding: "8px 14px 9px", fontSize: offer ? 44 : 38, lineHeight: 1 }}>{offer ? "¿Quién juega?" : "¡Juega con Ohara chan!"}</div>
      <div style={{ padding: "12px 16px 13px", fontSize: 25, lineHeight: 1.2 }}>
        {offer ? `«${GAMES[offer.game].name.es}» · ${offer.left === 1 ? "queda 1 lugar" : `quedan ${offer.left} lugares`}` : "Entra y escribe tu usuario de Palmstreet"}
      </div>
      <div style={{ background: PALM.ink, color: PALM.white, fontSize: 37, lineHeight: 1, padding: "10px 14px 13px" }}>{SALA_URL}</div>
    </div>
  );
}
