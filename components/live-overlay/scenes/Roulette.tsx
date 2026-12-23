"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";
import { PALM, SAFE_ZONE, outlinedText, stickerShadow } from "@/components/live-overlay/overlayTheme";
import ConfettiLayer from "@/components/live-overlay/scenes/ConfettiLayer";
import { playOverlaySfx } from "@/lib/live-overlay/sfx";
import { overlayNow } from "@/lib/live-overlay/clock";
import {
  ROULETTE_AUTO_HIDE_MS,
  ROULETTE_CELEBRATE_MS,
  normalizeRouletteSnapshot,
  rouletteColor,
  rouletteFrame,
  sliceDeg,
  type LiveOverlayRoulette,
  type RouletteOption,
} from "@/lib/live-overlay/roulette";

/**
 * Ruleta en el overlay (Juegos → Ruleta). Vive dentro de la ZONA SEGURA y, mientras está en pantalla, el resto del HUD
 * se oculta (lo decide OverlayCanvasClient con `onShowing`).
 *
 *   entra   la ruleta crece girando desde el centro (una vez por cada vez que se muestra)
 *   gira    luces del borde corriendo, la flecha «aletea» y hace clac en cada rebanada, frenado largo (spinEase)
 *   cae     fanfarria, la rebanada ganadora brilla (las demás se apagan), cartel «¡X!» con rayos y confeti
 *   luego   queda «Salió: X» abajo hasta el siguiente giro (o se oculta sola si «Ocultar sola»)
 *
 * Todo sale de la hora del servidor (`overlayNow`): recargar OBS a la mitad retoma en el mismo punto. Fondo chroma
 * magenta: nada semitransparente sobre el fondo ni verde.
 */

/** La ruleta desde la escena "roulette" del overlay (o null si nunca se usó). */
export function rouletteFromScenes(scenes: LiveOverlayScene[]): LiveOverlayRoulette | null {
  const scene = scenes.find((s) => s.id === "roulette" && s.type === "roulette");
  if (!scene) return null;
  return normalizeRouletteSnapshot({ ...scene.props, visible: scene.visible, shownAt: scene.triggeredAt ?? null });
}

const sameIds = (a: RouletteOption[], b: RouletteOption[]) => a.length === b.length && a.every((o, i) => o.id === b[i]?.id && o.label === b[i]?.label);

/** Qué se dibuja ahora: las opciones del giro (mientras gira/festeja o si la lista no cambió) o las actuales. */
export function rouletteView(game: LiveOverlayRoulette, now: number) {
  const frame = rouletteFrame(game, now);
  const spin = game.spin;
  const useSpin = Boolean(spin && (frame.phase === "spinning" || frame.sinceEnd < ROULETTE_CELEBRATE_MS || sameIds(spin.options, game.options)));
  const options = useSpin && spin ? spin.options : game.options;
  return {
    ...frame,
    options,
    winnerId: useSpin && spin && frame.phase === "landed" ? spin.winnerId : null,
    celebrating: frame.phase === "landed" && frame.sinceEnd < ROULETTE_CELEBRATE_MS,
  };
}

/** Reloj de cuadro: corre con requestAnimationFrame mientras `active`; si no, cada 500 ms. */
function useFrameClock(active: boolean) {
  const [now, setNow] = useState(() => overlayNow());
  useEffect(() => {
    if (!active) {
      setNow(overlayNow());
      const t = window.setInterval(() => setNow(overlayNow()), 500);
      return () => window.clearInterval(t);
    }
    let raf = 0;
    const loop = () => {
      setNow(overlayNow());
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [active]);
  return now;
}

// ─── La ruleta (SVG) ──────────────────────────────────────────────────────

const BULBS = 24;

const polar = (cx: number, cy: number, r: number, deg: number) => {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)] as const;
};

const slicePath = (cx: number, cy: number, r: number, a0: number, a1: number) => {
  const [x0, y0] = polar(cx, cy, r, a0);
  const [x1, y1] = polar(cx, cy, r, a1);
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1} Z`;
};

/**
 * Tamaño de cada texto para que quepa: a lo largo (del centro al aro, sin tocar el centro) y a lo ancho (el grosor de la
 * rebanada). Los largos se cortan con «…».
 */
const fitLabel = (label: string, count: number, r: number, hubR: number) => {
  const length = r - hubR - 20; // espacio a lo largo del radio
  const thick = count === 1 ? r : ((2 * Math.PI * (r * 0.62)) / count) * 0.6; // grosor a ~62 % del radio
  const maxSize = Math.min(r * 0.16, thick);
  const minSize = Math.max(8, Math.min(maxSize, r * 0.075));
  const CHAR = 0.6; // ancho promedio de una letra (negrita itálica) en «em»
  let text = label;
  let size = Math.min(maxSize, length / (text.length * CHAR));
  if (size < minSize) {
    text = shorten(label, Math.max(3, Math.floor(length / (minSize * CHAR))));
    size = minSize;
  }
  return { text, size };
};

const shorten = (label: string, chars: number) => (label.length > chars ? `${label.slice(0, chars - 1).trimEnd()}…` : label);

export type WheelLights = "idle" | "spin" | "win";

/**
 * La ruleta sola (sin flecha). La usan el overlay y la vista previa del panel. `size` en px.
 */
export function RouletteWheel({
  options,
  rotation,
  winnerId,
  size,
  lights,
  now,
  fontFamily,
}: {
  options: RouletteOption[];
  rotation: number;
  winnerId: string | null;
  size: number;
  lights: WheelLights;
  now: number;
  fontFamily?: string;
}) {
  const c = size / 2;
  const rimOuter = c - 2;
  const rimInner = c * 0.86;
  const r = rimInner - 3;
  const count = options.length;
  const s = sliceDeg(count);
  const hubR = c * 0.17;
  const pulse = 0.5 + 0.5 * Math.sin(now / 140);

  const bulbs = Array.from({ length: BULBS }, (_, i) => {
    let on: boolean;
    if (lights === "spin") on = (i + Math.floor(now / 70)) % 3 === 0;
    else if (lights === "win") on = Math.floor(now / 180) % 2 === i % 2;
    else on = (i + Math.floor(now / 600)) % 2 === 0;
    return { i, on };
  });

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: "block", overflow: "visible" }} aria-hidden>
      {/* Aro de tinta + blanco + oro con focos (no gira: los focos «corren» solos) */}
      <circle cx={c} cy={c} r={rimOuter} fill={PALM.ink} />
      <circle cx={c} cy={c} r={rimOuter - 5} fill={PALM.white} />
      <circle cx={c} cy={c} r={rimOuter - 9} fill="#F5B301" />
      <circle cx={c} cy={c} r={rimInner + 1} fill={PALM.ink} />
      {bulbs.map(({ i, on }) => {
        const [bx, by] = polar(c, c, (rimOuter - 9 + rimInner) / 2 + 0.5, (i * 360) / BULBS);
        return (
          <g key={i}>
            <circle cx={bx} cy={by} r={c * 0.034 + 1.5} fill={PALM.ink} />
            <circle cx={bx} cy={by} r={c * 0.034} fill={on ? "#FFFBE6" : "#B07A00"} />
          </g>
        );
      })}

      {/* Lo que gira */}
      <g transform={`rotate(${rotation} ${c} ${c})`}>
        {count === 0 ? (
          <circle cx={c} cy={c} r={r} fill={PALM.white} />
        ) : count === 1 ? (
          <circle cx={c} cy={c} r={r} fill={rouletteColor(options[0].color).fill} />
        ) : (
          options.map((o, i) => <path key={o.id} d={slicePath(c, c, r, i * s, (i + 1) * s)} fill={rouletteColor(o.color).fill} />)
        )}
        {/* Al caer: las demás se apagan (tinta encima de la rebanada: sigue siendo opaco sobre el chroma) */}
        {winnerId && count > 1
          ? options.map((o, i) =>
              o.id === winnerId ? null : <path key={`dim-${o.id}`} d={slicePath(c, c, r, i * s, (i + 1) * s)} fill={PALM.ink} opacity={0.55} />
            )
          : null}
        {/* Rayas entre rebanadas */}
        {count > 1
          ? options.map((o, i) => {
              const [x, y] = polar(c, c, r, i * s);
              return <line key={`sep-${o.id}`} x1={c} y1={c} x2={x} y2={y} stroke={PALM.ink} strokeWidth={count > 18 ? 2 : 3} />;
            })
          : null}
        {/* Filo de la ganadora */}
        {winnerId && count > 1
          ? options.map((o, i) =>
              o.id === winnerId ? (
                <path
                  key={`win-${o.id}`}
                  d={slicePath(c, c, r - 2, i * s, (i + 1) * s)}
                  fill="none"
                  stroke={PALM.white}
                  strokeWidth={4 + pulse * 3}
                  strokeLinejoin="round"
                />
              ) : null
            )
          : null}
        {/* Textos a lo largo del radio: del centro hacia afuera, terminando en el aro */}
        {options.map((o, i) => {
          const mid = count === 1 ? 0 : (i + 0.5) * s;
          const color = rouletteColor(o.color);
          const dim = winnerId && o.id !== winnerId;
          const { text, size: fontSize } = fitLabel(o.label, count, r, hubR);
          const x = c;
          const y = c - r + 12;
          return (
            <g key={`t-${o.id}`} transform={`rotate(${mid} ${c} ${c})`}>
              <text
                x={x}
                y={y}
                transform={`rotate(-90 ${x} ${y})`}
                textAnchor="end"
                dominantBaseline="central"
                fontSize={fontSize}
                fontWeight={900}
                fontStyle="italic"
                fontFamily={fontFamily}
                fill={dim ? "#8A8A8A" : color.ink}
              >
                {text}
              </text>
            </g>
          );
        })}
      </g>

      {/* Centro: el ícono de Ohara */}
      <circle cx={c} cy={c} r={hubR + 6} fill={PALM.ink} />
      <circle cx={c} cy={c} r={hubR + 2} fill={PALM.white} />
      <circle cx={c} cy={c} r={hubR - 1} fill="#F5B301" />
      <image href="/icons/icon-192x192.png" x={c - hubR * 0.82} y={c - hubR * 0.82} width={hubR * 1.64} height={hubR * 1.64} />
    </svg>
  );
}

/** La flecha de arriba. `flap` 0–1 = qué tan doblada (al pasar una rebanada). */
export function RoulettePointer({ size, flap }: { size: number; flap: number }) {
  const w = size * 0.13;
  const h = size * 0.16;
  return (
    <svg
      width={w + 12}
      height={h + 12}
      viewBox={`-6 -6 ${w + 12} ${h + 12}`}
      style={{ display: "block", overflow: "visible", transform: `rotate(${-flap * 26}deg)`, transformOrigin: "50% 22%" }}
      aria-hidden
    >
      <path
        d={`M ${w / 2} ${h} L 0 ${h * 0.28} Q 0 0 ${w / 2} 0 Q ${w} 0 ${w} ${h * 0.28} Z`}
        fill={PALM.red}
        stroke={PALM.ink}
        strokeWidth={5}
        strokeLinejoin="round"
      />
      <path
        d={`M ${w / 2} ${h} L 0 ${h * 0.28} Q 0 0 ${w / 2} 0 Q ${w} 0 ${w} ${h * 0.28} Z`}
        fill="none"
        stroke={PALM.white}
        strokeWidth={2}
        strokeLinejoin="round"
        transform={`translate(${w * 0.1} ${h * 0.08}) scale(0.8)`}
      />
      <circle cx={w / 2} cy={h * 0.27} r={w * 0.16} fill={PALM.white} stroke={PALM.ink} strokeWidth={3} />
    </svg>
  );
}

/**
 * Flecha que aletea y suena en cada rebanada. Devuelve cuánto está doblada (0–1).
 * `sound` false = sin sonido (vista previa del panel).
 */
function usePointerFlap(rotation: number, count: number, now: number, spinning: boolean, sound: boolean) {
  const flapAt = useRef(0);
  const lastSound = useRef(0);
  const slice = count >= 2 ? Math.floor(rotation / sliceDeg(count)) : 0;
  const prev = useRef(slice);
  useEffect(() => {
    if (slice === prev.current) return;
    prev.current = slice;
    if (!spinning) return;
    const t = overlayNow();
    flapAt.current = t;
    if (sound && t - lastSound.current > 45) {
      lastSound.current = t;
      playOverlaySfx("tick");
    }
  }, [slice, spinning, sound]);
  const since = now - flapAt.current;
  return spinning || since < 160 ? Math.max(0, 1 - since / 160) : 0;
}

// ─── Escena del overlay ───────────────────────────────────────────────────

const WINNER_POP = "roulette-winner-pop";
/** Cuánto se ve la rebanada ganadora sola antes del cartel. */
const WINNER_CARD_DELAY_MS = 1_100;
const WHEEL_IN = "roulette-wheel-in";
const RAYS = "roulette-rays";

function Keyframes() {
  return (
    <style>{`
      @keyframes ${WHEEL_IN} { 0% { transform: scale(.2) rotate(-200deg); } 70% { transform: scale(1.06) rotate(8deg); } 100% { transform: scale(1) rotate(0); } }
      @keyframes ${WINNER_POP} { 0% { transform: translate(-50%, -50%) scale(.2) rotate(-8deg); } 55% { transform: translate(-50%, -50%) scale(1.12) rotate(2deg); } 75% { transform: translate(-50%, -50%) scale(.96) rotate(-1deg); } 100% { transform: translate(-50%, -50%) scale(1) rotate(0); } }
      @keyframes ${RAYS} { from { transform: translate(-50%, -50%) rotate(0deg); } to { transform: translate(-50%, -50%) rotate(360deg); } }
    `}</style>
  );
}

export default function RouletteScene({
  scenes,
  hidden,
  className,
  onShowing,
}: {
  scenes: LiveOverlayScene[];
  /** Otra escena manda (Mystery, ¡HIT!, Ranking): la ruleta no se ve, pero sigue su reloj. */
  hidden?: boolean;
  className?: string;
  onShowing?: (showing: boolean) => void;
}) {
  const game = useMemo(() => rouletteFromScenes(scenes), [scenes]);
  const spinEnd = game?.spin ? Date.parse(game.spin.startedAt) + game.spin.durationMs : 0;
  // El reloj fino corre mientras gira, festeja o aletea la entrada.
  const [fast, setFast] = useState(false);
  const now = useFrameClock(fast);
  const view = game ? rouletteView(game, now) : null;
  const entering = Boolean(game?.shownAt && now - Date.parse(game.shownAt) < 1400);
  const autoHidden = Boolean(game?.autoHide && view?.phase === "landed" && view.sinceEnd > ROULETTE_AUTO_HIDE_MS);
  const showing = Boolean(game?.visible && view && !autoHidden);

  const busy = Boolean(view && (view.phase === "spinning" || view.celebrating || entering));
  useEffect(() => {
    setFast(busy);
  }, [busy]);

  useEffect(() => {
    onShowing?.(showing && !hidden);
  }, [showing, hidden, onShowing]);

  // Fanfarria una vez por giro (solo si cayó hace poco: recargar OBS después no la repite).
  const playedFor = useRef<string | null>(null);
  const spinId = game?.spin?.id ?? null;
  useEffect(() => {
    if (!spinId || !view || view.phase !== "landed") return;
    if (playedFor.current === spinId) return;
    playedFor.current = spinId;
    if (view.sinceEnd < 1500 && showing && !hidden) playOverlaySfx("fanfare");
  }, [spinId, view, showing, hidden]);

  const spinning = view?.phase === "spinning";
  const flap = usePointerFlap(view?.rotation ?? 0, view?.options.length ?? 0, now, spinning && showing && !hidden, showing && !hidden);

  if (!game || !view || !showing) return null;

  // El título deja espacio para la flecha, que sobresale arriba de la ruleta (~7 % de su tamaño).
  const baseSize = Math.min(SAFE_ZONE.width - 40, SAFE_ZONE.height - 26);
  const titleH = game.title ? 36 + Math.round(baseSize * 0.07) + 2 : Math.round(baseSize * 0.07);
  const wheelSize = Math.min(SAFE_ZONE.width - 40, SAFE_ZONE.height - titleH - 26);
  const winner = game.spin && view.phase === "landed" ? { label: game.spin.winnerLabel, color: rouletteColor(game.spin.winnerColor) } : null;
  const freshLanding = winner && view.celebrating && spinEnd > 0 && now - spinEnd < 2500;

  return (
    <div
      className={className}
      style={{
        position: "absolute",
        left: SAFE_ZONE.left,
        top: SAFE_ZONE.top,
        width: SAFE_ZONE.width,
        height: SAFE_ZONE.height,
        zIndex: 12,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        opacity: hidden ? 0 : 1,
        transition: "opacity 250ms ease",
        pointerEvents: "none",
      }}
    >
      <Keyframes />
      {game.title ? (
        <div
          style={{
            height: 36,
            marginBottom: titleH - 36,
            padding: "0 18px",
            display: "flex",
            alignItems: "center",
            background: PALM.ink,
            color: PALM.lime,
            borderRadius: 10,
            boxShadow: stickerShadow(5),
            fontSize: 22,
            fontWeight: 900,
            fontStyle: "italic",
            textTransform: "uppercase",
            letterSpacing: "0.04em",
            whiteSpace: "nowrap",
            maxWidth: SAFE_ZONE.width - 40,
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {game.title}
        </div>
      ) : (
        <div style={{ height: titleH, flexShrink: 0 }} />
      )}

      <div style={{ position: "relative", width: wheelSize, height: wheelSize }}>
        <div style={{ animation: entering ? `${WHEEL_IN} 1.1s cubic-bezier(.2,.9,.25,1.15) both` : undefined }}>
          <RouletteWheel
            options={view.options}
            rotation={view.rotation}
            winnerId={view.winnerId}
            size={wheelSize}
            lights={spinning ? "spin" : view.celebrating ? "win" : "idle"}
            now={now}
          />
        </div>
        {/* Flecha arriba, encima del aro */}
        <div style={{ position: "absolute", left: "50%", top: -wheelSize * 0.07, transform: "translateX(-50%)" }}>
          <RoulettePointer size={wheelSize} flap={flap} />
        </div>

        {/* ¡Ganador! */}
        {/* Primero se ve DÓNDE cayó (la rebanada brilla) y luego sale el cartel */}
        {winner && view.celebrating && view.sinceEnd > WINNER_CARD_DELAY_MS ? <WinnerCard key={game.spin!.id} label={winner.label} fill={winner.color.fill} wheel={wheelSize} /> : null}
      </div>

      {/* Ya festejado: el resultado se queda chiquito abajo */}
      {winner && !view.celebrating ? (
        <div
          style={{
            marginTop: -12,
            zIndex: 2,
            padding: "4px 14px",
            background: winner.color.fill,
            color: winner.color.ink,
            border: `3px solid ${PALM.ink}`,
            borderRadius: 999,
            boxShadow: stickerShadow(4),
            fontSize: 17,
            fontWeight: 900,
            fontStyle: "italic",
            maxWidth: SAFE_ZONE.width - 60,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          Salió: {winner.label}
        </div>
      ) : null}

      {freshLanding ? (
        <div style={{ position: "fixed", inset: 0, pointerEvents: "none" }}>
          <ConfettiLayer key={game.spin!.id} durationMs={4200} />
        </div>
      ) : null}
    </div>
  );
}

function WinnerCard({ label, fill, wheel }: { label: string; fill: string; wheel: number }) {
  const long = label.length > 16;
  const text: CSSProperties = {
    ...outlinedText(3, 4),
    color: PALM.white,
    fontSize: long ? 30 : 40,
    lineHeight: 1.02,
    fontWeight: 900,
    fontStyle: "italic",
    textTransform: "uppercase",
    textAlign: "center",
    wordBreak: "break-word",
  };
  return (
    <>
      {/* Rayos girando detrás (opacos: blanco y oro alternados) */}
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: wheel * 1.05,
          height: wheel * 1.05,
          animation: `${RAYS} 9s linear infinite`,
          borderRadius: "50%",
          background: `repeating-conic-gradient(#FFE600 0deg 12deg, #FFFFFF 12deg 24deg)`,
          border: `5px solid ${PALM.ink}`,
          zIndex: 1,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          zIndex: 2,
          width: wheel * 0.86,
          padding: "14px 18px 16px",
          background: fill,
          border: `5px solid ${PALM.ink}`,
          borderRadius: 18,
          boxShadow: stickerShadow(8),
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 6,
          animation: `${WINNER_POP} .75s cubic-bezier(.2,.9,.25,1.2) both`,
        }}
      >
        <span
          style={{
            padding: "2px 12px",
            background: PALM.ink,
            color: PALM.yellow,
            borderRadius: 8,
            fontSize: 16,
            fontWeight: 900,
            fontStyle: "italic",
            letterSpacing: "0.08em",
            textTransform: "uppercase",
          }}
        >
          ¡Salió!
        </span>
        <span style={text}>{label}</span>
      </div>
    </>
  );
}
