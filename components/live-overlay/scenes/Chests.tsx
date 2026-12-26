"use client";

import { useEffect, useRef, useState } from "react";
import { PALM, SAFE_ZONE, stickerShadow } from "@/components/live-overlay/overlayTheme";
import { CHESTS_SCENE_ID, obsHref, readOnAir } from "@/lib/chests/rules";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";

/**
 * Los juegos de Ohara chan en OBS (Studio → Juegos → En OBS): el mismo juego (public/juegos/) en una ventana dentro de
 * la zona segura, en vivo o repetido. El juego avisa cuando ya cargó (hasta entonces no se ve nada) y cuando terminó; solo la
 * página de OBS se lo dice al servidor, que mete la partida que sigue (lib/chests/obs.ts).
 */

const ENTER = "chests-enter";
const BORDER = 5;
/** Si el juego no carga en este tiempo, se salta: no puede dejar parada la fila. */
const LOAD_LIMIT_MS = 30_000;

export default function ChestsScene({
  scenes,
  token,
  hidden,
  onShowing,
}: {
  scenes: LiveOverlayScene[];
  token: string;
  /** Mystery, ¡HIT! o Ranking en pantalla: el juego sigue, pero no se ve. */
  hidden: boolean;
  onShowing: (showing: boolean) => void;
}) {
  const scene = scenes.find((s) => s.id === CHESTS_SCENE_ID);
  const onAir = readOnAir(scene?.props);
  const shownAt = scene?.visible && (onAir.playId || onAir.tableId) ? (scene.triggeredAt ?? null) : null;
  const [over, setOver] = useState<string | null>(null);
  if (!shownAt || over === shownAt) return null;
  return (
    <GameWindow
      key={shownAt}
      src={obsHref(token, onAir)}
      hidden={hidden}
      onShowing={onShowing}
      onDone={() => {
        setOver(shownAt);
        if (window.self === window.top) tellServer(token, shownAt);
      }}
    />
  );
}

function tellServer(token: string, shownAt: string, attempt = 0) {
  fetch("/api/live-overlay/chests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, shownAt }) })
    .then((res) => {
      if (!res.ok && res.status >= 500) throw new Error(String(res.status));
    })
    .catch(() => {
      if (attempt < 5) window.setTimeout(() => tellServer(token, shownAt, attempt + 1), 2000 * (attempt + 1));
    });
}

function GameWindow({ src, hidden, onShowing, onDone }: { src: string; hidden: boolean; onShowing: (showing: boolean) => void; onDone: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  // Prender o quitar el sonido a media partida no la recarga: vale desde la siguiente.
  const [href] = useState(src);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const limit = window.setTimeout(() => done.current(), LOAD_LIMIT_MS);
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      const state = (event.data as { cofres?: unknown; juego?: unknown } | null)?.juego ?? (event.data as { cofres?: unknown } | null)?.cofres;
      if (state === "ready") {
        window.clearTimeout(limit);
        setReady(true);
      } else if (state === "done") done.current();
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.clearTimeout(limit);
      window.removeEventListener("message", onMessage);
    };
  }, []);

  const visible = ready && !hidden;
  useEffect(() => {
    onShowing(visible);
    return () => onShowing(false);
  }, [visible, onShowing]);

  const width = SAFE_ZONE.width - 12;
  const height = SAFE_ZONE.height - 12;
  return (
    <div
      style={{
        position: "absolute",
        left: SAFE_ZONE.left,
        top: SAFE_ZONE.top,
        width,
        height,
        zIndex: 15,
        pointerEvents: "none",
        opacity: visible ? 1 : 0,
        borderRadius: 20,
        border: `${BORDER}px solid ${PALM.ink}`,
        background: PALM.ink,
        boxShadow: stickerShadow(7),
        overflow: "hidden",
        animation: ready ? `${ENTER} 0.6s cubic-bezier(0.22, 1.3, 0.36, 1)` : undefined,
      }}
    >
      <style>{`@keyframes ${ENTER} { from { transform: scale(0.6) translateY(40px); } to { transform: none; } }`}</style>
      <iframe ref={frame} src={href} title="Juego de Ohara chan" allow="autoplay" style={{ display: "block", width: "100%", height: "100%", border: 0 }} />
    </div>
  );
}
