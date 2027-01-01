"use client";

import { useEffect, useRef, useState } from "react";
import {
  LIVE_OVERLAY_QUEUE_ANNOUNCE_MS,
  LIVE_OVERLAY_QUEUE_BOARD_PAGE_MS,
  LIVE_OVERLAY_QUEUE_BOARD_PER_PAGE,
  LIVE_OVERLAY_SHOUTOUT_MS,
  type LiveOverlayShoutout,
  type LiveOverlayQueueBoard,
  type LiveOverlayQueueItem,
  type LiveOverlayQueueLane,
  type LiveOverlayQueueAnnounce,
} from "@/lib/live-overlay/types";
import { PALM, SAFE_ZONE, outlinedText, stickerShadow } from "@/components/live-overlay/overlayTheme";
import { playOverlaySfx } from "@/lib/live-overlay/sfx";

/**
 * Fila de órdenes del stream en el overlay (quién sigue para abrir su sobre).
 *
 *   mini  → franja de una línea arriba o abajo del escenario: AHORA @juan · SIGUE 👑@maria · FILA 7
 *   (se despacha por orden completa: no hay "sobre 1/3")
 *   lista → columna a un lado del escenario: AHORA grande + los siguientes numerados
 *   avatares → columna angosta a un lado, solo las fotos (sin nombres), numeradas
 *   carrusel → franja hasta arriba de la zona segura: los 3 primeros fijos y TODA la demás fila corriendo de
 *              derecha a izquierda (fotos numeradas)
 *   (la columna va a la izquierda o a la derecha — `queue.side` — y la franja
 *   mini arriba o abajo del escenario — `queue.strip` —)
 *   aviso → tarjeta grande ~3 s en el centro: ¡TU TURNO! / PREPÁRATE / ¡HIT! / VIP SE ADELANTA
 *   tablero → TODA la fila en páginas (2 × 8) para que la gente vea cuándo le toca
 *
 * Las vistas se ocultan solas si la fila está vacía. Datos: state.orderQueue
 * (se arma al leer desde LiveStreamOrder; ver lib/live-stream/orderQueue.ts).
 *
 * CHROMA: el lienzo es magenta #FF00FF — nada de rosas/morados; VIP va en
 * amarillo, el resto en tinta + lima como el resto del HUD.
 *
 * Las mismas piezas pintan la fila de FICHAS (quién sigue para jugar): cambia su `look` (letrero, color naranja y cuántas
 * fichas tiene cada quien), y el TOP DE SOBRES (quién lleva más en este live, de mayor a menor, en azul). Dónde cae cada una:
 * lib/live-overlay/queueLanes.ts.
 */

/** Cómo se presenta cada fila. */
export type QueueLook = {
  label: string;
  accent: string;
  /** El letrero del primero. */
  first: string;
  /** Lo que dice el tablero completo de cuántos hay. */
  unit: [one: string, many: string];
  /** Cada quien con cuántas tiene (×2, ×3…). */
  counts?: boolean;
  /** Junto al letrero, en lugar de cuánta gente hay («Top sobres»: con un número parecería cuántos sobres son). */
  title?: string;
  /** Cómo se llama el segundo en la franja mini. */
  then: string;
  /** Lo que pregunta el tablero completo. */
  ask: string;
};
/** Naranja: lejos del magenta del chroma y distinto de los niveles (rojo, cian, amarillo) y del lima de las compras. */
const TICKET = "#FF9A1F";
/** Azul: ni el cian del Yonko ni nada que tire a morado. */
const PACK = "#5AA2FF";
export const PURCHASES_LOOK: QueueLook = { label: "Fila", accent: PALM.lime, first: "Ahora", unit: ["orden", "órdenes"], then: "sigue", ask: "¿Cuándo me toca?" };
export const FICHAS_LOOK: QueueLook = { label: "Fichas", accent: TICKET, first: "Sigue", unit: ["persona", "personas"], counts: true, then: "sigue", ask: "¿Cuándo me toca?" };
export const SOBRES_LOOK: QueueLook = { label: "Top", title: "sobres", accent: PACK, first: "Lleva más", unit: ["persona", "personas"], counts: true, then: "2.º", ask: "¿Quién lleva más?" };

export const QUEUE_STRIP_H = 46;
export const QUEUE_LIST_W = 172;
export const QUEUE_AVATARS_W = 72;

const VIP = PALM.yellow;
/**
 * Cada nivel con su color (dueño 2026-12-21): Rey de los Piratas = rojo ☠️, Yonko = cian ⚔️, VIP = amarillo 👑.
 * Nada de rosas/morados (chroma magenta).
 */
const KING = PALM.red;
const YONKO = "#2EE6FF";
type Tiered = { vip: boolean; rank?: "king" | "yonko" | null };
const tierColor = (x: Tiered): string | null => (x.rank === "king" ? KING : x.rank === "yonko" ? YONKO : x.vip ? VIP : null);
const tierIcon = (x: Tiered): string => (x.rank === "king" ? "☠️ " : x.rank === "yonko" ? "⚔️ " : x.vip ? "👑 " : "");
const tiered = (x: Tiered) => tierColor(x) !== null;

const QUEUE_KEYFRAMES = `
@keyframes overlay-queue-in {
  0% { opacity: 0; transform: translateX(-18px) scale(0.96); }
  100% { opacity: 1; transform: translateX(0) scale(1); }
}
@keyframes overlay-queue-in-right {
  0% { opacity: 0; transform: translateX(18px) scale(0.96); }
  100% { opacity: 1; transform: translateX(0) scale(1); }
}
@keyframes overlay-queue-vip {
  0% { opacity: 0; transform: translateX(-18px) scale(0.96); box-shadow: 0 0 0 0 rgba(255,230,0,0); }
  35% { opacity: 1; transform: translateX(0) scale(1.04); box-shadow: 0 0 0 6px rgba(255,230,0,0.85); }
  100% { opacity: 1; transform: scale(1); box-shadow: 0 0 0 0 rgba(255,230,0,0); }
}
@keyframes overlay-queue-board-in {
  0% { opacity: 0; transform: scale(0.92); }
  100% { opacity: 1; transform: scale(1); }
}
@keyframes overlay-queue-page-in {
  0% { opacity: 0; transform: translateY(10px); }
  100% { opacity: 1; transform: translateY(0); }
}
@keyframes overlay-queue-page-bar {
  0% { transform: scaleX(0); }
  100% { transform: scaleX(1); }
}
@keyframes overlay-queue-announce {
  0% { opacity: 0; transform: scale(0.6) rotate(-6deg); }
  12% { opacity: 1; transform: scale(1.06) rotate(-2deg); }
  20% { transform: scale(1) rotate(-2deg); }
  88% { opacity: 1; transform: scale(1) rotate(-2deg); }
  100% { opacity: 0; transform: scale(0.92) rotate(-2deg); }
}
`;

export function QueueKeyframes() {
  return <style>{QUEUE_KEYFRAMES}</style>;
}

function QueueAvatar({
  item,
  size,
  ring,
  outline,
}: {
  item: { username: string; avatarUrl: string | null };
  size: number;
  ring: string;
  /** Contorno extra por fuera del aro (para que se lea sin panel detrás). */
  outline?: string;
}) {
  const style = {
    width: size,
    height: size,
    boxShadow: outline ? `0 0 0 3px ${ring}, 0 0 0 5px ${outline}, 3px 4px 0 5px ${outline}` : `0 0 0 3px ${ring}`,
  };
  if (item.avatarUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={item.avatarUrl} alt="" className="shrink-0 rounded-full object-cover" style={style} />;
  }
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full uppercase leading-none"
      style={{ ...style, background: PALM.white, color: PALM.ink, fontSize: size * 0.5 }}
    >
      {item.username.replace(/^@/, "").slice(0, 1)}
    </span>
  );
}

const handle = (username: string) => (username.startsWith("@") ? username : `@${username}`);

/** «×3»: cuántas fichas tiene (o cuántos sobres lleva). En todas las vistas y también con una (dueño 2026-12-29: «no veo cuántas fichas tiene cada persona»). */
function Times({ item, look, size, color, className = "ml-auto" }: { item: LiveOverlayQueueItem; look: QueueLook; size: number; color?: string; className?: string }) {
  if (!look.counts) return null;
  return (
    <span className={`${className} shrink-0 leading-none tabular-nums`} style={{ fontSize: size, color: color ?? look.accent }}>
      ×{item.quantity}
    </span>
  );
}
/** Lo mismo sobre una foto: etiqueta cuadrada del color de la fila, para que no se confunda con el lugar (círculo). */
function TimesTag({ item, look, className }: { item: LiveOverlayQueueItem; look: QueueLook; className: string }) {
  if (!look.counts) return null;
  return (
    <span
      className={`${className} absolute grid h-[17px] place-items-center rounded-[5px] px-1 text-[13px] leading-none tabular-nums`}
      style={{ background: look.accent, color: PALM.ink, boxShadow: `0 0 0 2px ${PALM.ink}` }}
    >
      ×{item.quantity}
    </span>
  );
}


// ─── Mini: franja de una línea ────────────────────────────────────────────

export function QueueStrip({ queue, width, look = PURCHASES_LOOK }: { queue: LiveOverlayQueueLane; width: number; look?: QueueLook }) {
  const current = queue.current;
  if (!current) return null;
  const following = queue.next[0] ?? null;
  return (
    <div
      className="flex shrink-0 items-center gap-2 rounded-2xl border-[4px] pl-1.5 pr-2 [animation:overlay-queue-in_0.4s_ease-out]"
      style={{ width, height: QUEUE_STRIP_H, background: PALM.ink, borderColor: PALM.ink, boxShadow: stickerShadow(5) }}
    >
      {/* Ahora */}
      <div key={current.orderId} className="flex min-w-0 flex-1 items-center gap-2 [animation:overlay-queue-in_0.45s_ease-out]">
        <QueueAvatar item={current} size={28} ring={tierColor(current) ?? look.accent} />
        <span className="min-w-0 truncate text-[21px] leading-none" style={{ color: tierColor(current) ?? PALM.white }}>
          {tierIcon(current)}
          {handle(current.username)}
        </span>
        <Times item={current} look={look} size={18} className="" />
      </div>

      {/* Sigue */}
      {following ? (
        <div key={following.orderId} className="flex min-w-0 max-w-[42%] items-center gap-1.5 [animation:overlay-queue-in_0.45s_ease-out]">
          <span className="shrink-0 text-[13px] uppercase leading-none tracking-wide" style={{ color: "rgba(255,255,255,0.55)" }}>
            {look.then}
          </span>
          <span className="min-w-0 truncate text-[17px] leading-none" style={{ color: tierColor(following) ?? PALM.white }}>
            {tierIcon(following)}
            {handle(following.username)}
          </span>
          <Times item={following} look={look} size={15} className="" />
        </div>
      ) : null}

      {/* Cuántos hay */}
      <span
        className="flex shrink-0 items-baseline gap-1 rounded-lg px-1.5 py-1 leading-none"
        style={{ background: "rgba(255,255,255,0.12)", color: PALM.white }}
      >
        <span className="text-[11px] uppercase tracking-wide" style={{ color: look.counts ? look.accent : "rgba(255,255,255,0.6)" }}>
          {look.label}
        </span>
        <span className="text-[17px] tabular-nums">{look.title ?? queue.total}</span>
      </span>
    </div>
  );
}

// ─── Lista lateral ────────────────────────────────────────────────────────

const LIST_PAD = 8;
const LIST_HEAD_H = 24;
const LIST_CURRENT_H = 78;
const LIST_ROW_H = 30;
const LIST_MORE_H = 22;

/** Posición de la columna: pegada a la izquierda, o a la derecha dejando el aire de la sombra. */
const columnPlacement = (side: LiveOverlayQueueLane["side"], rightInset: number) =>
  side === "right"
    ? { className: "absolute inset-y-0 [animation:overlay-queue-in-right_0.4s_ease-out]", style: { right: rightInset } }
    : { className: "absolute inset-y-0 left-0 [animation:overlay-queue-in_0.4s_ease-out]", style: {} };

export function QueueList({
  queue,
  height,
  look = PURCHASES_LOOK,
  rightInset = 0,
}: {
  queue: LiveOverlayQueueLane;
  height: number;
  look?: QueueLook;
  /** Separación del borde derecho cuando va a la derecha (la sombra del sticker). */
  rightInset?: number;
}) {
  const current = queue.current;
  if (!current) return null;
  const inner = height - LIST_PAD * 2 - 8 - LIST_HEAD_H - LIST_CURRENT_H - 6;
  // Filas que caben; si no caben todas, deja espacio para "+N más".
  const fitAll = Math.floor(inner / LIST_ROW_H);
  const shown = queue.next.length <= fitAll ? queue.next : queue.next.slice(0, Math.max(0, Math.floor((inner - LIST_MORE_H) / LIST_ROW_H)));
  const hidden = queue.total - 1 - shown.length;
  const place = columnPlacement(queue.side, rightInset);
  return (
    <div
      className={`${place.className} flex flex-col overflow-hidden rounded-2xl border-[4px]`}
      style={{
        ...place.style,
        width: QUEUE_LIST_W,
        maxHeight: height,
        padding: LIST_PAD,
        background: PALM.ink,
        borderColor: PALM.ink,
        boxShadow: stickerShadow(5),
      }}
    >
      <div className="flex shrink-0 items-baseline justify-between" style={{ height: LIST_HEAD_H }}>
        <span className="text-[18px] uppercase leading-none tracking-wide" style={{ color: look.accent }}>
          {look.label}
        </span>
        <span className="text-[15px] leading-none tabular-nums" style={{ color: "rgba(255,255,255,0.7)" }}>
          {look.title ?? queue.total}
          {queue.vipCount && !look.title ? <span style={{ color: VIP }}> · 👑{queue.vipCount}</span> : null}
        </span>
      </div>

      {/* Ahora */}
      <div
        key={current.orderId}
        className="flex shrink-0 flex-col justify-center gap-1 rounded-xl px-2 [animation:overlay-queue-in_0.45s_ease-out]"
        style={{ height: LIST_CURRENT_H, background: tierColor(current) ?? look.accent, color: PALM.ink }}
      >
        <span className="text-[12px] uppercase leading-none tracking-wide opacity-70">{look.first}</span>
        <div className="flex min-w-0 items-center gap-2">
          <QueueAvatar item={current} size={30} ring={PALM.ink} />
          <span className="min-w-0 truncate text-[19px] leading-none">
            {tierIcon(current)}
            {handle(current.username)}
          </span>
        </div>
        <span className="truncate text-[13px] leading-none">{current.productName}</span>
      </div>

      {/* Siguientes */}
      <ol className="mt-1.5 flex min-h-0 flex-col">
        {shown.map((item, index) => (
          <li
            key={item.orderId}
            className={`flex shrink-0 items-center gap-1.5 rounded-lg px-1 ${
              tiered(item) ? "[animation:overlay-queue-vip_1.2s_ease-out]" : "[animation:overlay-queue-in_0.4s_ease-out]"
            }`}
            style={{ height: LIST_ROW_H }}
          >
            <span
              className="grid h-[20px] w-[20px] shrink-0 place-items-center rounded-full text-[13px] leading-none tabular-nums"
              style={{ background: tierColor(item) ?? PALM.white, color: PALM.ink }}
            >
              {index + 2}
            </span>
            <span className="min-w-0 truncate text-[16px] leading-none" style={{ color: tierColor(item) ?? PALM.white }}>
              {tierIcon(item)}
              {handle(item.username)}
            </span>
            <Times item={item} look={look} size={14} />
          </li>
        ))}
      </ol>
      {hidden > 0 ? (
        <span className="mt-auto shrink-0 pt-1 text-center text-[14px] leading-none" style={{ color: "rgba(255,255,255,0.6)", height: LIST_MORE_H }}>
          + {hidden} más
        </span>
      ) : null}
    </div>
  );
}

// ─── Columna de avatares (sin nombres) ────────────────────────────────────

const AV_PAD = 6;
const AV_HEAD_H = 22;
const AV_CURRENT = 52;
const AV_CURRENT_H = AV_CURRENT + 8;
const AV_ROW = 38;
const AV_ROW_H = 46;
const AV_MORE_H = 22;

/** «Compras» y «Fichas» no caben en un renglón con el número: van arriba y abajo. */
const AV_TALL_HEAD_H = 38;

export function QueueAvatars({
  queue,
  height,
  look = PURCHASES_LOOK,
  rightInset = 0,
}: {
  queue: LiveOverlayQueueLane;
  height: number;
  look?: QueueLook;
  rightInset?: number;
}) {
  const current = queue.current;
  if (!current) return null;
  const tall = look.label.length > 4 || Boolean(look.title);
  const headH = tall ? AV_TALL_HEAD_H : AV_HEAD_H;
  const inner = height - AV_PAD * 2 - 8 - headH - AV_CURRENT_H - 6;
  const fitAll = Math.floor(inner / AV_ROW_H);
  const shown = queue.next.length <= fitAll ? queue.next : queue.next.slice(0, Math.max(0, Math.floor((inner - AV_MORE_H) / AV_ROW_H)));
  const hidden = queue.total - 1 - shown.length;
  const place = columnPlacement(queue.side, rightInset);
  return (
    // Sin panel: solo las fotos (con contorno) flotando sobre el stream. Nada de
    // fondos semitransparentes: sobre el chroma magenta saldrían morados.
    <div
      className={`${place.className} flex flex-col items-center`}
      style={{ ...place.style, width: QUEUE_AVATARS_W, maxHeight: height, padding: AV_PAD }}
    >
      <div
        className={`mb-1 flex shrink-0 px-2 leading-none ${tall ? "flex-col items-center gap-0.5 rounded-xl" : "items-baseline gap-1 rounded-full"}`}
        style={{ height: headH - 4, paddingTop: 3, background: PALM.ink, boxShadow: stickerShadow(3) }}
      >
        <span className={`uppercase tracking-wide ${tall ? "text-[11px]" : "text-[13px]"}`} style={{ color: look.accent }}>
          {look.label}
        </span>
        <span className="text-[15px] tabular-nums" style={{ color: PALM.white }}>
          {look.title ?? queue.total}
        </span>
      </div>

      {/* Ahora: foto grande + ficha del sobre */}
      <div
        key={current.orderId}
        className="relative flex shrink-0 justify-center pt-0.5 [animation:overlay-queue-in_0.45s_ease-out]"
        style={{ height: AV_CURRENT_H, width: "100%" }}
      >
        <QueueAvatar item={current} size={AV_CURRENT} ring={tierColor(current) ?? look.accent} outline={PALM.ink} />
        {tiered(current) ? (
          <span className="absolute -top-1 right-0 text-[16px] leading-none" aria-hidden>
            {tierIcon(current).trim()}
          </span>
        ) : null}
        <TimesTag item={current} look={look} className="bottom-1 right-0" />
      </div>

      {/* Siguientes */}
      <ol className="mt-1.5 flex min-h-0 flex-col items-center">
        {shown.map((item, index) => (
          <li
            key={item.orderId}
            className={`relative grid shrink-0 place-items-center rounded-full ${
              tiered(item) ? "[animation:overlay-queue-vip_1.2s_ease-out]" : "[animation:overlay-queue-in_0.4s_ease-out]"
            }`}
            style={{ height: AV_ROW_H, width: AV_ROW + 8 }}
          >
            <QueueAvatar item={item} size={AV_ROW} ring={tierColor(item) ?? PALM.white} outline={PALM.ink} />
            <span
              className="absolute bottom-0.5 right-0 grid h-[17px] min-w-[17px] place-items-center rounded-full px-0.5 text-[11px] leading-none tabular-nums"
              style={{ background: tierColor(item) ?? PALM.white, color: PALM.ink, boxShadow: `0 0 0 2px ${PALM.ink}` }}
            >
              {index + 2}
            </span>
            <TimesTag item={item} look={look} className="-right-2 top-0" />
          </li>
        ))}
      </ol>
      {hidden > 0 ? (
        <span
          className="mt-1 shrink-0 rounded-full px-2 py-1 text-center text-[14px] leading-none tabular-nums"
          style={{ background: PALM.ink, color: PALM.white, boxShadow: stickerShadow(3) }}
        >
          +{hidden}
        </span>
      ) : null}
    </div>
  );
}

// ─── Carrusel: toda la fila de izquierda a derecha, hasta arriba ─────────
//
// Dueño 2026-12-22: «los primeros 3 estáticos y los demás en carrusel súper smooth de derecha a izquierda, con todo y su
// número». Los 3 primeros quedan fijos a la izquierda; el resto corre en una banda sin fin (dos copias seguidas). El
// movimiento es por cuadro (requestAnimationFrame, transform directo, sin re-render de React): al cambiar la fila NO se
// reinicia y, cuando el primero de la banda pasa a los fijos (se despachó a alguien), la banda se recorre un lugar para
// que nadie brinque. Todo va sobre la tinta (nada semitransparente sobre el chroma).

export const QUEUE_CAROUSEL_H = 58;
const CAR_STATIC = 3;
const CAR_HEAD = 36;
/** Con «Compras» o «Fichas» en lugar de «Fila»: las dos igual de anchas, para que las fotos queden alineadas. */
const CAR_WIDE_HEAD = 54;
const CAR_AV = 34;
const CAR_SLOT = 46;
/** Con cuántas tiene cada quien: más aire, para que la etiqueta no tape la foto. */
const CAR_WIDE_SLOT = 58;
/** Velocidad de la banda (px por segundo del lienzo): lenta para que se alcance a leer el número. */
const CAR_SPEED = 26;

function CarouselSlot({ item, position, size, ring, look }: { item: LiveOverlayQueueItem; position: number; size: number; ring: string; look: QueueLook }) {
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: look.counts ? CAR_WIDE_SLOT : CAR_SLOT, height: QUEUE_CAROUSEL_H - 8 }}>
      <QueueAvatar item={item} size={size} ring={ring} />
      {tiered(item) ? (
        <span className={`absolute -top-0.5 text-[13px] leading-none ${look.counts ? "left-1.5" : "left-0"}`} aria-hidden>
          {tierIcon(item).trim()}
        </span>
      ) : null}
      <span
        className="absolute bottom-0 right-0.5 grid h-[17px] min-w-[17px] place-items-center rounded-full px-1 text-[11px] leading-none tabular-nums"
        style={{ background: ring, color: PALM.ink, boxShadow: `0 0 0 2px ${PALM.ink}` }}
      >
        {position}
      </span>
      <TimesTag item={item} look={look} className="right-0 top-0" />
    </span>
  );
}

export function QueueCarousel({ queue, width, look = PURCHASES_LOOK }: { queue: LiveOverlayQueueLane; width: number; look?: QueueLook }) {
  const current = queue.current;
  const all = queue.full.length ? queue.full : current ? [current, ...queue.next] : [];
  const fixed = all.slice(0, CAR_STATIC);
  const rolling = all.slice(CAR_STATIC);

  // Ancho de la banda: lo que sobra después del contador y los 3 fijos.
  const inner = width - 8 - 10;
  const headW = look.label.length > 4 || look.title ? CAR_WIDE_HEAD : CAR_HEAD;
  const slotW = look.counts ? CAR_WIDE_SLOT : CAR_SLOT;
  const laneW = Math.max(0, inner - headW - 6 - CAR_STATIC * slotW - 10);
  const copyW = rolling.length * slotW;
  const moving = copyW > laneW;

  const trackRef = useRef<HTMLDivElement | null>(null);
  const offset = useRef(0);
  const firstRolling = useRef<number | null>(null);
  const copyWRef = useRef(copyW);

  // Se despachó al de adelante: el primero de la banda pasó a los fijos → recorrer un lugar (nadie brinca).
  const rollingIds = rolling.map((item) => item.orderId);
  const prevIds = useRef<number[]>([]);
  if (rollingIds[0] !== firstRolling.current) {
    const prev = prevIds.current;
    if (prev.length > 1 && rollingIds[0] === prev[1]) offset.current -= slotW;
    firstRolling.current = rollingIds[0] ?? null;
  }
  prevIds.current = rollingIds;
  copyWRef.current = copyW;

  useEffect(() => {
    if (!moving) {
      offset.current = 0;
      if (trackRef.current) trackRef.current.style.transform = "translate3d(0,0,0)";
      return;
    }
    let raf = 0;
    let last = performance.now();
    const step = (t: number) => {
      // Tope de 100 ms por cuadro: si OBS se congela un rato, la banda no pega un salto.
      const dt = Math.min(100, t - last) / 1000;
      last = t;
      const w = copyWRef.current;
      if (w > 0) {
        offset.current = (((offset.current + CAR_SPEED * dt) % w) + w) % w;
        if (trackRef.current) trackRef.current.style.transform = `translate3d(${-offset.current}px,0,0)`;
      }
      raf = window.requestAnimationFrame(step);
    };
    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [moving]);

  if (!current) return null;
  const ringOf = (item: LiveOverlayQueueItem, position: number) => tierColor(item) ?? (position === 1 ? look.accent : PALM.white);
  const copy = (suffix: string) =>
    rolling.map((item, index) => (
      <CarouselSlot
        key={`${item.orderId}${suffix}`}
        item={item}
        position={CAR_STATIC + index + 1}
        size={CAR_AV}
        ring={ringOf(item, CAR_STATIC + index + 1)}
        look={look}
      />
    ));

  return (
    <div
      className="flex shrink-0 items-center overflow-hidden rounded-2xl border-[4px] pl-1.5 pr-1 [animation:overlay-queue-in_0.4s_ease-out]"
      style={{ width, height: QUEUE_CAROUSEL_H, background: PALM.ink, borderColor: PALM.ink, boxShadow: stickerShadow(5) }}
    >
      {/* Cuántos hay */}
      <span className="flex shrink-0 flex-col items-center justify-center leading-none" style={{ width: headW }}>
        <span className="text-[11px] uppercase tracking-wide" style={{ color: look.accent }}>
          {look.label}
        </span>
        <span className={`mt-0.5 tabular-nums ${look.title ? "text-[15px]" : "text-[18px]"}`} style={{ color: PALM.white }}>
          {look.title ?? queue.total}
        </span>
      </span>

      {/* Los 3 primeros: fijos */}
      <div className="ml-1.5 flex shrink-0 items-center">
        {fixed.map((item, index) => (
          <span
            key={item.orderId}
            className={tiered(item) ? "[animation:overlay-queue-vip_1.2s_ease-out]" : "[animation:overlay-queue-in_0.4s_ease-out]"}
          >
            <CarouselSlot item={item} position={index + 1} size={index === 0 ? 42 : 38} ring={ringOf(item, index + 1)} look={look} />
          </span>
        ))}
      </div>

      {/* Los demás: banda sin fin de derecha a izquierda */}
      {rolling.length ? (
        <div className="relative ml-2 h-full min-w-0 flex-1 overflow-hidden">
          <span className="absolute inset-y-2 left-0 z-[1] w-[3px] rounded-full" style={{ background: "rgba(255,255,255,0.28)" }} />
          <div ref={trackRef} className="flex h-full items-center pl-2 will-change-transform" style={{ width: "max-content" }}>
            {copy("")}
            {moving ? copy("-b") : null}
          </div>
          {moving ? (
            <>
              {/* Orillas que se desvanecen EN la tinta (opacas sobre el fondo negro, nunca sobre el chroma). */}
              <span className="pointer-events-none absolute inset-y-0 left-[3px] z-[1] w-5" style={{ background: `linear-gradient(90deg, ${PALM.ink}, rgba(14,14,14,0))` }} />
              <span className="pointer-events-none absolute inset-y-0 right-0 z-[1] w-6" style={{ background: `linear-gradient(270deg, ${PALM.ink}, rgba(14,14,14,0))` }} />
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

// ─── Aviso grande (unos segundos) ─────────────────────────────────────────

const ANNOUNCE_STYLE: Record<
  LiveOverlayQueueAnnounce["kind"],
  { title: string; background: string; color: string; sfx: string }
> = {
  turn: { title: "¡Tu turno!", background: PALM.lime, color: PALM.ink, sfx: "ding" },
  next: { title: "Prepárate", background: PALM.white, color: PALM.ink, sfx: "pop" },
  hit: { title: "¡Hit! 🔥", background: PALM.red, color: PALM.white, sfx: "levelup" },
  vip: { title: "👑 VIP se adelanta", background: VIP, color: PALM.ink, sfx: "coin" },
};

/**
 * Muestra cada aviso una sola vez (por id) y solo si es reciente: un aviso
 * viejo no se repite al recargar OBS. `onHit` lanza el confeti del ¡Hit!.
 */
export function useQueueAnnounce(announce: LiveOverlayQueueAnnounce | null | undefined, onHit: () => void) {
  const [shown, setShown] = useState<LiveOverlayQueueAnnounce | null>(null);
  const seen = useRef<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const onHitRef = useRef(onHit);
  onHitRef.current = onHit;

  useEffect(() => {
    if (!announce || announce.id === seen.current) return;
    seen.current = announce.id;
    const age = Date.now() - Date.parse(announce.at);
    if (!(age <= LIVE_OVERLAY_QUEUE_ANNOUNCE_MS + 4000)) return;
    setShown(announce);
    playOverlaySfx(ANNOUNCE_STYLE[announce.kind]?.sfx ?? "ding");
    if (announce.kind === "hit") onHitRef.current();
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setShown(null), LIVE_OVERLAY_QUEUE_ANNOUNCE_MS);
  }, [announce]);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  return shown;
}

export function QueueAnnounceCard({ announce, className = "" }: { announce: LiveOverlayQueueAnnounce; className?: string }) {
  const base = ANNOUNCE_STYLE[announce.kind] ?? ANNOUNCE_STYLE.turn;
  // «Se adelanta» del Rey o de un Yonko: su título y su color (no el del VIP).
  const style =
    announce.kind === "vip" && announce.rank
      ? {
          ...base,
          title: announce.rank === "king" ? "☠️ El Rey se adelanta" : "⚔️ Yonko se adelanta",
          background: announce.rank === "king" ? KING : YONKO,
        }
      : base;
  return (
    // Centrada en la zona segura: lo de abajo lo tapa el chat de Palmstreet.
    <div
      className={`${className} pointer-events-none absolute z-[56] flex items-center justify-center`}
      style={{ left: SAFE_ZONE.left, top: SAFE_ZONE.top, width: SAFE_ZONE.width, height: SAFE_ZONE.height }}
    >
      <div
        key={announce.id}
        className="flex max-w-full flex-col items-center gap-2.5 rounded-[26px] border-[5px] px-8 pb-5 pt-5 text-center"
        style={{
          background: PALM.ink,
          borderColor: PALM.ink,
          boxShadow: stickerShadow(10),
          animation: `overlay-queue-announce ${LIVE_OVERLAY_QUEUE_ANNOUNCE_MS}ms cubic-bezier(0.34,1.4,0.5,1) forwards`,
        }}
      >
        <span
          className="-skew-x-6 rounded-2xl border-[4px] px-4 py-1.5 text-[38px] uppercase leading-none"
          style={{ background: style.background, color: style.color, borderColor: PALM.white }}
        >
          {style.title}
        </span>
        <QueueAvatar item={announce} size={84} ring={tierColor(announce) ?? PALM.white} />
        <span
          className="max-w-full truncate text-[46px] leading-tight"
          style={{ color: tierColor(announce) ?? PALM.white, ...outlinedText(3, 4) }}
        >
          {handle(announce.username)}
        </span>
        {announce.detail ? (
          <span className="max-w-full truncate text-[22px] uppercase leading-none tracking-wide" style={{ color: PALM.lime }}>
            {announce.detail}
          </span>
        ) : null}
      </div>
    </div>
  );
}

// ─── Agradecimientos: suscripción / propina ───────────────────────────────

/** Solo se muestran si llegaron hace poco (recargar OBS no los repite). */
const SHOUTOUT_FRESH_MS = 20_000;

/**
 * Cola de agradecimientos: cada uno una vez (por id), uno por uno, y espera
 * mientras haya aviso de turno o tablero en pantalla (`blocked`). `onShow`
 * lanza el confeti / sonido.
 */
export function useShoutouts(
  list: LiveOverlayShoutout[] | undefined,
  blocked: boolean,
  onShow: (shoutout: LiveOverlayShoutout) => void
) {
  const [shown, setShown] = useState<LiveOverlayShoutout | null>(null);
  const [pending, setPending] = useState(0);
  const seen = useRef<Set<string>>(new Set());
  const queue = useRef<LiveOverlayShoutout[]>([]);
  const timer = useRef<number | undefined>(undefined);
  const onShowRef = useRef(onShow);
  onShowRef.current = onShow;

  useEffect(() => {
    let added = 0;
    for (const item of list ?? []) {
      if (seen.current.has(item.id)) continue;
      seen.current.add(item.id);
      if (Date.now() - Date.parse(item.at) <= SHOUTOUT_FRESH_MS) {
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
    onShowRef.current(next);
    playOverlaySfx(next.kind === "sub" ? "levelup" : next.kind === "trade" ? "ding" : "coin");
    timer.current = window.setTimeout(() => setShown(null), LIVE_OVERLAY_SHOUTOUT_MS);
  }, [shown, blocked, pending]);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  return shown;
}

const formatTip = (amount: number) =>
  `$${amount.toLocaleString("es-MX", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export function ShoutoutCard({ shoutout, className = "" }: { shoutout: LiveOverlayShoutout; className?: string }) {
  if (shoutout.kind === "trade") return <TradeBanner shoutout={shoutout} className={className} />;
  if (shoutout.kind === "link") return <LinkBanner shoutout={shoutout} className={className} />;
  const sub = shoutout.kind === "sub";
  return (
    // Centrada en la zona segura, igual que los avisos de la fila.
    <div
      className={`${className} pointer-events-none absolute z-[56] flex items-center justify-center`}
      style={{ left: SAFE_ZONE.left, top: SAFE_ZONE.top, width: SAFE_ZONE.width, height: SAFE_ZONE.height }}
    >
      <div
        key={shoutout.id}
        className="flex max-w-full flex-col items-center gap-2.5 rounded-[26px] border-[5px] px-8 pb-5 pt-5 text-center"
        style={{
          background: PALM.ink,
          borderColor: PALM.ink,
          boxShadow: stickerShadow(10),
          animation: `overlay-queue-announce ${LIVE_OVERLAY_SHOUTOUT_MS}ms cubic-bezier(0.34,1.4,0.5,1) forwards`,
        }}
      >
        <span
          className="-skew-x-6 rounded-2xl border-[4px] px-4 py-1.5 text-[34px] uppercase leading-none"
          style={{ background: sub ? VIP : PALM.lime, color: PALM.ink, borderColor: PALM.white }}
        >
          {sub ? "⭐ ¡Nuevo suscriptor!" : "💸 ¡Propina!"}
        </span>
        <QueueAvatar item={shoutout} size={84} ring={sub ? VIP : PALM.lime} />
        <span
          className="max-w-full truncate text-[44px] leading-tight"
          style={{ color: sub ? VIP : PALM.white, ...outlinedText(3, 4) }}
        >
          {handle(shoutout.username)}
        </span>
        {sub ? (
          <span className="max-w-full truncate text-[22px] uppercase leading-none tracking-wide" style={{ color: PALM.lime }}>
            👑 {shoutout.plan || "VIP"} · ¡Gracias!
          </span>
        ) : (
          <>
            <span className="text-[56px] leading-none tabular-nums" style={{ color: VIP, ...outlinedText(3, 4) }}>
              {formatTip(shoutout.amount ?? 0)}
            </span>
            <span className="text-[22px] uppercase leading-none tracking-wide" style={{ color: PALM.lime }}>
              ¡Gracias por el apoyo!
            </span>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * Intercambio (/intercambios o «!cambio»): franja chica arriba de la zona segura,
 * unos segundos, para que el dueño se entere en el live. «@a le dio a @b» + cartas.
 */
function TradeBanner({ shoutout, className = "" }: { shoutout: LiveOverlayShoutout; className?: string }) {
  const cards = shoutout.cards ?? [];
  const total = shoutout.cardCount ?? cards.reduce((sum, card) => sum + card.quantity, 0);
  const first = cards[0];
  const label = first
    ? `${first.quantity > 1 ? `${first.quantity}× ` : ""}${first.code}${total > first.quantity ? ` +${total - first.quantity}` : ""}`
    : `${total} carta${total === 1 ? "" : "s"}`;
  return (
    <div
      className={`${className} pointer-events-none absolute z-[56] flex justify-center`}
      style={{ left: SAFE_ZONE.left, top: SAFE_ZONE.top + 8, width: SAFE_ZONE.width }}
    >
      <div
        key={shoutout.id}
        className="flex max-w-full items-center gap-3 rounded-[20px] border-[4px] py-2 pl-2 pr-4"
        style={{
          background: PALM.ink,
          borderColor: PALM.ink,
          boxShadow: stickerShadow(6),
          animation: `overlay-queue-announce ${LIVE_OVERLAY_SHOUTOUT_MS}ms cubic-bezier(0.34,1.4,0.5,1) forwards`,
        }}
      >
        <div className="flex shrink-0 items-center">
          <QueueAvatar item={shoutout} size={46} ring={PALM.lime} />
          <span className="z-10 -mx-1.5 grid h-7 w-7 place-items-center rounded-full text-[16px] leading-none" style={{ background: PALM.lime, color: PALM.ink }}>
            ➜
          </span>
          <QueueAvatar item={{ username: shoutout.to ?? "?", avatarUrl: shoutout.toAvatarUrl ?? null }} size={46} ring={VIP} />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[14px] uppercase leading-none tracking-wide" style={{ color: PALM.lime }}>
            🔁 ¡Intercambio!
          </span>
          <span className="max-w-[300px] truncate text-[22px] leading-none" style={{ color: PALM.white, ...outlinedText(2, 2) }}>
            {handle(shoutout.username)} <span style={{ color: PALM.lime }}>→</span> <span style={{ color: VIP }}>{handle(shoutout.to ?? "?")}</span>
          </span>
          <span className="max-w-[300px] truncate text-[16px] leading-none tabular-nums" style={{ color: PALM.white }}>
            {label}
            {first && total === first.quantity ? <span style={{ opacity: 0.75 }}> · {first.name}</span> : null}
          </span>
        </div>
        {first?.src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={first.src}
            alt=""
            onError={(event) => (event.currentTarget.style.display = "none")}
            className="h-[64px] w-auto shrink-0 rounded-[5px] border-2 object-cover"
            style={{ borderColor: PALM.white }}
          />
        ) : null}
      </div>
    </div>
  );
}

/** Vinculó su Palmstreet con «!cuenta» (/perfil): franja chica arriba de la zona segura con los Berries que ganó. */
function LinkBanner({ shoutout, className = "" }: { shoutout: LiveOverlayShoutout; className?: string }) {
  return (
    <div
      className={`${className} pointer-events-none absolute z-[56] flex justify-center`}
      style={{ left: SAFE_ZONE.left, top: SAFE_ZONE.top + 8, width: SAFE_ZONE.width }}
    >
      <div
        key={shoutout.id}
        className="flex max-w-full items-center gap-3 rounded-[20px] border-[4px] py-2 pl-2 pr-4"
        style={{
          background: PALM.ink,
          borderColor: PALM.ink,
          boxShadow: stickerShadow(6),
          animation: `overlay-queue-announce ${LIVE_OVERLAY_SHOUTOUT_MS}ms cubic-bezier(0.34,1.4,0.5,1) forwards`,
        }}
      >
        <QueueAvatar item={shoutout} size={50} ring={VIP} />
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[14px] uppercase leading-none tracking-wide" style={{ color: PALM.lime }}>
            🔗 ¡Cuenta vinculada!
          </span>
          <span className="max-w-[300px] truncate text-[22px] leading-none" style={{ color: PALM.white, ...outlinedText(2, 2) }}>
            {handle(shoutout.username)}
          </span>
        </div>
        {shoutout.amount ? (
          <span
            className="shrink-0 -skew-x-6 rounded-xl border-[3px] px-2.5 py-1 text-[24px] leading-none tabular-nums"
            style={{ background: VIP, color: PALM.ink, borderColor: PALM.white }}
          >
            +{shoutout.amount.toLocaleString("es-MX")} ฿
          </span>
        ) : null}
      </div>
    </div>
  );
}

// ─── Tablero: toda la fila en páginas ─────────────────────────────────────

/**
 * Cuándo mostrar el tablero: cada lanzamiento (id) una vez, solo si es
 * reciente, durante `durationMs` contados desde que llegó aquí (no depende del
 * reloj del servidor). Se quita antes si el tablero desaparece del estado.
 * Devuelve el tablero visible y la página actual.
 */
export function useQueueBoard(board: LiveOverlayQueueBoard | null | undefined, total: number) {
  const [shown, setShown] = useState<{ board: LiveOverlayQueueBoard; start: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const seen = useRef<string | null>(null);

  useEffect(() => {
    if (!board) {
      setShown(null);
      return;
    }
    if (board.id === seen.current) return;
    seen.current = board.id;
    const age = Date.now() - Date.parse(board.at);
    if (!(age <= board.durationMs + 4000)) return;
    setShown({ board, start: Date.now() });
  }, [board]);

  useEffect(() => {
    if (!shown) return;
    const tick = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= shown.start + shown.board.durationMs) setShown(null);
    }, 250);
    return () => window.clearInterval(tick);
  }, [shown]);

  if (!shown) return null;
  const pages = Math.max(1, Math.ceil(total / LIVE_OVERLAY_QUEUE_BOARD_PER_PAGE));
  const page = Math.floor(Math.max(0, now - shown.start) / LIVE_OVERLAY_QUEUE_BOARD_PAGE_MS) % pages;
  return { id: shown.board.id, of: shown.board.of, page, pages };
}

const BOARD_ROWS = LIVE_OVERLAY_QUEUE_BOARD_PER_PAGE / 2;

export function QueueBoard({
  items,
  total,
  vipCount,
  page,
  pages,
  look = PURCHASES_LOOK,
  className = "",
}: {
  items: LiveOverlayQueueItem[];
  total: number;
  vipCount: number;
  page: number;
  pages: number;
  look?: QueueLook;
  className?: string;
}) {
  const offset = page * LIVE_OVERLAY_QUEUE_BOARD_PER_PAGE;
  const slice = items.slice(offset, offset + LIVE_OVERLAY_QUEUE_BOARD_PER_PAGE);
  return (
    // Ocupa la zona segura (lo de afuera lo tapa la interfaz de Palmstreet).
    <div
      className={`${className} pointer-events-none absolute z-[55]`}
      style={{ left: SAFE_ZONE.left, top: SAFE_ZONE.top, width: SAFE_ZONE.width, height: SAFE_ZONE.height }}
    >
      <div
        className="flex h-full flex-col gap-2 rounded-[24px] border-[5px] p-3 [animation:overlay-queue-board-in_0.35s_cubic-bezier(0.34,1.4,0.5,1)]"
        style={{
          width: SAFE_ZONE.width - 10,
          height: SAFE_ZONE.height - 10,
          background: PALM.ink,
          borderColor: PALM.ink,
          boxShadow: stickerShadow(8),
        }}
      >
        {/* Encabezado */}
        <div className="flex shrink-0 items-center gap-2.5" style={{ height: 40 }}>
          <span
            className="-skew-x-6 rounded-xl border-[3px] px-2.5 py-1 text-[24px] uppercase leading-none"
            style={{ background: look.accent, color: PALM.ink, borderColor: PALM.white }}
          >
            {[look.label, look.title].filter(Boolean).join(" ")}
          </span>
          <span className="min-w-0 flex-1 truncate text-[22px] leading-none" style={{ color: PALM.white }}>
            {look.ask}
          </span>
          <span className="shrink-0 text-[18px] leading-none tabular-nums" style={{ color: "rgba(255,255,255,0.75)" }}>
            {total} {look.unit[total === 1 ? 0 : 1]}
            {vipCount ? <span style={{ color: VIP }}> · 👑{vipCount}</span> : null}
          </span>
        </div>

        {/* Página: columna izquierda 1–8, derecha 9–16 */}
        <ol
          key={page}
          className="grid min-h-0 flex-1 grid-flow-col gap-x-3 gap-y-1 [animation:overlay-queue-page-in_0.35s_ease-out]"
          style={{ gridTemplateRows: `repeat(${BOARD_ROWS}, minmax(0, 1fr))`, gridTemplateColumns: "1fr 1fr" }}
        >
          {slice.map((item, index) => {
            const position = offset + index + 1;
            const now = position === 1;
            return (
              <li
                key={item.orderId}
                className="flex min-w-0 items-center gap-2 rounded-xl px-1.5"
                style={now ? { background: tierColor(item) ?? look.accent } : undefined}
              >
                <span
                  className="grid h-[24px] min-w-[24px] shrink-0 place-items-center rounded-full px-1 text-[15px] leading-none tabular-nums"
                  style={
                    now
                      ? { background: PALM.ink, color: PALM.white }
                      : { background: tierColor(item) ?? PALM.white, color: PALM.ink }
                  }
                >
                  {position}
                </span>
                <QueueAvatar item={item} size={24} ring={now ? PALM.ink : tierColor(item) ?? "rgba(255,255,255,0.8)"} />
                <span
                  className="min-w-0 truncate text-[18px] leading-none"
                  style={{ color: now ? PALM.ink : tierColor(item) ?? PALM.white }}
                >
                  {tierIcon(item)}
                  {handle(item.username)}
                </span>
                <Times item={item} look={look} size={16} color={now ? PALM.ink : undefined} />
                {now && !look.title ? (
                  <span
                    className={`${look.counts ? "" : "ml-auto"} shrink-0 text-[11px] uppercase leading-none tracking-wide`}
                    style={{ color: PALM.ink }}
                  >
                    {look.first}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ol>

        {/* Pie: página + barra del tiempo de la página */}
        <div className="flex shrink-0 items-center gap-2.5" style={{ height: 20 }}>
          <span className="shrink-0 text-[14px] uppercase leading-none tabular-nums" style={{ color: "rgba(255,255,255,0.7)" }}>
            Página {page + 1}/{pages}
          </span>
          <span className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,0.15)" }}>
            {pages > 1 ? (
              <span
                key={page}
                className="absolute inset-0 origin-left rounded-full"
                style={{
                  background: look.accent,
                  animation: `overlay-queue-page-bar ${LIVE_OVERLAY_QUEUE_BOARD_PAGE_MS}ms linear forwards`,
                }}
              />
            ) : null}
          </span>
          {total > items.length ? (
            <span className="shrink-0 text-[13px] leading-none" style={{ color: "rgba(255,255,255,0.55)" }}>
              +{total - items.length} más
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
