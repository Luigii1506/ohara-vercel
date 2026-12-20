"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  MYSTERY_CANVAS,
  MYSTERY_TEAR_TO_CARD_MS,
  currentReveal,
  mysteryBand,
  isMysteryProduct,
  timingOf,
  upcomingReveals,
  type LiveOverlayMystery,
  type MysteryBoard as Board,
  type MysteryReveal as Reveal,
} from "@/lib/live-overlay/mystery";
import { PALM, SAFE_ZONE, outlinedText, stickerShadow } from "@/components/live-overlay/overlayTheme";
import ConfettiLayer from "@/components/live-overlay/scenes/ConfettiLayer";
import { playOverlaySfx } from "@/lib/live-overlay/sfx";
import { overlayNow } from "@/lib/live-overlay/clock";

/**
 * Mystery pack en el overlay: cada sobre comprado se revela solo, uno tras
 * otro (el servidor ya le dio su hora a cada uno; ver lib/live-overlay/mystery.ts).
 *
 * Sin videos (tiempos de siempre, 15.8 s):
 *   0.0 s  entra el letrero «@usuario abre su MYSTERY PACK» y cae el sobre
 *   0.6 s  el sobre tiembla cada vez más
 *   2.7 s  ¡estalla! destello + mitades que salen volando
 *   2.9 s  la carta gira de reverso a frente
 *   3.8 s  efecto según el nivel: HIT (rayos dorados, sello, confeti),
 *          BUENA (aro violeta, sello) o normal (rebote)
 *          + nombre de la carta y su valor en pesos
 *   5.3 s  «📸 ¡Toma captura!» (con videos la carta se queda 4 s: MYSTERY_MIN_AFTER_MS)
 *   fin−0.7 s  sale todo
 * Con videos, cada sobre trae sus tiempos (lib/live-overlay/mystery.ts): el
 * letrero sale desde el video «venta»; si hay video de apertura, el sobre lo
 * pone el video (aquí no se dibuja) y el destello cae cuando se rompe.
 *
 * Todo se anima con un solo reloj (la duración del sobre) y un retraso
 * negativo: si el overlay se recarga a la mitad, retoma en el mismo punto.
 * Fondo chroma magenta: nada semitransparente ni verde.
 */

/** Momentos de la escena de UN sobre (ms desde su inicio). */
type Timeline = {
  T: number;
  /** Cae el sobre animado (= fin del video «venta»). */
  P: number;
  BURST: number;
  FLIP: number;
  TIER: number;
  OUT: number;
  /** El sobre lo pone el video de apertura (no se dibuja). */
  packVideo: boolean;
};

function timelineOf(reveal: Reveal, packVideo: boolean): Timeline {
  const { introMs, cardMs, durationMs } = timingOf(reveal);
  const BURST = Math.max(0, cardMs - MYSTERY_TEAR_TO_CARD_MS);
  return { T: durationMs, P: introMs, BURST, FLIP: cardMs - 900, TIER: cardMs, OUT: durationMs - 700, packVideo };
}

// Todo cabe en la zona segura (lo único que Palmstreet no tapa):
// carta a la izquierda, la info a la derecha y el letrero (quién abre) ABAJO (dueño 2026-12-19).
const CARD_W = 214;
const CARD_H = 299;
const PACK_W = 226;
const PACK_H = 316;
/** Alto del letrero de abajo (avatar 44 px + relleno). */
const HEADER_H = 62;
const HEADER_TOP = SAFE_ZONE.top + SAFE_ZONE.height - HEADER_H - 2;
const CX = SAFE_ZONE.left + 18 + CARD_W / 2;
const CY = SAFE_ZONE.top + 22 + CARD_H / 2;
const INFO_LEFT = SAFE_ZONE.left + 18 + CARD_W + 26;
const INFO_TOP = SAFE_ZONE.top + 30;
const INFO_W = SAFE_ZONE.left + SAFE_ZONE.width - 18 - INFO_LEFT;

/** Reloj que solo corre mientras haya sobres por revelar (o por terminar). */
export function useRevealClock(mystery: LiveOverlayMystery | null, every = 200) {
  const lastEnd = useMemo(() => {
    const last = mystery?.reveals[mystery.reveals.length - 1];
    return last ? Date.parse(last.revealAt) + timingOf(last).durationMs : 0;
  }, [mystery]);
  return useClock(lastEnd > overlayNow(), every);
}

/** Reloj que solo corre mientras `active`. */
function useClock(active: boolean, every = 200) {
  // Hora del servidor (los revelados tienen hora exacta; ver lib/live-overlay/clock.ts).
  const [now, setNow] = useState(() => overlayNow());
  useEffect(() => {
    if (!active) return;
    setNow(overlayNow());
    const t = window.setInterval(() => setNow(overlayNow()), every);
    return () => window.clearInterval(t);
  }, [active, every]);
  return now;
}

/** ¿Se está revelando un sobre ahorita? (el overlay esconde el HUD de la zona segura). */
export function useMysteryPlaying(mystery: LiveOverlayMystery | null) {
  const now = useRevealClock(mystery, 250);
  return Boolean(currentReveal(mystery, now));
}

export default function MysteryReveal({
  mystery,
  className,
  onShown,
}: {
  mystery: LiveOverlayMystery | null;
  className?: string;
  /** Se vio hasta la carta (el servidor deja de reponerlo). */
  onShown?: (id: number) => void;
}) {
  const now = useRevealClock(mystery);
  const current = currentReveal(mystery, now);
  const waiting = upcomingReveals(mystery, now);

  // Precargar las imágenes de lo que viene (que la carta no aparezca a medias).
  useEffect(() => {
    for (const reveal of mystery?.reveals ?? []) {
      if (reveal.card?.imageUrl) new Image().src = reveal.card.imageUrl;
      if (reveal.avatarUrl) new Image().src = reveal.avatarUrl;
    }
  }, [mystery]);

  if (!current) return null;
  const scene = (
    <RevealScene
      key={current.reveal.id}
      reveal={current.reveal}
      offset={current.elapsed}
      waiting={waiting}
      packVideo={Boolean(mystery?.videos?.opening)}
      className={className}
      onShown={onShown}
    />
  );
  const band = mysteryBand(mystery?.layout);
  if (!band) return scene;
  // Franja (live normal): la escena (hecha para la zona segura) se escala y centra DENTRO de la franja;
  // nada se sale de ella (ni el confeti): abajo va la cámara.
  const s = Math.min(1.3, (band.width - 16) / SAFE_ZONE.width, (band.height - 12) / SAFE_ZONE.height);
  const tx = band.left + (band.width - SAFE_ZONE.width * s) / 2 - SAFE_ZONE.left * s;
  const ty = band.top + (band.height - SAFE_ZONE.height * s) / 2 - SAFE_ZONE.top * s;
  return (
    <div className="pointer-events-none absolute z-[60] overflow-hidden" style={{ left: band.left, top: band.top, width: band.width, height: band.height }}>
      <div
        className="absolute"
        style={{ left: -band.left, top: -band.top, width: MYSTERY_CANVAS.width, height: MYSTERY_CANVAS.height, transform: `translate(${tx}px, ${ty}px) scale(${s})`, transformOrigin: "0 0" }}
      >
        {scene}
      </div>
    </div>
  );
}

function RevealScene({
  reveal,
  offset: startOffset,
  waiting,
  packVideo,
  className,
  onShown,
}: {
  reveal: Reveal;
  offset: number;
  waiting: number;
  packVideo: boolean;
  className?: string;
  onShown?: (id: number) => void;
}) {
  // El punto de la animación (y sus tiempos) se fijan al montar: si cambiara
  // con cada tic del reloj, el retraso negativo adelantaría la animación.
  const [offset] = useState(startOffset);
  const [tl] = useState(() => timelineOf(reveal, packVideo));
  const { T, P, BURST, TIER } = tl;
  const [confetti, setConfetti] = useState(false);
  // Durante el video «venta»: «compró N sobres»; después, «abre su mystery pack».
  const [buying, setBuying] = useState(() => offset < tl.P);
  // Imagen que no carga (link roto, CDN caído): nunca el ícono roto en el stream.
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [cardBroken, setCardBroken] = useState(false);
  const tier = reveal.card ? reveal.tier : "normal";
  const hasCard = Boolean(reveal.card);
  // Cuándo se montó: los tiempos se miden desde aquí aunque el efecto vuelva a
  // correr (cada estado nuevo del overlay trae objetos nuevos).
  const [mountedAt] = useState(() => Date.now());

  // Sonidos y confeti: solo lo que aún no pasa (al recargar no se repite).
  useEffect(() => {
    const timers: number[] = [];
    const at = offset + (Date.now() - mountedAt); // punto actual de la escena
    const later = (ms: number, fn: () => void) => {
      if (ms >= at) timers.push(window.setTimeout(fn, ms - at));
    };
    later(0, () => playOverlaySfx("whoosh"));
    if (at < tl.P) timers.push(window.setTimeout(() => setBuying(false), tl.P - at));
    if (!tl.packVideo) {
      later(P + 900, () => playOverlaySfx("pop"));
      later(P + 1700, () => playOverlaySfx("pop"));
      later(P + 2300, () => playOverlaySfx("hit"));
    }
    later(BURST, () => playOverlaySfx("explosion"));
    later(TIER, () => {
      if (!hasCard) playOverlaySfx("ko");
      else if (tier === "hit") playOverlaySfx("levelup");
      else if (tier === "good") playOverlaySfx("ding");
      else playOverlaySfx("coin");
    });
    if (tier === "hit" && at < TIER + 2500) later(Math.max(at, TIER), () => setConfetti(true));
    // Cuenta como visto si se alcanzó a ver salir la carta (si el overlay
    // entró ya tarde, el servidor lo repone completo al final de la fila).
    if (offset <= TIER + 1000) timers.push(window.setTimeout(() => onShown?.(reveal.id), Math.max(0, TIER + 500 - at)));
    return () => timers.forEach((t) => window.clearTimeout(t));
    // onShown es estable (useCallback en el overlay).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offset, tier, hasCard]);

  const vars = { "--mr-off": `${-offset}ms` } as CSSProperties;
  const anim = (name: string, timing = "linear"): CSSProperties => ({
    animation: `${name} ${T}ms ${timing} var(--mr-off) both`,
  });
  const handle = `@${reveal.username.replace(/^@+/, "")}`;

  return (
    <div className={`pointer-events-none absolute inset-0 z-[60] overflow-hidden ${className ?? ""}`} style={vars}>
      <MysteryKeyframes tl={tl} />
      {confetti ? <ConfettiLayer durationMs={5200} /> : null}

      {/* Letrero: quién abre (abajo de la zona segura) */}
      <div
        className="absolute flex items-center gap-2"
        style={{ ...anim("mr-header"), left: SAFE_ZONE.left, top: HEADER_TOP, width: SAFE_ZONE.width - 16 }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3 rounded-[20px] px-3 py-2" style={{ background: PALM.ink, boxShadow: stickerShadow(6) }}>
          {reveal.avatarUrl && !avatarBroken ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={reveal.avatarUrl}
              alt=""
              onError={() => setAvatarBroken(true)}
              className="h-11 w-11 shrink-0 rounded-full object-cover"
              style={{ boxShadow: `0 0 0 3px ${PALM.lime}` }}
            />
          ) : (
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[22px] uppercase"
              style={{ background: PALM.lime, color: PALM.ink }}
            >
              {Array.from(reveal.username.replace(/^@+/, ""))[0] ?? "?"}
            </span>
          )}
          <span className="flex min-w-0 flex-col leading-none">
            <span className="truncate text-[26px] italic" style={{ color: PALM.lime }}>
              {handle}
            </span>
            <span className="truncate text-[16px] uppercase tracking-wide" style={{ color: PALM.white }}>
              {buying
                ? `¡compró ${reveal.packs} mystery pack${reveal.packs === 1 ? "" : "s"}!`
                : `abre su mystery pack${reveal.packs > 1 ? ` · ${reveal.pack} de ${reveal.packs}` : ""}`}
            </span>
          </span>
        </div>
        {waiting > 0 ? (
          <span
            className="flex shrink-0 flex-col items-center rounded-[16px] px-3 py-1.5 leading-none"
            style={{ background: PALM.yellow, color: PALM.ink, boxShadow: stickerShadow(5) }}
          >
            <span className="text-[24px]">+{waiting}</span>
            <span className="text-[12px] uppercase">en fila</span>
          </span>
        ) : null}
      </div>

      {/* Escenario: sobre → carta (lado izquierdo) */}
      <div className="absolute" style={{ left: CX, top: CY, width: 0, height: 0 }}>
        {/* Rayos (hit) o aro (buena) detrás de la carta */}
        {reveal.card && tier === "hit" ? (
          <div className="absolute" style={{ ...anim("mr-rays-in"), left: 0, top: 0, width: 0, height: 0 }}>
            <div
              className="absolute -left-[250px] -top-[250px] h-[500px] w-[500px] rounded-full"
              style={{
                background: `repeating-conic-gradient(${PALM.yellow} 0deg 9deg, #FF9F1A 9deg 18deg)`,
                animation: "mr-spin 9s linear infinite",
                WebkitMaskImage: "radial-gradient(circle, #000 0 52%, transparent 53%)",
                maskImage: "radial-gradient(circle, #000 0 52%, transparent 53%)",
              }}
            />
          </div>
        ) : null}
        {reveal.card && tier === "good" ? (
          <div
            className="absolute -left-[170px] -top-[170px] h-[340px] w-[340px] rounded-full"
            style={{ ...anim("mr-ring-in"), border: `14px solid #A855F7`, boxShadow: `0 0 0 6px ${PALM.white}, inset 0 0 0 6px ${PALM.white}` }}
          />
        ) : null}

        {/* El sobre (si no lo pone el video de apertura) */}
        {tl.packVideo ? null : (
        <div className="absolute" style={{ left: -PACK_W / 2, top: -PACK_H / 2, width: PACK_W, height: PACK_H }}>
          <div className="absolute inset-0" style={anim("mr-pack")}>
            <div className="absolute inset-0" style={{ animation: "mr-shake 0.12s linear infinite" }}>
              <PackArt />
            </div>
          </div>
          {/* Mitades que salen volando al estallar */}
          <div className="absolute inset-x-0 top-0 h-1/2 overflow-hidden" style={anim("mr-half-top", "cubic-bezier(.2,.7,.3,1)")}>
            <div className="absolute inset-x-0 top-0" style={{ height: PACK_H }}>
              <PackArt />
            </div>
          </div>
          <div className="absolute inset-x-0 bottom-0 h-1/2 overflow-hidden" style={anim("mr-half-bottom", "cubic-bezier(.2,.7,.3,1)")}>
            <div className="absolute inset-x-0 bottom-0" style={{ height: PACK_H }}>
              <PackArt />
            </div>
          </div>
        </div>
        )}

        {/* Destello */}
        <div
          className="absolute -left-[200px] -top-[200px] h-[400px] w-[400px]"
          style={{
            ...anim("mr-flash"),
            background: PALM.white,
            clipPath:
              "polygon(50% 0%, 59% 35%, 95% 20%, 68% 48%, 100% 62%, 64% 64%, 74% 100%, 50% 72%, 26% 100%, 36% 64%, 0% 62%, 32% 48%, 5% 20%, 41% 35%)",
          }}
        />

        {/* La carta (reverso → frente) */}
        <div className="absolute" style={{ left: -CARD_W / 2, top: -CARD_H / 2, width: CARD_W, height: CARD_H, perspective: 1000 }}>
          <div className="absolute inset-0" style={{ ...anim("mr-card", "cubic-bezier(.3,.8,.3,1)"), transformStyle: "preserve-3d" }}>
            {/* Frente */}
            <div className="absolute inset-0 overflow-hidden rounded-[14px]" style={{ backfaceVisibility: "hidden", boxShadow: stickerShadow(7), background: PALM.ink }}>
              {reveal.card?.imageUrl && !cardBroken ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={reveal.card.imageUrl}
                  alt=""
                  onError={() => setCardBroken(true)}
                  // Un sobre sellado se ve completo (no se recorta como carta).
                  className={`h-full w-full ${isMysteryProduct(reveal.card) ? "object-contain p-2" : "object-cover"}`}
                />
              ) : reveal.card ? (
                <div className="flex h-full w-full items-center justify-center p-4 text-center text-[26px] leading-tight" style={{ color: PALM.white }}>
                  {reveal.card.name}
                </div>
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center" style={{ background: PALM.red, color: PALM.white }}>
                  <span className="text-[48px] leading-none">😱</span>
                  <span className="text-[30px] uppercase leading-none" style={outlinedText(2, 3)}>
                    ¡Se acabaron!
                  </span>
                </div>
              )}
              {tier === "hit" && reveal.card ? (
                <div
                  className="absolute inset-0"
                  style={{
                    background: "linear-gradient(115deg, transparent 35%, rgba(255,255,255,0.85) 50%, transparent 65%)",
                    animation: "mr-sheen 2.4s ease-in-out 1 both",
                    animationDelay: `${Math.max(0, TIER - offset)}ms`,
                  }}
                />
              ) : null}
            </div>
            {/* Reverso */}
            <div
              className="absolute inset-0 overflow-hidden rounded-[14px]"
              style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)", boxShadow: stickerShadow(7) }}
            >
              <CardBack />
            </div>
          </div>
        </div>
      </div>

      {/* Columna derecha: suspenso → nivel, nombre y valor */}
      <div className="absolute flex flex-col items-start gap-2.5" style={{ left: INFO_LEFT, top: INFO_TOP, width: INFO_W }}>
        <span className="text-[34px] uppercase italic leading-none" style={{ ...anim("mr-suspense"), color: PALM.white, ...outlinedText(3, 4) }}>
          ¿Qué saldrá…?
        </span>
      </div>
      <div className="absolute flex flex-col items-start gap-2.5" style={{ ...anim("mr-info", "cubic-bezier(.34,1.56,.64,1)"), left: INFO_LEFT, top: INFO_TOP, width: INFO_W }}>
        {reveal.card && tier !== "normal" ? (
          <span
            className="rounded-2xl px-4 py-1 text-[44px] uppercase italic leading-none"
            style={{
              ...anim("mr-stamp", "cubic-bezier(.34,1.56,.64,1)"),
              background: tier === "hit" ? PALM.red : "#A855F7",
              color: PALM.white,
              boxShadow: stickerShadow(6),
              ...outlinedText(3, 4),
            }}
          >
            {tier === "hit" ? "¡HIT!" : "¡Buena!"}
          </span>
        ) : null}
        {reveal.card ? (
          <>
            <div className="flex max-w-full flex-col items-start rounded-[18px] px-4 py-2" style={{ background: PALM.white, boxShadow: stickerShadow(6) }}>
              {/* Nombres largos sin espacios («Mr.2.Bon.Kurei(Bentham)»): más chicos y cortados donde sea, nunca fuera de la tarjeta. */}
              <span
                className="line-clamp-2 max-w-full leading-[1.05] [overflow-wrap:anywhere]"
                style={{ color: PALM.ink, fontSize: reveal.card.name.length > 16 ? 20 : 24 }}
              >
                {reveal.card.name}
              </span>
              {/* El código grande: distingue versiones parecidas (dos Kaido alternos) en la captura. */}
              {/* Un producto puede no traer código (dueño 2026-12-19: es opcional). */}
              {reveal.card.code ? (
                <span className="mt-1 rounded-md px-2 py-0.5 text-[24px] leading-none tracking-wide" style={{ background: PALM.ink, color: PALM.white }}>
                  {reveal.card.code}
                </span>
              ) : null}
              {reveal.card.rarity || reveal.card.alternateArt ? (
                <span className="mt-1 text-[13px] uppercase leading-tight tracking-wide" style={{ color: "#555" }}>
                  {[reveal.card.rarity, reveal.card.alternateArt].filter(Boolean).join(" · ")}
                </span>
              ) : null}
            </div>
            {reveal.valueMxn != null ? (
              <span
                className="rounded-full px-4 py-1.5 text-[26px] uppercase italic leading-none"
                style={{ background: PALM.yellow, color: PALM.ink, boxShadow: stickerShadow(5) }}
              >
                Vale ≈ ${reveal.valueMxn.toLocaleString("es-MX")} MXN
              </span>
            ) : null}
            <span className="text-[20px] uppercase leading-tight" style={{ color: PALM.white, ...outlinedText(2, 3) }}>
              ¡Es tuya, {handle}!
            </span>
            {/* Para que no se pierda qué le salió: aviso de captura de pantalla. */}
            <span style={anim("mr-shot", "cubic-bezier(.34,1.56,.64,1)")}>
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[21px] uppercase italic leading-none"
                style={{ background: PALM.white, color: PALM.ink, boxShadow: stickerShadow(5), animation: "mr-shot-pulse 1.3s ease-in-out infinite" }}
              >
                📸 ¡Toma captura!
              </span>
            </span>
          </>
        ) : (
          <div className="flex flex-col rounded-[18px] px-4 py-2" style={{ background: PALM.white, boxShadow: stickerShadow(6) }}>
            <span className="text-[26px] leading-tight" style={{ color: PALM.ink }}>
              Ya no quedaban cartas
            </span>
            <span className="text-[17px] leading-tight" style={{ color: "#555" }}>
              Ohara te contacta para tu reembolso 🙏
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

/** Sobre dibujado en CSS (sin assets): papel metálico violeta + dorado con «?». */
function PackArt() {
  return (
    <div
      className="absolute inset-0 overflow-hidden rounded-[16px]"
      style={{
        background: "linear-gradient(160deg, #7C3AED 0%, #4C1D95 45%, #2E1065 100%)",
        boxShadow: `0 0 0 5px ${PALM.ink}, 0 0 0 10px ${PALM.white}`,
      }}
    >
      {/* Bordes dentados de arriba y abajo */}
      <div className="absolute inset-x-0 top-0 h-[22px]" style={{ background: `repeating-linear-gradient(90deg, #FFE600 0 10px, #F5B301 10px 20px)` }} />
      <div className="absolute inset-x-0 bottom-0 h-[22px]" style={{ background: `repeating-linear-gradient(90deg, #FFE600 0 10px, #F5B301 10px 20px)` }} />
      <div
        className="absolute inset-0"
        style={{ background: "repeating-linear-gradient(135deg, rgba(255,255,255,0.08) 0 14px, transparent 14px 28px)" }}
      />
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
        <span className="text-[120px] leading-none" style={{ color: PALM.yellow, ...outlinedText(5, 7) }}>
          ?
        </span>
        <span className="text-[30px] uppercase italic leading-none" style={{ color: PALM.white, ...outlinedText(3, 4) }}>
          Mystery
        </span>
        <span className="text-[20px] uppercase leading-none tracking-[0.2em]" style={{ color: PALM.yellow }}>
          Ohara
        </span>
      </div>
    </div>
  );
}

function CardBack() {
  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center gap-2"
      style={{ background: "radial-gradient(circle at 50% 40%, #3B0764 0%, #1E0538 70%)", border: `8px solid ${PALM.ink}` }}
    >
      <span className="text-[96px] leading-none" style={{ color: PALM.yellow, ...outlinedText(4, 6) }}>
        ?
      </span>
      <span className="text-[22px] uppercase tracking-[0.25em]" style={{ color: PALM.white }}>
        Ohara
      </span>
    </div>
  );
}

/** Alto del tablerito en la columna de la zona segura. */
export const MYSTERY_BOARD_H = 66;

/** Tablerito del pool (live 24/7): cuántos quedan y cuántos hits siguen dentro. */
export function MysteryBoardStrip({ board, width, className }: { board: Board; width: number; className?: string }) {
  return (
    <div className={`flex shrink-0 items-center gap-2 ${className ?? ""}`} style={{ width, height: MYSTERY_BOARD_H - 8 }}>
      <div
        className="flex min-w-0 flex-1 items-center gap-3 rounded-[18px] px-4 py-2"
        style={{ background: PALM.ink, boxShadow: stickerShadow(6) }}
      >
        <span
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[30px] leading-none"
          style={{ background: "#7C3AED", color: PALM.yellow, boxShadow: `0 0 0 3px ${PALM.white}` }}
        >
          ?
        </span>
        <span className="flex min-w-0 flex-col leading-none">
          <span className="truncate text-[22px] uppercase italic" style={{ color: PALM.lime }}>
            {board.name}
          </span>
          <span className="text-[17px] uppercase" style={{ color: PALM.white }}>
            ${board.priceMxn.toLocaleString("es-MX")} · 1 carta real
          </span>
        </span>
        <span className="ml-auto flex shrink-0 flex-col items-end leading-none">
          <span className="text-[30px]" style={{ color: board.remaining ? PALM.yellow : PALM.red }}>
            {board.remaining ? board.remaining : "¡Agotado!"}
          </span>
          {board.remaining ? (
            <span className="text-[14px] uppercase" style={{ color: PALM.white }}>
              quedan
            </span>
          ) : null}
        </span>
      </div>
      {board.remaining && board.hitsLeft ? (
        <div
          className="flex shrink-0 flex-col items-center rounded-[18px] px-3 py-1.5 leading-none"
          style={{ background: PALM.red, boxShadow: stickerShadow(6) }}
        >
          <span className="text-[28px]" style={{ color: PALM.white, ...outlinedText(2, 3) }}>
            🔥{board.hitsLeft}
          </span>
          <span className="text-[13px] uppercase" style={{ color: PALM.white }}>
            hits dentro
          </span>
        </div>
      ) : null}
    </div>
  );
}

function MysteryKeyframes({ tl }: { tl: Timeline }) {
  const { T, P, BURST, FLIP, TIER, OUT } = tl;
  // 4 decimales y «antes» = 40 ms antes: con 2 decimales, en un sobre largo
  // (videos, ~21 s) «1 ms antes» y «el momento» caían en el mismo % y la carta
  // se iba apareciendo desde el inicio de la escena.
  const at = (ms: number) => `${Math.min(100, Math.max(0, (ms / T) * 100)).toFixed(4)}%`;
  // «¿Qué saldrá…?» entre que entra el letrero y el estallido (si cabe).
  const sIn = Math.min(700, Math.max(0, BURST - 1300));
  const suspense =
    BURST < 700
      ? `0%, 100% { opacity: 0; }`
      : `0%, ${at(sIn)} { opacity: 0; transform: translateX(30px); }
        ${at(sIn + 300)} { opacity: 1; transform: none; }
        ${at(sIn + 300 + (BURST - 400 - sIn) * 0.4)} { transform: scale(1.06); }
        ${at(sIn + 300 + (BURST - 400 - sIn) * 0.7)} { transform: scale(1); }
        ${at(BURST - 100)} { opacity: 1; transform: scale(1.1); }
        ${at(BURST)}, 100% { opacity: 0; transform: scale(1.2); }`;
  return (
    <style>{`
      @keyframes mr-header {
        0% { opacity: 0; transform: translateY(40px) scale(.8); }
        ${at(450)} { opacity: 1; transform: translateY(-4px) scale(1.04); }
        ${at(650)} { opacity: 1; transform: none; }
        ${at(OUT)} { opacity: 1; transform: none; }
        100% { opacity: 0; transform: translateY(30px); }
      }
      @keyframes mr-pack {
        0%, ${at(P)} { opacity: 0; transform: translateY(-380px) rotate(-14deg); }
        ${at(P + 520)} { opacity: 1; transform: translateY(18px) rotate(3deg); }
        ${at(P + 700)} { transform: translateY(0) rotate(0); }
        ${at(P + 1400)} { transform: rotate(-3deg) scale(1.02); }
        ${at(P + 2000)} { transform: rotate(4deg) scale(1.05); }
        ${at(BURST - 60)} { opacity: 1; transform: rotate(-6deg) scale(1.12); }
        ${at(BURST)} { opacity: 0; transform: scale(1.2); }
        100% { opacity: 0; }
      }
      @keyframes mr-shake {
        0% { translate: 0 0; } 25% { translate: -3px 2px; } 50% { translate: 3px -2px; } 75% { translate: -2px -1px; } 100% { translate: 0 0; }
      }
      @keyframes mr-half-top {
        0%, ${at(BURST - 40)} { opacity: 0; transform: none; }
        ${at(BURST)} { opacity: 1; transform: none; }
        ${at(BURST + 700)} { opacity: 0; transform: translate(-50px, -300px) rotate(-38deg); }
        100% { opacity: 0; }
      }
      @keyframes mr-half-bottom {
        0%, ${at(BURST - 40)} { opacity: 0; transform: none; }
        ${at(BURST)} { opacity: 1; transform: none; }
        ${at(BURST + 700)} { opacity: 0; transform: translate(70px, 320px) rotate(30deg); }
        100% { opacity: 0; }
      }
      @keyframes mr-flash {
        0%, ${at(BURST - 40)} { opacity: 0; transform: scale(.2) rotate(0); }
        ${at(BURST + 80)} { opacity: 1; transform: scale(1) rotate(10deg); }
        ${at(BURST + 420)} { opacity: 0; transform: scale(1.5) rotate(25deg); }
        100% { opacity: 0; }
      }
      @keyframes mr-card {
        0%, ${at(FLIP - 40)} { opacity: 0; transform: scale(.3) rotateY(180deg); }
        ${at(FLIP)} { opacity: 1; transform: scale(.55) rotateY(180deg); }
        ${at(FLIP + 650)} { opacity: 1; transform: scale(1.08) rotateY(-12deg); }
        ${at(FLIP + 900)} { opacity: 1; transform: scale(1) rotateY(0); }
        ${at(TIER)} { transform: scale(1); }
        ${at(TIER + 180)} { transform: scale(1.07); }
        ${at(TIER + 380)} { transform: scale(1); }
        ${at(OUT)} { opacity: 1; transform: scale(1); }
        100% { opacity: 0; transform: scale(.85) translateY(20px); }
      }
      @keyframes mr-rays-in {
        0%, ${at(TIER - 40)} { opacity: 0; transform: scale(.2); }
        ${at(TIER + 350)} { opacity: 1; transform: scale(1); }
        ${at(OUT)} { opacity: 1; transform: scale(1); }
        100% { opacity: 0; transform: scale(.6); }
      }
      @keyframes mr-ring-in {
        0%, ${at(TIER - 40)} { opacity: 0; transform: scale(.4); }
        ${at(TIER + 300)} { opacity: 1; transform: scale(1.06); }
        ${at(TIER + 500)} { opacity: 1; transform: scale(1); }
        ${at(OUT)} { opacity: 1; transform: scale(1); }
        100% { opacity: 0; transform: scale(.7); }
      }
      @keyframes mr-spin { to { transform: rotate(360deg); } }
      @keyframes mr-stamp {
        0%, ${at(TIER - 40)} { opacity: 0; transform: scale(2.6) rotate(-16deg); }
        ${at(TIER + 320)} { opacity: 1; transform: scale(.92) rotate(2deg); }
        ${at(TIER + 500)}, 100% { opacity: 1; transform: scale(1) rotate(-4deg); }
      }
      @keyframes mr-suspense {
        ${suspense}
      }
      @keyframes mr-shot {
        0%, ${at(TIER + 1400)} { opacity: 0; transform: scale(.4); }
        ${at(TIER + 1750)} { opacity: 1; transform: scale(1.1); }
        ${at(TIER + 1950)} { opacity: 1; transform: scale(1); }
        ${at(OUT)} { opacity: 1; transform: scale(1); }
        100% { opacity: 0; transform: scale(1); }
      }
      @keyframes mr-shot-pulse {
        0%, 100% { transform: scale(1); }
        50% { transform: scale(1.07); }
      }
      @keyframes mr-info {
        0%, ${at(TIER - 40)} { opacity: 0; transform: translateX(40px) scale(.7); }
        ${at(TIER + 380)} { opacity: 1; transform: none; }
        ${at(OUT)} { opacity: 1; transform: none; }
        100% { opacity: 0; transform: translateY(30px); }
      }
      @keyframes mr-sheen { 0% { transform: translateX(-120%); } 100% { transform: translateX(120%); } }
    `}</style>
  );
}
