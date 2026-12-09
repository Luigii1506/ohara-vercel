"use client";

import { useEffect, useRef, useState } from "react";
import {
  LIVE_OVERLAY_QUEUE_ANNOUNCE_MS,
  type LiveOverlayOrderQueue,
  type LiveOverlayQueueAnnounce,
  type LiveOverlayQueueItem,
} from "@/lib/live-overlay/types";
import { PALM, SAFE_ZONE, outlinedText, stickerShadow } from "@/components/live-overlay/overlayTheme";
import { playOverlaySfx } from "@/lib/live-overlay/sfx";

/**
 * Fila de órdenes del stream en el overlay (quién sigue para abrir su sobre).
 *
 *   mini  → franja de una línea arriba del escenario: AHORA @juan 1/3 · SIGUE 👑@maria · FILA 7
 *   lista → columna a la izquierda del escenario: AHORA grande + los siguientes numerados
 *   avatares → columna angosta a la izquierda, solo las fotos (sin nombres), numeradas
 *   aviso → tarjeta grande ~3 s en el centro: ¡TU TURNO! / PREPÁRATE / ¡HIT! / VIP SE ADELANTA
 *
 * Las vistas se ocultan solas si la fila está vacía. Datos: state.orderQueue
 * (se arma al leer desde LiveStreamOrder; ver lib/live-stream/orderQueue.ts).
 *
 * CHROMA: el lienzo es magenta #FF00FF — nada de rosas/morados; VIP va en
 * amarillo, el resto en tinta + lima como el resto del HUD.
 */

export const QUEUE_STRIP_H = 46;
export const QUEUE_LIST_W = 172;
export const QUEUE_AVATARS_W = 72;

const VIP = PALM.yellow;

const QUEUE_KEYFRAMES = `
@keyframes overlay-queue-in {
  0% { opacity: 0; transform: translateX(-18px) scale(0.96); }
  100% { opacity: 1; transform: translateX(0) scale(1); }
}
@keyframes overlay-queue-vip {
  0% { opacity: 0; transform: translateX(-18px) scale(0.96); box-shadow: 0 0 0 0 rgba(255,230,0,0); }
  35% { opacity: 1; transform: translateX(0) scale(1.04); box-shadow: 0 0 0 6px rgba(255,230,0,0.85); }
  100% { opacity: 1; transform: scale(1); box-shadow: 0 0 0 0 rgba(255,230,0,0); }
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

function QueueAvatar({ item, size, ring }: { item: { username: string; avatarUrl: string | null }; size: number; ring: string }) {
  const style = { width: size, height: size, boxShadow: `0 0 0 3px ${ring}` };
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

/** "1/3" — el sobre que se está abriendo (opened + 1), sin pasarse. */
const packOf = (item: LiveOverlayQueueItem) =>
  `${Math.min(item.opened + 1, item.quantity)}/${item.quantity}`;

// ─── Mini: franja de una línea ────────────────────────────────────────────

export function QueueStrip({ queue, width }: { queue: LiveOverlayOrderQueue; width: number }) {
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
        <QueueAvatar item={current} size={28} ring={current.vip ? VIP : PALM.lime} />
        <span className="min-w-0 truncate text-[21px] leading-none" style={{ color: current.vip ? VIP : PALM.white }}>
          {current.vip ? "👑 " : ""}
          {handle(current.username)}
        </span>
        {current.quantity > 1 ? (
          <span
            className="shrink-0 -skew-x-6 rounded-lg border-[3px] px-1.5 py-0.5 text-[17px] leading-none tabular-nums"
            style={{ background: PALM.lime, borderColor: PALM.white, color: PALM.ink }}
          >
            {packOf(current)}
          </span>
        ) : null}
      </div>

      {/* Sigue */}
      {following ? (
        <div key={following.orderId} className="flex min-w-0 max-w-[42%] items-center gap-1.5 [animation:overlay-queue-in_0.45s_ease-out]">
          <span className="shrink-0 text-[13px] uppercase leading-none tracking-wide" style={{ color: "rgba(255,255,255,0.55)" }}>
            sigue
          </span>
          <span className="min-w-0 truncate text-[17px] leading-none" style={{ color: following.vip ? VIP : PALM.white }}>
            {following.vip ? "👑 " : ""}
            {handle(following.username)}
          </span>
        </div>
      ) : null}

      {/* Cuántos hay */}
      <span
        className="flex shrink-0 items-baseline gap-1 rounded-lg px-1.5 py-1 leading-none"
        style={{ background: "rgba(255,255,255,0.12)", color: PALM.white }}
      >
        <span className="text-[11px] uppercase tracking-wide" style={{ color: "rgba(255,255,255,0.6)" }}>
          fila
        </span>
        <span className="text-[17px] tabular-nums">{queue.total}</span>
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

export function QueueList({ queue, height }: { queue: LiveOverlayOrderQueue; height: number }) {
  const current = queue.current;
  if (!current) return null;
  const inner = height - LIST_PAD * 2 - 8 - LIST_HEAD_H - LIST_CURRENT_H - 6;
  // Filas que caben; si no caben todas, deja espacio para "+N más".
  const fitAll = Math.floor(inner / LIST_ROW_H);
  const shown = queue.next.length <= fitAll ? queue.next : queue.next.slice(0, Math.max(0, Math.floor((inner - LIST_MORE_H) / LIST_ROW_H)));
  const hidden = queue.total - 1 - shown.length;
  return (
    <div
      className="absolute inset-y-0 left-0 flex flex-col overflow-hidden rounded-2xl border-[4px] [animation:overlay-queue-in_0.4s_ease-out]"
      style={{
        width: QUEUE_LIST_W,
        maxHeight: height,
        padding: LIST_PAD,
        background: PALM.ink,
        borderColor: PALM.ink,
        boxShadow: stickerShadow(5),
      }}
    >
      <div className="flex shrink-0 items-baseline justify-between" style={{ height: LIST_HEAD_H }}>
        <span className="text-[18px] uppercase leading-none tracking-wide" style={{ color: PALM.lime }}>
          Fila
        </span>
        <span className="text-[15px] leading-none tabular-nums" style={{ color: "rgba(255,255,255,0.7)" }}>
          {queue.total}
          {queue.vipCount ? <span style={{ color: VIP }}> · 👑{queue.vipCount}</span> : null}
        </span>
      </div>

      {/* Ahora */}
      <div
        key={current.orderId}
        className="flex shrink-0 flex-col justify-center gap-1 rounded-xl px-2 [animation:overlay-queue-in_0.45s_ease-out]"
        style={{ height: LIST_CURRENT_H, background: current.vip ? VIP : PALM.lime, color: PALM.ink }}
      >
        <span className="text-[12px] uppercase leading-none tracking-wide opacity-70">Abriendo</span>
        <div className="flex min-w-0 items-center gap-2">
          <QueueAvatar item={current} size={30} ring={PALM.ink} />
          <span className="min-w-0 truncate text-[19px] leading-none">
            {current.vip ? "👑 " : ""}
            {handle(current.username)}
          </span>
        </div>
        <span className="truncate text-[13px] leading-none">
          {current.quantity > 1 ? `Sobre ${packOf(current)} · ` : ""}
          {current.productName}
        </span>
      </div>

      {/* Siguientes */}
      <ol className="mt-1.5 flex min-h-0 flex-col">
        {shown.map((item, index) => (
          <li
            key={item.orderId}
            className={`flex shrink-0 items-center gap-1.5 rounded-lg px-1 ${
              item.vip ? "[animation:overlay-queue-vip_1.2s_ease-out]" : "[animation:overlay-queue-in_0.4s_ease-out]"
            }`}
            style={{ height: LIST_ROW_H }}
          >
            <span
              className="grid h-[20px] w-[20px] shrink-0 place-items-center rounded-full text-[13px] leading-none tabular-nums"
              style={{ background: item.vip ? VIP : PALM.white, color: PALM.ink }}
            >
              {index + 2}
            </span>
            <span className="min-w-0 truncate text-[16px] leading-none" style={{ color: item.vip ? VIP : PALM.white }}>
              {item.vip ? "👑 " : ""}
              {handle(item.username)}
            </span>
            {item.quantity > 1 ? (
              <span className="ml-auto shrink-0 text-[12px] leading-none" style={{ color: "rgba(255,255,255,0.55)" }}>
                ×{item.quantity}
              </span>
            ) : null}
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
const AV_CURRENT_H = AV_CURRENT + 14; // + espacio para la ficha "1/3"
const AV_ROW = 38;
const AV_ROW_H = 46;
const AV_MORE_H = 22;

export function QueueAvatars({ queue, height }: { queue: LiveOverlayOrderQueue; height: number }) {
  const current = queue.current;
  if (!current) return null;
  const inner = height - AV_PAD * 2 - 8 - AV_HEAD_H - AV_CURRENT_H - 6;
  const fitAll = Math.floor(inner / AV_ROW_H);
  const shown = queue.next.length <= fitAll ? queue.next : queue.next.slice(0, Math.max(0, Math.floor((inner - AV_MORE_H) / AV_ROW_H)));
  const hidden = queue.total - 1 - shown.length;
  return (
    <div
      className="absolute inset-y-0 left-0 flex flex-col items-center overflow-hidden rounded-2xl border-[4px] [animation:overlay-queue-in_0.4s_ease-out]"
      style={{
        width: QUEUE_AVATARS_W,
        maxHeight: height,
        padding: AV_PAD,
        background: PALM.ink,
        borderColor: PALM.ink,
        boxShadow: stickerShadow(5),
      }}
    >
      <div className="flex shrink-0 items-baseline gap-1 leading-none" style={{ height: AV_HEAD_H }}>
        <span className="text-[13px] uppercase tracking-wide" style={{ color: PALM.lime }}>
          Fila
        </span>
        <span className="text-[15px] tabular-nums" style={{ color: PALM.white }}>
          {queue.total}
        </span>
      </div>

      {/* Ahora: foto grande + ficha del sobre */}
      <div
        key={current.orderId}
        className="relative flex shrink-0 justify-center pt-0.5 [animation:overlay-queue-in_0.45s_ease-out]"
        style={{ height: AV_CURRENT_H, width: "100%" }}
      >
        <QueueAvatar item={current} size={AV_CURRENT} ring={current.vip ? VIP : PALM.lime} />
        {current.vip ? (
          <span className="absolute -top-1 right-0 text-[16px] leading-none" aria-hidden>
            👑
          </span>
        ) : null}
        {current.quantity > 1 ? (
          <span
            className="absolute bottom-0 left-1/2 -translate-x-1/2 rounded-md border-[2px] px-1 text-[13px] leading-[16px] tabular-nums"
            style={{ background: current.vip ? VIP : PALM.lime, borderColor: PALM.ink, color: PALM.ink }}
          >
            {packOf(current)}
          </span>
        ) : null}
      </div>

      {/* Siguientes */}
      <ol className="mt-1.5 flex min-h-0 flex-col items-center">
        {shown.map((item, index) => (
          <li
            key={item.orderId}
            className={`relative grid shrink-0 place-items-center rounded-full ${
              item.vip ? "[animation:overlay-queue-vip_1.2s_ease-out]" : "[animation:overlay-queue-in_0.4s_ease-out]"
            }`}
            style={{ height: AV_ROW_H, width: AV_ROW + 8 }}
          >
            <QueueAvatar item={item} size={AV_ROW} ring={item.vip ? VIP : "rgba(255,255,255,0.85)"} />
            <span
              className="absolute bottom-0.5 right-0 grid h-[17px] min-w-[17px] place-items-center rounded-full px-0.5 text-[11px] leading-none tabular-nums"
              style={{ background: item.vip ? VIP : PALM.white, color: PALM.ink, boxShadow: `0 0 0 2px ${PALM.ink}` }}
            >
              {index + 2}
            </span>
          </li>
        ))}
      </ol>
      {hidden > 0 ? (
        <span
          className="mt-auto shrink-0 pt-1 text-center text-[14px] leading-none tabular-nums"
          style={{ color: "rgba(255,255,255,0.7)", height: AV_MORE_H }}
        >
          +{hidden}
        </span>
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
  const style = ANNOUNCE_STYLE[announce.kind] ?? ANNOUNCE_STYLE.turn;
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
        <QueueAvatar item={announce} size={84} ring={announce.vip ? VIP : PALM.white} />
        <span
          className="max-w-full truncate text-[46px] leading-tight"
          style={{ color: announce.vip ? VIP : PALM.white, ...outlinedText(3, 4) }}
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
