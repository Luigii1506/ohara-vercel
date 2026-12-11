"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  DUEL_SIDE_META,
  duelStatus,
  type DuelEvent,
  type DuelFighter,
  type DuelSide,
  type LiveOverlayDuel,
} from "@/lib/live-overlay/duel";
import { PALM, SAFE_ZONE, outlinedText, stickerShadow } from "@/components/live-overlay/overlayTheme";
import ConfettiLayer from "@/components/live-overlay/scenes/ConfettiLayer";
import { playOverlaySfx } from "@/lib/live-overlay/sfx";

/**
 * Duelo 1vs1 en el overlay. Convive con todo lo demás (fila, contadores,
 * carta), así que la parte fija es UNA barra compacta en la zona segura:
 *
 *   ┌───────────────────────────╲╱───────────────────────────┐
 *   │ (◉) @luffy      🎯30   27  VS  19   🎯25      @zoro (◉) │
 *   └────────── TURNO ──────────╱╲────────────────────────────┘
 *
 * y escenas grandes de unos segundos, centradas:
 *   · "start"  → choque VS: los dos entran de los lados, impacto, ¡A PELEAR!
 *   · "finish" → ganador con rayos, corona y confeti (o ¡EMPATE!)
 *   · golpe: +N que sube del marcador, sacudida; ≥10 = ¡CRÍTICO!; exacto = ¡EXACTO!
 * Cada evento se anima una sola vez (por id) y solo si es reciente.
 */

export const DUEL_BAR_H = 84;
/** Golpe fuerte (poder en miles): sacudida grande + ¡CRÍTICO! */
const CRIT_POINTS = 10;
const FRESH_MS = 8000;
const START_MS = 3400;
const RESULT_MS = 7500;

const fresh = (at: string | null | undefined, ms = FRESH_MS) => Boolean(at) && Date.now() - Date.parse(at!) < ms;
const handle = (name: string) => `@${name.replace(/^@+/, "")}`;

/** Marcador que rueda hasta el valor nuevo (en vez de saltar). */
function useRollingNumber(value: number, ms = 650) {
  const [shown, setShown] = useState(value);
  const fromRef = useRef(value);
  const shownRef = useRef(value);
  shownRef.current = shown;
  useEffect(() => {
    fromRef.current = shownRef.current;
    if (fromRef.current === value) return;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(fromRef.current + (value - fromRef.current) * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, ms]);
  return shown;
}

/** El último evento, una sola vez por id y solo si es reciente. */
function useFreshEvent(event: DuelEvent | null | undefined, onNew?: (event: DuelEvent) => void) {
  const seen = useRef<string | null>(null);
  const [current, setCurrent] = useState<DuelEvent | null>(null);
  const cb = useRef(onNew);
  cb.current = onNew;
  useEffect(() => {
    if (!event || seen.current === event.id) return;
    const first = seen.current === null;
    seen.current = event.id;
    // Al cargar el overlay no se repite lo viejo.
    if (!fresh(event.at) || (first && !fresh(event.at, 3000))) return;
    setCurrent(event);
    cb.current?.(event);
  }, [event]);
  return current;
}

function Avatar({ fighter, side, size, ring }: { fighter: Pick<DuelFighter, "username" | "avatarUrl">; side: DuelSide; size: number; ring: string }) {
  const meta = DUEL_SIDE_META[side];
  const style: CSSProperties = {
    width: size,
    height: size,
    boxShadow: `0 0 0 3px ${ring}, 0 0 0 6px ${PALM.ink}`,
    background: meta.deep,
  };
  return fighter.avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={fighter.avatarUrl} alt="" className="shrink-0 rounded-full object-cover" style={style} />
  ) : (
    <span
      className="flex shrink-0 items-center justify-center rounded-full"
      style={{ ...style, color: PALM.white, fontSize: size * 0.5 }}
    >
      {fighter.username.replace(/^@+/, "").slice(0, 1).toUpperCase()}
    </span>
  );
}

// ─── Barra compacta ───────────────────────────────────────────────────────

type HitFx = { id: string; points: number; crit: boolean; exact: boolean };

function Half({
  duel,
  side,
  width,
  status,
  hit,
  turnFx,
}: {
  duel: LiveOverlayDuel;
  side: DuelSide;
  width: number;
  status: ReturnType<typeof duelStatus>;
  hit: HitFx | null;
  turnFx: string | null;
}) {
  const fighter = duel[side];
  const meta = DUEL_SIDE_META[side];
  const mirror = side === "b";
  const score = useRollingNumber(status.score[side]);
  const fight = duel.phase === "fight";
  const result = duel.phase === "result" ? duel.result : null;
  const myTurn = fight && status.turn === side;
  const won = Boolean(result && result.winner === side);
  const lost = Boolean(result && result.winner && result.winner !== side);
  const tie = Boolean(result && result.winner === null);
  const leader = fight && status.leader === side;
  const dist = status.dist[side];

  // Lado diagonal hacia el centro (el VS va encima de la costura).
  const SLANT = 16;
  const clip = mirror
    ? `polygon(${SLANT}px 0, 100% 0, 100% 100%, 0 100%)`
    : `polygon(0 0, 100% 0, calc(100% - ${SLANT}px) 100%, 0 100%)`;

  const bg = won
    ? `linear-gradient(${mirror ? 270 : 90}deg, ${meta.deep} 0%, ${meta.hex} 60%, ${meta.glow} 120%)`
    : `linear-gradient(${mirror ? 270 : 90}deg, ${meta.deep} 0%, ${meta.hex} 100%)`;

  // Sacudida por golpe (Web Animations: sin remontar nada).
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!hit || !rootRef.current?.animate) return;
    const a = hit.crit ? 6 : 3;
    rootRef.current.animate(
      [
        { transform: "none" },
        { transform: `translate(${-a}px, 1px) rotate(${hit.crit ? -1 : 0}deg)` },
        { transform: `translate(${a}px, -1px) rotate(${hit.crit ? 1 : 0}deg)` },
        { transform: `translate(${-a / 2}px, 0)` },
        { transform: "none" },
      ],
      { duration: hit.crit ? 520 : 360, easing: "ease-out" }
    );
  }, [hit]);

  return (
    <div
      ref={rootRef}
      className="relative h-full"
      style={{
        width,
        filter: lost ? "grayscale(0.75) brightness(0.7)" : undefined,
        transition: "filter 600ms ease",
      }}
    >
      <div className={`absolute inset-0 overflow-hidden ${mirror ? "rounded-r-xl" : "rounded-l-xl"}`} style={{ clipPath: clip, background: bg }}>
        {/* Brillo del turno: barrido que respira */}
        {myTurn ? <div className="absolute inset-0 [animation:duel-turn-glow_1.4s_ease-in-out_infinite]" style={{ background: `radial-gradient(ellipse at ${mirror ? "80%" : "20%"} 50%, ${meta.glow}88 0%, transparent 70%)` }} /> : null}
        {won ? <div className="absolute inset-y-0 w-1/2 [animation:duel-sheen_1.8s_ease-in-out_infinite]" style={{ background: "linear-gradient(100deg, transparent, rgba(255,255,255,0.55), transparent)" }} /> : null}
        {/* Destello del golpe */}
        {hit ? <div key={hit.id} className="absolute inset-0 [animation:duel-flash_420ms_ease-out_forwards]" style={{ background: PALM.white }} /> : null}
        {/* Líneas de velocidad sutiles */}
        <div
          className="absolute inset-0 opacity-20"
          style={{ background: `repeating-linear-gradient(${mirror ? 115 : 65}deg, transparent 0 14px, rgba(255,255,255,0.35) 14px 16px)` }}
        />
      </div>

      {fighter ? (
        <div
          key={`${duel.round}:${fighter.orderId}`}
          className={`relative flex h-full items-center gap-2.5 ${mirror ? "flex-row-reverse pl-[42px] pr-3" : "pl-3 pr-[42px]"}`}
          style={{ animation: `duel-enter-${side} 520ms cubic-bezier(0.22,1,0.36,1) both` }}
        >
          <div className="relative shrink-0">
            {myTurn ? (
              <span
                className="absolute -inset-[9px] rounded-full [animation:duel-ring_1.1s_ease-out_infinite]"
                style={{ boxShadow: `0 0 0 3px ${PALM.lime}` }}
              />
            ) : null}
            <Avatar fighter={fighter} side={side} size={50} ring={myTurn ? PALM.lime : won ? PALM.yellow : PALM.white} />
            {leader || won ? (
              <span
                key={won ? "won" : "lead"}
                className={`absolute -top-[22px] text-[26px] leading-none [animation:duel-crown_520ms_cubic-bezier(0.34,1.56,0.64,1)_both] ${mirror ? "-right-2 rotate-[14deg]" : "-left-2 -rotate-[14deg]"}`}
                style={{ filter: "drop-shadow(0 2px 0 #0E0E0E)" }}
              >
                👑
              </span>
            ) : null}
          </div>

          <div className={`flex min-w-0 flex-1 flex-col gap-1 ${mirror ? "items-end" : "items-start"}`}>
            <span className="max-w-full truncate text-[17px] leading-none" style={{ color: PALM.white, ...outlinedText(2, 2) }}>
              {handle(fighter.username)}
            </span>
            <TargetChip fighter={fighter} phase={duel.phase} />
          </div>

          <div className={`relative flex shrink-0 flex-col ${mirror ? "items-start" : "items-end"}`} style={{ minWidth: duel.phase === "lobby" ? 0 : 44 }}>
            {duel.phase === "lobby" ? null : (
              <>
                <span className="text-[44px] leading-[0.9] tabular-nums" style={{ color: PALM.white, ...outlinedText(3, 3) }}>
                  {score}
                </span>
                <span
                  className="mt-0.5 rounded-md px-1.5 py-[1px] text-[12px] uppercase leading-none tracking-wide"
                  style={{
                    background: dist === 0 ? PALM.lime : PALM.ink,
                    color: dist === 0 ? PALM.ink : PALM.white,
                  }}
                >
                  {dist === null ? "—" : dist === 0 ? "¡exacto!" : `a ${dist}`}
                </span>
              </>
            )}
            {hit ? (
              <span
                key={hit.id}
                className="pointer-events-none absolute -top-2 whitespace-nowrap leading-none [animation:duel-float_1.3s_cubic-bezier(0.22,1,0.36,1)_forwards]"
                style={{
                  [mirror ? "left" : "right"]: 0,
                  color: hit.exact ? PALM.lime : hit.crit ? PALM.yellow : PALM.white,
                  fontSize: hit.crit || hit.exact ? 34 : 28,
                  ...outlinedText(3, 3),
                }}
              >
                {hit.exact ? "¡EXACTO!" : `+${hit.points}`}
              </span>
            ) : null}
          </div>
        </div>
      ) : (
        <div className={`relative flex h-full items-center gap-2.5 ${mirror ? "flex-row-reverse pl-[42px] pr-3" : "pl-3 pr-[42px]"}`}>
          <span
            className="flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-full border-[3px] border-dashed text-[24px] [animation:duel-wait_1.6s_ease-in-out_infinite]"
            style={{ borderColor: "rgba(255,255,255,0.8)", color: PALM.white }}
          >
            ?
          </span>
          <span className="text-[16px] leading-none" style={{ color: "rgba(255,255,255,0.85)" }}>
            Esperando retador…
          </span>
        </div>
      )}

      {/* Pestaña de estado (cuelga del borde de abajo) */}
      {myTurn || won || tie ? (
        <span
          key={myTurn ? `turn:${turnFx ?? ""}` : "res"}
          className="absolute -bottom-[13px] whitespace-nowrap rounded-md border-[3px] px-2 py-[1px] text-[13px] uppercase leading-tight tracking-wide [animation:duel-tab_420ms_cubic-bezier(0.34,1.56,0.64,1)_both]"
          style={{
            [mirror ? "right" : "left"]: 18,
            background: won ? PALM.yellow : tie ? PALM.white : PALM.lime,
            borderColor: PALM.ink,
            color: PALM.ink,
          }}
        >
          {won ? "¡Gana!" : tie ? "Empate" : status.packs[side] > 1 ? `Turno · sobre ${status.currentPack}/${status.packs[side]}` : "Su turno"}
        </span>
      ) : null}
    </div>
  );
}

function TargetChip({ fighter, phase }: { fighter: DuelFighter; phase: LiveOverlayDuel["phase"] }) {
  if (fighter.target === null) {
    return (
      <span
        className="flex items-center gap-1 rounded-md border-2 px-1.5 py-[2px] text-[13px] leading-none [animation:duel-wait_1.2s_ease-in-out_infinite]"
        style={{ background: PALM.yellow, borderColor: PALM.ink, color: PALM.ink }}
      >
        🎯 ¿número?
      </span>
    );
  }
  return (
    <span
      key={fighter.targetAt ?? "t"}
      className="flex items-center gap-1 rounded-md border-2 px-1.5 py-[2px] leading-none [animation:duel-stamp_480ms_cubic-bezier(0.34,1.56,0.64,1)_both]"
      style={{ background: PALM.ink, borderColor: PALM.white, color: PALM.white, fontSize: phase === "lobby" ? 18 : 15 }}
    >
      <span style={{ fontSize: "0.85em" }}>🎯</span>
      <span style={{ color: PALM.lime }}>{fighter.target}</span>
    </span>
  );
}

/** Barra del duelo (va en la columna de la zona segura, como la franja de la fila). */
export function DuelBar({ duel, width }: { duel: LiveOverlayDuel; width: number }) {
  const status = duelStatus(duel);
  const [hits, setHits] = useState<Partial<Record<DuelSide, HitFx>>>({});

  useFreshEvent(duel.event, (event) => {
    if (event.kind === "hit" && event.side) {
      const crit = (event.points ?? 0) >= CRIT_POINTS;
      setHits((h) => ({ ...h, [event.side!]: { id: event.id, points: event.points ?? 0, crit, exact: Boolean(event.exact) } }));
      playOverlaySfx(event.exact ? "levelup" : crit ? "explosion" : "hit");
      if (event.tookLead && !event.exact) window.setTimeout(() => playOverlaySfx("ding"), 260);
    } else if (event.kind === "target") playOverlaySfx("coin");
    else if (event.kind === "pack") playOverlaySfx("whoosh");
    else if (event.kind === "load") playOverlaySfx("pop");
    else if (event.kind === "undo") playOverlaySfx("pop");
  });

  const inner = width - 10; // sombra sticker
  const half = Math.floor(inner / 2);
  const ready = duel.phase === "lobby" && status.ready;

  return (
    <div className="relative shrink-0" style={{ width: inner, height: DUEL_BAR_H }}>
      <DuelKeyframes />
      <div
        className="absolute inset-0 overflow-visible rounded-2xl border-[4px]"
        style={{ background: PALM.ink, borderColor: PALM.ink, boxShadow: stickerShadow(6) }}
      >
        <div className="absolute inset-0 flex">
          <Half duel={duel} side="a" width={half} status={status} hit={hits.a ?? null} turnFx={status.turn === "a" ? String(status.opened.a + status.opened.b) : null} />
          <Half duel={duel} side="b" width={inner - 8 - half} status={status} hit={hits.b ?? null} turnFx={status.turn === "b" ? String(status.opened.a + status.opened.b) : null} />
        </div>
      </div>

      {/* Medallón VS en la costura */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
        <div
          className={`flex h-[58px] w-[58px] flex-col items-center justify-center rounded-full border-[4px] ${ready ? "[animation:duel-ready_0.9s_ease-in-out_infinite]" : ""}`}
          style={{
            background: ready ? PALM.lime : PALM.ink,
            borderColor: PALM.white,
            boxShadow: `0 0 0 3px ${PALM.ink}, 0 4px 0 3px ${PALM.ink}`,
          }}
        >
          <span
            className="text-[26px] italic leading-none"
            style={{ color: ready ? PALM.ink : PALM.lime, transform: "skewX(-8deg)" }}
          >
            VS
          </span>
        </div>
        <span
          className="absolute left-1/2 top-[-15px] -translate-x-1/2 whitespace-nowrap rounded-md border-2 px-1.5 text-[11px] uppercase leading-tight tracking-wide"
          style={{ background: PALM.white, borderColor: PALM.ink, color: PALM.ink }}
        >
          {duel.phase === "lobby" ? (ready ? "¡Listos!" : `Duelo #${duel.number}`) : duel.phase === "fight" ? "¡Pelea!" : "Final"}
        </span>
      </div>
    </div>
  );
}

// ─── Escenas grandes (inicio / resultado) ─────────────────────────────────

const SPLASH_W = 540;
const SPLASH_CENTER_Y = SAFE_ZONE.top + SAFE_ZONE.height / 2;

function StartSplash({ duel }: { duel: LiveOverlayDuel }) {
  const slab = (side: DuelSide) => {
    const f = duel[side];
    const meta = DUEL_SIDE_META[side];
    if (!f) return null;
    const mirror = side === "b";
    return (
      <div
        className="absolute top-0 flex h-[118px] items-center gap-3 px-5"
        style={{
          width: SPLASH_W / 2 + 30,
          [mirror ? "right" : "left"]: 0,
          flexDirection: mirror ? "row-reverse" : "row",
          background: `linear-gradient(${mirror ? 270 : 90}deg, ${meta.deep}, ${meta.hex})`,
          clipPath: mirror ? "polygon(44px 0, 100% 0, 100% 100%, 0 100%)" : "polygon(0 0, 100% 0, calc(100% - 44px) 100%, 0 100%)",
          animation: `duel-slab-${side} ${START_MS}ms cubic-bezier(0.22,1,0.36,1) both`,
        }}
      >
        <Avatar fighter={f} side={side} size={74} ring={PALM.white} />
        <div className={`flex min-w-0 flex-col gap-1.5 ${mirror ? "items-end" : "items-start"}`}>
          <span className="max-w-[150px] truncate text-[24px] leading-none" style={{ color: PALM.white, ...outlinedText(3, 3) }}>
            {handle(f.username)}
          </span>
          <span className="rounded-lg border-[3px] px-2 py-0.5 text-[22px] leading-none" style={{ background: PALM.ink, borderColor: PALM.white, color: PALM.lime }}>
            🎯 {f.target ?? "?"}
          </span>
        </div>
      </div>
    );
  };
  return (
    <div
      className="pointer-events-none absolute z-[58]"
      style={{ left: (710 - SPLASH_W) / 2, top: SPLASH_CENTER_Y - 59, width: SPLASH_W, height: 118 }}
    >
      <div className="absolute inset-0" style={{ animation: `duel-splash-shake ${START_MS}ms linear both` }}>
        {slab("a")}
        {slab("b")}
      </div>
      {/* Impacto */}
      <span
        className="absolute left-1/2 top-1/2 h-[220px] w-[220px] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ background: `radial-gradient(circle, #fff 0%, ${PALM.yellow}cc 35%, transparent 70%)`, animation: `duel-impact ${START_MS}ms ease-out both` }}
      />
      <span
        className="absolute left-1/2 top-1/2 text-[78px] italic leading-none"
        style={{ color: PALM.yellow, ...outlinedText(5, 7), animation: `duel-vs-stamp ${START_MS}ms cubic-bezier(0.34,1.56,0.64,1) both` }}
      >
        VS
      </span>
      <span
        className="absolute left-1/2 top-[132px] whitespace-nowrap text-[44px] italic leading-none"
        style={{ color: PALM.lime, ...outlinedText(4, 6), animation: `duel-fight-text ${START_MS}ms cubic-bezier(0.34,1.56,0.64,1) both` }}
      >
        ¡A PELEAR!
      </span>
    </div>
  );
}

function ResultSplash({ duel }: { duel: LiveOverlayDuel }) {
  const result = duel.result;
  if (!result) return null;
  const winner = result.winner;
  const stat = (side: DuelSide) => {
    const f = duel[side];
    return `${result.score[side]} pts · 🎯${f?.target ?? "?"} · ${result.distance[side] === 0 ? "¡exacto!" : `a ${result.distance[side]}`}`;
  };

  if (!winner) {
    return (
      <div
        className="pointer-events-none absolute z-[58] flex flex-col items-center gap-3"
        style={{ left: (710 - SPLASH_W) / 2, top: SPLASH_CENTER_Y - 120, width: SPLASH_W, animation: `duel-result ${RESULT_MS}ms ease both` }}
      >
        <span className="text-[64px] italic leading-none" style={{ color: PALM.yellow, ...outlinedText(5, 7), animation: "duel-stamp 600ms cubic-bezier(0.34,1.56,0.64,1) both" }}>
          ¡EMPATE!
        </span>
        <div className="flex items-start gap-6">
          {(["a", "b"] as const).map((side) =>
            duel[side] ? (
              <div key={side} className="flex flex-col items-center gap-2" style={{ animation: `duel-enter-${side} 600ms 200ms cubic-bezier(0.22,1,0.36,1) both` }}>
                <Avatar fighter={duel[side]!} side={side} size={84} ring={DUEL_SIDE_META[side].hex} />
                <span className="max-w-[200px] truncate text-[22px] leading-none" style={{ color: PALM.white, ...outlinedText(3, 3) }}>
                  {handle(duel[side]!.username)}
                </span>
                <span className="rounded-lg border-[3px] px-2 py-0.5 text-[15px] leading-none" style={{ background: PALM.ink, borderColor: PALM.white, color: PALM.white }}>
                  {stat(side)}
                </span>
              </div>
            ) : null
          )}
        </div>
      </div>
    );
  }

  const f = duel[winner];
  const meta = DUEL_SIDE_META[winner];
  if (!f) return null;
  return (
    <>
      <div className="pointer-events-none absolute inset-0 z-[57]">
        <ConfettiLayer durationMs={4500} />
      </div>
      <div
        className="pointer-events-none absolute z-[58] flex flex-col items-center"
        style={{ left: (710 - SPLASH_W) / 2, top: SPLASH_CENTER_Y - 112, width: SPLASH_W, animation: `duel-result ${RESULT_MS}ms ease both` }}
      >
        {/* Rayos que giran detrás */}
        <span
          className="absolute left-1/2 top-[86px] h-[320px] w-[320px] -translate-x-1/2 -translate-y-1/2 rounded-full [animation:duel-rays_9s_linear_infinite]"
          style={{
            background: `repeating-conic-gradient(${meta.hex}cc 0deg 10deg, ${PALM.yellow}66 10deg 20deg)`,
            WebkitMaskImage: "radial-gradient(circle, #000 25%, transparent 68%)",
            maskImage: "radial-gradient(circle, #000 25%, transparent 68%)",
          }}
        />
        <div className="relative mt-6" style={{ animation: "duel-winner-pop 700ms cubic-bezier(0.34,1.56,0.64,1) both" }}>
          <Avatar fighter={f} side={winner} size={118} ring={PALM.yellow} />
          <span
            className="absolute -top-[46px] left-1/2 -translate-x-1/2 text-[56px] leading-none"
            style={{ filter: "drop-shadow(0 4px 0 #0E0E0E)", animation: "duel-crown-drop 900ms 300ms cubic-bezier(0.34,1.56,0.64,1) both" }}
          >
            👑
          </span>
        </div>
        <span
          className="relative mt-4 text-[60px] italic leading-none"
          style={{ color: PALM.yellow, ...outlinedText(5, 7), animation: "duel-stamp 600ms 350ms cubic-bezier(0.34,1.56,0.64,1) both" }}
        >
          ¡GANA!
        </span>
        <span
          className="relative mt-2 max-w-[480px] truncate rounded-xl border-[4px] px-3 py-1 text-[30px] leading-none"
          style={{ background: meta.hex, borderColor: PALM.ink, color: PALM.white, boxShadow: stickerShadow(5), animation: "duel-tab 500ms 550ms cubic-bezier(0.34,1.56,0.64,1) both" }}
        >
          {handle(f.username)}
        </span>
        <span
          className="relative mt-4 rounded-lg border-[3px] px-2.5 py-1 text-[17px] leading-none"
          style={{ background: PALM.ink, borderColor: PALM.white, color: PALM.white, animation: "duel-tab 500ms 750ms ease both" }}
        >
          {stat(winner)}
        </span>
      </div>
    </>
  );
}

/** Escenas grandes del duelo (encima de todo, unos segundos). */
export function DuelSplash({ duel }: { duel: LiveOverlayDuel }) {
  const [splash, setSplash] = useState<{ id: string; kind: "start" | "finish"; duel: LiveOverlayDuel } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef(duel);
  latest.current = duel;

  useFreshEvent(duel.event, (event) => {
    if (event.kind !== "start" && event.kind !== "finish") return;
    setSplash({ id: event.id, kind: event.kind, duel: latest.current });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setSplash(null), event.kind === "start" ? START_MS : RESULT_MS);
    if (event.kind === "start") {
      playOverlaySfx("whoosh");
      window.setTimeout(() => playOverlaySfx("explosion"), 380);
      window.setTimeout(() => playOverlaySfx("alert"), 1100);
    } else {
      playOverlaySfx(event.side ? "levelup" : "ko");
    }
  });
  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (!splash) return null;
  return (
    <>
      <DuelKeyframes />
      {splash.kind === "start" ? <StartSplash key={splash.id} duel={splash.duel} /> : <ResultSplash key={splash.id} duel={splash.duel} />}
    </>
  );
}

function DuelKeyframes() {
  return (
    <style>{`
      @keyframes duel-enter-a { 0% { opacity: 0; transform: translateX(-40px); } 100% { opacity: 1; transform: none; } }
      @keyframes duel-enter-b { 0% { opacity: 0; transform: translateX(40px); } 100% { opacity: 1; transform: none; } }
      @keyframes duel-turn-glow { 0%,100% { opacity: 0.45; } 50% { opacity: 1; } }
      @keyframes duel-ring { 0% { opacity: 0.9; transform: scale(0.85); } 100% { opacity: 0; transform: scale(1.25); } }
      @keyframes duel-sheen { 0% { transform: translateX(-120%); } 100% { transform: translateX(260%); } }
      @keyframes duel-flash { 0% { opacity: 0.85; } 100% { opacity: 0; } }
      @keyframes duel-float { 0% { opacity: 0; transform: translateY(6px) scale(0.6); } 18% { opacity: 1; transform: translateY(-10px) scale(1.15); } 70% { opacity: 1; transform: translateY(-30px) scale(1); } 100% { opacity: 0; transform: translateY(-44px) scale(0.95); } }
      @keyframes duel-crown { 0% { opacity: 0; transform: translateY(-12px) scale(0.3); } 100% { opacity: 1; } }
      @keyframes duel-wait { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.6; transform: scale(0.94); } }
      @keyframes duel-stamp { 0% { opacity: 0; transform: scale(2.2) rotate(-8deg); } 60% { opacity: 1; transform: scale(0.92) rotate(2deg); } 100% { opacity: 1; transform: scale(1) rotate(0); } }
      @keyframes duel-tab { 0% { opacity: 0; transform: translateY(8px) scale(0.6); } 100% { opacity: 1; transform: none; } }
      @keyframes duel-ready { 0%,100% { transform: scale(1); } 50% { transform: scale(1.12); } }
      @keyframes duel-slab-a {
        0% { transform: translateX(-120%) skewX(-8deg); opacity: 0; }
        10% { transform: translateX(10px); opacity: 1; }
        13% { transform: translateX(-6px); }
        16%, 86% { transform: translateX(0); opacity: 1; }
        100% { transform: translateX(-60px); opacity: 0; }
      }
      @keyframes duel-slab-b {
        0% { transform: translateX(120%) skewX(-8deg); opacity: 0; }
        10% { transform: translateX(-10px); opacity: 1; }
        13% { transform: translateX(6px); }
        16%, 86% { transform: translateX(0); opacity: 1; }
        100% { transform: translateX(60px); opacity: 0; }
      }
      @keyframes duel-splash-shake {
        0%, 10% { transform: none; } 11% { transform: translate(-7px, 3px); } 13% { transform: translate(6px, -3px); }
        15% { transform: translate(-4px, 2px); } 17% { transform: translate(3px, -1px); } 19%, 100% { transform: none; }
      }
      @keyframes duel-impact { 0%, 9% { opacity: 0; transform: translate(-50%, -50%) scale(0.2); } 12% { opacity: 1; transform: translate(-50%, -50%) scale(1); } 30% { opacity: 0; transform: translate(-50%, -50%) scale(1.8); } 100% { opacity: 0; } }
      @keyframes duel-vs-stamp {
        0%, 10% { opacity: 0; transform: translate(-50%, -50%) scale(2.6) rotate(-14deg); }
        15% { opacity: 1; transform: translate(-50%, -50%) scale(0.9) rotate(4deg); }
        19%, 86% { opacity: 1; transform: translate(-50%, -50%) scale(1) rotate(-4deg); }
        100% { opacity: 0; transform: translate(-50%, -50%) scale(1.3) rotate(-4deg); }
      }
      @keyframes duel-fight-text {
        0%, 26% { opacity: 0; transform: translateX(-50%) scale(0.4); }
        32% { opacity: 1; transform: translateX(-50%) scale(1.15) rotate(-3deg); }
        36%, 86% { opacity: 1; transform: translateX(-50%) scale(1) rotate(-3deg); }
        100% { opacity: 0; transform: translateX(-50%) scale(1.2) rotate(-3deg); }
      }
      @keyframes duel-result { 0% { opacity: 0; } 4% { opacity: 1; } 92% { opacity: 1; } 100% { opacity: 0; } }
      @keyframes duel-rays { from { transform: translate(-50%, -50%) rotate(0deg); } to { transform: translate(-50%, -50%) rotate(360deg); } }
      @keyframes duel-winner-pop { 0% { opacity: 0; transform: scale(0.3); } 100% { opacity: 1; transform: scale(1); } }
      @keyframes duel-crown-drop { 0% { opacity: 0; transform: translate(-50%, -60px) rotate(-30deg); } 100% { opacity: 1; transform: translate(-50%, 0) rotate(-8deg); } }
    `}</style>
  );
}
