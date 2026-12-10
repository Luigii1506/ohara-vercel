"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  COLOR_BREAK_FIRE_STREAK,
  COLOR_BREAK_META,
  COLOR_BREAK_WARM_STREAK,
  colorBreakStatus,
  type ColorBreakColor,
  type ColorBreakEvent,
  type ColorBreakSeat,
  type LiveOverlayColorBreak,
} from "@/lib/live-overlay/colorBreak";
import { PALM, SAFE_ZONE, outlinedText, stickerShadow } from "@/components/live-overlay/overlayTheme";
import ConfettiLayer from "@/components/live-overlay/scenes/ConfettiLayer";
import { playOverlaySfx } from "@/lib/live-overlay/sfx";

/**
 * Break de colores en el overlay (cuando está prendido, es lo ÚNICO que se ve).
 *
 *   ┌──────── BREAK DE COLORES · 14/24 ────────┐   ← caja: un cuadrito por sobre
 *   [ROJO ]                          [MORADO]
 *   [VERDE]   (centro libre: se      [NEGRO ]   ← lugares compactos
 *   [AZUL ]    ve cómo abres)        [AMARI.]
 *
 * Todo dentro de la zona segura de Palmstreet. Animaciones:
 *   · lugar apagado → se prende cuando alguien lo compra (+ aviso)
 *   · "¡Mesa completa!" al venderse los 6 (se va solo)
 *   · +1: sobre que vuela del centro al lugar, el número brinca
 *   · 2 seguidos: "entrando en calor" · 3+: en llamas
 *   · corona al que va ganando; cambio de líder / empate / racha apagada
 *   · caja terminada: ganador con confeti
 * Cada evento se anima una sola vez (por id) y solo si es reciente.
 */

/**
 * Layout compacto: 3 lugares a cada lado y el centro libre para el stream.
 * Todo va centrado en el LIENZO (710 px), no en la zona segura (82–620, que
 * está 8 px corrida): margen visual igual a los dos lados. Las piezas sticker
 * miden de más 4 px a la izquierda (borde) y 10 px a la derecha (sombra).
 */
const CANVAS_W = 710;
const CENTER_X = CANVAS_W / 2;
/** Margen visual a cada lado (la zona segura deja 82 a la izq. y 90 a la der.). */
const MARGIN_X = 90;
const RING = 4;
const SHADOW = 10;
const TILE_W = 88;
const TILE_H = 84;
const TILE_GAP = 22;
const HEADER_H = 58;
/** Entre la barra y los lugares (deja aire para la corona). */
const GAP = 24;
/** Todo el juego baja esto (arriba tapaba el banner de Palmstreet). */
const TOP_OFFSET = 40;
const STAGE_TOP = SAFE_ZONE.top + TOP_OFFSET;
const TILES_TOP = STAGE_TOP + HEADER_H + GAP;
const COLS_H = TILE_H * 3 + TILE_GAP * 2;
const LEFT_X = MARGIN_X + RING;
const RIGHT_X = CANVAS_W - MARGIN_X - SHADOW - TILE_W;
/** La barra va de lado a lado, con el mismo margen visual que los lugares. */
const HEADER_X = MARGIN_X + RING;
const HEADER_W = CANVAS_W - MARGIN_X * 2 - RING - SHADOW;
/**
 * Centro libre entre las dos columnas (coordenadas del lienzo): ahí el overlay
 * pone la carta que buscas mientras el break está prendido.
 */
export const COLOR_BREAK_CENTER = {
  left: LEFT_X + TILE_W + SHADOW + 12,
  top: TILES_TOP,
  width: RIGHT_X - RING - 12 - (LEFT_X + TILE_W + SHADOW + 12),
  height: COLS_H,
} as const;
const LEFT: ColorBreakColor[] = ["red", "green", "blue"];
const RIGHT: ColorBreakColor[] = ["purple", "black", "yellow"];
/** Un evento más viejo que esto ya no se anima (recarga del overlay). */
const FRESH_MS = 8000;

const fresh = (at: string | null | undefined, ms = FRESH_MS) => Boolean(at) && Date.now() - Date.parse(at!) < ms;
const handle = (name: string) => `@${name.replace(/^@+/, "")}`;

/** Centro de un lugar en coordenadas del lienzo (para el sobre que vuela). */
function tileCenter(color: ColorBreakColor) {
  const leftIndex = LEFT.indexOf(color);
  const index = leftIndex >= 0 ? leftIndex : RIGHT.indexOf(color);
  const x = (leftIndex >= 0 ? LEFT_X : RIGHT_X) + TILE_W / 2;
  const y = TILES_TOP + index * (TILE_H + TILE_GAP) + TILE_H / 2;
  return { x, y };
}
const STAGE_CENTER = {
  x: CENTER_X,
  y: TILES_TOP + COLS_H / 2,
};

/** Mezcla dos colores hex (t = cuánto del segundo). */
function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number) =>
    Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t)
      .toString(16)
      .padStart(2, "0");
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

// ─── Avisos centrados (uno a la vez) ──────────────────────────────────────

type Banner =
  | { id: string; kind: "claim"; color: ColorBreakColor; username: string; avatarUrl: string | null }
  | { id: string; kind: "full" }
  | { id: string; kind: "lead"; color: ColorBreakColor; from: ColorBreakColor[]; streak: number }
  | { id: string; kind: "tie"; colors: ColorBreakColor[] }
  | { id: string; kind: "fire"; color: ColorBreakColor; streak: number }
  | { id: string; kind: "warm"; color: ColorBreakColor }
  | { id: string; kind: "broke"; color: ColorBreakColor; victim: ColorBreakColor; streak: number }
  | { id: string; kind: "finish" };

const BANNER_MS: Record<Banner["kind"], number> = {
  claim: 2600,
  full: 4800,
  lead: 3200,
  tie: 2400,
  fire: 2600,
  warm: 1900,
  broke: 2600,
  finish: 9000,
};

/** El aviso más importante de un sobre. */
function bannerForPack(event: ColorBreakEvent): Banner | null {
  const color = event.color;
  if (!color) return null;
  const id = event.id;
  if (event.finished) return { id, kind: "finish" };
  if (event.overtook?.length) return { id, kind: "lead", color, from: event.overtook, streak: event.streak ?? 1 };
  if (event.broke) return { id, kind: "broke", color, victim: event.broke.color, streak: event.broke.streak };
  const streak = event.streak ?? 1;
  if (streak === COLOR_BREAK_FIRE_STREAK || (streak > COLOR_BREAK_FIRE_STREAK && streak % 2 === 1))
    return { id, kind: "fire", color, streak };
  if (event.tied) return { id, kind: "tie", colors: [color] };
  if (streak === COLOR_BREAK_WARM_STREAK) return { id, kind: "warm", color };
  return null;
}

// ─── Componente principal ─────────────────────────────────────────────────

export default function ColorBreakStage({
  colorBreak,
  className = "",
}: {
  colorBreak: LiveOverlayColorBreak;
  className?: string;
}) {
  const status = colorBreakStatus(colorBreak);
  const seatsByColor = useMemo(
    () => Object.fromEntries(colorBreak.seats.map((s) => [s.color, s])) as Record<ColorBreakColor, ColorBreakSeat>,
    [colorBreak.seats]
  );

  // Cola de avisos centrados.
  const [banners, setBanners] = useState<Banner[]>([]);
  const banner = banners[0] ?? null;
  const pushBanner = (b: Banner) => setBanners((list) => (list.some((x) => x.id === b.id) ? list : [...list, b]));
  useEffect(() => {
    if (!banner) return;
    const t = window.setTimeout(() => setBanners((list) => list.slice(1)), BANNER_MS[banner.kind]);
    return () => window.clearTimeout(t);
  }, [banner]);

  // Confeti propio.
  const [bursts, setBursts] = useState<string[]>([]);
  const seq = useRef(0);
  const confetti = (n = 1, gap = 240) => {
    for (let i = 0; i < n; i++) {
      window.setTimeout(() => setBursts((b) => [...b, `cb-${seq.current++}`]), i * gap);
    }
  };

  // Lugares recién tomados (para el destello) y sobres que vuelan.
  const [ignite, setIgnite] = useState<Record<string, string>>({});
  const [flights, setFlights] = useState<{ id: string; color: ColorBreakColor }[]>([]);
  const [hitColor, setHitColor] = useState<{ color: ColorBreakColor; id: string } | null>(null);

  // ── Lugares: detectar quién acaba de tomar un color ──
  const prevSeats = useRef<Record<string, string | null> | null>(null);
  const roundRef = useRef(colorBreak.round);
  useEffect(() => {
    const now = Object.fromEntries(colorBreak.seats.map((s) => [s.color, s.username]));
    const prev = prevSeats.current;
    const sameRound = roundRef.current === colorBreak.round;
    roundRef.current = colorBreak.round;
    prevSeats.current = now;
    if (!prev || !sameRound) return;
    for (const seat of colorBreak.seats) {
      if (seat.username && prev[seat.color] !== seat.username) {
        const id = `${seat.color}:${seat.username}:${seat.claimedAt}`;
        setIgnite((m) => ({ ...m, [seat.color]: id }));
        window.setTimeout(
          () => setIgnite((m) => (m[seat.color] === id ? { ...m, [seat.color]: "" } : m)),
          1400
        );
        pushBanner({ id: `claim:${id}`, kind: "claim", color: seat.color, username: seat.username, avatarUrl: seat.avatarUrl });
        playOverlaySfx("coin");
      }
    }
  }, [colorBreak.seats, colorBreak.round]);

  // ── Mesa completa ──
  const seenFull = useRef<string | null>(null);
  useEffect(() => {
    const at = colorBreak.fullAt;
    if (!at || seenFull.current === at) return;
    const first = seenFull.current === null;
    seenFull.current = at;
    if (first && !fresh(at, 15000)) return;
    // Que el último "toma el color" se vea antes.
    window.setTimeout(() => {
      pushBanner({ id: `full:${at}`, kind: "full" });
    }, 300);
  }, [colorBreak.fullAt]);

  // ── Sobres ──
  const seenEvent = useRef<string | null>(null);
  useEffect(() => {
    const event = colorBreak.event;
    if (!event || seenEvent.current === event.id) return;
    seenEvent.current = event.id;
    if (!fresh(event.at)) return;
    if (event.kind !== "pack" || !event.color) return;
    const color = event.color;
    setFlights((f) => [...f, { id: event.id, color }]);
    window.setTimeout(() => {
      setFlights((f) => f.filter((x) => x.id !== event.id));
      setHitColor({ color, id: event.id });
      playOverlaySfx("pop");
    }, 620);
    const b = bannerForPack(event);
    if (b) {
      window.setTimeout(() => {
        pushBanner(b);
        if (b.kind === "lead") playOverlaySfx("levelup");
        else if (b.kind === "fire") playOverlaySfx("explosion");
        else if (b.kind === "broke") playOverlaySfx("ko");
        else if (b.kind === "warm" || b.kind === "tie") playOverlaySfx("ding");
        else if (b.kind === "finish") {
          playOverlaySfx("levelup");
          confetti(3, 350);
        }
      }, 700);
    }
  }, [colorBreak.event]);

  useEffect(() => {
    if (banner?.kind === "full") {
      playOverlaySfx("levelup");
      confetti(2);
    }
  }, [banner?.id]);

  const winners = status.finished ? status.leaders : [];

  return (
    <div className={`${className} pointer-events-none absolute inset-0 z-10`}>
      <ColorBreakKeyframes />

      {/* Caja: título + un cuadrito por sobre */}
      <Header colorBreak={colorBreak} status={status} />

      {/* Lugares: 3 a la izquierda, 3 a la derecha */}
      {[LEFT, RIGHT].map((column, side) => (
        <div
          key={side}
          className="absolute flex flex-col"
          style={{
            left: side === 0 ? LEFT_X : RIGHT_X,
            top: TILES_TOP,
            width: TILE_W,
            gap: TILE_GAP,
          }}
        >
          {column.map((color) => (
            <SeatTile
              key={color}
              seat={seatsByColor[color]}
              tilt={side === 0 ? -1.5 : 1.5}
              leader={status.leaders.includes(color) && !status.finished}
              winner={winners.includes(color)}
              streak={!status.finished && status.streak?.color === color ? status.streak.length : 0}
              igniteKey={ignite[color] || undefined}
              hitKey={hitColor?.color === color ? hitColor.id : undefined}
            />
          ))}
        </div>
      ))}

      {/* Sobres volando del centro a su lugar */}
      {flights.map((flight) => {
        const to = tileCenter(flight.color);
        const meta = COLOR_BREAK_META[flight.color];
        return (
          <div
            key={flight.id}
            className="absolute z-30 flex items-center justify-center rounded-lg border-[3px] text-[15px]"
            style={
              {
                left: STAGE_CENTER.x - 22,
                top: STAGE_CENTER.y - 30,
                width: 44,
                height: 60,
                background: `linear-gradient(150deg, ${meta.hex}, ${meta.deep})`,
                borderColor: PALM.white,
                boxShadow: `0 0 0 3px ${PALM.ink}, 0 0 24px ${meta.glow}`,
                color: meta.text,
                "--cb-dx": `${to.x - STAGE_CENTER.x}px`,
                "--cb-dy": `${to.y - STAGE_CENTER.y}px`,
                animation: "cb-fly 0.62s cubic-bezier(0.5,0,0.75,0) forwards",
              } as CSSProperties
            }
          >
            ★
          </div>
        );
      })}

      {/* Aviso centrado */}
      {banner ? <BannerCard key={banner.id} banner={banner} colorBreak={colorBreak} seatsByColor={seatsByColor} /> : null}

      {bursts.map((id) => (
        <ConfettiLayer key={id} durationMs={4200} onDone={() => setBursts((b) => b.filter((x) => x !== id))} />
      ))}
    </div>
  );
}

// ─── Caja (encabezado) ────────────────────────────────────────────────────

function Header({
  colorBreak,
  status,
}: {
  colorBreak: LiveOverlayColorBreak;
  status: ReturnType<typeof colorBreakStatus>;
}) {
  const right =
    status.phase === "finished"
      ? "¡TERMINADA!"
      : status.phase === "selling"
        ? `${status.claimed}/6 LUGARES`
        : `${status.opened}/${colorBreak.boxSize}`;
  return (
    <div
      className="absolute flex flex-col justify-center gap-1.5 rounded-2xl border-[4px] px-3.5"
      style={{
        left: HEADER_X,
        top: STAGE_TOP,
        width: HEADER_W,
        height: HEADER_H,
        background: PALM.ink,
        borderColor: PALM.ink,
        boxShadow: stickerShadow(6),
      }}
    >
      <div className="flex items-baseline justify-between gap-3 leading-none">
        <span className="flex items-baseline gap-2 text-[22px] uppercase tracking-wide" style={{ color: PALM.white }}>
          Break de
          <span className="cb-rainbow-text">colores</span>
        </span>
        <span className="text-[22px] tabular-nums" style={{ color: status.phase === "finished" ? PALM.yellow : PALM.lime }}>
          {right}
        </span>
      </div>
      {/* Un cuadrito por sobre, del color que se lo llevó */}
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${colorBreak.boxSize}, minmax(0, 1fr))` }}>
        {Array.from({ length: colorBreak.boxSize }, (_, i) => {
          const pack = colorBreak.packs[i];
          const meta = pack ? COLOR_BREAK_META[pack.color] : null;
          return (
            <span
              key={pack ? pack.id : `empty-${i}`}
              className="h-[11px] rounded-[3px]"
              style={
                meta
                  ? {
                      background: meta.hex,
                      boxShadow: `inset 0 0 0 1.5px ${pack!.color === "black" ? "#9CA3AF" : "rgba(255,255,255,0.55)"}`,
                      animation: i === colorBreak.packs.length - 1 ? "cb-pip 0.5s 0.6s cubic-bezier(0.34,1.56,0.64,1) both" : undefined,
                    }
                  : { background: "#2B2B2B" }
              }
            />
          );
        })}
      </div>
    </div>
  );
}

// ─── Un lugar ─────────────────────────────────────────────────────────────

function SeatTile({
  seat,
  tilt,
  leader,
  winner,
  streak,
  igniteKey,
  hitKey,
}: {
  seat: ColorBreakSeat;
  tilt: number;
  leader: boolean;
  winner: boolean;
  streak: number;
  igniteKey?: string;
  hitKey?: string;
}) {
  const meta = COLOR_BREAK_META[seat.color];
  const taken = Boolean(seat.username);
  const fire = taken && streak >= COLOR_BREAK_FIRE_STREAK;
  const warm = taken && streak === COLOR_BREAK_WARM_STREAK;
  const isBlack = seat.color === "black";

  if (!taken) {
    // Apagado: el color "sin luz", esperando comprador.
    return (
      <div
        className="relative flex flex-col items-center justify-center gap-1 rounded-xl border-[3px] border-dashed text-center"
        style={{
          height: TILE_H,
          transform: `rotate(${tilt}deg)`,
          background: `linear-gradient(160deg, ${mix(meta.hex, "#1A1A1A", 0.72)}, #121212)`,
          borderColor: mix(meta.hex, "#3A3A3A", 0.55),
        }}
      >
        <span
          className="rounded-md px-1.5 py-0.5 text-[13px] uppercase leading-none tracking-wide"
          style={{ background: mix(meta.hex, "#222222", 0.6), color: "#BDBDBD" }}
        >
          {meta.label}
        </span>
        <span className="flex h-7 w-7 items-center justify-center rounded-full border-[2px] border-dashed text-[14px]" style={{ borderColor: "#5A5A5A", color: "#7A7A7A" }}>
          ?
        </span>
        <span className="text-[10px] uppercase leading-none tracking-wider [animation:cb-breathe_2.4s_ease-in-out_infinite]" style={{ color: "#8A8A8A" }}>
          Disponible
        </span>
      </div>
    );
  }

  const ring = fire ? "#FFB020" : warm ? "#FF8A3D" : isBlack ? "#E4E4E7" : PALM.white;
  return (
    <div className="relative" style={{ height: TILE_H, transform: `rotate(${tilt}deg)` }}>
      {/* Corona / trofeo arriba del lugar */}
      {leader || winner ? (
        <span
          className="absolute -top-[17px] left-1/2 z-30 text-[22px] leading-none [animation:cb-crown_1.6s_ease-in-out_infinite]"
          style={{ filter: "drop-shadow(0 0 8px rgba(255,214,10,0.95)) drop-shadow(0 2px 0 #0E0E0E)" }}
        >
          {winner ? "🏆" : "👑"}
        </span>
      ) : null}
      {/* Chispas que suben (racha de 3+) */}
      {fire ? <Embers /> : null}

      <div
        key={igniteKey ?? "tile"}
        className="relative flex h-full flex-col overflow-hidden rounded-xl border-[3px]"
        style={{
          background: `linear-gradient(160deg, ${meta.hex} 0%, ${meta.hex} 45%, ${meta.deep} 100%)`,
          borderColor: PALM.ink,
          boxShadow: `0 0 0 3px ${ring}, 5px 5px 0 3px ${PALM.ink}${
            fire ? `, 0 0 24px 6px rgba(255,140,0,0.75)` : warm ? `, 0 0 16px 3px rgba(255,138,61,0.6)` : leader || winner ? `, 0 0 18px 3px rgba(255,214,10,0.55)` : ""
          }`,
          animation: igniteKey
            ? "cb-ignite 0.9s cubic-bezier(0.34,1.56,0.64,1) both"
            : warm
              ? "cb-warm 1.1s ease-in-out infinite"
              : undefined,
        }}
      >
        {/* Fuego por dentro (racha de 3+): sube desde abajo, detrás del avatar y el número */}
        {fire ? <Flames streak={streak} /> : null}
        {/* Brillo diagonal permanente */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{ background: "linear-gradient(120deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0) 38%)" }}
        />
        {/* Nombre del color */}
        <div className="relative flex items-center justify-between px-1.5 pt-1.5">
          <span className="text-[12px] uppercase leading-none tracking-wide" style={{ color: meta.text, ...(meta.text === "#FFFFFF" ? outlinedText(1.2, 1.5) : {}) }}>
            {meta.label}
          </span>
          {fire ? (
            <span className="rounded px-1 py-[1px] text-[10px] leading-none" style={{ background: PALM.ink, color: "#FFB020" }}>
              🔥x{streak}
            </span>
          ) : null}
        </div>
        {/* Avatar + número */}
        <div className="relative flex flex-1 items-center justify-between gap-1 px-2">
          <div className="relative shrink-0">
            <Avatar seat={seat} size={26} ring={PALM.white} thin />
          </div>
          <span
            key={hitKey ?? `n${seat.count}`}
            className="text-[30px] leading-none tabular-nums"
            style={{
              color: PALM.white,
              ...outlinedText(2.5, 3),
              animation: hitKey ? "cb-count 0.55s cubic-bezier(0.34,1.56,0.64,1) both" : undefined,
            }}
          >
            {seat.count}
          </span>
          {hitKey ? (
            <span
              key={`plus-${hitKey}`}
              className="absolute -top-1 right-0 text-[18px] leading-none"
              style={{ color: PALM.lime, ...outlinedText(2, 3), animation: "cb-plus 1s ease-out forwards" }}
            >
              +1
            </span>
          ) : null}
        </div>
        {/* Usuario (o el aviso de racha) */}
        <div
          className="relative flex h-[18px] shrink-0 items-center justify-center px-1 text-[11px] leading-none"
          style={{ background: PALM.ink, color: warm ? "#FF9A4D" : fire ? "#FFB020" : PALM.white }}
        >
          {warm ? (
            <>
              <span className="absolute inset-x-1 truncate text-center [animation:cb-swap-a_3s_ease-in-out_infinite]" style={{ color: PALM.white }}>
                {handle(seat.username!)}
              </span>
              <span className="absolute inset-x-1 truncate text-center text-[11px] [animation:cb-swap-b_3s_ease-in-out_infinite]">
                ¡EN CALOR!
              </span>
            </>
          ) : (
            <span className="truncate">{handle(seat.username!)}</span>
          )}
        </div>
        {/* Destello al prenderse */}
        {igniteKey ? (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{ background: "white", animation: "cb-flash 0.8s ease-out forwards" }}
          />
        ) : null}
        {/* Golpe de luz con cada sobre */}
        {hitKey ? (
          <span
            key={`shine-${hitKey}`}
            aria-hidden
            className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2"
            style={{
              background: "linear-gradient(100deg, transparent, rgba(255,255,255,0.75), transparent)",
              animation: "cb-shine 0.7s ease-out forwards",
            }}
          />
        ) : null}
      </div>

      {/* Onda + chispas al tomar el lugar */}
      {igniteKey ? <IgniteBurst key={`burst-${igniteKey}`} color={meta.glow} /> : null}
    </div>
  );
}

function Avatar({
  seat,
  size,
  ring,
  thin = false,
}: {
  seat: Pick<ColorBreakSeat, "username" | "avatarUrl" | "color">;
  size: number;
  ring: string;
  /** Aro más delgado (lugares compactos). */
  thin?: boolean;
}) {
  const meta = COLOR_BREAK_META[seat.color];
  const [a, b] = thin ? [2, 4] : [3, 6];
  const style: CSSProperties = { width: size, height: size, boxShadow: `0 0 0 ${a}px ${ring}, 0 0 0 ${b}px ${PALM.ink}` };
  return seat.avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={seat.avatarUrl} alt="" className="rounded-full object-cover" style={{ ...style, background: meta.deep }} />
  ) : (
    <span
      className="flex items-center justify-center rounded-full"
      style={{ ...style, background: meta.deep, color: PALM.white, fontSize: size * 0.5 }}
    >
      {(seat.username ?? "?").replace(/^@+/, "").slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Fuego dentro del lugar: lenguas que suben desde abajo (más altas con más racha). */
function Flames({ streak }: { streak: number }) {
  const height = Math.min(1.15, 0.85 + (streak - COLOR_BREAK_FIRE_STREAK) * 0.1);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Brasa de fondo */}
      <span
        className="absolute inset-x-0 bottom-0"
        style={{
          height: "85%",
          background: "linear-gradient(0deg, rgba(255,70,0,1) 0%, rgba(255,140,0,0.7) 45%, rgba(255,160,0,0) 100%)",
          animation: "cb-embers-glow 0.9s ease-in-out infinite alternate",
        }}
      />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <span
          key={i}
          className="absolute bottom-[-6px]"
          style={{
            left: `${-6 + i * 14}%`,
            width: "26%",
            height: `${(i % 2 ? 72 : 100) * height}%`,
            borderRadius: "50% 50% 45% 45% / 70% 70% 30% 30%",
            background: "radial-gradient(ellipse at 50% 90%, #FFF6B0 0%, #FFC300 28%, #FF7A00 58%, rgba(255,40,0,0) 80%)",
            transformOrigin: "50% 100%",
            animation: `cb-flame ${0.5 + (i % 3) * 0.13}s ${i * 0.06}s ease-in-out infinite alternate`,
          }}
        />
      ))}
    </div>
  );
}

/** Chispas que salen por arriba del lugar en llamas. */
function Embers() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-20 h-0">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          className="absolute h-[6px] w-[6px] rounded-full"
          style={{
            left: `${8 + i * 16}%`,
            top: 6,
            background: i % 2 ? "#FFE066" : "#FF9A00",
            boxShadow: "0 0 8px #FF7A00",
            animation: `cb-ember ${1 + (i % 3) * 0.35}s ${i * 0.19}s ease-out infinite`,
          }}
        />
      ))}
    </div>
  );
}

/** Onda expansiva + chispas (lugar recién comprado). */
function IgniteBurst({ color }: { color: string }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
      <span
        className="absolute rounded-full border-[5px]"
        style={{ width: 60, height: 60, borderColor: color, animation: "cb-ring 0.9s ease-out forwards" }}
      />
      {Array.from({ length: 10 }, (_, i) => {
        const angle = (i / 10) * Math.PI * 2;
        return (
          <span
            key={i}
            className="absolute h-[9px] w-[9px] rounded-full"
            style={
              {
                background: i % 2 ? PALM.white : color,
                boxShadow: `0 0 8px ${color}`,
                "--cb-sx": `${Math.cos(angle) * 95}px`,
                "--cb-sy": `${Math.sin(angle) * 75}px`,
                animation: "cb-spark 0.85s cubic-bezier(0.2,0.7,0.3,1) forwards",
              } as CSSProperties
            }
          />
        );
      })}
    </div>
  );
}

// ─── Avisos ───────────────────────────────────────────────────────────────

function ColorChip({ color, big = false }: { color: ColorBreakColor; big?: boolean }) {
  const meta = COLOR_BREAK_META[color];
  return (
    <span
      className={`inline-block -skew-x-6 rounded-xl border-[3px] uppercase leading-none ${big ? "px-3 py-1.5 text-[34px]" : "px-2 py-1 text-[22px]"}`}
      style={{
        background: `linear-gradient(150deg, ${meta.hex}, ${meta.deep})`,
        borderColor: PALM.white,
        color: meta.text,
        ...(meta.text === "#FFFFFF" ? outlinedText(2, 2) : {}),
      }}
    >
      {meta.label}
    </span>
  );
}

function BannerCard({
  banner,
  colorBreak,
  seatsByColor,
}: {
  banner: Banner;
  colorBreak: LiveOverlayColorBreak;
  seatsByColor: Record<ColorBreakColor, ColorBreakSeat>;
}) {
  const duration = BANNER_MS[banner.kind];
  const box = (children: React.ReactNode, accent: string = PALM.lime, big = false) => (
    <div
      className="pointer-events-none absolute z-40 flex items-center justify-center"
      style={{ left: MARGIN_X, top: TILES_TOP, width: CANVAS_W - MARGIN_X * 2, height: COLS_H }}
    >
      <div
        className={`relative flex max-w-[92%] flex-col items-center gap-2 rounded-[26px] border-[5px] text-center ${big ? "px-7 py-5" : "px-6 py-4"}`}
        style={{
          background: PALM.ink,
          borderColor: PALM.ink,
          boxShadow: `0 0 0 4px ${accent}, 10px 10px 0 4px ${PALM.ink}, 0 0 40px 6px ${accent}66`,
          animation: `cb-banner ${duration}ms cubic-bezier(0.34,1.4,0.5,1) forwards`,
        }}
      >
        {children}
      </div>
    </div>
  );

  switch (banner.kind) {
    case "claim": {
      const meta = COLOR_BREAK_META[banner.color];
      return box(
        <>
          <span className="text-[20px] uppercase leading-none tracking-wide" style={{ color: PALM.lime }}>
            ¡Lugar tomado!
          </span>
          <Avatar seat={{ username: banner.username, avatarUrl: banner.avatarUrl, color: banner.color }} size={72} ring={meta.hex} />
          <span className="max-w-[320px] truncate text-[34px] leading-tight" style={{ color: PALM.white, ...outlinedText(2.5, 3) }}>
            {handle(banner.username)}
          </span>
          <span className="flex items-center gap-2 text-[22px] uppercase leading-none" style={{ color: PALM.white }}>
            se queda el <ColorChip color={banner.color} />
          </span>
        </>,
        meta.hex
      );
    }
    case "full":
      return box(
        <>
          <span className="cb-rainbow-text -skew-x-6 text-[46px] uppercase leading-none [animation:cb-pulse_0.8s_ease-in-out_infinite]">
            ¡Mesa completa!
          </span>
          <div className="mt-1 flex items-center gap-2">
            {colorBreak.seats.map((seat, i) => (
              <span key={seat.color} style={{ animation: `cb-pop-in 0.5s ${0.15 + i * 0.12}s cubic-bezier(0.34,1.56,0.64,1) both` }}>
                <Avatar seat={seat} size={50} ring={COLOR_BREAK_META[seat.color].hex} />
              </span>
            ))}
          </div>
          <span className="mt-1 text-[22px] uppercase leading-none tracking-wide" style={{ color: PALM.lime }}>
            ¡Que empiece el break!
          </span>
        </>,
        PALM.yellow,
        true
      );
    case "lead": {
      const seat = seatsByColor[banner.color];
      const meta = COLOR_BREAK_META[banner.color];
      return box(
        <>
          <span className="flex items-center gap-2 text-[30px] uppercase leading-none" style={{ color: PALM.yellow, ...outlinedText(2, 3) }}>
            <span className="inline-block [animation:cb-bob_1s_ease-in-out_infinite]">👑</span> ¡Nuevo líder!
          </span>
          <div className="flex items-center gap-3">
            <Avatar seat={seat} size={64} ring={meta.hex} />
            <div className="flex flex-col items-start gap-1">
              <ColorChip color={banner.color} big />
              {seat.username ? (
                <span className="max-w-[230px] truncate text-[22px] leading-none" style={{ color: PALM.white }}>
                  {handle(seat.username)}
                </span>
              ) : null}
            </div>
          </div>
          {banner.from.length ? (
            <span className="flex flex-wrap items-center justify-center gap-1.5 text-[19px] uppercase leading-none" style={{ color: PALM.white }}>
              le quita la corona a {banner.from.map((c) => <ColorChip key={c} color={c} />)}
            </span>
          ) : null}
        </>,
        PALM.yellow,
        true
      );
    }
    case "tie":
      return box(
        <>
          <span className="text-[34px] uppercase leading-none" style={{ color: PALM.white, ...outlinedText(2, 3) }}>
            ⚔️ ¡Empate en la cima!
          </span>
          <span className="text-[18px] uppercase leading-none" style={{ color: PALM.lime }}>
            {banner.colors.map((c) => COLOR_BREAK_META[c].label).join(" · ")} alcanza al líder
          </span>
        </>,
        PALM.white
      );
    case "fire": {
      const title = banner.streak >= 5 ? "¡IMPARABLE!" : "¡EN RACHA!";
      return box(
        <>
          <span className="text-[46px] leading-none [animation:cb-pulse_0.5s_ease-in-out_infinite]">🔥</span>
          <span className="-skew-x-6 text-[42px] uppercase leading-none" style={{ color: "#FFB020", ...outlinedText(3, 4) }}>
            {title}
          </span>
          <span className="flex items-center gap-2 text-[22px] uppercase leading-none" style={{ color: PALM.white }}>
            <ColorChip color={banner.color} /> lleva {banner.streak} seguidos
          </span>
        </>,
        "#FF7A00"
      );
    }
    case "warm":
      return box(
        <span className="flex items-center gap-2 text-[26px] uppercase leading-none" style={{ color: "#FF9A4D" }}>
          <ColorChip color={banner.color} /> entrando en calor 🔥
        </span>,
        "#FF8A3D"
      );
    case "broke":
      return box(
        <>
          <span className="text-[30px] uppercase leading-none" style={{ color: "#7DD3FC", ...outlinedText(2, 3) }}>
            🧯 ¡Racha apagada!
          </span>
          <span className="flex flex-wrap items-center justify-center gap-1.5 text-[20px] uppercase leading-none" style={{ color: PALM.white }}>
            <ColorChip color={banner.color} /> le apagó el fuego a <ColorChip color={banner.victim} />
          </span>
          <span className="text-[16px] uppercase leading-none" style={{ color: "rgba(255,255,255,0.6)" }}>
            llevaba {banner.streak} seguidos
          </span>
        </>,
        "#7DD3FC"
      );
    case "finish": {
      const status = colorBreakStatus(colorBreak);
      const winners = status.leaders;
      const top = winners.length ? status.counts[winners[0]] : 0;
      return box(
        <>
          <span className="text-[30px] uppercase leading-none tracking-wide" style={{ color: PALM.lime }}>
            ¡Caja terminada!
          </span>
          <span className="-skew-x-6 text-[48px] uppercase leading-none" style={{ color: PALM.yellow, ...outlinedText(3, 4) }}>
            {winners.length > 1 ? "¡Empate!" : "🏆 ¡Ganador!"}
          </span>
          <div className="flex items-end justify-center gap-4">
            {winners.map((color, i) => {
              const seat = seatsByColor[color];
              return (
                <div key={color} className="flex flex-col items-center gap-1.5" style={{ animation: `cb-pop-in 0.6s ${0.3 + i * 0.15}s cubic-bezier(0.34,1.56,0.64,1) both` }}>
                  <span className="inline-block text-[34px] leading-none [animation:cb-bob_1.4s_ease-in-out_infinite]">👑</span>
                  <Avatar seat={seat} size={winners.length > 1 ? 62 : 86} ring={COLOR_BREAK_META[color].hex} />
                  <ColorChip color={color} />
                  {seat.username ? (
                    <span className="max-w-[200px] truncate text-[20px] leading-none" style={{ color: PALM.white }}>
                      {handle(seat.username)}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
          <span className="text-[22px] uppercase leading-none" style={{ color: PALM.white }}>
            {top} sobres
          </span>
        </>,
        PALM.yellow,
        true
      );
    }
  }
}

// ─── Animaciones ──────────────────────────────────────────────────────────

function ColorBreakKeyframes() {
  return (
    <style>{`
      .cb-rainbow-text {
        background: linear-gradient(90deg, #FF3B3B, #FFD60A, #22C55E, #2F7BFF, #7C4DFF, #FF3B3B);
        background-size: 200% 100%;
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
        animation: cb-rainbow 3s linear infinite;
      }
      @keyframes cb-rainbow { to { background-position: 200% 0; } }
      @keyframes cb-breathe { 0%,100% { opacity: .55; } 50% { opacity: 1; } }
      @keyframes cb-ignite {
        0%   { transform: scale(0.6) rotate(-8deg); filter: saturate(0) brightness(2.4); }
        45%  { transform: scale(1.18) rotate(3deg); filter: saturate(1.4) brightness(1.4); }
        70%  { transform: scale(0.96) rotate(-1deg); filter: none; }
        100% { transform: scale(1) rotate(0); }
      }
      @keyframes cb-flash { 0% { opacity: .95; } 100% { opacity: 0; } }
      @keyframes cb-ring {
        0%   { transform: scale(0.4); opacity: 1; }
        100% { transform: scale(3.6); opacity: 0; }
      }
      @keyframes cb-spark {
        0%   { transform: translate(0,0) scale(1); opacity: 1; }
        100% { transform: translate(var(--cb-sx), var(--cb-sy)) scale(0.2); opacity: 0; }
      }
      @keyframes cb-warm {
        0%,100% { filter: brightness(1); }
        50%     { filter: brightness(1.15) saturate(1.2); }
      }
      @keyframes cb-flame {
        0%   { transform: scaleY(0.82) scaleX(1.05) translateY(0) skewX(-3deg); opacity: .85; }
        100% { transform: scaleY(1.12) scaleX(0.92) translateY(-4px) skewX(4deg); opacity: 1; }
      }
      @keyframes cb-ember {
        0%   { transform: translate(0,0) scale(1); opacity: 1; }
        100% { transform: translate(6px,-56px) scale(0.3); opacity: 0; }
      }
      @keyframes cb-crown {
        0%,100% { transform: translateX(-50%) translateY(0) rotate(-10deg); }
        50%     { transform: translateX(-50%) translateY(-4px) rotate(8deg); }
      }
      @keyframes cb-count {
        0%   { transform: scale(1); }
        35%  { transform: scale(1.55) rotate(-6deg); }
        100% { transform: scale(1) rotate(0); }
      }
      @keyframes cb-plus {
        0%   { transform: translateY(6px) scale(0.6); opacity: 0; }
        20%  { transform: translateY(0) scale(1.15); opacity: 1; }
        100% { transform: translateY(-34px) scale(1); opacity: 0; }
      }
      @keyframes cb-shine { 0% { transform: translateX(0); } 100% { transform: translateX(400%); } }
      @keyframes cb-fly {
        0%   { transform: translate(0,0) scale(0.4) rotate(0deg); opacity: 0; }
        15%  { transform: translate(0,-24px) scale(1.25) rotate(-12deg); opacity: 1; }
        100% { transform: translate(var(--cb-dx), var(--cb-dy)) scale(0.55) rotate(260deg); opacity: 1; }
      }
      @keyframes cb-pip {
        0%   { transform: scaleY(0.2); filter: brightness(2.5); }
        60%  { transform: scaleY(1.6); }
        100% { transform: scaleY(1); filter: none; }
      }
      @keyframes cb-banner {
        0%   { opacity: 0; transform: scale(1.8) rotate(-6deg); }
        10%  { opacity: 1; transform: scale(0.94) rotate(1deg); }
        15%  { transform: scale(1.04) rotate(-1deg); }
        20%  { transform: scale(1) rotate(0); }
        88%  { opacity: 1; transform: scale(1); }
        100% { opacity: 0; transform: scale(0.85); }
      }
      @keyframes cb-pop-in {
        0%   { opacity: 0; transform: scale(0.2) translateY(20px); }
        100% { opacity: 1; transform: scale(1) translateY(0); }
      }
      @keyframes cb-pulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.08); } }
      @keyframes cb-embers-glow { 0% { opacity: .75; } 100% { opacity: 1; } }
      @keyframes cb-swap-a { 0%,40% { opacity: 1; } 50%,90% { opacity: 0; } 100% { opacity: 1; } }
      @keyframes cb-swap-b { 0%,40% { opacity: 0; } 50%,90% { opacity: 1; } 100% { opacity: 0; } }
      @keyframes cb-bob {
        0%,100% { transform: translateY(0) rotate(-10deg); }
        50%     { transform: translateY(-4px) rotate(8deg); }
      }
    `}</style>
  );
}
