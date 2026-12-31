"use client";

import { useEffect, useRef, useState } from "react";
import { PALM, SAFE_ZONE, stickerShadow } from "@/components/live-overlay/overlayTheme";
import { GAMES, SALA_SCENE_ID, SALA_URL, bossName, isBossGame, isTableGame, readSalaOnAir, seatColor, type RoomOnStream, type RoomPerson } from "@/lib/chests/rules";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";

/**
 * La sala en el stream (Studio → En vivo → Sala → «Sala en el stream»; lib/chests/sala.ts la pone al día): los lugares de la mesa que sigue, quién
 * espera adentro y quién tiene ficha y no ha entrado. Ocupa la zona segura: mientras se ve, lo demás del HUD se esconde. Con una partida en pantalla se
 * esconde ella y regresa sola.
 */

const OUT_MS = 300;
/** Cada cuánto pasan los nombres cuando no caben todos. */
const PAGE_MS = 5000;
const SEAT_H = 40;
const NAME_H = 27;
/** Todo opaco: sobre el magenta del chroma, lo medio transparente sale morado. */
export const SOFT = "#E9E6DC";
export const GRAY = "#6B675C";

type SceneProps = { scenes: LiveOverlayScene[]; hidden: boolean; className?: string; onShowing: (showing: boolean) => void };

/** La tarjeta que llena la zona segura: entra y sale con lo que decía. La usan la sala y los resultados. */
export function StageCard({ visible, className, onShowing, children }: Pick<SceneProps, "className" | "onShowing"> & { visible: boolean; children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const [inside, setInside] = useState(false);
  useEffect(() => {
    onShowing(visible);
    if (visible) {
      setMounted(true);
      const timer = window.setTimeout(() => setInside(true), 30);
      return () => window.clearTimeout(timer);
    }
    setInside(false);
    const timer = window.setTimeout(() => setMounted(false), OUT_MS);
    return () => window.clearTimeout(timer);
  }, [visible, onShowing]);

  return mounted ? (
    <div
      className={className}
      style={{
        position: "absolute",
        left: SAFE_ZONE.left,
        top: SAFE_ZONE.top,
        width: 526,
        zIndex: 25,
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
      }}
    >
      {children}
    </div>
  ) : null;
}

/** Lo que se ve; al quitarlo, lo último que se vio (mientras sale). */
export function useLastSeen<T>(now: T | null) {
  const last = useRef<T | null>(null);
  if (now) last.current = now;
  return last.current;
}

export default function SalaRoomScene({ scenes, hidden, className, onShowing }: SceneProps) {
  const scene = scenes.find((s) => s.id === SALA_SCENE_ID);
  const now = scene?.visible ? readSalaOnAir(scene.props).room : null;
  const room = useLastSeen(now);
  return (
    <StageCard visible={now !== null && !hidden} className={className} onShowing={onShowing}>
      {room ? <Room room={room} /> : null}
    </StageCard>
  );
}

function Room({ room }: { room: RoomOnStream }) {
  const mesa = isTableGame(room.game);
  const here = room.seats.filter((s) => s.here === "here").length;
  // Con menos lugares caben más nombres abajo.
  const wide = room.size > 4; // de 5 a 8 lugares van en dos columnas
  const rows = room.size > 3 ? 3 : room.size > 2 ? 4 : 5;
  const both = room.waitingCount > 0 && room.missingCount > 0;
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 12, background: PALM.yellow, borderBottom: `5px solid ${PALM.ink}`, padding: "7px 14px 8px" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 17, lineHeight: 1.1 }}>{room.quick ? "¿Quién juega?" : `Mesa ${room.number}`}</div>
          <div style={{ fontSize: 29, lineHeight: 1.05, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{GAMES[room.game].name.es}</div>
        </div>
        <div style={{ flexShrink: 0, fontSize: 24, lineHeight: 1, padding: "8px 12px 9px", borderRadius: 12, background: here >= room.size ? PALM.lime : PALM.white, border: `3px solid ${PALM.ink}` }}>
          {here >= room.size ? "¡Completa!" : room.size - here === 1 ? "Falta 1" : `Faltan ${room.size - here}`}
        </div>
      </div>
      <ul style={{ margin: 0, padding: "4px 14px", listStyle: "none", ...(wide ? { display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 14 } : null) }}>
        {Array.from({ length: room.size }, (_, color) => {
          const seat = room.seats.find((s) => s.color === color);
          return (
            <li key={color} style={{ display: "flex", alignItems: "center", gap: wide ? 8 : 10, height: wide ? 50 : SEAT_H, gridColumn: wide && color === 0 && isBossGame(room.game) && room.seats.filter((s) => s.boss).length < 2 ? "1 / -1" : undefined }}>
              {seat ? <Photo who={seat} size={32} ring={mesa ? seatColor(seat) : PALM.ink} dim={seat.here !== "here"} /> : <span style={{ width: 32, height: 32, borderRadius: 999, border: `3px dashed ${GRAY}`, flexShrink: 0 }} />}
              <div style={wide ? { minWidth: 0 } : { display: "contents" }}>
                <Name text={seat ? `@${seat.name}` : room.open ? "Lugar libre" : "Por elegir"} size={wide ? 21 : 25} width={wide ? 191 : 326} color={seat ? PALM.ink : GRAY} />
                {seat ? (
                  <span style={{ marginLeft: wide ? 0 : "auto", display: "inline-block", flexShrink: 0, fontSize: wide ? 14 : 18, lineHeight: 1, padding: wide ? "3px 7px 4px" : "6px 10px 7px", borderRadius: wide ? 7 : 9, verticalAlign: "top", background: seat.here === "here" ? PALM.lime : PALM.ink, color: seat.here === "here" ? PALM.ink : PALM.white }}>
                    {`${seat.boss ? `Es ${bossName(room.game)} · ` : ""}${seat.here === "here" ? "Adentro" : seat.here ? "Se salió" : "Falta"}`}
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      {room.waitingCount || room.missingCount ? (
        <div style={{ display: "grid", gridTemplateColumns: both ? "1fr 1fr" : "1fr", borderTop: `4px solid ${PALM.ink}`, background: SOFT }}>
          {room.waitingCount ? <Group title="Adentro, esperando" total={room.waitingCount} people={room.waiting} rows={rows} wide={!both} /> : null}
          {room.missingCount ? <Group title="Faltan de entrar" total={room.missingCount} people={room.missing} rows={rows} wide={!both} line={both} /> : null}
        </div>
      ) : null}
      <div style={{ background: PALM.ink, color: PALM.white, fontSize: 25, lineHeight: 1, padding: "8px 14px 10px", textAlign: "center" }}>
        Entra en <span style={{ color: PALM.yellow }}>{SALA_URL}</span>
      </div>
    </>
  );
}

/** Una lista de gente; si no cabe, pasa de página sola. */
function Group({ title, total, people, rows, wide, line = false }: { title: string; total: number; people: RoomPerson[]; rows: number; wide: boolean; line?: boolean }) {
  const [tick, setTick] = useState(0);
  const fit = rows * (wide ? 2 : 1);
  const pages = Math.ceil(people.length / fit);
  useEffect(() => {
    if (pages < 2) return;
    const timer = window.setInterval(() => setTick((n) => n + 1), PAGE_MS);
    return () => window.clearInterval(timer);
  }, [pages]);
  const page = tick % pages;
  // Con varias páginas la caja no cambia de alto.
  const tall = Math.min(rows, Math.ceil(people.length / (wide ? 2 : 1)));
  return (
    <div style={{ minWidth: 0, padding: "5px 12px 6px", borderLeft: line ? `4px solid ${PALM.ink}` : undefined }}>
      <div style={{ fontSize: 19, lineHeight: 1.1, marginBottom: 2 }}>
        {title} · {total}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: wide ? "1fr 1fr" : "1fr", gridAutoRows: NAME_H, columnGap: 14, height: tall * NAME_H }}>
        {people.slice(page * fit, page * fit + fit).map((p) => (
          <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <Photo who={p} size={22} ring={PALM.ink} />
            <Name text={`@${p.name}`} size={19} width={202} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** El nombre completo en un renglón: si no cabe, se hace angosto. */
export function Name({ text, size, width, color = PALM.ink }: { text: string; size: number; width: number; color?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState(1);
  useEffect(() => {
    let alive = true;
    const measure = () => alive && ref.current && setFit(Math.min(1, width / Math.max(1, ref.current.offsetWidth)));
    measure();
    // La letra puede llegar después.
    void document.fonts?.ready.then(measure);
    return () => {
      alive = false;
    };
  }, [text, size, width]);
  return (
    <span style={{ display: "block", width, flexShrink: 0, color, fontSize: size, lineHeight: 1.15 }}>
      <span ref={ref} style={{ display: "inline-block", whiteSpace: "nowrap", transform: `scaleX(${fit})`, transformOrigin: "left center" }}>
        {text}
      </span>
    </span>
  );
}

export function Photo({ who, size, ring, dim = false }: { who: Pick<RoomPerson, "name" | "avatarUrl">; size: number; ring: string; dim?: boolean }) {
  const [broken, setBroken] = useState<string | null>(null);
  const style = { width: size, height: size, borderRadius: 999, border: `3px solid ${ring}`, flexShrink: 0, filter: dim ? "grayscale(1)" : undefined } as const;
  return who.avatarUrl && broken !== who.avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={who.avatarUrl} alt="" onError={() => setBroken(who.avatarUrl)} style={{ ...style, objectFit: "cover", background: PALM.white }} />
  ) : (
    <span style={{ ...style, display: "grid", placeItems: "center", background: PALM.white, fontSize: size * 0.5, lineHeight: 1, textTransform: "uppercase" }}>{who.name.charAt(0) || "?"}</span>
  );
}
