"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Cinzel, Rye } from "next/font/google";
import ConfettiLayer from "@/components/live-overlay/scenes/ConfettiLayer";
import { PALM, SAFE_ZONE, outlinedText, stickerShadow } from "@/components/live-overlay/overlayTheme";
import { playOverlaySfx } from "@/lib/live-overlay/sfx";
import type { LiveOverlayRankMoment } from "@/lib/live-overlay/types";

/**
 * Momento del ranking en el overlay (Studio → Ranking): el Rey de los Piratas o un Yonko de la semana compró o entró.
 * - Sin video: la animación de Ohara (Rey = tarjeta dorada, rayos, la corona le cae en la cabeza y monedas;
 *   Yonko = tarjeta roja más corta) o el cartel de SE BUSCA (`look: "wanted"`, el del dueño: docs/animacion.html).
 * - Con video del dueño: a pantalla completa (como los de Ohara chan) y, si se pidió, la tarjeta abajo encima.
 * En cola, uno por uno; espera al Mystery, a los avisos de turno y a los agradecimientos.
 */

const GOLD = "#FFC83D";
const rye = Rye({ weight: "400", subsets: ["latin"], display: "swap" });
const cinzel = Cinzel({ weight: ["700", "900"], subsets: ["latin"], display: "swap" });
/** Solo se muestran si llegaron hace poco (recargar OBS no los repite). */
const FRESH_MS = 20_000;

export function useRankMoments(list: LiveOverlayRankMoment[] | undefined, blocked: boolean) {
  const [shown, setShown] = useState<LiveOverlayRankMoment | null>(null);
  const [pending, setPending] = useState(0);
  const seen = useRef<Set<string>>(new Set());
  const queue = useRef<LiveOverlayRankMoment[]>([]);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    let added = 0;
    for (const item of list ?? []) {
      if (seen.current.has(item.id)) continue;
      seen.current.add(item.id);
      if (Date.now() - Date.parse(item.at) <= FRESH_MS) {
        queue.current.push(item);
        added += 1;
      }
    }
    if (added) setPending((n) => n + added);
  }, [list]);

  useEffect(() => {
    if (shown || blocked) return;
    const next = queue.current.shift();
    if (!next) return;
    setShown(next);
    setPending(queue.current.length);
    if (!next.video) playOverlaySfx(next.look === "wanted" ? "hit" : next.seat === "king" ? "levelup" : "coin");
    timer.current = window.setTimeout(() => setShown(null), Math.max(2000, next.durationMs));
  }, [shown, blocked, pending]);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  return shown;
}

const handle = (username: string) => (username.startsWith("@") ? username : `@${username}`);

function Avatar({ moment, size, ring }: { moment: LiveOverlayRankMoment; size: number; ring: string }) {
  const [broken, setBroken] = useState(false);
  const style = { width: size, height: size, boxShadow: `0 0 0 5px ${ring}, 0 0 0 9px ${PALM.ink}` };
  if (moment.avatarUrl && !broken) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={moment.avatarUrl} alt="" onError={() => setBroken(true)} className="rounded-full bg-white object-cover" style={style} />;
  }
  return (
    <span className="grid place-items-center rounded-full uppercase leading-none" style={{ ...style, background: PALM.white, color: PALM.ink, fontSize: size * 0.5 }}>
      {moment.username.replace(/^@/, "").slice(0, 1)}
    </span>
  );
}

/** Monedas que salen disparadas del avatar (fijas: mismo dibujo en cada render). */
const COINS = Array.from({ length: 18 }, (_, i) => {
  const angle = (i / 18) * Math.PI * 2;
  const dist = 150 + ((i * 53) % 90);
  return { dx: Math.round(Math.cos(angle) * dist), dy: Math.round(Math.sin(angle) * dist * 0.8 - 30), delay: 650 + (i % 6) * 35 };
});

function MomentCard({ moment, compact }: { moment: LiveOverlayRankMoment; compact: boolean }) {
  const king = moment.seat === "king";
  const place = king ? 0 : Number(moment.seat.slice(-1));
  const color = king ? GOLD : PALM.red;
  const avatar = compact ? 84 : king ? 132 : 108;
  return (
    <div
      className="relative flex max-w-full flex-col items-center gap-3 rounded-[30px] px-8 pb-6 pt-7 text-center"
      style={{
        background: color,
        color: PALM.ink,
        boxShadow: stickerShadow(10),
        animation: `rank-card-in .75s cubic-bezier(.34,1.56,.64,1) both, rank-card-out .45s ease-in ${Math.max(800, moment.durationMs - 450)}ms forwards`,
      }}
    >
      <span
        className="-skew-x-6 rounded-2xl border-[4px] px-4 py-1.5 text-[26px] uppercase leading-none"
        style={{ background: PALM.ink, color: king ? GOLD : PALM.white, borderColor: PALM.white, letterSpacing: "0.06em" }}
      >
        {king ? "👑 Kaizoku-Ō" : `⚔️ Yonko #${place}`}
      </span>

      <div className={`relative ${king ? "mt-12" : "mt-1"}`}>
        {king ? (
          <span
            className="absolute left-1/2 z-10 leading-none"
            style={{ top: -avatar * 0.42, fontSize: avatar * 0.5, marginLeft: -(avatar * 0.25), animation: "rank-crown-drop 1s cubic-bezier(.34,1.56,.64,1) .35s both", filter: "drop-shadow(0 4px 0 rgba(14,14,14,.45))" }}
          >
            👑
          </span>
        ) : null}
        <span className="block" style={{ animation: "rank-avatar-pop .6s cubic-bezier(.34,1.56,.64,1) .2s both" }}>
          <Avatar moment={moment} size={avatar} ring={PALM.white} />
        </span>
        {king && !compact
          ? COINS.map((c, i) => (
              <span
                key={i}
                className="absolute left-1/2 top-1/2 h-[18px] w-[18px] rounded-full"
                style={
                  {
                    "--dx": `${c.dx}px`,
                    "--dy": `${c.dy}px`,
                    background: `radial-gradient(circle at 35% 35%, #FFF6D6, ${GOLD} 55%, #C98A00)`,
                    boxShadow: `0 0 0 2.5px ${PALM.ink}`,
                    animation: `rank-coin 1.2s cubic-bezier(.15,.8,.3,1) ${c.delay}ms both`,
                  } as CSSProperties
                }
              />
            ))
          : null}
      </div>

      <span className="block text-[38px] uppercase italic leading-none" style={{ color: PALM.ink }}>
        {king ? "¡El Rey de los Piratas!" : "Los Cuatro Emperadores"}
      </span>
      <span className="block max-w-full truncate text-[50px] leading-tight" style={{ color: PALM.white, ...outlinedText(3, 5) }}>
        {handle(moment.username)}
      </span>
      {moment.text && !compact ? (
        <span className="block max-w-full truncate rounded-xl px-4 py-1.5 text-[24px] uppercase leading-none" style={{ background: PALM.ink, color: king ? GOLD : PALM.white }}>
          {moment.text}
        </span>
      ) : null}
    </div>
  );
}


/** Encima del video: solo un rectángulo con su foto y su @ (dueño 2026-12-19: el letrero grande tapaba el video). */
function NameTag({ moment }: { moment: LiveOverlayRankMoment }) {
  const king = moment.seat === "king";
  return (
    <div
      className="flex max-w-full items-center gap-4 rounded-2xl py-3 pl-3 pr-6"
      style={{
        background: PALM.white,
        color: PALM.ink,
        boxShadow: `0 0 0 4px ${king ? GOLD : PALM.red}, ${stickerShadow(6)}`,
        animation: `rank-tag-in .5s cubic-bezier(.34,1.56,.64,1) .15s both, rank-fade-out .4s ease-in ${Math.max(800, moment.durationMs - 400)}ms forwards`,
      }}
    >
      <span className="shrink-0">
        <Avatar moment={moment} size={72} ring={king ? GOLD : PALM.red} />
      </span>
      <span className="min-w-0 truncate whitespace-nowrap text-[40px] leading-none">{handle(moment.username)}</span>
    </div>
  );
}

export function RankMomentScene({ moment, className = "" }: { moment: LiveOverlayRankMoment; className?: string }) {
  const king = moment.seat === "king";
  const [videoFailed, setVideoFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const video = moment.video && !videoFailed ? moment.video : null;
  const showCard = !video || moment.showCard;
  const wanted = !video && moment.look === "wanted";
  const cardAt = moment.cardAt ?? { x: 50, y: 48 };

  // Con sonido; si el navegador no deja (vista previa sin clic), mudo.
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = Boolean(video?.muted);
    el.play().catch(() => {
      el.muted = true;
      el.play().catch(() => setVideoFailed(true));
    });
  }, [video]);

  return (
    <>
      <style>{RANK_KEYFRAMES}</style>
      {video ? (
        <video
          ref={videoRef}
          key={moment.id}
          src={video.url}
          playsInline
          preload="auto"
          onError={() => setVideoFailed(true)}
          className="pointer-events-none absolute inset-0 z-[57] h-full w-full object-cover"
          style={{ animation: `rank-fade-out .4s ease-in ${Math.max(800, moment.durationMs - 400)}ms forwards` }}
        />
      ) : null}
      {!video && king && !wanted ? (
        <div className="pointer-events-none absolute inset-0 z-[57]">
          <ConfettiLayer durationMs={4200} />
        </div>
      ) : null}
      {wanted ? (
        <div
          className="pointer-events-none absolute z-[58] flex items-center justify-center"
          style={{ left: SAFE_ZONE.left, top: SAFE_ZONE.top, width: SAFE_ZONE.width, height: SAFE_ZONE.height }}
        >
          <WantedPoster moment={moment} />
        </div>
      ) : video && showCard ? (
        // Donde lo dejó el dueño (arrastrándolo en Studio → Ranking).
        <div
          className={`${className} pointer-events-none absolute z-[58]`}
          // max-content: sin él, a la mitad del lienzo solo le cabría medio ancho y cortaba el nombre.
          style={{ left: `${cardAt.x}%`, top: `${cardAt.y}%`, transform: "translate(-50%, -50%)", width: "max-content", maxWidth: "92%" }}
        >
          <NameTag moment={moment} />
        </div>
      ) : showCard ? (
        <div
          className={`${className} pointer-events-none absolute z-[58] flex items-center justify-center`}
          style={{ left: SAFE_ZONE.left, top: SAFE_ZONE.top, width: SAFE_ZONE.width, height: SAFE_ZONE.height }}
        >
          {/* Rayos detrás de la tarjeta */}
          {!video ? (
            <div
              className="absolute left-1/2 top-1/2"
              style={{
                width: 900,
                height: 900,
                margin: "-450px 0 0 -450px",
                background: `repeating-conic-gradient(from 0deg, ${king ? "rgba(255,214,90,.85)" : "rgba(255,255,255,.55)"} 0deg 7deg, rgba(255,255,255,0) 7deg 20deg)`,
                WebkitMaskImage: "radial-gradient(circle, #000 18%, transparent 62%)",
                maskImage: "radial-gradient(circle, #000 18%, transparent 62%)",
                animation: `rank-rays-in .7s ease-out both, rank-spin 14s linear infinite, rank-fade-out .45s ease-in ${Math.max(800, moment.durationMs - 450)}ms forwards`,
              }}
            />
          ) : null}
          <div className="relative">
            <MomentCard moment={moment} compact={false} />
          </div>
        </div>
      ) : null}
    </>
  );
}

// ─── Cartel de SE BUSCA (el del dueño, docs/animacion.html) ─────────────────

function WantedPoster({ moment }: { moment: LiveOverlayRankMoment }) {
  const [broken, setBroken] = useState(false);
  const rank = moment.seat === "king" ? "REY" : `YONKO #${moment.seat.slice(-1)}`;
  const out = Math.max(900, moment.durationMs - 550);
  return (
    // Escala para caber en la zona segura (el cartel mide ~420×560).
    <div style={{ transform: "scale(.72)", transformOrigin: "center", perspective: 1200 }}>
      <div
        className={`${cinzel.className} flex flex-col items-center gap-3`}
        style={{ animation: `wanted-in .62s cubic-bezier(.22,1,.36,1) both, wanted-out .55s cubic-bezier(.55,0,.75,.2) ${out}ms forwards` }}
      >
        <div
          className="relative overflow-hidden text-center"
          style={{
            width: 420,
            padding: "22px 24px 20px",
            color: "#2c180a",
            border: "6px solid #4a2e16",
            outline: "3px solid #d4b072",
            outlineOffset: -12,
            background:
              "radial-gradient(circle at 30% 20%, rgba(255,250,230,.7), transparent 60%), linear-gradient(160deg, #ebd6a7 0%, #dfc084 55%, #cfa663 100%)",
            boxShadow: "0 20px 45px rgba(0,0,0,.55), inset 0 0 35px rgba(92,54,18,.38)",
          }}
        >
          <div className={rye.className} style={{ fontSize: 56, lineHeight: 1, letterSpacing: 5, color: "#2b1708", textShadow: "1px 2px 0 rgba(255,240,200,.5)", marginBottom: 10 }}>
            WANTED
          </div>
          <div
            className="flex items-center justify-center overflow-hidden"
            style={{ width: "100%", aspectRatio: "4 / 3", background: "radial-gradient(circle, #3d2a1d 0%, #1c120b 100%)", border: "4px solid #3a2210", boxShadow: "inset 0 0 18px rgba(0,0,0,.65)", marginBottom: 10 }}
          >
            {moment.avatarUrl && !broken ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={moment.avatarUrl} alt="" onError={() => setBroken(true)} className="h-full w-full object-cover" style={{ filter: "sepia(.35) contrast(1.05)" }} />
            ) : (
              <svg viewBox="0 0 100 100" fill="#dfc084" style={{ width: "55%", height: "55%", opacity: 0.85 }}>
                <circle cx="50" cy="40" r="24" />
                <rect x="38" y="58" width="24" height="14" rx="4" />
                <circle cx="41" cy="39" r="5" fill="#1c120b" />
                <circle cx="59" cy="39" r="5" fill="#1c120b" />
                <polygon points="50,46 46,53 54,53" fill="#1c120b" />
                <path d="M18 76 L82 22 M18 22 L82 76" stroke="#dfc084" strokeWidth="7" strokeLinecap="round" opacity="0.45" />
              </svg>
            )}
          </div>
          <div style={{ fontSize: 16, fontWeight: 900, letterSpacing: 4, color: "#4a2810", marginBottom: 4 }}>DEAD OR ALIVE</div>
          <div className="truncate uppercase" style={{ fontSize: 36, fontWeight: 900, lineHeight: 1.05, letterSpacing: 1, color: "#1f0e04", marginBottom: 8 }}>
            {moment.username.replace(/^@/, "")}
          </div>
          <div
            className="flex items-center justify-center gap-2"
            style={{ borderTop: "2px solid rgba(58,34,16,.5)", paddingTop: 8, fontSize: 26, fontWeight: 900, letterSpacing: 2, color: "#2b1708" }}
          >
            <span style={{ fontSize: 28, color: "#7c1c14" }}>฿</span>
            <span className="tabular-nums">{moment.bounty ?? "1,000,000,000"}</span>
          </div>
          {/* Sello rojo */}
          <div
            className="absolute"
            style={{
              top: 76,
              right: 16,
              border: "4px solid #a81515",
              color: "#a81515",
              fontWeight: 900,
              fontSize: 22,
              letterSpacing: 2,
              padding: "4px 12px",
              borderRadius: 6,
              background: "rgba(235,214,167,.82)",
              boxShadow: "0 2px 8px rgba(0,0,0,.25)",
              animation: "wanted-stamp .22s cubic-bezier(.15,.9,.3,1.2) .35s both",
            }}
          >
            {rank}
          </div>
          {/* Brillo diagonal */}
          <div
            className="absolute top-0 h-full"
            style={{ left: "-130%", width: "65%", background: "linear-gradient(110deg, transparent, rgba(255,255,255,.35), transparent)", animation: "wanted-sheen .8s ease-out .65s forwards" }}
          />
        </div>
        {moment.text ? (
          <div
            className="max-w-[460px] truncate uppercase"
            style={{ background: "#2c180a", color: "#ebd6a7", border: "3px solid #d4b072", padding: "8px 18px", fontSize: 26, fontWeight: 900, letterSpacing: 2, boxShadow: "0 10px 24px rgba(0,0,0,.45)" }}
          >
            {moment.text}
          </div>
        ) : null}
      </div>
    </div>
  );
}

const RANK_KEYFRAMES = `
@keyframes wanted-in {
  0% { opacity: 0; transform: scale(1.75) rotate(-14deg) translateY(-90px); }
  58% { opacity: 1; transform: scale(.96) rotate(2deg) translateY(0); }
  79% { transform: scale(1.02) rotate(-1deg); }
  100% { opacity: 1; transform: scale(1) rotate(0); }
}
@keyframes wanted-out { to { opacity: 0; transform: scale(.85) rotate(10deg) translate(220px, -180px); } }
@keyframes wanted-stamp { 0% { opacity: 0; transform: rotate(18deg) scale(2.6); } 100% { opacity: .95; transform: rotate(12deg) scale(1); } }
@keyframes wanted-sheen { 0% { left: -130%; } 100% { left: 160%; } }
@keyframes rank-card-in { 0% { opacity: 0; transform: scale(.3) rotate(-8deg); } 60% { opacity: 1; transform: scale(1.06) rotate(2deg); } 100% { opacity: 1; transform: scale(1) rotate(0); } }
@keyframes rank-card-out { to { opacity: 0; transform: scale(.85) translateY(20px); } }
@keyframes rank-fade-out { to { opacity: 0; } }
@keyframes rank-tag-in { 0% { opacity: 0; transform: translateY(24px) scale(.9); } 100% { opacity: 1; transform: none; } }
@keyframes rank-rays-in { from { opacity: 0; scale: .4; } to { opacity: 1; scale: 1; } }
@keyframes rank-spin { to { rotate: 360deg; } }
@keyframes rank-avatar-pop { 0% { transform: scale(.4); } 70% { transform: scale(1.12); } 100% { transform: scale(1); } }
@keyframes rank-crown-drop {
  0% { opacity: 0; transform: translateY(-170px) rotate(-35deg) scale(1.6); }
  55% { opacity: 1; transform: translateY(8px) rotate(6deg) scale(1); }
  72% { transform: translateY(-14px) rotate(-4deg) scale(1.05); }
  86% { transform: translateY(3px) rotate(2deg) scale(1); }
  100% { opacity: 1; transform: translateY(0) rotate(-6deg) scale(1); }
}
@keyframes rank-coin {
  0% { opacity: 1; transform: translate(-50%, -50%) scale(.3); }
  55% { opacity: 1; transform: translate(calc(-50% + var(--dx) * .8), calc(-50% + var(--dy) * .8)) scale(1); }
  100% { opacity: 0; transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy) + 60px)) scale(.8); }
}
`;
