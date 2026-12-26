"use client";

import { useEffect, useRef, useState } from "react";
import { PALM, SAFE_ZONE, stickerShadow } from "@/components/live-overlay/overlayTheme";
import { CHESTS_SCENE_ID, DOOR_COMMAND, GAMES, GAME_NOTICE_SCENE_ID, OVERLAY_SIZE, readNotice, readOnAir, type GameNoticeOnAir } from "@/lib/chests/rules";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";

/**
 * El aviso de los juegos (lib/chests/notice.ts): «¡Les toca! @a @b…» o la invitación a jugar. Va pegado abajo de la zona segura, encima de
 * lo que haya: mientras se llama a una tanda el juego todavía no empieza. La invitación no tapa una partida: se pone debajo de su ventana.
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
  const box = game?.visible && !notice.people.length ? readOnAir(game.props).box : null;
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
      <div style={{ background: PALM.yellow, borderBottom: `5px solid ${PALM.ink}`, padding: "8px 14px 9px", fontSize: notice.people.length ? 44 : 38, lineHeight: 1 }}>
        {notice.people.length ? (notice.people.length === 1 ? "¡Te toca!" : "¡Les toca!") : "¡Juega con Ohara chan!"}
      </div>
      {notice.people.length ? (
        <div style={{ display: "grid", gridTemplateColumns: notice.people.length === 1 ? "1fr" : "1fr 1fr", gap: "10px 14px", padding: "13px 16px" }}>
          {notice.people.map((person) => (
            <div key={person.name} style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
              <Face name={person.name} avatar={person.avatar} />
              <span style={{ fontSize: 26, lineHeight: 1.15, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>@{person.name}</span>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ padding: "12px 16px 13px", fontSize: 25, lineHeight: 1.2 }}>
          «{GAMES[notice.game].name.es}»: entra al link y escribe en este chat{" "}
          <span style={{ whiteSpace: "nowrap", background: PALM.yellow, borderRadius: 8, padding: "0 8px" }}>{DOOR_COMMAND} + tu número</span>
        </div>
      )}
      <div style={{ background: PALM.ink, color: PALM.white, fontSize: 31, lineHeight: 1, padding: "9px 14px 11px" }}>oharatcg.com/juegos</div>
    </div>
  );
}

function Face({ name, avatar }: { name: string; avatar: string | null }) {
  const [broken, setBroken] = useState(false);
  const style = { width: 44, height: 44, flexShrink: 0, borderRadius: "50%", border: `3px solid ${PALM.ink}` } as const;
  if (avatar && !broken)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={avatar} alt="" onError={() => setBroken(true)} style={{ ...style, objectFit: "cover" }} />;
  return <span style={{ ...style, display: "grid", placeItems: "center", background: PALM.yellow, fontSize: 22 }}>{name.slice(0, 1).toUpperCase()}</span>;
}
