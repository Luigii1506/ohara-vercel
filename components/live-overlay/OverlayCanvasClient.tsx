"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  LIVE_OVERLAY_MAX_COUNTERS,
  counterDisplayName,
  createDefaultBattleConfig,
  normalizeLiveOverlayState,
  type LiveOverlayCounter,
  type LiveOverlayScene,
  type LiveOverlayState,
  type LiveOverlayQueueSide,
  type LiveOverlayQueueView,
} from "@/lib/live-overlay/types";
import { Lilita_One } from "next/font/google";
import { PALM, SAFE_ZONE, stickerShadow } from "@/components/live-overlay/overlayTheme";
import PollStrip, { pollStripHeight, usePollPhase } from "@/components/live-overlay/scenes/PollStrip";
import ConfettiLayer from "@/components/live-overlay/scenes/ConfettiLayer";
import {
  FICHAS_LOOK,
  SOBRES_LOOK,
  PURCHASES_LOOK,
  QUEUE_AVATARS_W,
  QUEUE_LIST_W,
  QUEUE_STRIP_H,
  QueueAnnounceCard,
  ShoutoutCard,
  QueueBoard,
  QueueKeyframes,
  QueueAvatars,
  QueueCarousel,
  QUEUE_CAROUSEL_H,
  QueueList,
  QueueStrip,
  useQueueAnnounce,
  useShoutouts,
  useQueueBoard,
} from "@/components/live-overlay/scenes/OrderQueue";
import { QUEUE_LANES, isColumn, placeLanes } from "@/lib/live-overlay/queueLanes";
import FxLayer, { type FxVariant } from "@/components/live-overlay/scenes/FxLayer";
import { useOverlaySocket } from "@/lib/live-overlay/useOverlaySocket";
import { playOverlaySfx, ensureOverlayAudio } from "@/lib/live-overlay/sfx";
import BracketView from "@/components/live-overlay/BracketView";
import BattleArena from "@/components/live-overlay/BattleArena";
import ColorBreakStage, { COLOR_BREAK_CENTER } from "@/components/live-overlay/scenes/ColorBreak";
import { DUEL_BAR_H, DuelBar, DuelSplash } from "@/components/live-overlay/scenes/Duel";
import { WORD_BAR_H, WORD_BOARD_W, WordGameBar, WordGameSplash, WordLeaderboard } from "@/components/live-overlay/scenes/WordGame";
import RouletteScene from "@/components/live-overlay/scenes/Roulette";
import ChestsScene from "@/components/live-overlay/scenes/Chests";
import GameNoticeScene from "@/components/live-overlay/scenes/GameNotice";
import BracketScene from "@/components/live-overlay/scenes/Bracket";
import TorneoScene, { useTurns } from "@/components/live-overlay/scenes/Torneo";
import GameResultsScene from "@/components/live-overlay/scenes/GameResults";
import SalaRoomScene from "@/components/live-overlay/scenes/SalaRoom";
import { GIVEAWAY_STRIP_H, GiveawayStrip, GiveawayWinnersScene, useGiveaway } from "@/components/live-overlay/scenes/Giveaway";
import { BRACKET_SCENE_ID } from "@/lib/chests/torneo/vista";
import { CHESTS_SCENE_ID, OVERLAY_SIZE, readOnAir } from "@/lib/chests/rules";
import GalleryScene from "@/components/live-overlay/scenes/Gallery";
import UnifiedChatScene from "@/components/live-overlay/scenes/UnifiedChat";
import MysteryReveal, { MYSTERY_BOARD_H, MysteryBoardStrip, useMysteryPlaying } from "@/components/live-overlay/scenes/MysteryReveal";
import { MYSTERY_SHOWCASE_H, MysteryShowcase, MysteryVideoLayer } from "@/components/live-overlay/scenes/MysteryExtras";
import { noteServerTime, overlayNow } from "@/lib/live-overlay/clock";
import HitCard, { useHitPlaying } from "@/components/live-overlay/scenes/HitCard";
import { RankMomentScene, useRankMoments } from "@/components/live-overlay/scenes/RankMoment";

type OverlayCanvasClientProps = {
  token: string;
  /** Vista previa de otra sección (Studio → Ranking): sin los videos de Ohara chan. */
  hideMysteryVideos?: boolean;
};

// Fighter de la variante "brawl" de la batalla de gifters: cuerpo de mono en
// CSS puro (sin assets) con el avatar del usuario como cabeza. El challenger
// es el mismo dibujo espejeado (scale-x en un wrapper aparte, no en el que
// anima posición/rotación, para que ambos transforms no se pisen).
function BrawlFighter({
  role,
  user,
  avatar,
}: {
  role: "champion" | "challenger";
  user: string;
  avatar: string;
}) {
  const isChampion = role === "champion";
  const bodyColor = isChampion ? "bg-amber-700" : "bg-slate-400";
  const headBorder = isChampion ? "border-amber-300" : "border-white/50";
  const nameColor = isChampion ? "text-amber-300" : "text-white/70";
  // Nota: el nombre del keyframe va como STRING LITERAL completo en cada rama
  // del ternario (no interpolado) porque Tailwind detecta las clases con
  // [animation:...] escaneando el texto fuente tal cual — si se arma con una
  // variable JS, nunca encuentra la clase completa y no genera el CSS.
  const bodyAnimationClass = isChampion
    ? "[animation:overlay-brawl-champion-body_3s_ease-out_forwards]"
    : "[animation:overlay-brawl-challenger-body_3s_ease-out_forwards]";

  return (
    <div className={`flex flex-col items-center gap-1 ${bodyAnimationClass}`}>
      <div className={`relative h-28 w-20 ${isChampion ? "" : "scale-x-[-1]"}`}>
        <div className={`absolute left-0 top-2 h-5 w-5 rounded-full ${bodyColor}`} />
        <div className={`absolute right-0 top-2 h-5 w-5 rounded-full ${bodyColor}`} />
        <div
          className={`absolute -bottom-1 left-1/2 h-8 w-2 origin-top -translate-x-1/2 rotate-45 rounded-full ${bodyColor}`}
        />
        <div className={`absolute left-2 top-[70px] h-6 w-3 rounded-full ${bodyColor}`} />
        <div className={`absolute right-2 top-[70px] h-6 w-3 rounded-full ${bodyColor}`} />
        <div
          className={`absolute left-[-2px] top-11 h-3 w-7 origin-right rounded-full ${bodyColor}`}
        />
        <div
          className={`absolute left-1/2 top-9 h-10 w-9 -translate-x-1/2 rounded-2xl ${bodyColor}`}
        />
        <div
          className={`absolute right-[-6px] top-11 h-3 w-8 origin-left rounded-full ${bodyColor} ${
            isChampion
              ? "[animation:overlay-brawl-champion-arm_3s_ease-out_forwards]"
              : "rotate-[10deg]"
          }`}
        />
        <div
          className={`absolute left-1/2 top-0 h-11 w-11 -translate-x-1/2 overflow-hidden rounded-full border-4 ${headBorder} shadow-[0_6px_16px_rgba(0,0,0,0.5)] ${
            isChampion ? "" : "grayscale"
          }`}
        >
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatar} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="h-full w-full bg-black/60" />
          )}
        </div>
        {!isChampion ? (
          <span className="absolute -top-3 left-1/2 -translate-x-1/2 text-lg leading-none [animation:overlay-brawl-stars_3s_ease-out_forwards]">
            💫
          </span>
        ) : null}
      </div>
      <span
        className={`max-w-[110px] truncate rounded-full bg-black/85 px-3 py-0.5 text-xs font-black ${nameColor}`}
      >
        {user}
      </span>
    </div>
  );
}

// Fighter de la variante "doodle": boceto simple (cabeza + cuerpo de líneas,
// cara que cambia de neutral a golpeado) inspirado en los overlays de
// batalla PK de TikTok LIVE (referencia: @zhe.77/video/7674405520719154452).
// A diferencia de esa referencia NO tiene fondo de arena propio — el widget
// se queda chico y transparente para no tapar la cámara del streamer.
function DoodleFighter({
  role,
  user,
  diamonds,
  maxDiamonds,
}: {
  role: "champion" | "challenger";
  user: string;
  diamonds: number;
  maxDiamonds: number;
}) {
  const isChampion = role === "champion";
  const accent = isChampion ? "#fbbf24" : "#cbd5e1"; // amber-400 / slate-300
  const nameColor = isChampion ? "text-amber-300" : "text-white/80";
  const barPct = Math.max(
    6,
    Math.min(100, Math.round((diamonds / Math.max(maxDiamonds, 1)) * 100))
  );
  // Mismo timeline de posición/rotación que la variante "brawl" — solo
  // cambia el dibujo de adentro, no la coreografía de entrada/choque/KO.
  const bodyAnimationClass = isChampion
    ? "[animation:overlay-brawl-champion-body_3s_ease-out_forwards]"
    : "[animation:overlay-brawl-challenger-body_3s_ease-out_forwards]";

  return (
    <div className={`flex flex-col items-center gap-1 ${bodyAnimationClass}`}>
      <span className="h-[18px] text-lg leading-none">{isChampion ? "👑" : ""}</span>
      <div className={isChampion ? "" : "scale-x-[-1]"}>
        <svg width="64" height="100" viewBox="0 0 80 130" style={{ overflow: "visible" }}>
          <line x1="40" y1="38" x2="40" y2="80" stroke={accent} strokeWidth="4" strokeLinecap="round" />
          <line x1="40" y1="80" x2="26" y2="112" stroke={accent} strokeWidth="4" strokeLinecap="round" />
          <line x1="40" y1="80" x2="54" y2="112" stroke={accent} strokeWidth="4" strokeLinecap="round" />
          <line x1="40" y1="46" x2="20" y2="64" stroke={accent} strokeWidth="4" strokeLinecap="round" />
          <g
            style={{ transformOrigin: "40px 46px" }}
            className={isChampion ? "[animation:overlay-doodle-arm_3s_ease-out_forwards]" : undefined}
          >
            <line x1="40" y1="46" x2="62" y2="60" stroke={accent} strokeWidth="4" strokeLinecap="round" />
            <line x1="62" y1="60" x2="76" y2="42" stroke={accent} strokeWidth="3" strokeLinecap="round" />
          </g>
          <circle cx="40" cy="22" r="17" fill="rgba(0,0,0,0.55)" stroke={accent} strokeWidth="4" />
          <g
            className={
              isChampion ? undefined : "[animation:overlay-doodle-face-neutral-out_3s_ease-out_forwards]"
            }
          >
            <circle cx="34" cy="20" r="2" fill="white" />
            <circle cx="46" cy="20" r="2" fill="white" />
            <path d="M 33 28 Q 40 31 47 28" stroke="white" strokeWidth="2" fill="none" strokeLinecap="round" />
          </g>
          {!isChampion ? (
            <g
              style={{ opacity: 0 }}
              className="[animation:overlay-doodle-face-hit-in_3s_ease-out_forwards]"
            >
              <path d="M 31 17 L 37 23 M 37 17 L 31 23" stroke="white" strokeWidth="2" strokeLinecap="round" />
              <path d="M 43 17 L 49 23 M 49 17 L 43 23" stroke="white" strokeWidth="2" strokeLinecap="round" />
              <path d="M 33 29 Q 40 24 47 29" stroke="white" strokeWidth="2" fill="none" strokeLinecap="round" />
            </g>
          ) : null}
        </svg>
      </div>
      <div className="flex w-16 flex-col items-center gap-0.5">
        <span
          className={`max-w-[90px] truncate rounded-full bg-black/85 px-2 py-0.5 text-[10px] font-black ${nameColor}`}
        >
          {user}
        </span>
        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-black/60">
          <div className="h-full rounded-full" style={{ width: `${barPct}%`, background: accent }} />
        </div>
      </div>
    </div>
  );
}

// ===========================================================================
// Fighter de la variante "sprite": arte real en vez de dibujado a mano.
// Pack "Animated Stick Figure Character 2D" de RGS_Dev (CC0, sin atribución
// necesaria) — ver public/live-overlay/sprites/LICENSE.txt. Frames sueltos
// (PNG) reproducidos por JS a un FPS fijo, sin sprite sheet ni CSS steps().
// ===========================================================================
type StickSpriteVariant = "sword" | "fighter";
type StickSpriteClip = "idle" | "attack" | "hit" | "death";

const STICK_SPRITE_FRAME_COUNTS: Record<StickSpriteVariant, Partial<Record<StickSpriteClip, number>>> = {
  sword: { idle: 8, attack: 11 },
  fighter: { idle: 8, hit: 4, death: 10 },
};

// Tamaño real (px) de cada frame YA RECORTADO (el pack original tiene mucho
// padding transparente en un lienzo de 512x512 — se recortó por lote antes
// de subirlo a public/). Se escala un multiplicador fijo en vez de forzar
// todos los clips a una misma caja: "attack" es un lienzo más ancho que
// "idle" porque el personaje se estira al atacar, así que si se metieran
// ambos en el mismo cuadro el personaje se vería más chico durante el golpe.
const STICK_SPRITE_NATURAL_SIZE: Record<StickSpriteVariant, Partial<Record<StickSpriteClip, { w: number; h: number }>>> = {
  sword: { idle: { w: 180, h: 180 }, attack: { w: 340, h: 235 } },
  fighter: {
    idle: { w: 215, h: 265 },
    hit: { w: 215, h: 265 },
    death: { w: 215, h: 265 },
  },
};
const STICK_SPRITE_SCALE = 0.55;

function stickSpriteSrc(variant: StickSpriteVariant, clip: StickSpriteClip, frameIndex: number): string {
  const n = String(frameIndex + 1).padStart(2, "0");
  return `/live-overlay/sprites/${variant}/${clip}-${n}.png`;
}

// Recorre los frames de UN clip a un FPS fijo. Si `loop` es false se congela
// en el último frame (ej. death) en vez de reiniciar. `resetKey` fuerza
// volver al frame 0 cuando cambia (ej. al pasar de "idle" a "attack").
function useSpriteFrameIndex(frameCount: number, fps: number, loop: boolean, resetKey: string): number {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    setFrame(0);
    const interval = window.setInterval(() => {
      setFrame((f) => {
        const next = f + 1;
        if (next >= frameCount) return loop ? 0 : frameCount - 1;
        return next;
      });
    }, 1000 / fps);
    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameCount, fps, loop, resetKey]);
  return frame;
}

function StickSpriteFighter({
  role,
  user,
  diamonds,
  maxDiamonds,
  clip,
}: {
  role: "champion" | "challenger";
  user: string;
  diamonds: number;
  maxDiamonds: number;
  clip: StickSpriteClip;
}) {
  const isChampion = role === "champion";
  const variant: StickSpriteVariant = isChampion ? "sword" : "fighter";
  const accent = isChampion ? "#fbbf24" : "#cbd5e1"; // amber-400 / slate-300
  const nameColor = isChampion ? "text-amber-300" : "text-white/80";
  const barPct = Math.max(
    6,
    Math.min(100, Math.round((diamonds / Math.max(maxDiamonds, 1)) * 100))
  );
  const frameCount = STICK_SPRITE_FRAME_COUNTS[variant][clip] ?? 1;
  const loop = clip === "idle";
  const fps = loop ? 8 : 16;
  // Al cambiar de clip (ej. attack de 11 frames → idle de 8), el render de
  // transición puede llegar ANTES de que el efecto del hook reinicie el
  // frame a 0 — sin este clamp se pide un archivo que no existe (404, ej.
  // "idle-11.png") por un frame.
  const rawFrame = useSpriteFrameIndex(frameCount, fps, loop, clip);
  const frame = Math.min(rawFrame, frameCount - 1);
  const size = STICK_SPRITE_NATURAL_SIZE[variant][clip] ?? { w: 180, h: 180 };

  return (
    <div className="flex flex-col items-center gap-1 [animation:overlay-sprite-fighter-in_3s_ease-out_forwards]">
      <span className="h-[18px] text-lg leading-none">{isChampion ? "👑" : ""}</span>
      {/* El clip "attack" tiene dos señales de dirección que NO coinciden en
          el arte original: la mirada (un solo ojo visible durante el swing)
          apunta a la derecha, pero el streak de movimiento de la espada se
          extiende a la izquierda. Lo que el ojo humano nota más es hacia
          dónde MIRA el personaje, no el streak — confirmado en producción:
          tanto "campeón izquierda + espejeado" como "campeón derecha + sin
          espejear" hacían que la mirada apuntara LEJOS del retador y se
          reportó como "al revés" las dos veces, aunque en ambos casos la
          espada sí llegaba bien. Por eso el campeón va a la DERECHA y SÍ se
          espejea: así la mirada (espejeada, ahora hacia la izquierda) cae
          sobre el retador aunque el streak quede técnicamente invertido. */}
      <img
        src={stickSpriteSrc(variant, clip, frame)}
        alt=""
        style={{ width: size.w * STICK_SPRITE_SCALE, height: size.h * STICK_SPRITE_SCALE }}
        className={`object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.55)] ${isChampion ? "scale-x-[-1]" : ""}`}
      />
      <div className="flex w-16 flex-col items-center gap-0.5">
        <span
          className={`max-w-[90px] truncate rounded-full bg-black/85 px-2 py-0.5 text-[10px] font-black ${nameColor}`}
        >
          {user}
        </span>
        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-black/60">
          <div className="h-full rounded-full" style={{ width: `${barPct}%`, background: accent }} />
        </div>
      </div>
    </div>
  );
}

// Destello de impacto (4 frames, no-loop) del mismo pack, para el momento
// del choque de la variante "sprite". `resetKey` se pasa desde afuera para
// reiniciar el frame cada vez que aparece (una key nueva por ronda).
function HitFlashSprite({ resetKey }: { resetKey: string }) {
  const frame = useSpriteFrameIndex(4, 16, false, resetKey);
  const n = String(frame + 1).padStart(2, "0");
  return (
    <img
      src={`/live-overlay/sprites/hit-effect/flash-${n}.png`}
      alt=""
      className="pointer-events-none absolute h-32 w-auto object-contain"
    />
  );
}

// Tipografía display del HUD (gruesa y redondeada, estilo Palmstreet).
const hudFont = Lilita_One({ weight: "400", subsets: ["latin"], display: "swap" });

const EMPTY_STATE: LiveOverlayState = {
  currentCard: null,
  counters: [],
  countersEnabled: true,
  scenes: [],
  bracket: null,
  videoClips: [],
  chatFeed: [],
  likeCount: 0,
  topLikers: [],
  topGifters: [],
  viewerCount: 0,
  battle: createDefaultBattleConfig(),
  battleRoster: {},
  poll: null,
  orderQueue: null,
  colorBreak: null,
  duel: null,
  wordGame: null,
  mystery: null,
  giveaway: null,
  torneo: null,
  updatedAt: new Date(0).toISOString(),
};

// ---- Layout del escenario (zona segura Palmstreet) ----
const STAGE_GAP = 12;
const GOAL_STRIP_H = 70;
const BANNER_STRIP_H = 86;
/** Las sombras sticker caen abajo-derecha: se reserva ese espacio. */
const SHADOW_ROOM = 12;
/**
 * La encuesta es ancha (texto en las orillas): la metemos 24 px por lado para
 * que el zoom de Palmstreet no le corte los extremos.
 */
const POLL_SIDE_INSET = 24;
const POLL_W = SAFE_ZONE.width - SHADOW_ROOM - POLL_SIDE_INSET * 2;
/** Proporción de una carta (ancho / alto). */
const CARD_ASPECT = 63 / 88;

/**
 * Contadores en DOS columnas a los costados (3+3, máx. 4+4) para dejar el
 * centro libre: ahí se ve el stream (o la carta en vivo).
 */
const COUNTER_COL_W = 76;
/** Alto máximo de un marcador: discretos, no tienen que llenar la columna. */
const COUNTER_TILE_MAX_H = 80;
/** Hueco vertical entre marcadores (el anillo + sombra se comen ~11px). */
const COUNTER_VGAP = 22;
/** Aire entre una columna de contadores y el centro. */
const COUNTER_COL_GAP = 14;
const COUNTER_MAX_ON_SCREEN = LIVE_OVERLAY_MAX_COUNTERS;

/** Marcador Palmstreet (cabecera negra con ícono/nombre + número lima). */
function CounterTile({
  counter,
  width,
  height,
}: {
  counter: LiveOverlayCounter;
  width: number;
  height: number;
}) {
  const headerH = Math.round(Math.min(34, Math.max(22, height * 0.3)));
  const headerFont = Math.round(headerH * (counter.label ? 0.58 : 0.76));
  const digits = String(counter.value).length;
  const numberFont = Math.round(
    Math.min((height - headerH - 12) * 0.85, (width - 18) / (Math.max(2, digits) * 0.58))
  );
  return (
    <div
      className="flex -rotate-1 flex-col overflow-hidden rounded-2xl border-[4px] text-center"
      style={{
        width,
        height,
        background: PALM.ink,
        borderColor: PALM.ink,
        boxShadow: stickerShadow(height > 110 ? 6 : 5),
      }}
    >
      <div
        className="flex min-w-0 shrink-0 items-center justify-center gap-1 px-1.5"
        style={{ height: headerH, color: PALM.white }}
      >
        {counter.icon ? (
          <span className="shrink-0 leading-none" style={{ fontSize: headerFont }}>
            {counter.icon}
          </span>
        ) : null}
        {counter.label ? (
          <span
            className="min-w-0 truncate uppercase leading-none tracking-wide"
            style={{ fontSize: headerFont }}
          >
            {counter.label}
          </span>
        ) : null}
      </div>
      <div
        className="flex min-h-0 flex-1 items-center justify-center border-t-[4px]"
        style={{ background: PALM.lime, borderColor: PALM.ink }}
      >
        <span
          key={counter.value}
          className="inline-block leading-none tabular-nums [animation:overlay-counter-pop_0.4s_cubic-bezier(0.34,1.56,0.64,1)]"
          style={{ color: PALM.ink, fontSize: numberFont }}
        >
          {counter.value}
        </span>
      </div>
    </div>
  );
}

/** Tamaño de fuente para que `text` quepa en `width` px (Lilita One ≈ 0.62em/carácter). */
function fitFont(text: string, width: number, max: number, min = 18) {
  const size = width / (Math.max(1, text.length) * 0.62);
  return Math.round(Math.max(min, Math.min(max, size)));
}

export default function OverlayCanvasClient({ token, hideMysteryVideos = false }: OverlayCanvasClientProps) {
  const [rawState, setState] = useState<LiveOverlayState>(EMPTY_STATE);
  // Carta con `hideAt` (pedal del escáner): se quita sola a esa hora (reloj del servidor).
  const cardHideAt = rawState.currentCard?.hideAt ? Date.parse(rawState.currentCard.hideAt) : NaN;
  const [cardTick, setCardTick] = useState(0);
  useEffect(() => {
    if (!Number.isFinite(cardHideAt)) return;
    const ms = cardHideAt - overlayNow();
    if (ms <= 0) return;
    const id = window.setTimeout(() => setCardTick((t) => t + 1), ms + 30);
    return () => window.clearTimeout(id);
  }, [cardHideAt]);
  const state = useMemo(
    () => (Number.isFinite(cardHideAt) && overlayNow() >= cardHideAt ? { ...rawState, currentCard: null } : rawState),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rawState, cardHideAt, cardTick]
  );
  // Ráfagas de confeti (botón 🎊). Cada disparo AGREGA una ráfaga; las anteriores
  // terminan su transición sin reiniciarse. Cada una se auto-quita al terminar.
  const [confettiBursts, setConfettiBursts] = useState<string[]>([]);
  const lastConfettiTrigger = useRef<string | null | undefined>(undefined);
  const burstSeq = useRef(0);
  const confettiTimers = useRef<number[]>([]);
  const lastSoundTrigger = useRef<string | null | undefined>(undefined);
  // Sello one-shot (¡VENDIDO! etc): se muestra un momento y se auto-oculta.
  const [stampView, setStampView] = useState<{
    key: string;
    text: string;
    subtitle: string;
  } | null>(null);
  const lastStampTrigger = useRef<string | null | undefined>(undefined);
  const stampTimer = useRef<number | undefined>(undefined);
  // Combo: UNA unidad (confeti + sonido + sello) que dura 3s y se auto-elimina.
  // Un combo nuevo reemplaza al anterior por completo (nunca se apilan).
  const [comboView, setComboView] = useState<{
    key: string;
    confetti: boolean;
    emoji: string;
    label: string;
    stampText: string;
    stampSubtitle: string;
  } | null>(null);
  const lastComboTrigger = useRef<string | null | undefined>(undefined);
  const comboTimer = useRef<number | undefined>(undefined);
  // Escena de video (clip de R2). Se reproduce al dispararse y se oculta al
  // terminar (o al detenerlo).
  const [videoView, setVideoView] = useState<{
    key: string;
    url: string;
    kind: "audio" | "video";
    loop: boolean;
    muted: boolean;
    fit: "cover" | "contain";
    startSec?: number;
    endSec?: number;
  } | null>(null);
  const lastVideoTrigger = useRef<string | null | undefined>(undefined);
  // Efectos fx (monedas/fuegos/manga): se apilan como el confeti.
  const [fxBursts, setFxBursts] = useState<{ key: string; variant: FxVariant }[]>(
    []
  );
  const lastFxTrigger = useRef<string | null | undefined>(undefined);
  // Brillo holográfico sobre la carta.
  const [shineKey, setShineKey] = useState<string | null>(null);
  const lastShineTrigger = useRef<string | null | undefined>(undefined);
  const shineTimer = useRef<number | undefined>(undefined);

  const lastUpdatedAt = useRef<string | null>(null);

  // Aplica un estado (venga del socket o del polling) manteniendo sincronizado
  // el updatedAt para el polling condicional.
  const applyState = useCallback((next: Partial<LiveOverlayState> | null) => {
    const norm = normalizeLiveOverlayState(next);
    lastUpdatedAt.current = norm.updatedAt;
    setState(norm);
  }, []);

  // Empujón instantáneo por WebSocket (ohara-live-worker). Si no está
  // configurado, `connected` queda en false y caemos a polling rápido.
  const { connected } = useOverlaySocket({ token, onState: applyState });

  // Polling condicional: mandamos el último updatedAt y el endpoint responde
  // vacío si no cambió. Rápido (1s) cuando NO hay socket; lento (15s, red de
  // seguridad) cuando el socket está conectado.
  const lastMainTick = useRef(0);
  const loadState = useCallback(async () => {
    try {
      const since = lastUpdatedAt.current
        ? `&since=${encodeURIComponent(lastUpdatedAt.current)}`
        : "";
      // main=1 solo en la página de OBS (no en una vista previa en iframe):
      // deja latido y repone los mystery packs que nadie vio.
      // (a lo más cada 10 s: sin socket se pide cada segundo).
      const isMain = typeof window !== "undefined" && window.self === window.top && Date.now() - lastMainTick.current >= 10_000;
      if (isMain) lastMainTick.current = Date.now();
      const main = isMain ? "&main=1" : "";
      const sentAt = Date.now();
      const response = await fetch(
        `/api/live-overlay/state?token=${encodeURIComponent(token)}${since}${main}`,
        { cache: "no-store" }
      );
      if (!response.ok) throw new Error("Failed to load overlay state");
      const data = await response.json();
      noteServerTime(data.serverNow, sentAt, Date.now());
      if (data.changed === false) return; // sin cambios, conservamos el estado
      applyState(data.state ?? EMPTY_STATE);
    } catch (error) {
      console.error("[overlay] failed to load state:", error);
    }
  }, [token, applyState]);

  // ---- Mystery packs: avisar que se vio (lo que no se confirme se repite) ----
  const mysteryShownSent = useRef(new Set<number>());
  const onMysteryShown = useCallback(
    (id: number) => {
      // Solo la página de OBS cuenta (una vista previa en iframe no es el stream).
      if (window.self !== window.top || mysteryShownSent.current.has(id)) return;
      mysteryShownSent.current.add(id);
      const send = (attempt: number) => {
        fetch("/api/live-overlay/mystery-shown", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token, id }),
        })
          .then((response) => {
            if (!response.ok) throw new Error(String(response.status));
          })
          .catch(() => {
            if (attempt < 5) window.setTimeout(() => send(attempt + 1), 2000 * (attempt + 1));
            else mysteryShownSent.current.delete(id);
          });
      };
      send(0);
    },
    [token]
  );

  // ---- Encuesta del chat ----
  const poll = state.poll;
  const pollPhase = usePollPhase(poll);
  const showPoll = Boolean(poll) && pollPhase !== "hidden";
  const lastPollStart = useRef<number | null>(null);
  const lastPollReveal = useRef<string | null>(null);
  useEffect(() => {
    if (!poll || pollPhase === "hidden") return;
    // Arranque: un "whoosh" la primera vez que vemos esta encuesta activa.
    if (poll.status === "ACTIVE" && lastPollStart.current !== poll.id) {
      lastPollStart.current = poll.id;
      playOverlaySfx("whoosh");
    }
    // Revelación: confeti + fanfarria una vez por cierre (y solo si es reciente).
    if (poll.status === "CLOSED" && poll.winnerKeys.length && poll.closedAt) {
      const key = `${poll.id}:${poll.closedAt}`;
      if (lastPollReveal.current === key) return;
      lastPollReveal.current = key;
      if (Date.now() - Date.parse(poll.closedAt) > 8000) return;
      playOverlaySfx("levelup");
      const id = `poll:${key}#${burstSeq.current++}`;
      setConfettiBursts((bursts) => [...bursts, id]);
    }
  }, [poll, pollPhase]);
  // El reloj llegó a 0: pedir el estado (la lectura cierra la encuesta y trae
  // el resultado). Reintento por si el reloj del server va un poco atrás.
  // ---- Fila de órdenes: aviso grande (turno / prepárate / hit / VIP) ----
  // Break de colores prendido: se ocultan los contadores y la fila de compras.
  const breakOn = Boolean(state.colorBreak?.active);
  const breakOnRef = useRef(breakOn);
  breakOnRef.current = breakOn;
  const boardLane = state.orderQueue?.board?.of ? state.orderQueue[state.orderQueue.board.of] : state.orderQueue;
  const queueBoard = useQueueBoard(state.orderQueue?.board, boardLane?.full.length ?? 0);
  const queueAnnounce = useQueueAnnounce(state.orderQueue?.announce, () => {
    if (breakOnRef.current) return; // con el break la fila no se ve
    // ¡Hit!: tres ráfagas de confeti escalonadas.
    for (let i = 0; i < 3; i++) {
      window.setTimeout(() => {
        const id = `queue-hit#${burstSeq.current++}`;
        setConfettiBursts((bursts) => [...bursts, id]);
      }, i * 220);
    }
  });

  // ---- Agradecimientos (suscripción con confeti / propina), en cola ----
  // Mientras sale un momento del ranking (Rey / Yonko), esperan.
  const [rankBusy, setRankBusy] = useState(false);
  const shoutout = useShoutouts(state.orderQueue?.shoutouts, Boolean(rankBusy || (!breakOn && (queueAnnounce || queueBoard))), (item) => {
    if (item.kind !== "sub") return;
    const id = `shoutout:${item.id}#${burstSeq.current++}`;
    setConfettiBursts((bursts) => [...bursts, id]);
  });

  // ---- Giveaway de fichas («!ficha»): la lectura sortea; confeti cuando salen los ganadores ----
  const giveawayPhase = useGiveaway(state.giveaway, loadState, () => {
    playOverlaySfx("fanfare");
    const id = `giveaway#${burstSeq.current++}`;
    setConfettiBursts((bursts) => [...bursts, id]);
  });

  const onPollExpired = useCallback(() => {
    window.setTimeout(loadState, 400);
    window.setTimeout(loadState, 2500);
  }, [loadState]);

  useEffect(() => {
    loadState();
    // Con una ronda de batalla activa refrescamos MUY seguido (500ms) incluso
    // con socket conectado — el auto-ataque dispara cada `autoFireCooldownMs`
    // (metralleta continua) y si el polling es más lento que eso, el overlay
    // se ve "a saltos" en vez de fuego continuo.
    const intervalMs = state.battle.active ? 500 : connected ? 15000 : 1000;
    const interval = window.setInterval(loadState, intervalMs);
    return () => window.clearInterval(interval);
  }, [loadState, connected, state.battle.active]);

  // Escenas activas del stack.
  const confetti = state.scenes.find(
    (s: LiveOverlayScene) => s.type === "confetti"
  );
  const banner = state.scenes.find(
    (s: LiveOverlayScene) => s.type === "banner" && s.visible
  );
  const sound = state.scenes.find((s: LiveOverlayScene) => s.type === "sound");
  const goal = state.scenes.find(
    (s: LiveOverlayScene) => s.type === "goal" && s.visible
  );
  const stamp = state.scenes.find((s: LiveOverlayScene) => s.type === "stamp");
  const combo = state.scenes.find((s: LiveOverlayScene) => s.type === "combo");
  const video = state.scenes.find((s: LiveOverlayScene) => s.type === "video");
  const fx = state.scenes.find((s: LiveOverlayScene) => s.type === "fx");
  const shine = state.scenes.find((s: LiveOverlayScene) => s.type === "shine");
  const hitScene = state.scenes.find((s: LiveOverlayScene) => s.type === "hit");

  // Dispara el confeti cuando triggeredAt cambia (dedupe: no se repite en cada
  // poll). Además, por FRESCURA: solo se reproduce si el disparo es reciente,
  // así se ve aunque el overlay acabe de cargar, pero un disparo viejo NO se
  // repite al refrescar OBS.
  useEffect(() => {
    // Escena de confeti removida (limpiar/combo): NO cancelamos las ráfagas en
    // curso, las dejamos terminar su transición. Solo reseteamos el dedupe.
    if (!confetti) {
      lastConfettiTrigger.current = null;
      return;
    }
    const trigger = confetti.triggeredAt ?? null;
    const isNew = trigger && trigger !== lastConfettiTrigger.current;
    lastConfettiTrigger.current = trigger;
    if (!isNew) return;
    const ageMs = Date.now() - new Date(trigger).getTime();
    // Ventana generosa (ttl + margen para el polling y desfase de reloj).
    if (ageMs <= (confetti.ttlMs ?? 4500) + 6000) {
      // `props.bursts` (p. ej. 10 desde el Logitech): varias ráfagas en un solo
      // disparo, escalonadas para que se vea como lluvia y no como una sola.
      const requested = Math.floor(Number(confetti.props?.bursts ?? 1));
      const count = Number.isFinite(requested)
        ? Math.min(Math.max(requested, 1), 20)
        : 1;
      for (let i = 0; i < count; i++) {
        const add = () => {
          const id = `${trigger}#${burstSeq.current++}`;
          setConfettiBursts((b) => [...b, id]);
        };
        if (i === 0) add();
        else confettiTimers.current.push(window.setTimeout(add, i * 220));
      }
    }
  }, [confetti, confetti?.triggeredAt, confetti?.ttlMs]);

  useEffect(
    () => () => {
      confettiTimers.current.forEach((t) => window.clearTimeout(t));
      confettiTimers.current = [];
    },
    []
  );

  // Muestra el sello cuando su triggeredAt cambia (frescura) y lo auto-oculta
  // tras su ttl.
  useEffect(() => {
    // Escena de sello removida (ej. combo nuevo sin sello / limpiar) → oculta.
    if (!stamp) {
      lastStampTrigger.current = null;
      window.clearTimeout(stampTimer.current);
      setStampView(null);
      return;
    }
    const trigger = stamp.triggeredAt ?? null;
    const isNew = trigger && trigger !== lastStampTrigger.current;
    lastStampTrigger.current = trigger;
    if (!isNew) return;
    const ttl = stamp.ttlMs ?? 2800;
    const ageMs = Date.now() - new Date(trigger).getTime();
    if (ageMs > ttl + 4000) return; // disparo viejo (refresh): no mostrar
    setStampView({
      key: trigger,
      text: String(stamp.props?.text ?? ""),
      subtitle: String(stamp.props?.subtitle ?? ""),
    });
    window.clearTimeout(stampTimer.current);
    stampTimer.current = window.setTimeout(
      () => setStampView(null),
      Math.max(400, ttl - Math.max(0, ageMs))
    );
  }, [stamp, stamp?.triggeredAt, stamp?.ttlMs, stamp?.props?.text, stamp?.props?.subtitle]);

  useEffect(() => () => window.clearTimeout(stampTimer.current), []);

  // Combo: una unidad atómica. Al llegar un combo nuevo (triggeredAt), reemplaza
  // al anterior (confeti + sonido + sello) y se auto-elimina a los 3s.
  useEffect(() => {
    if (!combo) {
      lastComboTrigger.current = null;
      window.clearTimeout(comboTimer.current);
      setComboView(null);
      return;
    }
    const trigger = combo.triggeredAt ?? null;
    const isNew = trigger && trigger !== lastComboTrigger.current;
    lastComboTrigger.current = trigger;
    if (!isNew) return;
    const ttl = combo.ttlMs ?? 3000;
    const ageMs = Date.now() - new Date(trigger).getTime();
    if (ageMs > ttl + 4000) return; // disparo viejo (refresh): no reproducir
    const props = combo.props || {};
    if (props.sfx) playOverlaySfx(String(props.sfx));
    setComboView({
      key: trigger,
      confetti: !!props.confetti,
      emoji: String(props.emoji ?? ""),
      label: String(props.label ?? ""),
      stampText: String(props.stampText ?? ""),
      stampSubtitle: String(props.stampSubtitle ?? ""),
    });
    window.clearTimeout(comboTimer.current);
    comboTimer.current = window.setTimeout(
      () => setComboView(null),
      Math.max(400, ttl - Math.max(0, ageMs))
    );
  }, [combo, combo?.triggeredAt]);

  useEffect(() => () => window.clearTimeout(comboTimer.current), []);

  // Escena de video: reproduce el clip cuando su triggeredAt cambia.
  useEffect(() => {
    if (!video) {
      lastVideoTrigger.current = null;
      setVideoView(null);
      return;
    }
    const trigger = video.triggeredAt ?? null;
    const isNew = trigger && trigger !== lastVideoTrigger.current;
    lastVideoTrigger.current = trigger;
    if (!isNew) return;
    const ageMs = Date.now() - new Date(trigger).getTime();
    if (ageMs > 5 * 60 * 1000) return; // no relanzar un disparo muy viejo
    const p = (video.props || {}) as Record<string, unknown>;
    const url = String(p.url ?? "");
    if (!url) return;
    setVideoView({
      key: trigger,
      url,
      kind: p.kind === "audio" ? "audio" : "video",
      loop: p.loop === true,
      muted: p.muted === true,
      fit: p.fit === "contain" ? "contain" : "cover",
      startSec: typeof p.startSec === "number" ? p.startSec : undefined,
      endSec: typeof p.endSec === "number" ? p.endSec : undefined,
    });
  }, [video, video?.triggeredAt]);

  // fx (monedas/fuegos/manga): agrega una ráfaga por cada disparo nuevo.
  useEffect(() => {
    const trigger = fx?.triggeredAt ?? null;
    const isNew = trigger && trigger !== lastFxTrigger.current;
    lastFxTrigger.current = trigger;
    if (!isNew) return;
    const ageMs = Date.now() - new Date(trigger).getTime();
    if (ageMs > 8000) return;
    const variant = String(fx?.props?.variant ?? "coins") as FxVariant;
    setFxBursts((b) => [...b, { key: trigger, variant }]);
  }, [fx?.triggeredAt, fx?.props?.variant]);

  // Brillo holográfico sobre la carta (se auto-oculta).
  useEffect(() => {
    const trigger = shine?.triggeredAt ?? null;
    const isNew = trigger && trigger !== lastShineTrigger.current;
    lastShineTrigger.current = trigger;
    if (!isNew) return;
    const ageMs = Date.now() - new Date(trigger).getTime();
    if (ageMs > 6000) return;
    setShineKey(trigger);
    window.clearTimeout(shineTimer.current);
    shineTimer.current = window.setTimeout(() => setShineKey(null), 1200);
  }, [shine?.triggeredAt]);

  useEffect(() => () => window.clearTimeout(shineTimer.current), []);

  // ===========================================================================
  // Batalla de gifters: loop de exhibición, puramente visual (no toca el
  // backend). El actual #1 del ranking de regalos (más diamantes) pelea cada
  // ~5s contra el siguiente de la lista, en orden, y SIEMPRE gana — es
  // determinista, no al azar. Al llegar al final vuelve a empezar desde el
  // 2° lugar. Si cambia quién es el #1 real, el próximo tick ya pelea con el
  // campeón nuevo.
  //
  // Hay más de un estilo visual para la misma pelea (mismo estado, distinto
  // render). Por ahora se elige a mano acá; más adelante esto será elegible
  // desde el Live Desk.
  // ===========================================================================
  // Apagada por ahora a pedido del usuario ("aún le falta mucho") — el motor
  // y las 4 variantes visuales quedan intactos en el código, listos para
  // retomar; solo se frena el loop para que no se dispare en el overlay.
  const BATTLE_ENABLED = false;
  const BATTLE_VISUAL_STYLE: "clash" | "brawl" | "doodle" | "sprite" = "sprite";
  // La variante "sprite" es un loop CONTINUO, no ráfagas con huecos: el
  // campeón nunca desaparece, solo van entrando retadores uno tras otro sin
  // corte — apenas termina la derrota de uno, arranca la entrada del
  // siguiente en la misma cadena de timeouts (ver runNextChallenger).
  const BATTLE_ENTRANCE_MS = 700;
  const BATTLE_STANDOFF_MS = 2200;
  const BATTLE_CLASH_MS = 900;
  const BATTLE_DEFEAT_MS = 2200;
  const challengerIndexRef = useRef(1);
  const [battle, setBattle] = useState<{
    key: string;
    // Fases de la variante "sprite": entrance (idle/idle) → standoff (idle/
    // idle, más largo) → clash (ataque/golpe) → defeat (idle/muerte).
    phase: "entrance" | "standoff" | "clash" | "defeat";
    champion: { user: string; avatar: string; diamonds: number };
    challenger: { user: string; avatar: string; diamonds: number };
  } | null>(null);

  // `state.topGifters` es un array NUEVO en cada actualización de estado
  // (aunque el contenido no cambie) — si el loop dependiera de esa
  // referencia, se reiniciaría en cada poll/mensaje del socket. Por eso lee
  // siempre el valor más fresco desde una ref en vez de depender de él.
  const latestGiftersRef = useRef(state.topGifters);
  useEffect(() => {
    latestGiftersRef.current = state.topGifters;
  }, [state.topGifters]);

  useEffect(() => {
    if (!BATTLE_ENABLED) return;
    let cancelled = false;
    const timers: number[] = [];
    const schedule = (fn: () => void, ms: number) => {
      timers.push(window.setTimeout(fn, ms));
    };

    const runNextChallenger = () => {
      if (cancelled) return;
      const gifters = latestGiftersRef.current;
      if (gifters.length < 2) {
        // Todavía no hay suficientes gifters para pelear — reintenta pronto
        // en vez de dejar el loop muerto para siempre.
        schedule(runNextChallenger, 2000);
        return;
      }
      if (challengerIndexRef.current >= gifters.length) {
        challengerIndexRef.current = 1;
      }
      const champion = gifters[0];
      const challenger = gifters[challengerIndexRef.current];
      challengerIndexRef.current += 1;
      const key = `${champion.user}-vs-${challenger.user}-${Date.now()}`;
      setBattle({
        key,
        phase: "entrance",
        champion: { user: champion.user, avatar: champion.avatar, diamonds: champion.count },
        challenger: { user: challenger.user, avatar: challenger.avatar, diamonds: challenger.count },
      });
      // Solo aplica si sigue siendo la MISMA ronda (por key) — evita que un
      // timer atrasado pise el estado de una ronda posterior.
      const withSameRound = (updater: (b: NonNullable<typeof battle>) => typeof battle) =>
        setBattle((b) => (b && b.key === key ? updater(b) : b));

      schedule(() => withSameRound((b) => ({ ...b, phase: "standoff" })), BATTLE_ENTRANCE_MS);
      schedule(
        () => withSameRound((b) => ({ ...b, phase: "clash" })),
        BATTLE_ENTRANCE_MS + BATTLE_STANDOFF_MS
      );
      schedule(
        () => withSameRound((b) => ({ ...b, phase: "defeat" })),
        BATTLE_ENTRANCE_MS + BATTLE_STANDOFF_MS + BATTLE_CLASH_MS
      );
      schedule(
        runNextChallenger,
        BATTLE_ENTRANCE_MS + BATTLE_STANDOFF_MS + BATTLE_CLASH_MS + BATTLE_DEFEAT_MS
      );
    };

    runNextChallenger();
    return () => {
      cancelled = true;
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  // Reproduce el SFX cuando su triggeredAt cambia (misma lógica de frescura).
  useEffect(() => {
    const trigger = sound?.triggeredAt ?? null;
    const isNew = trigger && trigger !== lastSoundTrigger.current;
    lastSoundTrigger.current = trigger;
    if (!isNew) return;
    const ageMs = Date.now() - new Date(trigger).getTime();
    if (ageMs <= 8000) {
      playOverlaySfx(String(sound?.props?.sfx ?? "ding"));
    }
  }, [sound?.triggeredAt, sound?.props?.sfx]);

  // Desbloqueo de audio. En OBS suele arrancar solo; en un navegador de prueba
  // el audio queda bloqueado hasta el primer gesto. Mostramos un aviso mientras
  // esté bloqueado y lo desbloqueamos al primer clic/tecla.
  const [audioReady, setAudioReady] = useState(false);
  useEffect(() => {
    let mounted = true;
    ensureOverlayAudio().then((ready) => mounted && setAudioReady(ready));
    const unlock = async () => {
      const ready = await ensureOverlayAudio();
      if (mounted) setAudioReady(ready);
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      mounted = false;
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  const goalCurrent = Math.max(0, Number(goal?.props?.current ?? 0));
  const goalTarget = Math.max(1, Number(goal?.props?.target ?? 100));
  const goalPct = Math.min(100, Math.round((goalCurrent / goalTarget) * 100));

  // ---- Escenario dentro de la zona segura (ver SAFE_ZONE) ----
  // «Adivina la palabra»: franja arriba + tabla de avatares a la IZQUIERDA. Mientras dura, la fila de compras se
  // pasa a la derecha y los contadores se esconden (no caben tres columnas).
  const wordGame = state.wordGame;
  const showWordBar = Boolean(wordGame?.active && wordGame.phase !== "idle");
  const showWordBoard = showWordBar && Boolean(wordGame?.scores.length);
  // Interruptor general del Live Desk: apagado = no se muestra ningún contador.
  const visibleCounters = state.countersEnabled && !showWordBoard
    ? state.counters.filter((counter) => counter.visible)
    : [];
  const pollStripH = showPoll && poll ? pollStripHeight(poll) : 0;
  const shownCounters = visibleCounters.slice(0, COUNTER_MAX_ON_SCREEN);
  // Las filas (compras, fichas y top de sobres): franja (mini / carrusel) o columna a un lado (nombres o solo avatares), solo si hay alguien.
  // Dónde cae cada una cuando salen juntas: lib/live-overlay/queueLanes.ts.
  const purchases = state.orderQueue;
  const purchasesSide = showWordBoard ? "right" : purchases?.side ?? "right";
  const others = { fichas: purchases?.fichas ?? null, sobres: purchases?.sobres ?? null };
  const columnW = (view: LiveOverlayQueueView | undefined) =>
    isColumn(view) ? (view === "avatars" ? QUEUE_AVATARS_W : QUEUE_LIST_W) + COUNTER_COL_GAP : 0;
  // Con la columna de la fila en un lado, todos los contadores van al OTRO
  // lado (en dos columnas si son más de 4).
  const splitCounters = shownCounters.length > 4 && [purchases, others.fichas, others.sobres].some((lane) => lane?.current && isColumn(lane.view));
  const countersColsW = shownCounters.length ? (splitCounters ? 2 : 1) * (COUNTER_COL_W + COUNTER_COL_GAP) : 0;
  // Dos en columna y no caben (tabla de «Adivina la palabra», listas + contadores): la segunda sale en franja mini.
  const places = placeLanes(
    purchasesSide,
    { purchases: purchases?.view, fichas: others.fichas?.view, sobres: others.sobres?.view },
    (columns) => (showWordBoard ? 0 : SAFE_ZONE.width - SHADOW_ROOM - columns.reduce((sum, view) => sum + columnW(view), 0) - countersColsW)
  );
  const withOthers = [others.fichas, others.sobres].some((lane) => lane && lane.view !== "off");
  const looks = { purchases: withOthers ? { ...PURCHASES_LOOK, label: "Compras" } : PURCHASES_LOOK, fichas: FICHAS_LOOK, sobres: SOBRES_LOOK };
  const lanes = QUEUE_LANES.flatMap((key) => {
    const lane = key === "purchases" ? purchases : others[key];
    const { view, side } = places[key];
    return lane?.current && view !== "off" ? [{ key, view, look: looks[key], queue: { ...lane, side } }] : [];
  });
  const queueMinis = lanes.filter((l) => l.view === "mini");
  // Carrusel: franja hasta arriba de la zona segura (3 fijos + el resto corriendo).
  const queueCarousels = lanes.filter((l) => l.view === "carousel");
  const queueColumns = lanes.filter((l) => isColumn(l.view));
  const showQueueList = queueColumns.length > 0;
  /** Lo que ocupan las columnas de las filas en ese lado. */
  const queueWOn = (side: LiveOverlayQueueSide) => queueColumns.reduce((sum, l) => sum + (l.queue.side === side ? columnW(l.view) : 0), 0);
  const queueLeftW = queueWOn("left");
  const queueRightW = queueWOn("right");
  // Los contadores van del lado contrario a la primera columna (las compras, si están).
  const queueOnRight = showQueueList && purchasesSide === "right";
  const queueStripBottom = purchases?.strip === "bottom";
  const renderMinis = () => queueMinis.map(({ key, queue, look }) => <QueueStrip key={key} queue={queue} look={look} width={SAFE_ZONE.width - SHADOW_ROOM} />);
  // Duelo 1vs1: barra compacta en la columna (no oculta nada más).
  const duel = state.duel;
  const showDuelBar = Boolean(duel?.active && duel.phase !== "idle");
  // Mystery packs: tablerito «quedan N» (si el dueño lo prendió en /studio/mystery).
  const mysteryBoard = state.mystery?.board ?? null;
  // Carrusel "puedes ganar": solo si no hay carta en pantalla.
  const mysteryShowcase = state.currentCard ? null : (state.mystery?.showcase ?? null);
  const mysteryPlaying = useMysteryPlaying(state.mystery);
  // ---- Momentos del ranking: el Rey de los Piratas / un Yonko compró o entró (en cola) ----
  // Esperan al Mystery, a los avisos de turno / tablero y al agradecimiento que esté en pantalla.
  const rankMoment = useRankMoments(
    state.orderQueue?.rankMoments,
    mysteryPlaying || Boolean(shoutout) || Boolean(!breakOn && (queueAnnounce || queueBoard))
  );
  useEffect(() => setRankBusy(Boolean(rankMoment)), [rankMoment]);
  const hitPlaying = useHitPlaying(hitScene);
  const [wordSplash, setWordSplash] = useState(false);
  // Ruleta en pantalla: el resto del HUD de la zona segura se oculta (scenes/Roulette.tsx).
  const [rouletteShowing, setRouletteShowing] = useState(false);
  const [chestsShowing, setChestsShowing] = useState(false);
  const [salaShowing, setSalaShowing] = useState(false);
  const [resultsShowing, setResultsShowing] = useState(false);
  const [bracketShowing, setBracketShowing] = useState(false);
  // Torneo: la lista («Escribe !torneo») va por encima de la llave; a quién le toca se turna con ella.
  const [torneoShowing, setTorneoShowing] = useState(false);
  const bracketOn = state.scenes.some((s) => s.id === BRACKET_SCENE_ID && s.visible);
  const bracketTurn = useTurns(bracketOn && state.torneo?.kind === "duelo");
  const torneoOn = state.torneo !== null && !bracketTurn;
  const [winnersShowing, setWinnersShowing] = useState(false);
  // Giveaway: su franja va hasta arriba del HUD. Si el HUD está escondido por una partida, la sala o el break, sale debajo de eso, y con una partida o el
  // break en pantalla ahí mismo salen los ganadores.
  const giveawayAway = chestsShowing || breakOn;
  const giveawayFloats =
    state.giveaway !== null &&
    (giveawayAway ? giveawayPhase !== "none" : (salaShowing || resultsShowing || bracketShowing || torneoShowing) && (giveawayPhase === "open" || giveawayPhase === "drawing")) &&
    !(mysteryPlaying || hitPlaying || rankMoment || rouletteShowing);
  const giveawayInHud = state.giveaway !== null && !giveawayFloats && (giveawayPhase === "open" || giveawayPhase === "drawing");
  const gameBox = chestsShowing ? readOnAir(state.scenes.find((s) => s.id === CHESTS_SCENE_ID)?.props).box : null;
  const giveawayTop = Math.min(OVERLAY_SIZE.height - GIVEAWAY_STRIP_H - 20, Math.max(SAFE_ZONE.top + SAFE_ZONE.height + 14, gameBox ? gameBox.y + gameBox.height + 20 : 0));
  const stageH =
    SAFE_ZONE.height -
    (showDuelBar ? DUEL_BAR_H + STAGE_GAP : 0) -
    (showWordBar ? WORD_BAR_H + STAGE_GAP : 0) -
    (mysteryBoard ? MYSTERY_BOARD_H + STAGE_GAP : 0) -
    (giveawayInHud ? GIVEAWAY_STRIP_H + STAGE_GAP : 0) -
    (mysteryShowcase ? MYSTERY_SHOWCASE_H + STAGE_GAP : 0) -
    (pollStripH ? pollStripH + STAGE_GAP : 0) -
    queueMinis.length * (QUEUE_STRIP_H + STAGE_GAP) -
    queueCarousels.length * (QUEUE_CAROUSEL_H + STAGE_GAP) -
    (goal ? GOAL_STRIP_H + STAGE_GAP : 0) -
    (banner ? BANNER_STRIP_H + STAGE_GAP : 0);
  // Columnas laterales: se llena primero la DERECHA (primera mitad) y la
  // izquierda lleva el resto. Con un solo contador, va a la derecha.
  const outerHalf = splitCounters
    ? shownCounters.slice(0, Math.ceil(shownCounters.length / 2))
    : shownCounters;
  const innerHalf = splitCounters ? shownCounters.slice(outerHalf.length) : [];
  let rightCounters: typeof shownCounters;
  let rightInnerCounters: typeof shownCounters = [];
  let leftCounters: typeof shownCounters;
  let leftInnerCounters: typeof shownCounters = [];
  if (!showQueueList) {
    rightCounters = shownCounters.slice(0, Math.ceil(shownCounters.length / 2));
    leftCounters = shownCounters.slice(rightCounters.length);
  } else if (queueOnRight) {
    rightCounters = [];
    leftCounters = outerHalf;
    leftInnerCounters = innerHalf;
  } else {
    leftCounters = [];
    rightCounters = outerHalf;
    rightInnerCounters = innerHalf;
  }
  const perColumn = Math.max(1, rightCounters.length, leftCounters.length);
  const counterTileH = Math.floor(
    Math.min(
      COUNTER_TILE_MAX_H,
      (stageH - SHADOW_ROOM - COUNTER_VGAP * (perColumn - 1)) / perColumn
    )
  );
  const hasCounters = shownCounters.length > 0;
  // Centro libre entre lo de la izquierda y lo de la derecha (columna de la
  // fila de un lado, contadores del otro; sin fila, contadores en ambos).
  // Con las dos filas en columna, los contadores van por dentro, pegados a la segunda.
  const leftW = showWordBoard
    ? WORD_BOARD_W + COUNTER_COL_GAP
    : queueLeftW + (!showQueueList || queueOnRight ? countersColsW : 0);
  const rightW = queueRightW + (!showQueueList || !queueOnRight ? countersColsW : 0);
  const centerW = SAFE_ZONE.width - SHADOW_ROOM - leftW - rightW;
  // Carta con contadores: va en el centro con la ficha encimada abajo.
  const centerCardW = Math.floor(
    Math.min(centerW - 12, (stageH - 46) * CARD_ASPECT)
  );
  // Carta sin contadores: imagen + ficha al lado.
  const cardImgW = state.currentCard?.imageUrl ? Math.round(stageH * CARD_ASPECT) : 0;
  const cardPanelW = Math.min(
    320,
    SAFE_ZONE.width - SHADOW_ROOM - cardImgW - (cardImgW ? STAGE_GAP + 4 : 0)
  );
  const cardMeta = state.currentCard
    ? [state.currentCard.rarity, state.currentCard.alternateArt].filter(Boolean).join(" · ")
    : "";
  const cardPrice =
    state.currentCard?.price != null
      ? `$${Number(state.currentCard.price).toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`
      : "";

  // Meta y banner: los usa el HUD normal y también el centro del break de colores.
  const renderGoal = () =>
    goal ? (
            <div
              className="flex shrink-0 flex-col justify-center rounded-2xl border-[4px] px-4"
              style={{
                height: GOAL_STRIP_H,
                background: PALM.ink,
                borderColor: PALM.ink,
                boxShadow: stickerShadow(6),
              }}
            >
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <span
                  className="min-w-0 truncate text-[22px] uppercase leading-none tracking-wide"
                  style={{ color: PALM.white }}
                >
                  {String(goal.props.label || "Meta")}
                </span>
                <span className="shrink-0 text-[22px] leading-none tabular-nums" style={{ color: PALM.lime }}>
                  {goalCurrent}
                  {goal.props.unit ? ` ${String(goal.props.unit)}` : ""}
                  <span style={{ color: "rgba(255,255,255,0.55)" }}> / {goalTarget}</span>
                </span>
              </div>
              <div
                className="h-4 w-full overflow-hidden rounded-full border-[3px]"
                style={{ background: "rgba(255,255,255,0.12)", borderColor: PALM.white }}
              >
                <div
                  className="h-full rounded-full transition-[width] duration-500 ease-out"
                  style={{
                    width: `${goalPct}%`,
                    background: (goal.props.accent as string) || PALM.lime,
                  }}
                />
              </div>
            </div>
          ) : null;
  const renderBanner = (width: number) =>
    banner ? (
            <div
              className="relative flex shrink-0 flex-col items-center justify-center overflow-hidden rounded-2xl border-[4px] px-5 pt-1 text-center"
              style={{
                height: BANNER_STRIP_H,
                background: PALM.ink,
                borderColor: PALM.ink,
                boxShadow: stickerShadow(7),
              }}
            >
              <span
                aria-hidden
                className="absolute inset-x-0 top-0 h-1.5"
                style={{ background: (banner.props.accent as string) || PALM.lime }}
              />
              <div
                className="max-w-full truncate leading-tight"
                style={{ color: PALM.white, fontSize: fitFont(String(banner.props.text ?? ""), width - 44, 34, 18) }}
              >
                {String(banner.props.text ?? "")}
              </div>
              {banner.props.subtitle ? (
                <div
                  className="max-w-full truncate uppercase leading-tight tracking-wide"
                  style={{ color: PALM.lime, fontSize: fitFont(String(banner.props.subtitle), width - 44, 22, 14) }}
                >
                  {String(banner.props.subtitle)}
                </div>
              ) : null}
            </div>
          ) : null;

  return (
    // Contenedor a pantalla completa (gutter oscuro para preview en navegador).
    // En OBS pon la Browser Source EXACTAMENTE a 710×1265 y el lienzo la llena.
    <div className="flex min-h-screen w-full items-center justify-center overflow-hidden bg-neutral-900">
      {/* Lienzo FIJO 710×1265 (vertical) — fondo verde chroma-key. */}
      <div className="relative isolate h-[1265px] w-[710px] shrink-0 overflow-hidden bg-[#FF00FF]">
        {/* Videos de Ohara chan (live 24/7): capa detrás de todo el HUD */}
        {hideMysteryVideos ? null : <MysteryVideoLayer mystery={state.mystery} />}
        <style>{`
          @keyframes overlay-counter-pop {
            0%   { transform: scale(1); }
            40%  { transform: scale(1.35) rotate(-4deg); }
            100% { transform: scale(1) rotate(0); }
          }
          @keyframes overlay-card-in {
            0%   { opacity: 0; transform: translateY(48px) scale(0.9); }
            100% { opacity: 1; transform: translateY(0) scale(1); }
          }
          @keyframes overlay-mode-in {
            0%   { opacity: 0; transform: translateY(-24px) scale(0.8); }
            100% { opacity: 1; transform: translateY(0) scale(1); }
          }
          @keyframes overlay-stamp-in {
            0%   { opacity: 0; transform: scale(2.2); }
            60%  { opacity: 1; transform: scale(0.9); }
            100% { opacity: 1; transform: scale(1); }
          }
          @keyframes overlay-shine {
            0%   { transform: translateX(-120%); }
            100% { transform: translateX(120%); }
          }
          @keyframes overlay-glass {
            0%   { opacity: 0; transform: scale(0.82) translateY(12px); filter: blur(6px); }
            12%  { opacity: 1; transform: scale(1.03) translateY(0); filter: blur(0); }
            20%  { transform: scale(1); }
            80%  { opacity: 1; transform: scale(1); }
            100% { opacity: 0; transform: scale(1.03); }
          }
          @keyframes overlay-battle-group {
            0%   { opacity: 1; }
            90%  { opacity: 1; }
            100% { opacity: 0; }
          }
          @keyframes overlay-battle-champion {
            0%   { opacity: 0; transform: translateX(-30px) scale(0.9); }
            15%  { opacity: 1; transform: translateX(-8px) scale(1); }
            35%  { transform: translateX(-8px) scale(1); }
            42%  { transform: translateX(-8px) scale(1.25); }
            50%  { transform: translateX(-8px) scale(1.05); }
            58%  { transform: translateX(-8px) scale(1.15); }
            100% { transform: translateX(-8px) scale(1.1); }
          }
          @keyframes overlay-battle-challenger {
            0%   { opacity: 0; transform: translate(30px, 0) scale(0.9) rotate(0deg); }
            15%  { opacity: 1; transform: translate(8px, 0) scale(1) rotate(0deg); }
            35%  { transform: translate(8px, 0) scale(1) rotate(0deg); }
            55%  { opacity: 1; transform: translate(8px, 10px) scale(0.9) rotate(-15deg); }
            75%  { opacity: 0; transform: translate(8px, 60px) scale(0.5) rotate(-45deg); }
            100% { opacity: 0; transform: translate(8px, 60px) scale(0.5) rotate(-45deg); }
          }
          @keyframes overlay-battle-impact {
            0%   { opacity: 0; transform: scale(0.3) rotate(0deg); }
            30%  { opacity: 0; transform: scale(0.3) rotate(0deg); }
            38%  { opacity: 1; transform: scale(1.5) rotate(-10deg); }
            55%  { opacity: 0; transform: scale(2) rotate(10deg); }
            100% { opacity: 0; transform: scale(2) rotate(10deg); }
          }
          @keyframes overlay-brawl-champion-body {
            0%   { opacity: 0; transform: translateX(-30px); }
            15%  { opacity: 1; transform: translateX(-8px); }
            35%  { transform: translateX(-8px); }
            42%  { transform: translateX(6px); }
            50%  { transform: translateX(-4px); }
            100% { transform: translateX(-8px); }
          }
          @keyframes overlay-brawl-champion-arm {
            0%   { transform: rotate(-15deg); }
            35%  { transform: rotate(-15deg); }
            42%  { transform: rotate(55deg); }
            50%  { transform: rotate(10deg); }
            100% { transform: rotate(-15deg); }
          }
          @keyframes overlay-brawl-challenger-body {
            0%   { opacity: 0; transform: translate(30px, 0) rotate(0deg); }
            15%  { opacity: 1; transform: translate(8px, 0) rotate(0deg); }
            35%  { transform: translate(8px, 0) rotate(0deg); }
            44%  { transform: translate(18px, -4px) rotate(8deg); }
            55%  { opacity: 1; transform: translate(26px, 24px) rotate(75deg); }
            75%  { opacity: 0.6; transform: translate(36px, 60px) rotate(150deg); }
            90%  { opacity: 0; transform: translate(42px, 78px) rotate(180deg); }
            100% { opacity: 0; transform: translate(42px, 78px) rotate(180deg); }
          }
          @keyframes overlay-brawl-stars {
            0%   { opacity: 0; transform: translateY(0) scale(0.5) rotate(0deg); }
            40%  { opacity: 0; transform: translateY(0) scale(0.5) rotate(0deg); }
            46%  { opacity: 1; transform: translateY(-6px) scale(1) rotate(15deg); }
            62%  { opacity: 1; transform: translateY(-10px) scale(1.05) rotate(-15deg); }
            75%  { opacity: 0; transform: translateY(-14px) scale(0.9) rotate(15deg); }
            100% { opacity: 0; transform: translateY(-14px) scale(0.9) rotate(15deg); }
          }
          @keyframes overlay-doodle-arm {
            0%   { transform: rotate(-10deg); }
            35%  { transform: rotate(-10deg); }
            42%  { transform: rotate(70deg); }
            50%  { transform: rotate(15deg); }
            100% { transform: rotate(-10deg); }
          }
          @keyframes overlay-doodle-face-neutral-out {
            0%   { opacity: 1; }
            40%  { opacity: 1; }
            48%  { opacity: 0; }
            100% { opacity: 0; }
          }
          @keyframes overlay-doodle-face-hit-in {
            0%   { opacity: 0; }
            40%  { opacity: 0; }
            48%  { opacity: 1; }
            100% { opacity: 1; }
          }
          @keyframes overlay-sprite-fighter-in {
            0%   { opacity: 0; transform: translateY(10px) scale(0.9); }
            20%  { opacity: 1; transform: translateY(0) scale(1); }
            100% { opacity: 1; transform: translateY(0) scale(1); }
          }
        `}</style>
        {/* Team Battle: si hay una ronda activa, toma el lienzo COMPLETO (no
            tiene sentido mostrar la carta/leaderboard a la vez) — sin fondo
            propio, así se ve el chroma-key detrás, solo los círculos. */}
        {state.battle.active ? (
          <div className="absolute inset-0 z-[95]">
            <BattleArena config={state.battle} roster={state.battleRoster} variant="embedded" />
          </div>
        ) : (
        <>
        {state.colorBreak?.active ? (
          // Break de colores prendido: el juego reemplaza SOLO los contadores
          // y la fila de compras. Meta, carta, encuesta y banner van en el
          // centro libre; efectos, sonidos, videos y agradecimientos siguen igual.
          <>
            <ColorBreakStage colorBreak={state.colorBreak} className={hudFont.className} />
            {/* Centro libre: meta arriba, la carta (o la encuesta) y el banner abajo.
                Debajo del juego (z-10): los avisos del break quedan encima. */}
            <div
              className={`${hudFont.className} pointer-events-none absolute z-[5] flex flex-col`}
              style={{ ...COLOR_BREAK_CENTER, gap: STAGE_GAP }}
            >
              {renderGoal()}
              <div className="relative min-h-0 flex-1">
                {state.currentCard ? (
                  <div
                    key={state.currentCard.id}
                    className="absolute inset-0 flex flex-col items-center justify-center [animation:overlay-card-in_0.55s_cubic-bezier(0.22,1,0.36,1)]"
                    style={{ paddingBottom: SHADOW_ROOM }}
                  >
                    {state.currentCard.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={state.currentCard.imageUrl}
                        alt={state.currentCard.code}
                        className="min-h-0 shrink rounded-2xl shadow-[0_14px_40px_rgba(0,0,0,0.55)]"
                        style={{ height: "100%", maxWidth: "100%", aspectRatio: `${CARD_ASPECT}`, objectFit: "cover" }}
                      />
                    ) : null}
                    <div
                      className={`${state.currentCard.imageUrl ? "-mt-7" : ""} flex max-w-full shrink-0 -rotate-2 items-center gap-2 whitespace-nowrap rounded-2xl border-[4px] px-3 py-1.5 leading-none`}
                      style={{ background: PALM.ink, borderColor: PALM.ink, color: PALM.white, boxShadow: stickerShadow(6) }}
                    >
                      <span style={{ fontSize: fitFont(state.currentCard.code, COLOR_BREAK_CENTER.width * 0.45, 28, 16) }}>
                        {state.currentCard.code}
                      </span>
                      {cardPrice ? (
                        <span
                          className="-skew-x-6 rounded-lg border-[3px] px-2 py-0.5"
                          style={{
                            background: PALM.lime,
                            borderColor: PALM.white,
                            color: PALM.ink,
                            fontSize: fitFont(cardPrice, COLOR_BREAK_CENTER.width * 0.42, 30, 16),
                          }}
                        >
                          {cardPrice}
                        </span>
                      ) : null}
                    </div>
                  </div>
                ) : showPoll && poll ? (
                  // Encuesta en el centro (si hay carta, la carta manda mientras está).
                  <div className="absolute inset-0 flex items-center justify-center">
                    <PollStrip
                      key={poll.id}
                      poll={poll}
                      phase={pollPhase}
                      width={COLOR_BREAK_CENTER.width - SHADOW_ROOM}
                      onExpired={onPollExpired}
                    />
                  </div>
                ) : null}
              </div>
              {renderBanner(COLOR_BREAK_CENTER.width - SHADOW_ROOM)}
            </div>
          </>
        ) : (
        <>
        {/* ===================== ESCENARIO (zona segura) =====================
            Palmstreet tapa casi todo el lienzo (controles arriba, chat y
            botones abajo). Solo la caja SAFE_ZONE (~x 79–631 / y 237–670 del
            overlay = X 120–960 / Y 360–1020 en OBS) se ve siempre, así que
            TODO el HUD vive en una sola columna ahí dentro y se muestra UNA
            cosa a la vez:
              · meta (franja arriba, solo si está activa)
              · escenario: la CARTA si hay una en vivo; si no, los CONTADORES
              · banner (franja abajo, solo si está activo)
            El escenario usa todo el alto que dejan las franjas, y carta y
            contadores se escalan para llenarlo. */}
        <div
          className={`${hudFont.className} absolute z-10 flex flex-col`}
          style={{
            left: SAFE_ZONE.left,
            top: SAFE_ZONE.top,
            width: SAFE_ZONE.width,
            height: SAFE_ZONE.height,
            gap: STAGE_GAP,
            // Mientras se revela un mystery pack, la escena usa toda la zona segura.
            // (y mientras sale un ¡HIT! del escáner).
            // (y mientras sale una escena de «Adivina la palabra»).
            opacity: mysteryPlaying || hitPlaying || rankMoment || rouletteShowing || chestsShowing || salaShowing || resultsShowing || bracketShowing || torneoShowing || winnersShowing || (wordSplash && Boolean(wordGame?.active)) ? 0 : 1,
            transition: "opacity 250ms ease",
          }}
        >
          {/* Fila de órdenes (carrusel): hasta arriba de la zona segura */}
          {queueCarousels.map(({ key, queue, look }) => (
            <QueueCarousel key={key} queue={queue} look={look} width={SAFE_ZONE.width - SHADOW_ROOM} />
          ))}

          {/* Giveaway de fichas: qué escribir, cuánto falta y cuántos van */}
          {giveawayInHud && state.giveaway ? <GiveawayStrip giveaway={state.giveaway} phase={giveawayPhase} width={SAFE_ZONE.width - SHADOW_ROOM} /> : null}

          {/* Meta: franja compacta */}
          {renderGoal()}

          {/* Fila de órdenes (mini): una línea, quién va y quién sigue */}
          {queueStripBottom ? null : renderMinis()}

          {/* Duelo 1vs1: barra compacta (peleadores, números, marcador, turno) */}
          {showDuelBar && duel ? <DuelBar duel={duel} width={SAFE_ZONE.width - SHADOW_ROOM + 10} /> : null}

          {/* Adivina la palabra: la palabra tapada, la pista, puntos y reloj */}
          {showWordBar && wordGame ? (
            <WordGameBar game={wordGame} width={SAFE_ZONE.width - SHADOW_ROOM + 10} onDue={onPollExpired} />
          ) : null}

          {/* Mystery packs: cuántos quedan y cuántos hits siguen dentro */}
          {mysteryBoard ? <MysteryBoardStrip board={mysteryBoard} width={SAFE_ZONE.width - SHADOW_ROOM} /> : null}

          {/* Mystery packs: carrusel infinito de las cartas que se pueden ganar */}
          {mysteryShowcase ? <MysteryShowcase cards={mysteryShowcase} width={SAFE_ZONE.width - SHADOW_ROOM} /> : null}

          {/* Encuesta del chat (arriba): franja compacta, no tapa el centro */}
          {showPoll && poll && poll.position === "top" ? (
            <div className="flex shrink-0" style={{ paddingLeft: POLL_SIDE_INSET }}>
              <PollStrip
                key={poll.id}
                poll={poll}
                phase={pollPhase}
                width={POLL_W}
                onExpired={onPollExpired}
              />
            </div>
          ) : null}

          {/* Escenario: contadores a los costados + centro libre (carta) */}
          <div className="relative min-h-0 flex-1">
            {showWordBoard && wordGame ? <WordLeaderboard game={wordGame} height={stageH - SHADOW_ROOM} /> : null}
            {queueColumns.map(({ key, view, queue, look }) => {
              const Column = view === "avatars" ? QueueAvatars : QueueList;
              return <Column key={key} queue={queue} look={look} height={stageH - SHADOW_ROOM} rightInset={SHADOW_ROOM} />;
            })}
            {hasCounters ? (
              <>
                <div
                  className="absolute inset-y-0 flex flex-col justify-center"
                  style={{ left: queueLeftW, width: COUNTER_COL_W, gap: COUNTER_VGAP, paddingBottom: SHADOW_ROOM }}
                >
                  {leftCounters.map((counter) => (
                    <CounterTile
                      key={counter.id}
                      counter={counter}
                      width={COUNTER_COL_W}
                      height={counterTileH}
                    />
                  ))}
                </div>
                {leftInnerCounters.length > 0 ? (
                  <div
                    className="absolute inset-y-0 flex flex-col justify-center"
                    style={{
                      left: queueLeftW + COUNTER_COL_W + COUNTER_COL_GAP,
                      width: COUNTER_COL_W,
                      gap: COUNTER_VGAP,
                      paddingBottom: SHADOW_ROOM,
                    }}
                  >
                    {leftInnerCounters.map((counter) => (
                      <CounterTile
                        key={counter.id}
                        counter={counter}
                        width={COUNTER_COL_W}
                        height={counterTileH}
                      />
                    ))}
                  </div>
                ) : null}
                {rightInnerCounters.length > 0 ? (
                  <div
                    className="absolute inset-y-0 flex flex-col justify-center"
                    style={{
                      right: SHADOW_ROOM + queueRightW + COUNTER_COL_W + COUNTER_COL_GAP,
                      width: COUNTER_COL_W,
                      gap: COUNTER_VGAP,
                      paddingBottom: SHADOW_ROOM,
                    }}
                  >
                    {rightInnerCounters.map((counter) => (
                      <CounterTile
                        key={counter.id}
                        counter={counter}
                        width={COUNTER_COL_W}
                        height={counterTileH}
                      />
                    ))}
                  </div>
                ) : null}
                {rightCounters.length > 0 ? (
                  <div
                    className="absolute inset-y-0 flex flex-col justify-center"
                    style={{
                      right: SHADOW_ROOM + queueRightW,
                      width: COUNTER_COL_W,
                      gap: COUNTER_VGAP,
                      paddingBottom: SHADOW_ROOM,
                    }}
                  >
                    {rightCounters.map((counter) => (
                      <CounterTile
                        key={counter.id}
                        counter={counter}
                        width={COUNTER_COL_W}
                        height={counterTileH}
                      />
                    ))}
                  </div>
                ) : null}
              </>
            ) : null}

            {state.currentCard && (hasCounters || showQueueList || showWordBoard) ? (
              // Carta en el centro, entre las columnas; la ficha (código +
              // precio) se encima en la parte de abajo de la carta.
              <div
                key={state.currentCard.id}
                className="absolute inset-y-0 flex flex-col items-center justify-center [animation:overlay-card-in_0.55s_cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  left: leftW,
                  width: centerW,
                  paddingBottom: SHADOW_ROOM,
                }}
              >
                {state.currentCard.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={state.currentCard.imageUrl}
                    alt={state.currentCard.code}
                    className="shrink-0 rounded-2xl shadow-[0_14px_40px_rgba(0,0,0,0.55)]"
                    style={{ width: centerCardW, height: Math.round(centerCardW / CARD_ASPECT) }}
                  />
                ) : null}
                <div
                  className={`${state.currentCard.imageUrl ? "-mt-7" : ""} flex max-w-full -rotate-2 items-center gap-2 whitespace-nowrap rounded-2xl border-[4px] px-3 py-1.5 leading-none`}
                  style={{
                    background: PALM.ink,
                    borderColor: PALM.ink,
                    color: PALM.white,
                    boxShadow: stickerShadow(6),
                    // Entre dos listas el centro es angosto: la ficha se achica para no pisar las columnas.
                    zoom: Math.min(1, centerW / 185),
                  }}
                >
                  <span style={{ fontSize: fitFont(state.currentCard.code, centerW * 0.45, 30, 16) }}>
                    {state.currentCard.code}
                  </span>
                  {cardPrice ? (
                    <span
                      className="-skew-x-6 rounded-lg border-[3px] px-2 py-0.5"
                      style={{
                        background: PALM.lime,
                        borderColor: PALM.white,
                        color: PALM.ink,
                        fontSize: fitFont(cardPrice, centerW * 0.42, 32, 16),
                      }}
                    >
                      {cardPrice}
                    </span>
                  ) : null}
                </div>
              </div>
            ) : state.currentCard ? (
              // Sin contadores: carta grande + ficha al lado.
              <div
                key={state.currentCard.id}
                className="absolute inset-0 flex items-center justify-center [animation:overlay-card-in_0.55s_cubic-bezier(0.22,1,0.36,1)]"
                style={{ gap: STAGE_GAP + 4 }}
              >
                {state.currentCard.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={state.currentCard.imageUrl}
                    alt={state.currentCard.code}
                    className="shrink-0 rounded-2xl shadow-[0_14px_40px_rgba(0,0,0,0.55)]"
                    style={{ height: stageH, width: cardImgW }}
                  />
                ) : null}

                <div
                  className="flex min-w-0 -rotate-1 flex-col items-center justify-center rounded-2xl border-[4px] px-3 py-4 text-center"
                  style={{
                    width: cardPanelW,
                    background: PALM.ink,
                    borderColor: PALM.ink,
                    color: PALM.white,
                    boxShadow: stickerShadow(7),
                  }}
                >
                  <div
                    className="max-w-full whitespace-nowrap leading-none tracking-wide"
                    style={{ fontSize: fitFont(state.currentCard.code, cardPanelW - 32, 52) }}
                  >
                    {state.currentCard.code}
                  </div>
                  {cardMeta ? (
                    <div
                      className="mt-2 max-w-full uppercase leading-tight tracking-wide"
                      style={{
                        color: PALM.lime,
                        fontSize: fitFont(cardMeta, cardPanelW - 32, 24, 16),
                      }}
                    >
                      {cardMeta}
                    </div>
                  ) : null}
                  {cardPrice ? (
                    <div
                      className="mt-3 max-w-full -skew-x-6 whitespace-nowrap rounded-xl border-[3px] px-3 py-1 leading-none"
                      style={{
                        background: PALM.lime,
                        borderColor: PALM.white,
                        color: PALM.ink,
                        fontSize: fitFont(cardPrice, cardPanelW - 56, 56),
                      }}
                    >
                      {cardPrice}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>

          {/* Fila de órdenes (mini) abajo del escenario */}
          {queueStripBottom ? renderMinis() : null}

          {/* Encuesta del chat (abajo) */}
          {showPoll && poll && poll.position === "bottom" ? (
            <div className="flex shrink-0" style={{ paddingLeft: POLL_SIDE_INSET }}>
              <PollStrip
                key={poll.id}
                poll={poll}
                phase={pollPhase}
                width={POLL_W}
                onExpired={onPollExpired}
              />
            </div>
          ) : null}

          {/* Banner (lower-third) como franja abajo del escenario */}
          {renderBanner(SAFE_ZONE.width - SHADOW_ROOM)}
        </div>

        {/* Fila de órdenes: aviso grande unos segundos (turno / prepárate / hit / VIP) */}
        {queueBoard && boardLane && boardLane.full.length > 0 ? (
          <QueueBoard
            key={queueBoard.id}
            items={boardLane.full}
            total={boardLane.total}
            vipCount={boardLane.vipCount}
            look={queueBoard.of ? looks[queueBoard.of] : PURCHASES_LOOK}
            page={queueBoard.page}
            pages={queueBoard.pages}
            className={hudFont.className}
          />
        ) : null}
        {queueAnnounce ? <QueueAnnounceCard key={queueAnnounce.id} announce={queueAnnounce} className={hudFont.className} /> : null}
        </>
        )}

        {/* Duelo 1vs1: choque VS al iniciar y ganador al final (unos segundos) */}
        {duel?.active ? <DuelSplash duel={duel} /> : null}

        {/* Adivina la palabra: ¡A adivinar!, quién la atinó, nadie la sacó y el podio final */}
        {wordGame?.active ? <WordGameSplash game={wordGame} className={hudFont.className} onPlaying={setWordSplash} /> : null}

        {/* Chat de Palmstreet + TikTok juntos, con el ícono de cada plataforma (Live Desk → Chat en pantalla) */}
        <UnifiedChatScene
          scenes={state.scenes}
          feed={state.chatFeed}
          hidden={mysteryPlaying || Boolean(rankMoment)}
          className={hudFont.className}
        />

        {/* Carrusel de fotos con @usuario en la esquina que diga el dueño (Efectos → Carrusel de fotos) */}
        <GalleryScene scenes={state.scenes} className={hudFont.className} />

        {/* Juegos de Ohara chan: la partida que se está jugando (Studio → Juegos → En OBS) */}
        <ChestsScene
          scenes={state.scenes}
          token={token}
          hidden={mysteryPlaying || hitPlaying || Boolean(rankMoment) || rouletteShowing}
          onShowing={setChestsShowing}
        />
        {/* «¡Les toca! @a @b…» o la invitación a jugar (Studio → Juegos → Aviso en el stream) */}
        <GameNoticeScene scenes={state.scenes} hidden={mysteryPlaying || hitPlaying || Boolean(rankMoment) || rouletteShowing || salaShowing || resultsShowing || bracketShowing || torneoShowing || winnersShowing || giveawayFloats} className={hudFont.className} />
        {/* La sala: quién está en la mesa que sigue y quién falta (En vivo → Sala → «Sala en el stream»); con una partida en pantalla se esconde */}
        <SalaRoomScene
          scenes={state.scenes}
          hidden={mysteryPlaying || hitPlaying || Boolean(rankMoment) || rouletteShowing || chestsShowing || resultsShowing || bracketShowing || torneoShowing || winnersShowing}
          className={hudFont.className}
          onShowing={setSalaShowing}
        />
        {/* Cómo quedó una mesa o todas las de hoy (En vivo → Sala → «Resultados»): va por encima de la sala, que regresa al quitarlo */}
        <GameResultsScene
          scenes={state.scenes}
          hidden={mysteryPlaying || hitPlaying || Boolean(rankMoment) || rouletteShowing || chestsShowing || winnersShowing}
          className={hudFont.className}
          onShowing={setResultsShowing}
        />
        {/* La llave de un torneo (Juegos → Torneos → «Poner en el stream»): por encima de la sala; si pones unos resultados, regresa al quitarlos */}
        <BracketScene
          scenes={state.scenes}
          hidden={mysteryPlaying || hitPlaying || Boolean(rankMoment) || rouletteShowing || chestsShowing || resultsShowing || winnersShowing || torneoOn}
          className={hudFont.className}
          onShowing={setBracketShowing}
        />
        {/* Pasar lista («!torneo») y a quién le toca (Juegos → Torneos): salen solos; con una partida en pantalla se esconden */}
        <TorneoScene
          torneo={state.torneo}
          visible={torneoOn && !(mysteryPlaying || hitPlaying || rankMoment || rouletteShowing || chestsShowing || resultsShowing || winnersShowing)}
          className={hudFont.className}
          onShowing={setTorneoShowing}
        />

        {/* Giveaway de fichas (Studio → Giveaway): quién ganó; y su franja cuando algo más ocupa la zona segura */}
        <GiveawayWinnersScene
          giveaway={state.giveaway}
          visible={giveawayPhase === "won" && !giveawayAway && !(mysteryPlaying || hitPlaying || rankMoment || rouletteShowing)}
          className={hudFont.className}
          onShowing={setWinnersShowing}
        />
        {giveawayFloats && state.giveaway ? (
          <div className={`${hudFont.className} pointer-events-none absolute`} style={{ left: SAFE_ZONE.left, top: giveawayTop, zIndex: 27 }}>
            <GiveawayStrip giveaway={state.giveaway} phase={giveawayPhase} width={SAFE_ZONE.width - SHADOW_ROOM} />
          </div>
        ) : null}

        {/* Ruleta (Juegos → Ruleta): gira con la hora del servidor; Mystery, ¡HIT! y Ranking pasan por encima */}
        <RouletteScene
          scenes={state.scenes}
          hidden={mysteryPlaying || hitPlaying || Boolean(rankMoment)}
          className={hudFont.className}
          onShowing={setRouletteShowing}
        />

        {/* Mystery packs: cada sobre comprado se revela solo, uno tras otro */}
        <MysteryReveal mystery={state.mystery} className={hudFont.className} onShown={onMysteryShown} />

        {/* ¡HIT! del escáner: carta que salió en vivo, con su precio (pedal) */}
        {!mysteryPlaying ? <HitCard scene={hitScene} className={hudFont.className} /> : null}

        {/* Rey de los Piratas / Yonko compró o entró (Studio → Ranking) */}
        {rankMoment ? <RankMomentScene key={rankMoment.id} moment={rankMoment} className={hudFont.className} /> : null}

        {/* Agradecimientos (suscripción / propina): también con el break prendido */}
        <QueueKeyframes />
        {shoutout && (breakOn || !queueAnnounce) ? (
          <ShoutoutCard key={shoutout.id} shoutout={shoutout} className={hudFont.className} />
        ) : null}

        {/* Sello one-shot (¡VENDIDO! etc) — centrado, encima de la carta */}
        {stampView ? (
          <div
            key={stampView.key}
            className="pointer-events-none absolute inset-0 z-[55] flex flex-col items-center justify-center [animation:overlay-stamp-in_0.4s_cubic-bezier(0.34,1.56,0.64,1)]"
          >
            <div className="-rotate-6 rounded-3xl border-[6px] border-white bg-[#ff2d6f] px-10 py-5 shadow-[0_16px_60px_rgba(0,0,0,0.6)]">
              <span className="text-7xl font-black uppercase italic tracking-tight text-white drop-shadow-[0_3px_0_rgba(0,0,0,0.35)]">
                {stampView.text}
              </span>
            </div>
            {stampView.subtitle ? (
              <span className="mt-3 -rotate-6 text-3xl font-black uppercase text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]">
                {stampView.subtitle}
              </span>
            ) : null}
          </div>
        ) : null}

        {/* Combo (confeti + sello) como unidad de 3s, se reemplaza y auto-elimina.
            El contenedor llena el lienzo para que el canvas del confeti tenga
            tamaño (710×1265). */}
        {comboView ? (
          <div
            key={`combo-${comboView.key}`}
            className="pointer-events-none absolute inset-0 z-[55]"
          >
            {comboView.confetti ? <ConfettiLayer durationMs={3000} /> : null}
            {comboView.emoji || comboView.stampText || comboView.label ? (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="flex min-w-[300px] flex-col items-center gap-3 rounded-[2rem] border border-white/15 bg-[rgba(16,12,30,0.8)] px-16 py-10 text-center shadow-[0_24px_90px_rgba(0,0,0,0.55),0_0_60px_rgba(255,45,111,0.25)] backdrop-blur-xl [animation:overlay-glass_3s_cubic-bezier(0.34,1.4,0.5,1)_forwards]">
                  {comboView.emoji ? (
                    <span className="text-8xl leading-none drop-shadow-[0_6px_18px_rgba(0,0,0,0.5)]">
                      {comboView.emoji}
                    </span>
                  ) : null}
                  <span className="text-6xl font-black uppercase tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)]">
                    {comboView.stampText || comboView.label}
                  </span>
                  {comboView.stampSubtitle ? (
                    <span className="text-2xl font-bold uppercase tracking-[0.2em] text-white/60">
                      {comboView.stampSubtitle}
                    </span>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Ráfagas de confeti suelto (botón 🎊). Se apilan y cada una termina
            su transición sin reiniciar a las demás. */}
        {confettiBursts.map((id) => (
          <ConfettiLayer
            key={id}
            durationMs={confetti?.ttlMs ?? 4500}
            onDone={() =>
              setConfettiBursts((b) => b.filter((x) => x !== id))
            }
          />
        ))}

        {/* Efectos fx (monedas / fuegos / burbujas), apilables */}
        {fxBursts.map((b) => (
          <FxLayer
            key={b.key}
            variant={b.variant}
            onDone={() =>
              setFxBursts((x) => x.filter((y) => y.key !== b.key))
            }
          />
        ))}

        {/* Brillo: barrido de luz diagonal a pantalla completa (siempre visible) */}
        {shineKey ? (
          <div
            key={shineKey}
            className="pointer-events-none absolute inset-0 z-[62] overflow-hidden"
          >
            <div
              className="absolute inset-y-0 -left-1/3 -right-1/3 [animation:overlay-shine_1.1s_ease-out_forwards]"
              style={{
                background:
                  "linear-gradient(115deg, transparent 42%, rgba(255,255,255,0.45) 48%, rgba(255,255,255,0.9) 50%, rgba(255,255,255,0.45) 52%, transparent 58%)",
              }}
            />
          </div>
        ) : null}

        {/* Escena de VIDEO (clip de R2). El letterbox (contain) queda en verde
            chroma → OBS lo vuelve transparente. */}
        {videoView && videoView.url ? (
          videoView.kind === "audio" ? (
            // Audio: sin visual, solo reproduce el segmento.
            // eslint-disable-next-line jsx-a11y/media-has-caption
            <audio
              key={videoView.key}
              src={
                videoView.startSec != null
                  ? `${videoView.url}#t=${videoView.startSec}${
                      videoView.endSec != null ? `,${videoView.endSec}` : ""
                    }`
                  : videoView.url
              }
              autoPlay
              loop={videoView.loop}
              onEnded={() => {
                if (!videoView.loop) setVideoView(null);
              }}
            />
          ) : (
            <div className="absolute inset-0 z-[75]">
              {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
              <video
                key={videoView.key}
                src={
                  videoView.startSec != null
                    ? `${videoView.url}#t=${videoView.startSec}${
                        videoView.endSec != null ? `,${videoView.endSec}` : ""
                      }`
                    : videoView.url
                }
                autoPlay
                playsInline
                muted={videoView.muted}
                loop={videoView.loop}
                className={`h-full w-full ${
                  videoView.fit === "contain"
                    ? "object-contain"
                    : "object-cover"
                }`}
                onEnded={() => {
                  if (!videoView.loop) setVideoView(null);
                }}
              />
            </div>
          )
        ) : null}

        {/* Escena BRACKET a pantalla completa (opaca → sobrevive al chroma).
            Cubre todo cuando está activa. */}
        {state.bracket?.active ? (
          <div className="absolute inset-0 z-[80]">
            <BracketView bracket={state.bracket} />
          </div>
        ) : null}

        {/* Batalla de gifters: loop de exhibición (campeón = #1 en diamantes,
            siempre gana). Zona libre entre la carta y el banner inferior. */}
        {battle ? (
          <div
            // La variante "sprite" es un loop continuo: el campeón nunca se
            // desmonta, así que este contenedor usa una key ESTABLE (no
            // battle.key) y no lleva la animación de fade del grupo — solo
            // el retador (key={battle.key} más abajo) se remonta cada ronda.
            // Las demás variantes (legacy) mantienen el fade-in/out por ronda.
            key={BATTLE_VISUAL_STYLE === "sprite" ? "sprite-stage" : battle.key}
            className={`pointer-events-none absolute inset-x-0 top-[950px] z-40 flex items-center justify-center gap-6 ${
              BATTLE_VISUAL_STYLE === "sprite" ? "" : "[animation:overlay-battle-group_3s_ease-out_forwards]"
            }`}
          >
            {BATTLE_VISUAL_STYLE === "sprite" ? (
              <>
                {/* Retador a la izquierda, campeón a la derecha (y el
                    campeón SÍ se espejea, ver StickSpriteFighter) — así su
                    mirada durante el ataque cae sobre el retador en vez de
                    verse hacia la orilla de la pantalla. */}
                <StickSpriteFighter
                  key={battle.key}
                  role="challenger"
                  user={battle.challenger.user}
                  diamonds={battle.challenger.diamonds}
                  maxDiamonds={battle.champion.diamonds}
                  clip={
                    battle.phase === "clash"
                      ? "hit"
                      : battle.phase === "defeat"
                        ? "death"
                        : "idle"
                  }
                />
                {battle.phase === "clash" ? <HitFlashSprite resetKey={battle.key} /> : null}
                <StickSpriteFighter
                  role="champion"
                  user={battle.champion.user}
                  diamonds={battle.champion.diamonds}
                  maxDiamonds={battle.champion.diamonds}
                  clip={battle.phase === "clash" ? "attack" : "idle"}
                />
              </>
            ) : BATTLE_VISUAL_STYLE === "doodle" ? (
              <>
                <DoodleFighter
                  role="champion"
                  user={battle.champion.user}
                  diamonds={battle.champion.diamonds}
                  maxDiamonds={battle.champion.diamonds}
                />
                <span className="absolute text-6xl leading-none [animation:overlay-battle-impact_3s_ease-out_forwards]">
                  💥
                </span>
                <DoodleFighter
                  role="challenger"
                  user={battle.challenger.user}
                  diamonds={battle.challenger.diamonds}
                  maxDiamonds={battle.champion.diamonds}
                />
              </>
            ) : BATTLE_VISUAL_STYLE === "brawl" ? (
              <>
                <BrawlFighter
                  role="champion"
                  user={battle.champion.user}
                  avatar={battle.champion.avatar}
                />
                <span className="absolute text-6xl leading-none [animation:overlay-battle-impact_3s_ease-out_forwards]">
                  💥
                </span>
                <BrawlFighter
                  role="challenger"
                  user={battle.challenger.user}
                  avatar={battle.challenger.avatar}
                />
              </>
            ) : (
              <>
                <div className="flex flex-col items-center gap-1.5 [animation:overlay-battle-champion_3s_ease-out_forwards]">
                  {battle.champion.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={battle.champion.avatar}
                      alt=""
                      className="h-20 w-20 rounded-full border-4 border-amber-300 object-cover shadow-[0_10px_28px_rgba(0,0,0,0.55)]"
                    />
                  ) : (
                    <div className="h-20 w-20 rounded-full border-4 border-amber-300 bg-black/60" />
                  )}
                  <span className="max-w-[110px] truncate rounded-full bg-black/85 px-3 py-0.5 text-xs font-black text-amber-300">
                    {battle.champion.user}
                  </span>
                </div>

                <span className="absolute text-6xl leading-none [animation:overlay-battle-impact_3s_ease-out_forwards]">
                  💥
                </span>

                <div className="flex flex-col items-center gap-1.5 [animation:overlay-battle-challenger_3s_ease-out_forwards]">
                  {battle.challenger.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={battle.challenger.avatar}
                      alt=""
                      className="h-20 w-20 rounded-full border-4 border-white/50 object-cover shadow-[0_10px_28px_rgba(0,0,0,0.55)] grayscale"
                    />
                  ) : (
                    <div className="h-20 w-20 rounded-full border-4 border-white/50 bg-black/60" />
                  )}
                  <span className="max-w-[110px] truncate rounded-full bg-black/85 px-3 py-0.5 text-xs font-black text-white/70">
                    {battle.challenger.user}
                  </span>
                </div>
              </>
            )}
          </div>
        ) : null}
        </>
        )}

        {/* Aviso de audio bloqueado (solo hasta el primer clic; en OBS no sale) */}
        {!audioReady ? (
          <div className="absolute bottom-[128px] left-1/2 z-[70] -translate-x-1/2 animate-pulse rounded-full bg-black/85 px-5 py-2.5 text-base font-bold text-white shadow-lg">
            🔊 Clic para activar sonido
          </div>
        ) : null}
      </div>
    </div>
  );
}
