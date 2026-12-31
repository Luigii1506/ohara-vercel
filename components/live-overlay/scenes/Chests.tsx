"use client";

import { useEffect, useRef, useState } from "react";
import { PALM, SAFE_ZONE, stickerShadow } from "@/components/live-overlay/overlayTheme";
import { CHESTS_SCENE_ID, OVERLAY_SIZE, camIn, obsHref, readOnAir, type GameBox, type ObsCam } from "@/lib/chests/rules";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";

/**
 * Los juegos de Ohara chan en OBS (Studio → Juegos → En OBS): el mismo juego (public/juegos/) en una ventana dentro de
 * la zona segura (o donde la haya puesto el dueño: Studio → Juegos → En el stream), en vivo o repetido. El juego avisa cuando ya cargó (hasta entonces no se ve nada) y cuando terminó; solo la
 * página de OBS se lo dice al servidor, que la quita (lib/chests/obs.ts). Mientras la mesa espera (`hold`) ya está cargado, sin verse.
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
  /** Mystery, ¡HIT! o Ranking en pantalla, o la mesa todavía no empieza: está ahí, pero no se ve. */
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
      box={onAir.box}
      cam={camIn(onAir, onAir.tableId)}
      camKey={onAir.camTable === onAir.tableId ? onAir.camKey : null}
      hidden={hidden || onAir.hold}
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

function GameWindow({ src, box, cam, camKey, hidden, onShowing, onDone }: { src: string; box: GameBox; cam: ObsCam; camKey: string | null; hidden: boolean; onShowing: (showing: boolean) => void; onDone: () => void }) {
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

  // A quién sigue la cámara (public/juegos/motor/sigue.js): cambia a media partida, sin recargar.
  useEffect(() => {
    if (ready) frame.current?.contentWindow?.postMessage({ camara: cam, llave: camKey }, window.location.origin);
  }, [ready, cam, camKey]);

  const visible = ready && !hidden;
  // Fuera de la zona segura no le estorba a la fila ni a los contadores: se quedan.
  const covers = visible && box.x < SAFE_ZONE.left + SAFE_ZONE.width && box.x + box.width > SAFE_ZONE.left && box.y < SAFE_ZONE.top + SAFE_ZONE.height && box.y + box.height > SAFE_ZONE.top;
  useEffect(() => {
    onShowing(covers);
    return () => onShowing(false);
  }, [covers, onShowing]);
  // De orilla a orilla no lleva marco.
  const full = box.width >= OVERLAY_SIZE.width;
  return (
    <div
      style={{
        position: "absolute",
        boxSizing: "border-box",
        left: box.x,
        top: box.y,
        width: box.width,
        height: box.height,
        transition: "left 0.35s, top 0.35s, width 0.35s, height 0.35s",
        zIndex: 15,
        pointerEvents: "none",
        opacity: visible ? 1 : 0,
        borderRadius: full ? 0 : 20,
        border: full ? 0 : `${BORDER}px solid ${PALM.ink}`,
        background: PALM.ink,
        boxShadow: full ? undefined : stickerShadow(7),
        overflow: "hidden",
        animation: ready ? `${ENTER} 0.6s cubic-bezier(0.22, 1.3, 0.36, 1)` : undefined,
      }}
    >
      <style>{`@keyframes ${ENTER} { from { transform: scale(0.6) translateY(40px); } to { transform: none; } }`}</style>
      <iframe ref={frame} src={href} title="Juego de Ohara chan" allow="autoplay" style={{ display: "block", width: "100%", height: "100%", border: 0 }} />
    </div>
  );
}
