"use client";

import { useEffect, useRef, useState } from "react";
import type { LiveOverlayPoll, LiveOverlayPollOption } from "@/lib/live-overlay/types";
import { PALM, outlinedText, stickerShadow } from "@/components/live-overlay/overlayTheme";

/**
 * Encuesta del chat en el overlay — franja compacta tipo sticker que vive en
 * la zona segura (arriba o abajo del escenario) SIN tapar el centro, que es
 * donde se ve el stream / la carta.
 *
 *   2 opciones  → barra "jala-jala" (versus) con divisor que se mueve
 *   3–4         → fichas en fila que se llenan de abajo hacia arriba
 *   5–6         → fichas en dos filas
 *
 * Vida: entra animada → barras vivas (+1 por voto, avatares, cuenta regresiva)
 * → al cerrar: ganador con 👑, sello "¡GANA …!" → sale sola en `hideAt`.
 *
 * CHROMA: el lienzo es magenta #FF00FF — nada de rosas/morados; la franja es
 * tinta con borde blanco, así el key nunca se come la forma.
 */

export const POLL_OPTION_COLORS = [
  PALM.lime,
  PALM.red,
  "#3D8BFF",
  "#FF9F1A",
  PALM.yellow,
  PALM.white,
] as const;

const colorOf = (index: number) => POLL_OPTION_COLORS[index % POLL_OPTION_COLORS.length];

const PAD = 10;
const BORDER = 4;
const HEAD_H = 30;
const FOOT_H = 26;
const GAP = 6;
const VERSUS_H = 58;
const TILE_H = 76;
const TILE_H_COMPACT = 54;
/** Duración de la animación de salida antes de `hideAt`. */
const LEAVE_MS = 450;

const bodyHeight = (count: number) =>
  count <= 2 ? VERSUS_H : count <= 4 ? TILE_H : TILE_H_COMPACT * 2 + GAP;

/** Alto total de la franja (para que el escenario le haga espacio). */
export function pollStripHeight(poll: LiveOverlayPoll) {
  return BORDER * 2 + PAD * 2 + HEAD_H + GAP + bodyHeight(poll.options.length) + GAP + FOOT_H;
}

export type PollPhase = "hidden" | "shown" | "leaving";

/** Si la encuesta se ve, está saliendo o ya se ocultó (según `hideAt`). */
export function usePollPhase(poll: LiveOverlayPoll | null): PollPhase {
  const [, tick] = useState(0);
  const hideAt = poll?.hideAt ?? null;
  useEffect(() => {
    if (!hideAt) return;
    const left = Date.parse(hideAt) - Date.now();
    const timers = [
      window.setTimeout(() => tick((n) => n + 1), Math.max(0, left - LEAVE_MS)),
      window.setTimeout(() => tick((n) => n + 1), Math.max(0, left) + 30),
    ];
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [hideAt]);
  if (!poll) return "hidden";
  if (hideAt) {
    const left = Date.parse(hideAt) - Date.now();
    if (left <= 0) return "hidden";
    if (left <= LEAVE_MS) return "leaving";
  }
  return "shown";
}

function useNow(active: boolean, everyMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), everyMs);
    return () => window.clearInterval(id);
  }, [active, everyMs]);
  return now;
}

/** Tamaño de letra que cabe: baja linealmente con el largo del texto. */
const fit = (text: string, max: number, min: number, roomChars: number) =>
  Math.max(min, Math.min(max, Math.round((max * roomChars) / Math.max(roomChars, text.length))));

const formatClock = (ms: number) => {
  const total = Math.ceil(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
};

type Flash = { n: number; id: number };

/** "+N" cuando una opción recibe votos (se compara contra la foto anterior). */
function useVoteFlashes(poll: LiveOverlayPoll) {
  const previous = useRef<{ id: number; counts: Record<string, number> } | null>(null);
  const [flashes, setFlashes] = useState<Record<string, Flash>>({});
  const seq = useRef(0);

  useEffect(() => {
    const counts = Object.fromEntries(poll.options.map((option) => [option.key, option.votes]));
    const prev = previous.current;
    previous.current = { id: poll.id, counts };
    if (!prev || prev.id !== poll.id) return; // primera foto: sin destellos
    const fresh: Record<string, Flash> = {};
    for (const option of poll.options) {
      const diff = option.votes - (prev.counts[option.key] ?? option.votes);
      if (diff > 0) fresh[option.key] = { n: diff, id: ++seq.current };
    }
    if (!Object.keys(fresh).length) return;
    setFlashes((current) => ({ ...current, ...fresh }));
    const timer = window.setTimeout(() => {
      setFlashes((current) => {
        const next = { ...current };
        for (const [key, flash] of Object.entries(fresh)) if (next[key]?.id === flash.id) delete next[key];
        return next;
      });
    }, 900);
    return () => window.clearTimeout(timer);
  }, [poll.id, poll.version, poll.options]);

  return flashes;
}

function NumberBadge({ index, color }: { index: number; color: string }) {
  return (
    <span
      className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border-[2px] text-[14px] leading-none"
      style={{ background: PALM.ink, borderColor: color, color: PALM.white }}
    >
      {index + 1}
    </span>
  );
}

function FlashChip({ flash }: { flash: Flash | undefined }) {
  if (!flash) return null;
  return (
    <span
      key={flash.id}
      className="pointer-events-none absolute -top-1 left-1/2 z-20 rounded-full border-[2px] px-2 text-[16px] leading-[20px] [animation:poll-float_0.9s_ease-out_forwards]"
      style={{ background: PALM.lime, borderColor: PALM.ink, color: PALM.ink }}
    >
      +{flash.n}
    </span>
  );
}

function TimerPill({ poll, now }: { poll: LiveOverlayPoll; now: number }) {
  if (poll.status === "CLOSED") {
    return (
      <span
        className="flex h-[28px] shrink-0 items-center gap-1 rounded-full border-[3px] px-2.5 text-[15px] uppercase leading-none"
        style={{ background: PALM.lime, borderColor: PALM.white, color: PALM.ink }}
      >
        🏁 Final
      </span>
    );
  }
  if (!poll.endsAt) return null;
  const left = Math.max(0, Date.parse(poll.endsAt) - now);
  const total = Math.max(1, (poll.durationSec ?? 60) * 1000);
  const fraction = Math.max(0, Math.min(1, left / total));
  const urgent = left <= 10_000;
  const done = left <= 0;
  const r = 9;
  const c = 2 * Math.PI * r;
  return (
    <span
      className={`flex h-[28px] shrink-0 items-center gap-1.5 rounded-full border-[3px] pl-1 pr-2.5 text-[17px] leading-none tabular-nums ${
        urgent && !done ? "[animation:poll-pulse_1s_ease-in-out_infinite]" : ""
      }`}
      style={{
        background: urgent ? PALM.red : PALM.white,
        borderColor: urgent ? PALM.white : PALM.ink,
        color: urgent ? PALM.white : PALM.ink,
      }}
    >
      <svg width="22" height="22" viewBox="0 0 22 22" className="-rotate-90">
        <circle cx="11" cy="11" r={r} fill="none" stroke={urgent ? "rgba(255,255,255,0.35)" : "rgba(14,14,14,0.15)"} strokeWidth="4" />
        <circle
          cx="11"
          cy="11"
          r={r}
          fill="none"
          stroke={urgent ? PALM.white : PALM.ink}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - fraction)}
          style={{ transition: "stroke-dashoffset 0.25s linear" }}
        />
      </svg>
      {done ? "¡TIEMPO!" : formatClock(left)}
    </span>
  );
}

function Avatar({ name, url, color }: { name: string; url: string | null; color: string }) {
  return (
    <span
      className="relative -ml-[7px] grid h-[24px] w-[24px] shrink-0 place-items-center overflow-hidden rounded-full border-[2px] text-[12px] uppercase leading-none first:ml-0 [animation:poll-pop_0.45s_cubic-bezier(0.34,1.56,0.64,1)]"
      style={{ borderColor: color, background: PALM.ink, color: PALM.white }}
      title={name}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : (
        name.slice(0, 1)
      )}
    </span>
  );
}

/** Barra versus para 2 opciones. */
function Versus({
  poll,
  flashes,
  revealed,
}: {
  poll: LiveOverlayPoll;
  flashes: Record<string, Flash>;
  revealed: boolean;
}) {
  const [a, b] = poll.options;
  // Sin votos: 50/50. Siempre se ven los dos colores (6–94 %).
  const split = poll.total ? Math.max(6, Math.min(94, a.pct)) : 50;
  const won = (option: LiveOverlayPollOption) => revealed && poll.winnerKeys.includes(option.key);
  const lost = (option: LiveOverlayPollOption) => revealed && poll.winnerKeys.length > 0 && !poll.winnerKeys.includes(option.key);

  const side = (option: LiveOverlayPollOption, index: number, align: "left" | "right") => (
    <div
      className={`absolute inset-y-0 z-10 flex items-center gap-2 ${align === "left" ? "left-2.5" : "right-2.5 flex-row-reverse"}`}
    >
      <NumberBadge index={index} color={colorOf(index)} />
      {option.emoji ? <span className="text-[28px] leading-none">{option.emoji}</span> : null}
      <span className={`flex flex-col leading-none ${align === "left" ? "items-start" : "items-end"}`}>
        <span className="flex items-center gap-1 text-[19px] uppercase" style={{ color: PALM.white, ...outlinedText(2, 2) }}>
          {won(option) ? <span className="text-[18px]">👑</span> : null}
          <span className="max-w-[150px] truncate">{option.label}</span>
        </span>
        <span className="text-[27px] tabular-nums" style={{ color: PALM.white, ...outlinedText(2, 3) }}>
          {option.pct}%
        </span>
      </span>
    </div>
  );

  return (
    <div
      className="relative overflow-hidden rounded-xl border-[3px]"
      style={{ height: VERSUS_H, borderColor: PALM.white, background: PALM.ink }}
    >
      <div
        className="absolute inset-y-0 left-0 transition-[width] duration-700 ease-out"
        style={{ width: `${split}%`, background: colorOf(0) }}
      />
      <div
        className="absolute inset-y-0 right-0 transition-[width] duration-700 ease-out"
        style={{ width: `${100 - split}%`, background: colorOf(1) }}
      />
      {lost(a) ? <div className="absolute inset-y-0 left-0 bg-black/55 transition-all duration-500" style={{ width: `${split}%` }} /> : null}
      {lost(b) ? <div className="absolute inset-y-0 right-0 bg-black/55 transition-all duration-500" style={{ width: `${100 - split}%` }} /> : null}
      {/* Divisor inclinado: es lo que "jala" cada voto. */}
      <div
        className="absolute -inset-y-2 z-[5] w-[12px] -skew-x-[14deg] transition-[left] duration-700 ease-out"
        style={{ left: `calc(${split}% - 6px)`, background: PALM.white, boxShadow: `0 0 0 3px ${PALM.ink}` }}
      />
      {revealed && poll.winnerKeys.length === 1 ? (
        <div className="pointer-events-none absolute inset-0 z-[6] overflow-hidden">
          <div
            className="absolute inset-y-0 w-1/3 [animation:poll-shine_1.4s_ease-out_0.3s_both]"
            style={{ background: "linear-gradient(100deg, transparent, rgba(255,255,255,0.7), transparent)" }}
          />
        </div>
      ) : null}
      {side(a, 0, "left")}
      {side(b, 1, "right")}
      <div className="absolute left-[18%] top-0 z-20">
        <FlashChip flash={flashes[a.key]} />
      </div>
      <div className="absolute right-[18%] top-0 z-20">
        <FlashChip flash={flashes[b.key]} />
      </div>
    </div>
  );
}

/** Fichas (3+ opciones): se llenan de abajo hacia arriba. */
function Tiles({
  poll,
  flashes,
  revealed,
}: {
  poll: LiveOverlayPoll;
  flashes: Record<string, Flash>;
  revealed: boolean;
}) {
  const count = poll.options.length;
  const columns = count <= 4 ? count : Math.ceil(count / 2);
  const tileH = count <= 4 ? TILE_H : TILE_H_COMPACT;
  const compact = count > 4;
  const max = Math.max(1, ...poll.options.map((option) => option.votes));

  return (
    <div className="grid" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: GAP }}>
      {poll.options.map((option, index) => {
        const won = revealed && poll.winnerKeys.includes(option.key);
        const lost = revealed && poll.winnerKeys.length > 0 && !won;
        const leading = !revealed && poll.total > 0 && option.votes === max;
        return (
          <div
            key={option.key}
            className={`relative overflow-visible transition-all duration-500 ${lost ? "opacity-40 grayscale" : ""} ${
              won ? "z-10 scale-[1.05]" : ""
            }`}
            style={{ height: tileH }}
          >
            <div
              className="relative h-full overflow-hidden rounded-xl border-[3px]"
              style={{
                borderColor: won ? PALM.lime : leading ? colorOf(index) : PALM.white,
                background: PALM.ink,
                boxShadow: won ? `0 0 0 3px ${PALM.ink}, 0 0 18px ${PALM.lime}` : undefined,
              }}
            >
              <div
                className="absolute inset-x-0 bottom-0 transition-[height] duration-700 ease-out"
                style={{ height: `${option.pct}%`, background: colorOf(index), opacity: 0.92 }}
              />
              <div className="relative z-10 flex h-full flex-col justify-between px-2 py-1.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  <NumberBadge index={index} color={colorOf(index)} />
                  {option.emoji ? (
                    <span className={compact ? "text-[18px] leading-none" : "text-[22px] leading-none"}>{option.emoji}</span>
                  ) : null}
                  <span
                    className="min-w-0 truncate uppercase leading-none"
                    style={{ color: PALM.white, fontSize: compact ? 14 : 16, ...outlinedText(2, 2) }}
                  >
                    {option.label}
                  </span>
                </div>
                <span
                  className="self-end tabular-nums leading-none"
                  style={{ color: PALM.white, fontSize: compact ? 20 : 28, ...outlinedText(2, 3) }}
                >
                  {option.pct}%
                </span>
              </div>
            </div>
            {won ? (
              <span className="absolute -right-2 -top-4 z-20 rotate-12 text-[28px] leading-none [animation:poll-pop_0.6s_cubic-bezier(0.34,1.56,0.64,1)]">
                👑
              </span>
            ) : null}
            <FlashChip flash={flashes[option.key]} />
          </div>
        );
      })}
    </div>
  );
}

export default function PollStrip({
  poll,
  width,
  phase,
  className,
  onExpired,
}: {
  poll: LiveOverlayPoll;
  width: number;
  phase: PollPhase;
  /** Fuente del HUD (Lilita One). */
  className?: string;
  /** Llegó a 0 el temporizador: pedir el estado para ver el cierre. */
  onExpired?: () => void;
}) {
  const active = poll.status === "ACTIVE";
  const now = useNow(active && Boolean(poll.endsAt), 250);
  const flashes = useVoteFlashes(poll);
  const revealed = poll.status === "CLOSED";
  const winners = poll.options.filter((option) => poll.winnerKeys.includes(option.key));

  const firedFor = useRef<string | null>(null);
  const expired = active && poll.endsAt !== null && Date.parse(poll.endsAt) <= now;
  useEffect(() => {
    if (!expired || firedFor.current === poll.endsAt) return;
    firedFor.current = poll.endsAt;
    onExpired?.();
  }, [expired, poll.endsAt, onExpired]);

  const colorByKey = Object.fromEntries(poll.options.map((option, index) => [option.key, colorOf(index)]));
  const stampText =
    winners.length === 1
      ? `¡GANA ${winners[0].label}${winners[0].emoji ? ` ${winners[0].emoji}` : ""}!`
      : winners.length > 1
        ? "¡EMPATE!"
        : null;

  return (
    <div
      className={`${className ?? ""} relative shrink-0 ${
        phase === "leaving"
          ? "[animation:poll-out_0.45s_ease-in_forwards]"
          : "[animation:poll-in_0.55s_cubic-bezier(0.22,1,0.36,1)]"
      }`}
      style={{ width, height: pollStripHeight(poll) }}
    >
      <style>{`
        @keyframes poll-in { 0% { opacity: 0; transform: translateY(-18px) scale(0.94); } 100% { opacity: 1; transform: none; } }
        @keyframes poll-out { 0% { opacity: 1; transform: none; } 100% { opacity: 0; transform: translateY(-14px) scale(0.95); } }
        @keyframes poll-pop { 0% { transform: scale(0.2); opacity: 0; } 100% { transform: scale(1); opacity: 1; } }
        @keyframes poll-float { 0% { opacity: 0; transform: translate(-50%, 6px) scale(0.6); } 20% { opacity: 1; transform: translate(-50%, -6px) scale(1.1); } 100% { opacity: 0; transform: translate(-50%, -30px) scale(1); } }
        @keyframes poll-pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.08); } }
        @keyframes poll-shine { 0% { left: -40%; } 100% { left: 120%; } }
        @keyframes poll-stamp {
          0% { opacity: 0; transform: translate(-50%, -50%) rotate(-6deg) scale(2.2); }
          9% { opacity: 1; transform: translate(-50%, -50%) rotate(-6deg) scale(0.92); }
          14% { transform: translate(-50%, -50%) rotate(-6deg) scale(1); }
          82% { opacity: 1; transform: translate(-50%, -50%) rotate(-6deg) scale(1); }
          100% { opacity: 0; transform: translate(-50%, -50%) rotate(-6deg) scale(0.85); }
        }
        @keyframes poll-dot { 0%, 100% { opacity: 1; } 50% { opacity: 0.25; } }
      `}</style>

      <div
        className="flex h-full flex-col rounded-2xl border-[4px]"
        style={{ background: PALM.ink, borderColor: PALM.ink, boxShadow: stickerShadow(6), padding: PAD, gap: GAP }}
      >
        {/* Encabezado: etiqueta · pregunta · reloj */}
        <div className="flex shrink-0 items-center gap-2" style={{ height: HEAD_H }}>
          <span
            className="flex h-[24px] shrink-0 items-center gap-1.5 rounded-md px-2 text-[13px] uppercase leading-none tracking-wide"
            style={{ background: active ? PALM.red : PALM.lime, color: active ? PALM.white : PALM.ink }}
          >
            {active ? (
              <span className="h-2 w-2 rounded-full bg-white [animation:poll-dot_1.2s_ease-in-out_infinite]" />
            ) : null}
            {active ? "Encuesta" : "Resultado"}
          </span>
          <span
            className="min-w-0 flex-1 truncate leading-none"
            style={{ color: PALM.white, fontSize: fit(poll.question, 24, 16, 26) }}
          >
            {poll.question}
          </span>
          <TimerPill poll={poll} now={now} />
        </div>

        {/* Cuerpo */}
        <div className="shrink-0">
          {poll.options.length <= 2 ? (
            <Versus poll={poll} flashes={flashes} revealed={revealed} />
          ) : (
            <Tiles poll={poll} flashes={flashes} revealed={revealed} />
          )}
        </div>

        {/* Pie: cómo votar · últimos votantes · total */}
        <div className="flex shrink-0 items-center justify-between gap-2" style={{ height: FOOT_H }}>
          <span className="min-w-0 truncate text-[14px] uppercase leading-none tracking-wide" style={{ color: PALM.lime }}>
            {active
              ? poll.options.length <= 2 && poll.options.every((option) => option.emoji)
                ? `Comenta ${poll.options[0].emoji} o ${poll.options[1].emoji} · 1 o 2`
                : "Comenta el número o el emoji"
              : poll.total
                ? "¡Gracias por votar!"
                : "Nadie votó"}
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <span className="flex items-center pl-[7px]">
              {poll.recent
                .slice()
                .reverse()
                .map((voter) => (
                  <Avatar
                    key={`${voter.username}:${voter.at}`}
                    name={voter.username}
                    url={voter.avatarUrl}
                    color={colorByKey[voter.optionKey] ?? PALM.white}
                  />
                ))}
            </span>
            <span className="text-[17px] leading-none tabular-nums" style={{ color: PALM.white }}>
              {poll.total} {poll.total === 1 ? "voto" : "votos"}
            </span>
          </span>
        </div>
      </div>

      {/* Sello del ganador */}
      {revealed && stampText ? (
        <div
          key={`${poll.id}:${poll.closedAt}`}
          className="pointer-events-none absolute left-1/2 top-1/2 z-30 whitespace-nowrap rounded-2xl border-[4px] px-5 py-2 text-[34px] uppercase leading-none [animation:poll-stamp_4.2s_cubic-bezier(0.34,1.56,0.64,1)_forwards]"
          style={{ background: PALM.lime, borderColor: PALM.white, color: PALM.ink, boxShadow: stickerShadow(6) }}
        >
          {stampText}
        </div>
      ) : null}
    </div>
  );
}
