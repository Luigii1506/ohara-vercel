"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ChatPlatformBadge } from "@/components/live-overlay/scenes/UnifiedChat";
import { WORD_GAME_ICON, type LiveOverlayWordGame, type WordEvent, type WordScore } from "@/lib/live-overlay/wordGame";
import { PALM, outlinedText, stickerShadow } from "@/components/live-overlay/overlayTheme";
import ConfettiLayer from "@/components/live-overlay/scenes/ConfettiLayer";
import { overlayNow } from "@/lib/live-overlay/clock";
import { playOverlaySfx } from "@/lib/live-overlay/sfx";

/**
 * «Adivina la palabra» en el overlay. Convive con la fila, la carta y lo demás:
 *
 *   ┌──────────────────────────────────────────────────────────┐
 *   │ ✏️ ADIVINA EL DIBUJO · 3/10   [L][_][_][F][_]    +3 PTS  │  ← franja en la zona segura
 *   │ «El capitán del sombrero de paja»            ⏱ 0:42      │
 *   └──────────────────────────────────────────────────────────┘
 *   (◉)12  ← columna de la izquierda: avatares con sus puntos, se reordenan solos
 *   (◉) 9
 *
 * Escenas de unos segundos (cada evento una sola vez, solo si es reciente):
 *   · start   → «¡A ADIVINAR!» + cómo se juega
 *   · solved  → avatar con rayos, «¡@x LA ADIVINÓ!», la palabra en fichas, +N, racha, ¿nuevo líder?, confeti
 *   · skip    → «Nadie la sacó… era: LUFFY»
 *   · finish  → podio del top 3 con corona y confeti
 *   · «¡Casi!» → aviso chiquito bajo la franja (a quien le faltó una letra)
 *   · letra   → la ficha gira y se destapa
 */

export const WORD_BAR_H = 92;
export const WORD_BOARD_W = 78;

const FRESH_MS = 8000;
const SOLVED_MS = 5600;
const SKIP_MS = 4200;
const START_MS = 3600;
const FINISH_MS = 11000;
const RANK_COLORS = ["#FFD23F", "#E6E9F0", "#FF9A4D"];

// Con RegExp(): el target de TS no acepta el flag /u literal.
const LETTER_RE = new RegExp("[\\p{L}\\p{N}]", "u");

const fresh = (at: string | null | undefined, ms = FRESH_MS) => Boolean(at) && overlayNow() - Date.parse(at!) < ms;
const handle = (name: string | null | undefined) => `@${String(name ?? "").replace(/^@+/, "")}`;

function useFreshEvent(event: WordEvent | null | undefined, onNew: (event: WordEvent) => void) {
  const seen = useRef<string | null>(null);
  const cb = useRef(onNew);
  cb.current = onNew;
  useEffect(() => {
    if (!event || seen.current === event.id) return;
    const first = seen.current === null;
    seen.current = event.id;
    // Al cargar el overlay no se repite lo viejo.
    if (!fresh(event.at) || (first && !fresh(event.at, 3000))) return;
    cb.current(event);
  }, [event]);
}

/** Reloj local (hora del servidor) que avanza cada `ms`. */
function useNow(ms: number, enabled = true) {
  const [now, setNow] = useState(() => overlayNow());
  useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(() => setNow(overlayNow()), ms);
    return () => window.clearInterval(id);
  }, [ms, enabled]);
  return now;
}

function Avatar({ who, size, ring, outline = PALM.ink }: { who: { username: string | null; avatarUrl: string | null }; size: number; ring: string; outline?: string }) {
  const style: CSSProperties = {
    width: size,
    height: size,
    boxShadow: `0 0 0 3px ${ring}, 0 0 0 ${size > 60 ? 7 : 5}px ${outline}`,
    background: PALM.white,
  };
  return who.avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={who.avatarUrl} alt="" className="shrink-0 rounded-full object-cover" style={style} />
  ) : (
    <span className="grid shrink-0 place-items-center rounded-full uppercase leading-none" style={{ ...style, color: PALM.ink, fontSize: size * 0.5 }}>
      {String(who.username ?? "?").replace(/^@+/, "").slice(0, 1)}
    </span>
  );
}

// ─── Fichas de la palabra ─────────────────────────────────────────────────

function Tiles({
  chars,
  shown,
  width,
  maxTile = 34,
  solvedStyle = false,
  stagger = 70,
}: {
  /** Carácter de cada posición (null = no se sabe todavía). */
  chars: (string | null)[];
  /** Posiciones destapadas. */
  shown: Set<number>;
  width: number;
  maxTile?: number;
  solvedStyle?: boolean;
  stagger?: number;
}) {
  const gap = 4;
  const slots = chars.map((ch) => (ch === " " ? "space" : "tile"));
  const tiles = slots.filter((s) => s === "tile").length;
  const spaces = slots.length - tiles;
  const size = Math.max(14, Math.min(maxTile, Math.floor((width - gap * (slots.length - 1) - spaces * 6) / Math.max(1, tiles))));
  let order = 0;
  return (
    <div className="flex items-center justify-center" style={{ gap }}>
      {chars.map((ch, i) => {
        if (ch === " ") return <span key={i} style={{ width: Math.round(size * 0.35) }} />;
        const isPunct = ch !== null && !LETTER_RE.test(ch);
        const open = isPunct || shown.has(i);
        const delay = solvedStyle ? order++ * stagger : 0;
        return (
          <span
            key={`${i}-${open ? "o" : "c"}`}
            className="grid shrink-0 place-items-center rounded-[7px] uppercase leading-none"
            style={{
              width: size,
              height: Math.round(size * 1.18),
              fontSize: Math.round(size * 0.72),
              background: isPunct ? "transparent" : open ? (solvedStyle ? PALM.lime : PALM.white) : PALM.ink,
              color: PALM.ink,
              border: isPunct ? "none" : `3px solid ${open ? PALM.ink : PALM.white}`,
              boxShadow: isPunct ? "none" : `2px 3px 0 0 ${PALM.ink}`,
              animation: open && !isPunct ? `word-tile-flip 0.55s ${delay}ms cubic-bezier(0.34,1.56,0.64,1) both` : undefined,
            }}
          >
            {open ? ch : (
              <span className="block rounded-full" style={{ width: Math.round(size * 0.45), height: 3, background: PALM.white, marginTop: Math.round(size * 0.5) }} />
            )}
          </span>
        );
      })}
    </div>
  );
}

// ─── Franja ───────────────────────────────────────────────────────────────

export function WordGameBar({ game, width, onDue }: { game: LiveOverlayWordGame; width: number; onDue?: () => void }) {
  const current = game.current;
  const solved = game.solved;
  const now = useNow(400, game.phase === "playing" || game.phase === "solved");
  const [close, setClose] = useState<{ id: string; username: string } | null>(null);
  const seenClose = useRef<Set<string>>(new Set());
  const firstClose = useRef(true);
  const hintsSeen = useRef(0);

  // «¡Casi!»: los nuevos, uno a la vez.
  useEffect(() => {
    const ids = game.close.map((c) => c.id);
    if (firstClose.current) {
      firstClose.current = false;
      ids.forEach((id) => seenClose.current.add(id));
      return;
    }
    const fresh = game.close.filter((c) => !seenClose.current.has(c.id));
    fresh.forEach((c) => seenClose.current.add(c.id));
    const last = fresh[fresh.length - 1];
    if (!last) return;
    setClose({ id: last.id, username: last.username });
    playOverlaySfx("pop");
    const t = window.setTimeout(() => setClose((c) => (c?.id === last.id ? null : c)), 2600);
    return () => window.clearTimeout(t);
  }, [game.close]);

  // Ya pasó el festejo: pide el estado nuevo (el servidor saca la siguiente palabra al leer).
  const dueFired = useRef<string | null>(null);
  useEffect(() => {
    if (game.phase !== "solved" || !game.nextAt || !onDue) return;
    if (now >= Date.parse(game.nextAt) + 250 && dueFired.current !== game.nextAt) {
      dueFired.current = game.nextAt;
      onDue();
    }
  }, [now, game.phase, game.nextAt, onDue]);

  const shownHints = current ? current.hints.filter((h) => Date.parse(h.at) <= now) : [];
  useEffect(() => {
    if (shownHints.length > hintsSeen.current && hintsSeen.current > 0) playOverlaySfx("ding");
    hintsSeen.current = shownHints.length;
  }, [shownHints.length]);
  useEffect(() => {
    hintsSeen.current = 0;
  }, [current?.id]);

  let chars: (string | null)[] = [];
  let shown = new Set<number>();
  if (game.phase === "playing" && current) {
    chars = [...current.mask];
    for (const h of shownHints) chars[h.i] = h.ch;
    shown = new Set(shownHints.map((h) => h.i));
  } else if (solved && (game.phase === "solved" || game.phase === "finished")) {
    chars = Array.from(solved.word);
    shown = new Set(chars.map((_, i) => i));
  }

  const elapsed = current ? Math.max(0, Math.floor((now - Date.parse(current.startedAt)) / 1000)) : 0;
  const clock = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}`;
  const nextLeft = game.phase === "solved" && game.nextAt ? Math.max(0, Date.parse(game.nextAt) - now) : null;
  const leader = game.scores[0];
  const counter = game.total ? `${Math.max(1, game.number)}/${game.total}` : "";

  const sub =
    game.phase === "playing"
      ? current?.hint
        ? `«${current.hint}»`
        : "¡Escribe la palabra en el chat!"
      : game.phase === "solved"
        ? solved?.skipped
          ? "Nadie la sacó… ¡va la siguiente!"
          : `${handle(solved?.username)} +${solved?.points} ${solved?.points === 1 ? "punto" : "puntos"}${solved?.seconds != null ? ` · en ${solved.seconds} s` : ""}`
        : game.phase === "waiting"
          ? "Prepárense para la siguiente palabra…"
          : game.phase === "finished"
            ? leader
              ? `¡Ganó ${handle(leader.username)} con ${leader.points} pts!`
              : "¡Se acabó!"
            : "";

  const tilesW = width - 128;
  return (
    <div className="relative shrink-0" style={{ width, height: WORD_BAR_H }}>
      <WordKeyframes />
      <div
        key={current?.id ?? game.phase}
        className="flex h-full flex-col justify-center rounded-2xl border-[4px] px-3 [animation:word-bar-in_0.45s_cubic-bezier(0.22,1,0.36,1)]"
        style={{ background: PALM.ink, borderColor: PALM.ink, boxShadow: stickerShadow(6), width: width - 10 }}
      >
        <div className="flex items-center gap-2" style={{ height: 50 }}>
          {/* Título */}
          <div className="flex w-[100px] shrink-0 flex-col leading-none">
            <span className="text-[13px] uppercase tracking-wide" style={{ color: PALM.lime }}>
              {WORD_GAME_ICON} {game.title}
            </span>
            <span className="mt-1 text-[12px] tabular-nums" style={{ color: "rgba(255,255,255,0.7)" }}>
              {game.phase === "finished" ? "Final" : counter ? `Palabra ${counter}` : ""}
              {game.target ? ` · meta ${game.target}` : ""}
            </span>
          </div>

          {/* Palabra */}
          <div className="min-w-0 flex-1">
            {chars.length && current?.showMask !== false ? (
              <Tiles chars={chars} shown={shown} width={tilesW} solvedStyle={game.phase !== "playing"} />
            ) : game.phase === "playing" ? (
              <div className="text-center text-[26px] uppercase leading-none [animation:word-pulse_1.4s_ease-in-out_infinite]" style={{ color: PALM.white }}>
                ¿Cuál es?
              </div>
            ) : game.phase === "waiting" ? (
              <div className="text-center text-[22px] uppercase leading-none [animation:word-pulse_1.4s_ease-in-out_infinite]" style={{ color: PALM.white }}>
                Ahí viene…
              </div>
            ) : chars.length ? (
              <Tiles chars={chars} shown={shown} width={tilesW} solvedStyle />
            ) : (
              <div className="text-center text-[26px] uppercase leading-none" style={{ color: PALM.yellow }}>
                🏆
              </div>
            )}
          </div>

          {/* Puntos de la palabra / reloj */}
          <div className="flex w-[52px] shrink-0 flex-col items-center gap-1 leading-none">
            {game.phase === "playing" && current ? (
              <>
                <span className="-rotate-3 rounded-lg px-1.5 py-0.5 text-[17px] tabular-nums" style={{ background: PALM.lime, color: PALM.ink, boxShadow: `0 0 0 2px ${PALM.white}` }}>
                  +{current.points}
                </span>
                <span className="text-[12px] tabular-nums" style={{ color: "rgba(255,255,255,0.75)" }}>
                  ⏱ {clock}
                </span>
              </>
            ) : game.phase === "solved" && solved && !solved.skipped ? (
              <span className="text-[26px] [animation:word-pop_0.6s_cubic-bezier(0.34,1.56,0.64,1)]">✅</span>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-2" style={{ height: 26 }}>
          <span
            className="min-w-0 flex-1 truncate text-[15px] leading-none"
            style={{ color: game.phase === "solved" && !solved?.skipped ? PALM.lime : PALM.white }}
          >
            {sub}
          </span>
        </div>

        {/* Cuenta para la siguiente palabra */}
        {nextLeft !== null && game.nextAt ? (
          <div className="absolute bottom-[3px] left-3 right-4 h-[4px] overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,0.15)" }}>
            <div
              key={game.nextAt}
              className="h-full rounded-full"
              style={{ background: PALM.lime, width: "100%", transformOrigin: "left", animation: `word-countdown ${Math.max(0.3, nextLeft / 1000)}s linear forwards` }}
            />
          </div>
        ) : null}
      </div>

      {/* ¡Casi! */}
      {close ? (
        <div
          key={close.id}
          className="absolute -bottom-4 right-6 z-10 flex -rotate-3 items-center gap-1 rounded-xl px-2.5 py-1 text-[16px] leading-none [animation:word-close_2.6s_ease-out_forwards]"
          style={{ background: PALM.yellow, color: PALM.ink, boxShadow: stickerShadow(3) }}
        >
          🔥 ¡{handle(close.username)} casi!
        </div>
      ) : null}
    </div>
  );
}

// ─── Tabla de la izquierda ────────────────────────────────────────────────

const ROW_H = 62;
const HEAD_H = 26;

export function WordLeaderboard({ game, height }: { game: LiveOverlayWordGame; height: number }) {
  const [fx, setFx] = useState<{ id: string; key: string; points: number } | null>(null);
  useFreshEvent(game.event, (event) => {
    if ((event.kind === "solved" || event.kind === "award") && event.username && event.points) {
      const score = game.scores.find((s) => s.username === event.username);
      if (score) setFx({ id: event.id, key: score.key, points: event.points });
    }
  });
  useEffect(() => {
    if (!fx) return;
    const t = window.setTimeout(() => setFx(null), 1800);
    return () => window.clearTimeout(t);
  }, [fx]);

  const fit = Math.max(1, Math.floor((height - HEAD_H - 8) / ROW_H));
  const rows = game.scores.slice(0, fit);
  const hidden = game.scores.length - rows.length;
  if (!rows.length) return null;
  return (
    <div className="absolute inset-y-0 left-0 [animation:word-board-in_0.45s_ease-out]" style={{ width: WORD_BOARD_W }}>
      <WordKeyframes />
      <div className="flex justify-center">
        <div className="flex items-center gap-1 rounded-full px-2 leading-none" style={{ height: HEAD_H - 4, background: PALM.ink, boxShadow: stickerShadow(3) }}>
          <span className="text-[13px] uppercase tracking-wide" style={{ color: PALM.lime }}>
            🏆 Top
          </span>
        </div>
      </div>
      <div className="relative mt-2" style={{ height: rows.length * ROW_H + (hidden > 0 ? 20 : 0) }}>
        {rows.map((s, index) => (
          <ScoreRow key={s.key} score={s} index={index} fx={fx?.key === s.key ? fx : null} />
        ))}
        {hidden > 0 ? (
          <div className="absolute left-0 right-0 text-center text-[13px] leading-none" style={{ top: rows.length * ROW_H, color: PALM.white, ...outlinedText(2, 2) }}>
            +{hidden}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Notita de TikTok en la foto de quien juega desde TikTok (lib/tiktok/chatGames.ts: su llave empieza con «tt:»). */
function TikTokMark({ scoreKey, size }: { scoreKey: string; size: number }) {
  if (!scoreKey.startsWith("tt:")) return null;
  return (
    <span className="absolute" style={{ left: -size * 0.25, bottom: -size * 0.2 }} aria-label="TikTok">
      <ChatPlatformBadge platform="tiktok" size={size} />
    </span>
  );
}

function ScoreRow({ score, index, fx }: { score: WordScore; index: number; fx: { id: string; points: number } | null }) {
  const ring = index < 3 ? RANK_COLORS[index] : PALM.white;
  const size = index === 0 ? 46 : 40;
  return (
    <div
      className="absolute left-0 right-0 flex flex-col items-center"
      style={{ top: index * ROW_H, height: ROW_H, transition: "top 0.6s cubic-bezier(0.34,1.4,0.64,1)" }}
    >
      <div className={`relative ${fx ? "[animation:word-score-bump_0.7s_cubic-bezier(0.34,1.56,0.64,1)]" : ""}`} style={{ marginTop: index === 0 ? 0 : 3 }}>
        <Avatar who={score} size={size} ring={ring} />
        <TikTokMark scoreKey={score.key} size={Math.round(size * 0.5)} />
        {index === 0 ? (
          <span className="absolute -top-3 left-1/2 -translate-x-1/2 -rotate-12 text-[18px] leading-none [animation:word-pop_0.6s_ease-out]" aria-hidden>
            👑
          </span>
        ) : null}
        {score.streak >= 2 ? (
          <span className="absolute -right-2 -top-1 text-[15px] leading-none" aria-hidden>
            🔥
          </span>
        ) : null}
        {fx ? (
          <span
            key={fx.id}
            className="absolute -right-6 top-0 text-[20px] leading-none [animation:word-float_1.6s_ease-out_forwards]"
            style={{ color: fx.points > 0 ? PALM.lime : PALM.red, ...outlinedText(2, 3) }}
          >
            {fx.points > 0 ? `+${fx.points}` : fx.points}
          </span>
        ) : null}
      </div>
      <span
        className="-mt-2 rounded-full px-1.5 text-[14px] leading-[18px] tabular-nums"
        style={{ background: index === 0 ? PALM.lime : PALM.white, color: PALM.ink, boxShadow: `0 0 0 2px ${PALM.ink}`, zIndex: 1 }}
      >
        {score.points}
      </span>
    </div>
  );
}

// ─── Escenas grandes ──────────────────────────────────────────────────────

type Splash =
  | { id: string; kind: "start"; game: LiveOverlayWordGame }
  | { id: string; kind: "solved"; event: WordEvent }
  | { id: string; kind: "skip"; event: WordEvent }
  | { id: string; kind: "finish"; event: WordEvent; game: LiveOverlayWordGame };

export function WordGameSplash({
  game,
  className,
  onPlaying,
}: {
  game: LiveOverlayWordGame;
  className?: string;
  /** Avisa si hay escena en pantalla (el overlay esconde el HUD mientras tanto). */
  onPlaying?: (playing: boolean) => void;
}) {
  const [splash, setSplash] = useState<Splash | null>(null);
  const playingCb = useRef(onPlaying);
  playingCb.current = onPlaying;
  useEffect(() => {
    playingCb.current?.(Boolean(splash));
  }, [splash]);
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef(game);
  latest.current = game;

  useFreshEvent(game.event, (event) => {
    let next: Splash | null = null;
    let ms = 0;
    if (event.kind === "start") {
      next = { id: event.id, kind: "start", game: latest.current };
      ms = START_MS;
      playOverlaySfx("whoosh");
      window.setTimeout(() => playOverlaySfx("alert"), 500);
    } else if (event.kind === "solved") {
      next = { id: event.id, kind: "solved", event };
      ms = SOLVED_MS;
      playOverlaySfx("coin");
      window.setTimeout(() => playOverlaySfx(event.tookLead ? "levelup" : "ding"), 350);
    } else if (event.kind === "skip") {
      next = { id: event.id, kind: "skip", event };
      ms = SKIP_MS;
      playOverlaySfx("ko");
    } else if (event.kind === "finish") {
      next = { id: event.id, kind: "finish", event, game: latest.current };
      ms = FINISH_MS;
      playOverlaySfx("levelup");
      window.setTimeout(() => playOverlaySfx("levelup"), 700);
    }
    if (!next) return;
    setSplash(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setSplash(null), ms);
  });
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      playingCb.current?.(false);
    },
    []
  );

  if (!splash) return null;
  return (
    <div className={`${className ?? ""} pointer-events-none absolute inset-0 z-30`}>
      <WordKeyframes />
      {splash.kind === "start" ? <StartSplash key={splash.id} game={splash.game} /> : null}
      {splash.kind === "solved" ? <SolvedSplash key={splash.id} event={splash.event} /> : null}
      {splash.kind === "skip" ? <SkipSplash key={splash.id} event={splash.event} /> : null}
      {splash.kind === "finish" ? <FinishSplash key={splash.id} game={splash.game} /> : null}
    </div>
  );
}

/** Centro de la zona segura del lienzo del overlay. */
const CENTER: CSSProperties = { left: 82 + 269, top: 240 + 207 };

function Rays({ color, size }: { color: string; size: number }) {
  return (
    <div
      className="absolute rounded-full"
      style={{
        ...CENTER,
        width: size,
        height: size,
        background: `repeating-conic-gradient(${color} 0deg 10deg, transparent 10deg 24deg)`,
        // Sin transparencias a medias: sobre el chroma magenta saldrían rosas.
        animation: "word-rays 9s linear infinite, word-fade-in 0.5s ease-out both",
      }}
    />
  );
}

function StartSplash({ game }: { game: LiveOverlayWordGame }) {
  return (
    <div className="absolute inset-0 [animation:word-splash_3.6s_ease-in-out_both]">
      <div className="absolute flex flex-col items-center gap-3" style={{ ...CENTER, transform: "translate(-50%, -50%)" }}>
        <div className="text-[64px] leading-none [animation:word-pop_0.7s_cubic-bezier(0.34,1.56,0.64,1)_both]">{WORD_GAME_ICON}</div>
        <div
          className="-rotate-3 whitespace-nowrap rounded-2xl border-[4px] px-5 py-2 text-[44px] uppercase leading-none [animation:word-stamp_0.6s_0.15s_cubic-bezier(0.34,1.56,0.64,1)_both]"
          style={{ background: PALM.lime, borderColor: PALM.ink, color: PALM.ink, boxShadow: stickerShadow(8) }}
        >
          ¡A adivinar!
        </div>
        <div
          className="whitespace-nowrap rounded-xl px-3 py-1.5 text-[20px] leading-none [animation:word-rise_0.5s_0.6s_ease-out_both]"
          style={{ background: PALM.ink, color: PALM.white, boxShadow: stickerShadow(4) }}
        >
          El primero que la escriba en el chat gana
          {game.target ? ` · meta ${game.target} pts` : ""}
        </div>
      </div>
    </div>
  );
}

function SolvedSplash({ event }: { event: WordEvent }) {
  const word = String(event.word ?? "");
  const chars = Array.from(word);
  return (
    <>
      <ConfettiLayer durationMs={2600} />
      <div className="absolute inset-0 [animation:word-splash_5.6s_ease-in-out_both]">
        <Rays color={event.tookLead ? "#FFD23F" : PALM.lime} size={520} />
        <div className="absolute flex flex-col items-center" style={{ ...CENTER, transform: "translate(-50%, -54%)", width: 520 }}>
          <div className="relative [animation:word-pop_0.6s_cubic-bezier(0.34,1.56,0.64,1)_both]">
            <Avatar who={{ username: event.username ?? "?", avatarUrl: event.avatarUrl ?? null }} size={104} ring={PALM.lime} />
            {(event.streak ?? 0) >= 2 ? (
              <span
                className="absolute -right-10 -top-2 rotate-12 rounded-xl px-2 py-1 text-[20px] leading-none [animation:word-stamp_0.5s_0.5s_both]"
                style={{ background: PALM.red, color: PALM.white, boxShadow: stickerShadow(3) }}
              >
                🔥 x{event.streak}
              </span>
            ) : null}
          </div>
          <div className="mt-4 whitespace-nowrap text-[40px] uppercase leading-none [animation:word-rise_0.45s_0.2s_ease-out_both]" style={{ color: PALM.white, ...outlinedText(4, 6) }}>
            ¡{handle(event.username)}!
          </div>
          <div
            className="mt-2 -rotate-2 rounded-xl px-3 py-1 text-[24px] uppercase leading-none [animation:word-stamp_0.5s_0.35s_cubic-bezier(0.34,1.56,0.64,1)_both]"
            style={{ background: PALM.ink, color: PALM.lime, boxShadow: stickerShadow(4) }}
          >
            La adivinó · +{event.points} {event.points === 1 ? "pt" : "pts"}
          </div>
          <div className="mt-4 [animation:word-rise_0.4s_0.55s_ease-out_both]">
            <Tiles chars={chars} shown={new Set(chars.map((_, i) => i))} width={480} maxTile={44} solvedStyle stagger={90} />
          </div>
          {event.tookLead ? (
            <div
              className="mt-4 rotate-2 rounded-xl px-3 py-1 text-[26px] uppercase leading-none [animation:word-stamp_0.5s_1.2s_cubic-bezier(0.34,1.56,0.64,1)_both]"
              style={{ background: "#FFD23F", color: PALM.ink, boxShadow: stickerShadow(4) }}
            >
              👑 ¡Nuevo líder!
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}

function SkipSplash({ event }: { event: WordEvent }) {
  const chars = Array.from(String(event.word ?? ""));
  return (
    <div className="absolute inset-0 [animation:word-splash_4.2s_ease-in-out_both]">
      <div className="absolute flex flex-col items-center" style={{ ...CENTER, transform: "translate(-50%, -50%)", width: 520 }}>
        <div className="text-[54px] leading-none [animation:word-pop_0.6s_both]">😵</div>
        <div className="mt-2 whitespace-nowrap text-[34px] uppercase leading-none [animation:word-rise_0.4s_0.15s_both]" style={{ color: PALM.white, ...outlinedText(4, 5) }}>
          Nadie la sacó…
        </div>
        <div className="mt-2 text-[20px] uppercase leading-none [animation:word-rise_0.4s_0.3s_both]" style={{ color: PALM.yellow, ...outlinedText(3, 3) }}>
          La palabra era
        </div>
        <div className="mt-3 [animation:word-rise_0.4s_0.45s_both]">
          <Tiles chars={chars} shown={new Set(chars.map((_, i) => i))} width={480} maxTile={44} solvedStyle stagger={80} />
        </div>
      </div>
    </div>
  );
}

function FinishSplash({ game }: { game: LiveOverlayWordGame }) {
  const top = game.scores.slice(0, 3);
  // Podio: 2.º a la izquierda, 1.º al centro (más alto), 3.º a la derecha.
  const slots = [
    { s: top[1], rank: 1, h: 104, size: 70, delay: 0.5 },
    { s: top[0], rank: 0, h: 136, size: 92, delay: 0.9 },
    { s: top[2], rank: 2, h: 86, size: 62, delay: 0.2 },
  ];
  const winner = top[0];
  // Se terminó sin que nadie sumara: solo el aviso, sin podio ni confeti.
  if (!winner) {
    return (
      <div className="absolute inset-0 [animation:word-splash_4.5s_ease-in-out_both]">
        <div className="absolute flex flex-col items-center gap-3" style={{ ...CENTER, transform: "translate(-50%, -50%)" }}>
          <div
            className="-rotate-3 whitespace-nowrap rounded-2xl border-[4px] px-5 py-2 text-[44px] uppercase leading-none [animation:word-stamp_0.6s_cubic-bezier(0.34,1.56,0.64,1)_both]"
            style={{ background: PALM.white, borderColor: PALM.ink, color: PALM.ink, boxShadow: stickerShadow(8) }}
          >
            ¡Se acabó!
          </div>
          <div
            className="whitespace-nowrap rounded-xl px-3 py-1.5 text-[20px] leading-none [animation:word-rise_0.5s_0.5s_ease-out_both]"
            style={{ background: PALM.ink, color: PALM.white, boxShadow: stickerShadow(4) }}
          >
            Nadie sumó puntos esta vez
          </div>
        </div>
      </div>
    );
  }
  return (
    <>
      <ConfettiLayer durationMs={5000} />
      <div className="absolute inset-0 [animation:word-splash_11s_ease-in-out_both]">
        <Rays color="#FFD23F" size={620} />
        <div className="absolute flex flex-col items-center" style={{ ...CENTER, transform: "translate(-50%, -50%)", width: 540 }}>
          <div
            className="-rotate-3 whitespace-nowrap rounded-2xl border-[4px] px-5 py-1.5 text-[42px] uppercase leading-none [animation:word-stamp_0.6s_cubic-bezier(0.34,1.56,0.64,1)_both]"
            style={{ background: "#FFD23F", borderColor: PALM.ink, color: PALM.ink, boxShadow: stickerShadow(7) }}
          >
            🏆 ¡Ganador!
          </div>
          {winner ? (
            <div className="mt-2 whitespace-nowrap text-[30px] leading-none [animation:word-rise_0.4s_1.4s_both]" style={{ color: PALM.white, ...outlinedText(4, 5) }}>
              {handle(winner.username)} · {winner.points} pts
            </div>
          ) : null}
          <div className="mt-5 flex items-end gap-3">
            {slots.map(({ s, rank, h, size, delay }) =>
              s ? (
                <div key={s.key} className="flex flex-col items-center" style={{ animation: `word-rise 0.5s ${delay}s cubic-bezier(0.34,1.56,0.64,1) both` }}>
                  <div className="relative mb-2">
                    {rank === 0 ? (
                      <span className="absolute -top-8 left-1/2 text-[34px] leading-none" style={{ animation: "word-crown 0.6s 1.3s cubic-bezier(0.34,1.56,0.64,1) both" }}>
                        👑
                      </span>
                    ) : null}
                    <Avatar who={s} size={size} ring={RANK_COLORS[rank]} />
                    <TikTokMark scoreKey={s.key} size={Math.round(size * 0.4)} />
                  </div>
                  <div
                    className="flex w-[124px] flex-col items-center justify-start rounded-t-xl border-[4px] pt-1.5 leading-none"
                    style={{ height: h, background: RANK_COLORS[rank], borderColor: PALM.ink, color: PALM.ink, boxShadow: `5px 0 0 0 ${PALM.ink}` }}
                  >
                    <span className="text-[30px]">{rank + 1}</span>
                    <span className="mt-1 max-w-[112px] truncate text-[14px]">{handle(s.username)}</span>
                    <span className="mt-1 text-[16px] tabular-nums">{s.points} pts</span>
                  </div>
                </div>
              ) : null
            )}
          </div>
        </div>
      </div>
    </>
  );
}

function WordKeyframes() {
  return (
    <style>{`
      @keyframes word-bar-in { 0% { opacity: 0; transform: translateY(-10px) scale(0.97); } 100% { opacity: 1; transform: none; } }
      @keyframes word-board-in { 0% { opacity: 0; transform: translateX(-16px); } 100% { opacity: 1; transform: none; } }
      @keyframes word-tile-flip { 0% { transform: rotateY(90deg) scale(0.7); } 100% { transform: rotateY(0) scale(1); } }
      @keyframes word-pulse { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.65; transform: scale(0.96); } }
      @keyframes word-pop { 0% { opacity: 0; transform: scale(0.3); } 100% { opacity: 1; transform: scale(1); } }
      @keyframes word-stamp { 0% { opacity: 0; transform: scale(2.2) rotate(-8deg); } 60% { opacity: 1; transform: scale(0.92); } 100% { opacity: 1; transform: scale(1); } }
      @keyframes word-rise { 0% { opacity: 0; transform: translateY(18px); } 100% { opacity: 1; transform: none; } }
      @keyframes word-fade-in { 0% { opacity: 0; } 100% { opacity: 1; } }
      @keyframes word-rays { from { transform: translate(-50%, -50%) rotate(0deg); } to { transform: translate(-50%, -50%) rotate(360deg); } }
      @keyframes word-splash { 0% { opacity: 0; } 5% { opacity: 1; } 92% { opacity: 1; } 100% { opacity: 0; } }
      @keyframes word-crown { 0% { opacity: 0; transform: translate(-50%, -40px) rotate(-30deg); } 100% { opacity: 1; transform: translate(-50%, 0) rotate(-8deg); } }
      @keyframes word-countdown { from { transform: scaleX(1); } to { transform: scaleX(0); } }
      @keyframes word-close { 0% { opacity: 0; transform: translateY(8px) scale(0.6) rotate(-3deg); } 12% { opacity: 1; transform: scale(1.08) rotate(-3deg); } 20%, 82% { opacity: 1; transform: scale(1) rotate(-3deg); } 100% { opacity: 0; transform: translateY(-6px) rotate(-3deg); } }
      @keyframes word-score-bump { 0% { transform: scale(1); } 40% { transform: scale(1.25); } 100% { transform: scale(1); } }
      @keyframes word-float { 0% { opacity: 0; transform: translateY(6px) scale(0.6); } 18% { opacity: 1; transform: translateY(-8px) scale(1.2); } 70% { opacity: 1; transform: translateY(-24px); } 100% { opacity: 0; transform: translateY(-36px); } }
    `}</style>
  );
}
