"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";
import { PALM, SAFE_ZONE, outlinedText, stickerShadow } from "@/components/live-overlay/overlayTheme";
import ConfettiLayer from "@/components/live-overlay/scenes/ConfettiLayer";
import { playOverlaySfx } from "@/lib/live-overlay/sfx";
import { overlayNow } from "@/lib/live-overlay/clock";

/**
 * «¡HIT!» en pantalla: el dueño abre un sobre en vivo, saca una carta buena,
 * pisa el pedal (`scan_hit`) y el escáner (/studio/en-vivo/escaner) la
 * reconoce y la manda aquí como escena `hit` (props.card + valueMxn).
 *
 *   0.0 s  destello + «¡SALIÓ UN HIT!» arriba, la carta entra girando
 *   0.4 s  rayos dorados, sello ¡HIT!, confeti y sonido
 *          + nombre, código grande y «Vale ≈ $X MXN»
 *   8.3 s  sale todo (9 s en total)
 *
 * Un solo reloj con retraso negativo (como MysteryReveal): si OBS recarga a la
 * mitad retoma en el mismo punto; pasado el tiempo ya no se ve. Fondo chroma
 * magenta: nada semitransparente ni verde.
 */
export const HIT_SCENE_MS = 9_000;

export type HitSceneCard = {
  name: string;
  code: string | null;
  imageUrl: string | null;
  rarity: string | null;
  alternateArt: string | null;
  setTitle: string | null;
};

type HitProps = { card: HitSceneCard; valueMxn: number | null; priceUsd: number | null };

function readProps(scene: LiveOverlayScene | null | undefined): HitProps | null {
  const raw = scene?.props as Record<string, unknown> | undefined;
  const card = raw?.card as Record<string, unknown> | undefined;
  if (!card || typeof card.name !== "string") return null;
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
  return {
    card: {
      name: card.name,
      code: str(card.code),
      imageUrl: str(card.imageUrl),
      rarity: str(card.rarity),
      alternateArt: str(card.alternateArt),
      setTitle: str(card.setTitle),
    },
    valueMxn: num(raw?.valueMxn),
    priceUsd: num(raw?.priceUsd),
  };
}

/** ms desde que se disparó (hora del servidor), o null si no se ve. */
function elapsedOf(scene: LiveOverlayScene | null | undefined, now: number) {
  if (!scene?.visible || !scene.triggeredAt) return null;
  const elapsed = now - Date.parse(scene.triggeredAt);
  // Un poco de tolerancia hacia atrás por desfase de relojes.
  if (!Number.isFinite(elapsed) || elapsed < -1500 || elapsed >= HIT_SCENE_MS) return null;
  return Math.max(0, elapsed);
}

/** Reloj que corre solo mientras la escena está en curso. */
function useHitClock(scene: LiveOverlayScene | null | undefined) {
  const [now, setNow] = useState(() => overlayNow());
  const trigger = scene?.triggeredAt ?? null;
  useEffect(() => {
    if (!trigger) return;
    const end = Date.parse(trigger) + HIT_SCENE_MS;
    setNow(overlayNow());
    if (overlayNow() >= end) return;
    const t = window.setInterval(() => {
      const n = overlayNow();
      setNow(n);
      if (n >= end) window.clearInterval(t);
    }, 250);
    return () => window.clearInterval(t);
  }, [trigger]);
  return now;
}

/** ¿Hay un hit en pantalla? (el overlay esconde el HUD de la zona segura). */
export function useHitPlaying(scene: LiveOverlayScene | null | undefined) {
  const now = useHitClock(scene);
  return elapsedOf(scene, now) !== null && readProps(scene) !== null;
}

export default function HitCard({ scene, className }: { scene: LiveOverlayScene | null | undefined; className?: string }) {
  const now = useHitClock(scene);
  const elapsed = elapsedOf(scene, now);
  const props = readProps(scene);
  if (elapsed === null || !props) return null;
  return <HitScene key={scene?.triggeredAt} props={props} offset={elapsed} className={className} />;
}

const CARD_W = 214;
const CARD_H = 299;
const CX = SAFE_ZONE.left + 18 + CARD_W / 2;
const CY = SAFE_ZONE.top + 82 + CARD_H / 2;
const INFO_LEFT = SAFE_ZONE.left + 18 + CARD_W + 26;
const INFO_TOP = SAFE_ZONE.top + 92;
const INFO_W = SAFE_ZONE.left + SAFE_ZONE.width - 18 - INFO_LEFT;

const T = HIT_SCENE_MS;
const TIER = 400;
const OUT = T - 700;
const at = (ms: number) => `${Math.min(100, Math.max(0, (ms / T) * 100)).toFixed(2)}%`;

function HitScene({ props, offset: startOffset, className }: { props: HitProps; offset: number; className?: string }) {
  // El punto de la animación se fija al montar (si cambiara con el reloj, el
  // retraso negativo adelantaría la animación).
  const [offset] = useState(startOffset);
  const [mountedAt] = useState(() => Date.now());
  const [confetti, setConfetti] = useState(false);
  const [cardBroken, setCardBroken] = useState(false);
  const { card, valueMxn, priceUsd } = props;

  // Sonido y confeti solo si aún no pasan (al recargar OBS no se repiten).
  useEffect(() => {
    const timers: number[] = [];
    const at = offset + (Date.now() - mountedAt);
    const later = (ms: number, fn: () => void) => {
      if (ms >= at) timers.push(window.setTimeout(fn, ms - at));
    };
    later(0, () => playOverlaySfx("explosion"));
    later(TIER, () => playOverlaySfx("levelup"));
    if (at < TIER + 2500) later(Math.max(at, TIER), () => setConfetti(true));
    return () => timers.forEach((t) => window.clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offset]);

  const vars = { "--hit-off": `${-offset}ms` } as CSSProperties;
  const anim = (name: string, timing = "linear"): CSSProperties => ({
    animation: `${name} ${T}ms ${timing} var(--hit-off) both`,
  });
  const details = [card.rarity, card.alternateArt].filter(Boolean).join(" · ");
  const valueText =
    valueMxn != null
      ? `Vale ≈ $${Math.round(valueMxn).toLocaleString("es-MX")} MXN`
      : priceUsd != null
        ? `Vale ≈ $${priceUsd.toFixed(2)} USD`
        : null;

  return (
    <div className={`pointer-events-none absolute inset-0 z-[60] overflow-hidden ${className ?? ""}`} style={vars}>
      <HitKeyframes />
      {confetti ? <ConfettiLayer durationMs={5200} /> : null}

      {/* Letrero arriba de la zona segura */}
      <div
        className="absolute flex items-center justify-center"
        style={{ ...anim("hit-header"), left: SAFE_ZONE.left, top: SAFE_ZONE.top + 4, width: SAFE_ZONE.width - 16 }}
      >
        <span
          className="rounded-[20px] px-5 py-2 text-[40px] uppercase italic leading-none"
          style={{ background: PALM.ink, color: PALM.yellow, boxShadow: stickerShadow(6) }}
        >
          🔥 ¡Salió un hit!
        </span>
      </div>

      {/* Carta con rayos dorados detrás */}
      <div className="absolute" style={{ left: CX, top: CY, width: 0, height: 0 }}>
        <div className="absolute" style={{ ...anim("hit-rays"), left: 0, top: 0, width: 0, height: 0 }}>
          <div
            className="absolute -left-[250px] -top-[250px] h-[500px] w-[500px] rounded-full"
            style={{
              background: `repeating-conic-gradient(${PALM.yellow} 0deg 9deg, #FF9F1A 9deg 18deg)`,
              animation: "hit-spin 9s linear infinite",
              WebkitMaskImage: "radial-gradient(circle, #000 0 52%, transparent 53%)",
              maskImage: "radial-gradient(circle, #000 0 52%, transparent 53%)",
            }}
          />
        </div>
        <div
          className="absolute -left-[200px] -top-[200px] h-[400px] w-[400px]"
          style={{
            ...anim("hit-flash"),
            background: PALM.white,
            clipPath:
              "polygon(50% 0%, 59% 35%, 95% 20%, 68% 48%, 100% 62%, 64% 64%, 74% 100%, 50% 72%, 26% 100%, 36% 64%, 0% 62%, 32% 48%, 5% 20%, 41% 35%)",
          }}
        />
        <div className="absolute" style={{ left: -CARD_W / 2, top: -CARD_H / 2, width: CARD_W, height: CARD_H, perspective: 1000 }}>
          <div
            className="absolute inset-0 overflow-hidden rounded-[14px]"
            style={{ ...anim("hit-card", "cubic-bezier(.3,.8,.3,1)"), boxShadow: stickerShadow(7), background: PALM.ink }}
          >
            {card.imageUrl && !cardBroken ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={card.imageUrl} alt="" onError={() => setCardBroken(true)} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center p-4 text-center text-[26px] leading-tight" style={{ color: PALM.white }}>
                {card.name}
              </div>
            )}
            <div
              className="absolute inset-0"
              style={{
                background: "linear-gradient(115deg, transparent 35%, rgba(255,255,255,0.85) 50%, transparent 65%)",
                animation: "hit-sheen 2.4s ease-in-out 1 both",
                animationDelay: `${Math.max(0, TIER + 200 - offset)}ms`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Columna derecha: sello, nombre/código y valor */}
      <div
        className="absolute flex flex-col items-start gap-2.5"
        style={{ ...anim("hit-info", "cubic-bezier(.34,1.56,.64,1)"), left: INFO_LEFT, top: INFO_TOP, width: INFO_W }}
      >
        <span
          className="rounded-2xl px-4 py-1 text-[48px] uppercase italic leading-none"
          style={{ ...anim("hit-stamp", "cubic-bezier(.34,1.56,.64,1)"), background: PALM.red, color: PALM.white, boxShadow: stickerShadow(6), ...outlinedText(3, 4) }}
        >
          ¡HIT!
        </span>
        <div className="flex max-w-full flex-col items-start rounded-[18px] px-4 py-2" style={{ background: PALM.white, boxShadow: stickerShadow(6) }}>
          <span
            className="line-clamp-2 max-w-full leading-[1.05] [overflow-wrap:anywhere]"
            style={{ color: PALM.ink, fontSize: card.name.length > 16 ? 20 : 24 }}
          >
            {card.name}
          </span>
          {card.code ? (
            <span className="mt-1 rounded-md px-2 py-0.5 text-[24px] leading-none tracking-wide" style={{ background: PALM.ink, color: PALM.white }}>
              {card.code}
            </span>
          ) : null}
          {details ? (
            <span className="mt-1 text-[13px] uppercase leading-tight tracking-wide" style={{ color: "#555" }}>
              {details}
            </span>
          ) : null}
        </div>
        {valueText ? (
          <span
            className="whitespace-nowrap rounded-full px-4 py-1.5 uppercase italic leading-none"
            style={{ background: PALM.yellow, color: PALM.ink, boxShadow: stickerShadow(5), fontSize: valueText.length > 17 ? 20 : 26 }}
          >
            {valueText}
          </span>
        ) : null}
        {card.setTitle ? (
          <span className="line-clamp-2 text-[17px] uppercase leading-tight" style={{ color: PALM.white, ...outlinedText(2, 3) }}>
            {card.setTitle}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function HitKeyframes() {
  return (
    <style>{`
      @keyframes hit-header {
        0% { opacity: 0; transform: translateY(-40px) scale(.8); }
        ${at(380)} { opacity: 1; transform: translateY(4px) scale(1.06); }
        ${at(560)} { opacity: 1; transform: none; }
        ${at(OUT)} { opacity: 1; transform: none; }
        100% { opacity: 0; transform: translateY(-30px); }
      }
      @keyframes hit-flash {
        0% { opacity: 0; transform: scale(.2) rotate(0); }
        ${at(120)} { opacity: 1; transform: scale(1) rotate(10deg); }
        ${at(480)} { opacity: 0; transform: scale(1.5) rotate(25deg); }
        100% { opacity: 0; }
      }
      @keyframes hit-card {
        0% { opacity: 0; transform: scale(.3) rotateY(180deg); }
        ${at(80)} { opacity: 1; transform: scale(.55) rotateY(180deg); }
        ${at(650)} { opacity: 1; transform: scale(1.1) rotateY(-12deg); }
        ${at(850)} { opacity: 1; transform: scale(1) rotateY(0); }
        ${at(OUT)} { opacity: 1; transform: scale(1); }
        100% { opacity: 0; transform: scale(.85) translateY(20px); }
      }
      @keyframes hit-rays {
        0%, ${at(TIER - 40)} { opacity: 0; transform: scale(.2); }
        ${at(TIER + 350)} { opacity: 1; transform: scale(1); }
        ${at(OUT)} { opacity: 1; transform: scale(1); }
        100% { opacity: 0; transform: scale(.6); }
      }
      @keyframes hit-spin { to { transform: rotate(360deg); } }
      @keyframes hit-stamp {
        0%, ${at(TIER - 40)} { opacity: 0; transform: scale(2.6) rotate(-16deg); }
        ${at(TIER + 320)} { opacity: 1; transform: scale(.92) rotate(2deg); }
        ${at(TIER + 500)}, 100% { opacity: 1; transform: scale(1) rotate(-4deg); }
      }
      @keyframes hit-info {
        0%, ${at(TIER - 40)} { opacity: 0; transform: translateX(40px) scale(.7); }
        ${at(TIER + 380)} { opacity: 1; transform: none; }
        ${at(OUT)} { opacity: 1; transform: none; }
        100% { opacity: 0; transform: translateY(30px); }
      }
      @keyframes hit-sheen { 0% { transform: translateX(-120%); } 100% { transform: translateX(120%); } }
    `}</style>
  );
}
