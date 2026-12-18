"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  MYSTERY_VIDEO_SLOTS,
  idleClipsOf,
  isMysteryImage,
  mysteryVideoAt,
  shuffleIdleBag,
  MYSTERY_IDLE_SAFE_MS,
  type LiveOverlayMystery,
  type MysteryVideo,
  type MysteryShowcaseCard,
  type MysteryVideoSlot,
  currentReveal,
  mysteryBand,
  type MysteryLayout,
} from "@/lib/live-overlay/mystery";
import { PALM, outlinedText, stickerShadow } from "@/components/live-overlay/overlayTheme";
import { useRevealClock } from "@/components/live-overlay/scenes/MysteryReveal";
import { overlayNow } from "@/lib/live-overlay/clock";

// ─── Carrusel "puedes ganar" ────────────────────────────────────────────────

/** Alto del carrusel en la columna de la zona segura. */
export const MYSTERY_SHOWCASE_H = 250;
const CARD_W = 118;
const CARD_H = 165;
const GAP = 16;
/** Segundos por carta en la banda (más cartas = vuelta más larga, misma velocidad). */
const SEC_PER_CARD = 2.4;

/**
 * Banda infinita con TODAS las cartas distintas del pool (las que ya salieron
 * siguen, en gris y con "Ya salió", para no prometer lo que no hay): se desliza
 * sin fin y cada carta da una vuelta completa de vez en cuando (escalonadas).
 * Los hits llevan borde dorado y etiqueta. Dentro de un panel de tinta con
 * bordes duros: nada semitransparente sobre el chroma.
 */
export function MysteryShowcase({ cards, width }: { cards: MysteryShowcaseCard[]; width: number }) {
  const inner = width - 24;
  // Repetir la lista hasta llenar el ancho, y duplicarla para que el bucle no se note.
  const track = useMemo(() => {
    const unit = CARD_W + GAP;
    const reps = Math.max(1, Math.ceil(inner / (cards.length * unit)));
    const base = Array.from({ length: reps }, (_, r) => cards.map((c) => ({ ...c, slot: `${r}-${c.key}` }))).flat();
    return { items: [...base, ...base.map((c) => ({ ...c, slot: `b-${c.slot}` }))], seconds: base.length * SEC_PER_CARD };
  }, [cards, inner]);
  const hits = cards.filter((c) => c.tier === "hit").reduce((a, c) => a + c.left, 0);

  return (
    <div className="flex shrink-0 flex-col gap-2" style={{ width, height: MYSTERY_SHOWCASE_H - 10 }}>
      <ShowcaseKeyframes />
      <div className="flex items-center gap-2">
        <span
          className="rounded-[12px] px-3 py-1 text-[22px] uppercase italic leading-none"
          style={{ background: PALM.lime, color: PALM.ink, boxShadow: stickerShadow(4) }}
        >
          🎁 Puedes ganar
        </span>
        {hits ? (
          <span className="rounded-[12px] px-2.5 py-1 text-[18px] uppercase leading-none" style={{ background: PALM.red, color: PALM.white, boxShadow: stickerShadow(4) }}>
            🔥 {hits} hit{hits === 1 ? "" : "s"}
          </span>
        ) : null}
      </div>
      <div
        className="relative min-h-0 flex-1 overflow-hidden rounded-[20px]"
        style={{ background: PALM.ink, boxShadow: stickerShadow(6) }}
      >
        <div
          className="absolute left-0 top-1/2 flex"
          style={{ gap: GAP, paddingLeft: 12, animation: `ms-marquee ${track.seconds}s linear infinite`, marginTop: -CARD_H / 2 - 6 }}
        >
          {track.items.map((card, i) => (
            <ShowcaseCard key={card.slot} card={card} delay={(i % 7) * 1.3} />
          ))}
        </div>
      </div>
    </div>
  );
}

function ShowcaseCard({ card, delay }: { card: MysteryShowcaseCard; delay: number }) {
  const out = card.left <= 0;
  const [broken, setBroken] = useState(false);
  const ring = out ? "#6B7280" : card.tier === "hit" ? PALM.yellow : card.tier === "good" ? "#A855F7" : PALM.white;
  return (
    <div className="relative shrink-0" style={{ width: CARD_W, height: CARD_H + 12, perspective: 700 }}>
      <div
        className="absolute left-0 top-1.5"
        style={{ width: CARD_W, height: CARD_H, transformStyle: "preserve-3d", animation: `ms-spin 9s ease-in-out ${delay}s infinite` }}
      >
        <div
          className="absolute inset-0 overflow-hidden rounded-[10px]"
          style={{ backfaceVisibility: "hidden", boxShadow: `0 0 0 ${card.tier === "normal" || out ? 2 : 4}px ${ring}`, filter: out ? "grayscale(1) brightness(.6)" : undefined }}
        >
          {card.imageUrl && !broken ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={card.imageUrl}
              alt=""
              onError={() => setBroken(true)}
              className={`h-full w-full ${card.product ? "object-contain p-1" : "object-cover"}`}
              loading="eager"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center p-2 text-center text-[16px]" style={{ background: "#2E1065", color: PALM.white }}>
              {card.name}
            </div>
          )}
        </div>
        <div
          className="absolute inset-0 flex items-center justify-center rounded-[10px]"
          style={{
            backfaceVisibility: "hidden",
            transform: "rotateY(180deg)",
            background: "radial-gradient(circle at 50% 40%, #3B0764 0%, #1E0538 70%)",
            boxShadow: `0 0 0 2px ${PALM.white}`,
          }}
        >
          <span className="text-[64px] leading-none" style={{ color: PALM.yellow, ...outlinedText(3, 4) }}>
            ?
          </span>
        </div>
      </div>
      {out ? (
        <span
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-12 whitespace-nowrap rounded-[8px] px-2 py-1 text-[17px] uppercase italic leading-none"
          style={{ background: PALM.ink, color: PALM.white, boxShadow: `0 0 0 3px ${PALM.white}` }}
        >
          Ya salió
        </span>
      ) : null}
      {!out && card.tier !== "normal" ? (
        <span
          className="absolute -top-0.5 left-1 rounded-[8px] px-1.5 py-0.5 text-[13px] uppercase italic leading-none"
          style={{ background: card.tier === "hit" ? PALM.red : "#A855F7", color: PALM.white, boxShadow: `0 0 0 2px ${PALM.ink}` }}
        >
          {card.tier === "hit" ? "Hit" : "Buena"}
        </span>
      ) : null}
      {card.left > 1 ? (
        <span
          className="absolute bottom-0 right-1 rounded-full px-1.5 py-0.5 text-[13px] leading-none"
          style={{ background: PALM.white, color: PALM.ink, boxShadow: `0 0 0 2px ${PALM.ink}` }}
        >
          ×{card.left}
        </span>
      ) : null}
    </div>
  );
}

function ShowcaseKeyframes() {
  return (
    <style>{`
      @keyframes ms-marquee { from { transform: translateX(0); } to { transform: translateX(-50%); } }
      @keyframes ms-spin {
        0%, 78% { transform: rotateY(0deg); }
        92% { transform: rotateY(360deg) scale(1.06); }
        100% { transform: rotateY(360deg); }
      }
    `}</style>
  );
}

// ─── Videos de Ohara chan ──────────────────────────────────────────────────

/**
 * Capa de videos a pantalla completa (detrás de todo el HUD): el reposo (video
 * en bucle o imagen fija) y, con cada compra, «venta» → «apertura» → la
 * reacción según lo que salió (tiempos de cada sobre: lib/live-overlay/mystery.ts).
 * Todos se montan y precargan desde el principio para cambiar sin parpadeo.
 * Un video que termina antes que su parte se queda en su último cuadro (las
 * reacciones terminan en la pose de reposo) hasta que toca el siguiente o
 * acaba el sobre; así nunca se ve un brinco al reposo entre «venta» y
 * «apertura». Cada cambio es un fundido corto (VIDEO_FADE_MS): si un video no
 * empieza exacto en el cuadro en que terminó el anterior, no se nota el brinco.
 * Si el overlay se recarga a la mitad, arranca en el segundo que toca.
 */
const VIDEO_FADE_MS = 350;
const ACTION_TAIL_S = 0.12;

/**
 * Dónde se pintan los videos (son 9:16, como el lienzo de 710×1265). Sin franja = todo el lienzo (live 24/7). Con franja
 * (live normal, la cámara abajo): `wide` = a lo ancho de la franja, recortado arriba/abajo según `focus`; `window` = el
 * video completo en una ventana vertical centrada (más chico).
 */
function videoBox(layout: MysteryLayout | null | undefined): { box: CSSProperties; inner: CSSProperties; band: boolean } {
  const band = mysteryBand(layout);
  if (!band || !layout) return { box: { left: 0, top: 0, right: 0, bottom: 0 }, inner: { left: 0, top: 0, right: 0, bottom: 0 }, band: false };
  if (layout.fit === "window") {
    const width = Math.round((band.height * 9) / 16);
    return { box: { left: Math.round((band.width - width) / 2), top: band.top, width, height: band.height }, inner: { left: 0, top: 0, right: 0, bottom: 0 }, band: true };
  }
  const fullH = Math.round((band.width * 16) / 9);
  const top = -Math.round(Math.max(0, fullH - band.height) * (layout.focus / 100));
  return { box: band, inner: { left: 0, top, width: band.width, height: fullH }, band: true };
}

export function MysteryVideoLayer({ mystery }: { mystery: LiveOverlayMystery | null }) {
  const videos = mystery?.videos ?? null;
  const now = useRevealClock(videos ? mystery : null, 150);
  const want = mysteryVideoAt(mystery, now);
  // Video que no carga (link roto, R2 caído): se oculta y se sigue sin él
  // (nunca pantalla negra ni un video congelado tapando el stream).
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const markFailed = (url: string) => setFailed((prev) => (prev.has(url) ? prev : new Set(prev).add(url)));
  const usable = (slot: MysteryVideoSlot) => {
    const url = videos?.[slot]?.url;
    return url && !failed.has(url) ? url : null;
  };
  const active = want && usable(want.slot) ? want : null;
  const refs = useRef<Partial<Record<MysteryVideoSlot, HTMLVideoElement | null>>>({});

  useEffect(() => {
    const target = active ? refs.current[active.slot] : null;
    const hidden: HTMLVideoElement[] = [];
    for (const slot of MYSTERY_VIDEO_SLOTS) {
      const el = refs.current[slot];
      if (slot === "idle" || !el || el === target) continue;
      el.pause();
      if (el.currentTime > 0) hidden.push(el);
    }
    // Ya oculto (después del fundido), se rebobina al cuadro 0: la próxima vez arranca al instante
    // (desde el último cuadro tenía que volver a cargar ~0.3 s y se comía el final de la venta).
    const rewind = window.setTimeout(() => {
      for (const el of hidden) if (el.paused) el.currentTime = 0;
    }, VIDEO_FADE_MS + 50);
    if (!active || !target) return () => window.clearTimeout(rewind);
    const offset = active.offsetMs / 1000;
    target.currentTime = offset > 0.4 && Number.isFinite(target.duration) ? Math.min(offset, Math.max(0, target.duration - 0.1)) : 0;
    target.muted = false;
    target.play().catch(() => {
      // Sin permiso de audio (navegador normal): igual se ve, sin sonido.
      target.muted = true;
      target.play().catch(() => {});
    });
    return () => window.clearTimeout(rewind);
    // Solo cuando cambia el video que toca.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.key]);

  // Al llegar al final se congela un poco antes del último cuadro (clips de IA que terminan en negro):
  // la apertura se queda quieta mientras se ve la carta.
  useEffect(() => {
    const target = active ? refs.current[active.slot] : null;
    if (!target) return;
    let raf = 0;
    const check = () => {
      const length = target.duration;
      if (Number.isFinite(length) && length > ACTION_TAIL_S * 2 && target.currentTime >= length - ACTION_TAIL_S) {
        target.pause();
        return;
      }
      raf = window.requestAnimationFrame(check);
    };
    raf = window.requestAnimationFrame(check);
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.key]);

  if (!videos) return null;
  const idleClips = idleClipsOf(videos).filter((clip) => !failed.has(clip.url));
  // La siguiente compra que aún no empieza (los reposos no arrancan una acción que no alcance a terminar).
  const nextRevealAt =
    (mystery?.reveals ?? [])
      .map((r) => Date.parse(r.revealAt))
      .filter((t) => Number.isFinite(t) && t > now)
      .sort((a, b) => a - b)[0] ?? null;
  const layout = videoBox(mystery?.layout);
  // Franja con «solo mientras hay sobre»: fuera de la venta no se ve nada (la cámara completa).
  const hidden = layout.band && mystery?.layout?.onlyOnSale === true && !currentReveal(mystery, now);
  return (
    <div
      className={`pointer-events-none absolute z-[-1] overflow-hidden transition-opacity duration-300 ${
        layout.band ? (Number(layout.box.top) > 0 ? "rounded-[22px]" : "rounded-b-[22px]") : ""
      }`}
      style={{ ...layout.box, ...(layout.band ? { boxShadow: stickerShadow(7), background: PALM.ink } : null), opacity: hidden ? 0 : 1 }}
    >
     <div className="absolute" style={layout.inner}>
      {idleClips.length ? (
        <div className="absolute inset-0 isolate">
          <IdleRotation clips={idleClips} covered={Boolean(active) || hidden} nextRevealAt={nextRevealAt} onFail={markFailed} />
        </div>
      ) : usable("idle") ? (
        isMysteryImage(videos.idle!.url) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={videos.idle!.url}
            src={videos.idle!.url}
            alt=""
            onError={() => markFailed(videos.idle!.url)}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <video
            key={videos.idle!.url}
            src={videos.idle!.url}
            onError={() => markFailed(videos.idle!.url)}
            className="absolute inset-0 h-full w-full object-cover"
            autoPlay
            loop
            muted
            playsInline
          />
        )
      ) : null}
      {MYSTERY_VIDEO_SLOTS.filter((slot) => slot !== "idle").map((slot) => {
        const video = videos[slot];
        if (!video || !usable(slot)) return null;
        const shown = active?.slot === slot;
        return (
          <video
            key={`${slot}:${video.url}`}
            ref={(el) => {
              refs.current[slot] = el;
            }}
            src={video.url}
            className="absolute inset-0 h-full w-full object-cover"
            style={{ opacity: shown ? 1 : 0, transition: `opacity ${VIDEO_FADE_MS}ms ease-in-out` }}
            preload="auto"
            playsInline
            onError={() => markFailed(video.url)}
          />
        );
      })}
     </div>
    </div>
  );
}

/**
 * Reposos al azar sin cortes: dos <video> que se turnan. Mientras uno se ve, el otro ya tiene cargado el
 * siguiente clip (bolsa barajada: no repite hasta pasar todos, nunca el mismo dos veces seguidas). Todos
 * empiezan y terminan en la pose neutral; el que entra lo hace con un fundido cortísimo.
 *
 * Ritmo (decisiones del dueño 2026-12-15, «hace muchas cosas rápido» / «que no choquen con las aperturas»):
 * - Al acabar una acción se congela en la pose neutral (un poco ANTES del último cuadro: hay clips de IA
 *   que terminan en negro) y descansa 1 s antes de la siguiente (decisión del dueño).
 * - NUNCA empieza una acción que no alcance a terminar antes de la siguiente compra (`nextRevealAt`,
 *   hora del servidor): se queda neutral esperando. El servidor agenda cada compra con aviso suficiente
 *   (mysteryLeadMs) para que la acción que ya iba a la mitad termine; así la venta siempre entra desde
 *   la pose neutral.
 * - Tapado por la venta/apertura se pausa; al destaparse descansa en neutral y luego sigue con un clip nuevo.
 * Sin audio. Un clip que no carga se salta; si un video se atora, un vigilante avanza solo.
 */
const IDLE_FADE_MS = 160;
const IDLE_REST_MIN_MS = 1_000;
const IDLE_REST_MAX_MS = 1_000;
/** Se congela este tanto antes del final (clips que terminan en un cuadro negro: el 6 y el 9 de Ohara chan). */
const IDLE_TAIL_S = 0.12;
const restMs = () => IDLE_REST_MIN_MS + Math.random() * (IDLE_REST_MAX_MS - IDLE_REST_MIN_MS);
const clipMs = (clip: MysteryVideo | null | undefined) => (clip?.durationMs && clip.durationMs > 0 ? clip.durationMs : 8_000);

function IdleRotation({
  clips,
  covered,
  nextRevealAt,
  onFail,
}: {
  clips: MysteryVideo[];
  covered: boolean;
  /** Cuándo empieza la siguiente compra (hora del servidor), o null. */
  nextRevealAt: number | null;
  onFail: (url: string) => void;
}) {
  const refs = useRef<[HTMLVideoElement | null, HTMLVideoElement | null]>([null, null]);
  const bag = useRef<number[]>([]);
  const lastIndex = useRef<number | null>(null);
  const nextReveal = useRef(nextRevealAt);
  nextReveal.current = nextRevealAt;
  /** Descanso antes de que arranque el clip de enfrente (después de una compra). */
  const startDelay = useRef(0);
  const clipKey = clips.map((c) => c.url).join("|");
  const draw = useCallback(() => {
    if (!bag.current.length) bag.current = shuffleIdleBag(clips.length, lastIndex.current);
    const index = bag.current.shift()!;
    lastIndex.current = index;
    return clips[index];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipKey]);
  const [state, setState] = useState<{ front: 0 | 1; src: [MysteryVideo | null, MysteryVideo | null] }>(() => ({ front: 0, src: [null, null] }));

  // Lista nueva (o al montar): empieza con dos clips al azar.
  useEffect(() => {
    bag.current = [];
    lastIndex.current = null;
    setState({ front: 0, src: [draw(), clips.length > 1 ? draw() : null] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipKey]);

  const advance = useCallback(() => {
    setState((prev) => {
      const back = (prev.front === 0 ? 1 : 0) as 0 | 1;
      const nextSrc: [MysteryVideo | null, MysteryVideo | null] = [...prev.src];
      if (!nextSrc[back]) nextSrc[back] = nextSrc[prev.front];
      return { front: back, src: nextSrc };
    });
  }, []);

  // Cuando el que salió terminó de desvanecerse, se le carga el clip que sigue (queda precargado atrás).
  useEffect(() => {
    if (clips.length < 2) return;
    const back = (state.front === 0 ? 1 : 0) as 0 | 1;
    const timer = window.setTimeout(() => {
      setState((prev) => {
        if (prev.front !== state.front) return prev;
        const nextSrc: [MysteryVideo | null, MysteryVideo | null] = [...prev.src];
        nextSrc[back] = draw();
        return { ...prev, src: nextSrc };
      });
    }, IDLE_FADE_MS + 80);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.front, clipKey]);

  // El de enfrente: en su cuadro 0 (pose neutral) y arranca solo si alcanza a terminar antes de la siguiente compra.
  const frontSrc = state.src[state.front]?.url;
  useEffect(() => {
    const front = refs.current[state.front];
    const back = refs.current[state.front === 0 ? 1 : 0];
    if (back && back !== front) {
      back.pause();
      try {
        back.currentTime = 0;
      } catch {}
    }
    if (!front || covered) return;
    front.pause();
    try {
      front.currentTime = 0;
    } catch {}
    const need = clipMs(state.src[state.front]) + MYSTERY_IDLE_SAFE_MS;
    let timer = 0;
    const tryStart = () => {
      const next = nextReveal.current;
      if (next != null && next - overlayNow() < need) {
        timer = window.setTimeout(tryStart, 400); // neutral hasta que pase la compra
        return;
      }
      front.play().catch(() => {});
    };
    const delay = startDelay.current;
    startDelay.current = 0;
    timer = window.setTimeout(tryStart, delay);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.front, frontSrc, covered]);

  // Tapado por un video de la compra: pausa. Al destaparse: descansa en neutral y sigue con un clip nuevo.
  const wasCovered = useRef(covered);
  useEffect(() => {
    if (covered) refs.current[state.front]?.pause();
    else if (wasCovered.current) {
      startDelay.current = restMs();
      advance();
    }
    wasCovered.current = covered;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [covered]);

  // Cerca del final: se congela en la pose neutral (sin llegar al último cuadro) y descansa antes del siguiente.
  useEffect(() => {
    const video = refs.current[state.front];
    if (covered || !video) return;
    let raf = 0;
    let rest = 0;
    const check = () => {
      const length = video.duration;
      if (Number.isFinite(length) && length > IDLE_TAIL_S * 2 && video.currentTime >= length - IDLE_TAIL_S) {
        video.pause();
        rest = window.setTimeout(advance, clips.length > 1 ? restMs() : 0);
        return;
      }
      raf = window.requestAnimationFrame(check);
    };
    raf = window.requestAnimationFrame(check);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(rest);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.front, frontSrc, covered, advance]);

  // Vigilante: un video que se quedó reproduciendo sin avanzar (OBS atorado) pasa al siguiente.
  // Si está quieto a propósito (descanso o esperando una compra) no hace nada.
  useEffect(() => {
    if (covered) return;
    const video = refs.current[state.front];
    const timer = window.setInterval(() => {
      if (!video || video.paused) return;
      const stuck = video.ended || (Number.isFinite(video.duration) && video.currentTime >= video.duration);
      if (stuck) advance();
    }, clipMs(state.src[state.front]) + 3_000);
    return () => window.clearInterval(timer);
  }, [state.front, frontSrc, covered, advance, state.src]);

  return (
    <>
      {[0, 1].map((i) => {
        const clip = state.src[i];
        if (!clip) return null;
        const shown = state.front === i;
        return (
          <video
            key={i}
            ref={(el) => {
              refs.current[i as 0 | 1] = el;
            }}
            src={clip.url}
            className="absolute inset-0 h-full w-full object-cover"
            // El nuevo entra ENCIMA con fundido; el de atrás se apaga ya que el nuevo lo cubre (sin transparencias).
            style={
              shown
                ? { opacity: 1, zIndex: 1, transition: `opacity ${IDLE_FADE_MS}ms linear` }
                : { opacity: 0, zIndex: 0, transition: `opacity 0ms linear ${IDLE_FADE_MS}ms` }
            }
            muted
            playsInline
            preload="auto"
            // Respaldo si el congelado no alcanzó (pestaña en segundo plano): pasa al siguiente sin quedarse en el último cuadro.
            onEnded={() => {
              if (!shown) return;
              startDelay.current = restMs();
              advance();
            }}
            onError={() => {
              onFail(clip.url);
              if (shown) advance();
            }}
          />
        );
      })}
    </>
  );
}
