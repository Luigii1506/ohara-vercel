"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ClipboardPaste,
  Crown,
  Eye,
  Flag,
  Lightbulb,
  Loader2,
  Lock,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  SkipForward,
  StepForward,
  Trash2,
  Trophy,
  Undo2,
} from "lucide-react";
import {
  WORD_POINTS_MAX,
  clampPoints,
  createEmptyWordGame,
  currentWord,
  hintSchedule,
  remainingWords,
  sortScores,
  wordListToText,
  type LiveOverlayWordGame,
  type WordEntry,
  type WordGameState,
  type WordScore,
} from "@/lib/live-overlay/wordGame";
import type { CounterActionResult } from "@/components/live-overlay/LiveCountersManager";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioIconButton,
  StudioInput,
  StudioSegmented,
  StudioTextarea,
} from "@/components/studio/ui";

/**
 * Adivina la palabra (Juegos → Adivina). El dueño 2026-12-17: sin «modos» (dibujo/adivinanza/palabra eran lo mismo).
 *
 *   Mesa     → lo que pasa ahorita, con UN botón principal según el momento (Empezar → Dar letra/Nadie → Siguiente → Juego nuevo)
 *   Puntos   → tabla con ± por persona y la meta
 *   Palabras → lista editable fila por fila (palabra, pista, puntos), «Pegar varias», Mezclar, Jugar esta
 *   Reglas   → puntos por defecto, meta, letras solas, rayitas, siguiente sola
 *
 * Todo se guarda solo. El panel lee el juego CON respuestas (`GET ?wordGame=1`); el overlay nunca las recibe.
 */

type RunAction = (payload: Record<string, unknown>, loadingKey: string) => Promise<CounterActionResult>;

const HINT_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: "No" },
  { value: 20, label: "20 s" },
  { value: 30, label: "30 s" },
  { value: 45, label: "45 s" },
  { value: 60, label: "60 s" },
];

const LETTER_RE = new RegExp("[\\p{L}\\p{N}]", "u");
const isLetter = (ch: string) => LETTER_RE.test(ch);
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

// ─── Piezas chicas ────────────────────────────────────────────────────────

function Switch({ on, onChange, disabled, label, hint }: { on: boolean; onChange: (on: boolean) => void; disabled?: boolean; label: string; hint?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="flex w-full items-center justify-between gap-3 rounded-lg px-1 py-1.5 text-left transition-colors disabled:opacity-50"
    >
      <span className="flex min-w-0 flex-col">
        <span className="text-xs font-medium text-st-text">{label}</span>
        {hint ? <span className="text-[11px] text-st-subtle">{hint}</span> : null}
      </span>
      <span aria-hidden className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? "bg-st-primary" : "bg-st-faint/50"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-st-surface shadow-sm transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
      </span>
    </button>
  );
}

function Stepper({ value, onChange, min = 1, max = WORD_POINTS_MAX, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; label: string }) {
  return (
    <div className="inline-flex h-8 items-center rounded-lg border border-st-border bg-st-surface" aria-label={label}>
      <button type="button" aria-label={`Menos ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)} className="grid h-full w-7 place-items-center text-st-subtle hover:text-st-ink disabled:opacity-30">
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className="min-w-[1.75rem] text-center text-sm font-semibold tabular-nums text-st-ink">{value}</span>
      <button type="button" aria-label={`Más ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)} className="grid h-full w-7 place-items-center text-st-subtle hover:text-st-ink disabled:opacity-30">
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function Avatar({ s, size = 28 }: { s: Pick<WordScore, "avatarUrl" | "username">; size?: number }) {
  return s.avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={s.avatarUrl} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span className="grid shrink-0 place-items-center rounded-full bg-st-muted text-xs font-semibold uppercase text-st-subtle" style={{ width: size, height: size }}>
      {s.username.slice(0, 1)}
    </span>
  );
}

function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-st-border-soft px-3.5 py-2.5">
      <span className="text-xs font-semibold text-st-text">{children}</span>
      {right}
    </div>
  );
}

/** Así ve la palabra el chat: rayitas y las letras que ya salieron. */
function ChatTiles({ word, revealed, showMask }: { word: string; revealed: Set<number>; showMask: boolean }) {
  if (!showMask) return <span className="text-xs text-st-subtle">El chat no ve rayitas (solo la pista).</span>;
  return (
    <div className="flex flex-wrap items-end gap-1">
      {Array.from(word).map((ch, i) =>
        !isLetter(ch) ? (
          <span key={i} className={ch === " " ? "w-2.5" : "px-0.5 text-sm font-semibold text-st-subtle"}>
            {ch === " " ? "" : ch}
          </span>
        ) : (
          <span
            key={i}
            className={`grid h-7 w-6 place-items-center rounded-md border text-sm font-bold uppercase ${
              revealed.has(i) ? "border-st-warn-line bg-st-warn-soft text-st-warn-ink" : "border-st-border bg-st-surface text-transparent"
            }`}
          >
            {revealed.has(i) ? ch : "·"}
          </span>
        )
      )}
    </div>
  );
}

// ─── Panel ────────────────────────────────────────────────────────────────

export default function WordGamePanel({
  overlayToken,
  live,
  runAction,
  actionLoading,
  variant,
}: {
  overlayToken: string | null;
  /** Lo que ve el overlay (para saber que algo cambió y volver a leer). */
  live: LiveOverlayWordGame | null;
  runAction: RunAction;
  actionLoading: string | null;
  variant: "desktop" | "mobile";
}) {
  const [game, setGame] = useState<WordGameState>(createEmptyWordGame);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"finish" | "reset" | null>(null);
  const [now, setNow] = useState(() => Date.now());
  /** Lista mientras se guarda (para que no «brinque» con la lectura del servidor). */
  const [draft, setDraft] = useState<WordEntry[] | null>(null);
  const saving = useRef(0);

  const load = useCallback(async () => {
    if (!overlayToken) return;
    const res = await fetch(`/api/admin/live-overlay?token=${encodeURIComponent(overlayToken)}&wordGame=1`, { cache: "no-store" });
    const data = await res.json().catch(() => null);
    if (!data?.ok) return;
    setGame(data.wordGame ? (data.wordGame as WordGameState) : createEmptyWordGame());
    if (!saving.current) setDraft(null);
    setLoaded(true);
  }, [overlayToken]);

  // Lee al abrir, cada vez que el overlay cambia y cada 4 s (por si el chat atinó).
  const signature = live ? `${live.phase}:${live.current?.id ?? ""}:${live.scores.map((s) => s.points).join(",")}:${live.event?.id ?? ""}` : "";
  useEffect(() => {
    load().catch(() => {});
  }, [load, signature]);
  useEffect(() => {
    const id = window.setInterval(() => load().catch(() => {}), 4000);
    return () => window.clearInterval(id);
  }, [load]);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const act = async (payload: Record<string, unknown>, key: string) => {
    setError(null);
    setConfirm(null);
    const result = await runAction(payload, key);
    if (!result.ok) setError(result.error ?? "No se pudo guardar el cambio");
    await load().catch(() => {});
    return result.ok;
  };
  const busy = (key: string) => actionLoading === key;
  const settings = (patch: Record<string, unknown>) => act({ action: "word_settings", settings: patch }, "word-settings");

  /** Guarda la lista completa (se manda como texto; el servidor conserva lo ya jugado por palabra). */
  const saveWords = async (next: WordEntry[]) => {
    setDraft(next);
    saving.current += 1;
    try {
      await act({ action: "word_list", text: wordListToText(next) }, "word-list");
    } finally {
      saving.current -= 1;
      if (!saving.current) setDraft(null);
    }
  };

  const words = draft ?? game.words;
  const word = currentWord(game);
  const scores = useMemo(() => sortScores(game.scores), [game.scores]);
  const left = remainingWords(game);
  const schedule = word ? hintSchedule(game, word) : [];
  const revealed = new Set(schedule.filter((h) => Date.parse(h.at) <= now).map((h) => h.i));
  const letterCount = word ? Array.from(word.answers[0]).filter(isLetter).length : 0;
  const hintMax = Math.floor(letterCount * 0.5);
  const elapsed = game.startedAt && game.phase === "playing" ? Math.max(0, Math.floor((now - Date.parse(game.startedAt)) / 1000)) : 0;
  const started = game.phase !== "idle";
  const leader = scores[0];
  const wide = variant === "desktop";

  // ── Mesa (lo que pasa ahorita) ──
  const stage = (() => {
    if (game.phase === "playing" && word) {
      const nextHintIn = schedule.find((h) => Date.parse(h.at) > now);
      return (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-st-subtle">
            <StudioBadge tone="live" dot>
              En juego
            </StudioBadge>
            <span className="tabular-nums">
              Palabra {game.played.length + 1} de {game.words.length}
            </span>
            <span className="text-st-faint">·</span>
            <span className="tabular-nums">⏱ {clock(elapsed)}</span>
            <span className="text-st-faint">·</span>
            <span className="font-medium text-st-text">+{word.points} {word.points === 1 ? "punto" : "puntos"}</span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-st-subtle">
              <Lock className="h-3 w-3" /> Solo tú la ves
            </span>
            <div className="break-words text-4xl font-bold tracking-wide text-st-ink">{word.answers[0].toUpperCase()}</div>
            {word.answers.length > 1 ? <div className="text-xs text-st-subtle">También vale: {word.answers.slice(1).join(" · ")}</div> : null}
          </div>

          <div className="flex flex-col gap-1.5 rounded-lg border border-st-border bg-st-hover px-3 py-2.5">
            <span className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-st-subtle">
              <Eye className="h-3 w-3" /> Así la ve el chat
            </span>
            <ChatTiles word={word.answers[0]} revealed={revealed} showMask={game.showMask} />
            {word.hint ? <span className="text-sm text-st-text">«{word.hint}»</span> : <span className="text-xs text-st-subtle">Sin pista: solo las rayitas.</span>}
          </div>

          {game.close.length ? (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-st-subtle">
              Casi la tienen:
              {game.close.slice(-4).map((c) => (
                <StudioBadge key={c.id} tone="warning">
                  @{c.username}
                </StudioBadge>
              ))}
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <StudioButton size="lg" variant="primary" disabled={busy("word-hint") || revealed.size >= hintMax} onClick={() => act({ action: "word_hint" }, "word-hint")}>
              {busy("word-hint") ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lightbulb className="h-4 w-4" />}
              Dar una letra
              <span className="tabular-nums text-st-subtle">
                {revealed.size}/{hintMax}
              </span>
            </StudioButton>
            <StudioButton size="lg" disabled={busy("word-skip")} onClick={() => act({ action: "word_skip" }, "word-skip")}>
              <SkipForward className="h-4 w-4" /> Nadie la sacó
            </StudioButton>
          </div>
          {nextHintIn && game.autoHintSec ? (
            <span className="-mt-2 text-[11px] text-st-subtle">Sale una letra sola en {Math.max(0, Math.ceil((Date.parse(nextHintIn.at) - now) / 1000))} s</span>
          ) : null}

          <GiveForm onGive={(username) => act({ action: "word_award", username, solve: true }, "word-give")} busy={busy("word-give")} />
        </div>
      );
    }

    if (game.phase === "solved" && game.solved) {
      const s = game.solved;
      const total = game.nextAt && game.solved.at ? Date.parse(game.nextAt) - Date.parse(game.solved.at) : 0;
      const remaining = game.nextAt ? Math.max(0, Date.parse(game.nextAt) - now) : 0;
      return (
        <div className="flex flex-col gap-4">
          {s.skipped ? (
            <div className="flex flex-col gap-1">
              <span className="text-xs text-st-subtle">Nadie la sacó. La palabra era</span>
              <div className="text-3xl font-bold tracking-wide text-st-ink">{s.word.toUpperCase()}</div>
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-xl border border-st-ok-line bg-st-ok-soft p-3">
              <Avatar s={{ username: s.username ?? "?", avatarUrl: s.avatarUrl }} size={44} />
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-base font-semibold text-st-ok-ink">¡@{s.username} la atinó!</span>
                <span className="text-xs text-st-ok-ink">
                  {s.word.toUpperCase()} · +{s.points}
                  {s.seconds != null ? ` · en ${s.seconds} s` : ""}
                  {s.text ? ` · escribió «${s.text}»` : ""}
                </span>
              </div>
            </div>
          )}
          {game.nextAt ? (
            <div className="flex flex-col gap-1.5">
              <div className="h-1.5 overflow-hidden rounded-full bg-st-muted">
                <div className="h-full rounded-full bg-st-primary transition-[width] duration-1000 ease-linear" style={{ width: `${total > 0 ? (1 - remaining / total) * 100 : 100}%` }} />
              </div>
              <span className="text-xs text-st-subtle">La siguiente sale sola en {Math.ceil(remaining / 1000)} s</span>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <StudioButton size="lg" variant="primary" disabled={!left || busy("word-next")} onClick={() => act({ action: "word_next" }, "word-next")}>
              <StepForward className="h-4 w-4" /> {left ? (game.nextAt ? "Siguiente ya" : "Siguiente palabra") : "Ya no quedan"}
            </StudioButton>
          </div>
        </div>
      );
    }

    if (game.phase === "waiting") {
      return (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <span className="text-xs text-st-subtle">{left ? "Esperando la siguiente" : "Se acabaron las palabras"}</span>
            <span className="text-lg font-semibold text-st-ink">
              {left ? `Quedan ${left} ${left === 1 ? "palabra" : "palabras"}` : leader ? `Va ganando @${leader.username} con ${leader.points}` : "Nadie sumó puntos"}
            </span>
            {!left ? <span className="text-xs text-st-subtle">Agrega más palabras a la lista o termina el juego.</span> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {left ? (
              <StudioButton size="lg" variant="primary" disabled={busy("word-next")} onClick={() => act({ action: "word_next" }, "word-next")}>
                <StepForward className="h-4 w-4" /> Siguiente palabra
              </StudioButton>
            ) : (
              <StudioButton size="lg" variant="primary" disabled={busy("word-finish")} onClick={() => act({ action: "word_finish" }, "word-finish")}>
                <Flag className="h-4 w-4" /> {leader ? `Terminar · gana @${leader.username}` : "Terminar sin ganador"}
              </StudioButton>
            )}
          </div>
        </div>
      );
    }

    if (game.phase === "finished") {
      return (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3 rounded-xl border border-st-warn-line bg-st-warn-soft p-3">
            <Trophy className="h-8 w-8 shrink-0 text-st-warn-ink" />
            <div className="flex min-w-0 flex-col">
              <span className="text-[11px] font-medium uppercase tracking-wide text-st-warn-ink">Ganador</span>
              <span className="truncate text-xl font-bold text-st-ink">@{leader?.username ?? "—"}</span>
              <span className="text-xs text-st-warn-ink">
                {leader?.points ?? 0} puntos · {leader?.words ?? 0} {leader?.words === 1 ? "palabra" : "palabras"}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <StudioButton size="lg" variant="primary" disabled={!game.words.length || busy("word-start")} onClick={() => act({ action: "word_start" }, "word-start")}>
              <Play className="h-4 w-4" /> Juego nuevo
            </StudioButton>
            <StudioButton size="lg" disabled={busy("word-resume")} onClick={() => act({ action: "word_resume" }, "word-resume")}>
              <Play className="h-4 w-4" /> Seguir este juego
            </StudioButton>
          </div>
          <span className="-mt-2 text-[11px] text-st-subtle">«Juego nuevo» pone los puntos en cero y vuelve a usar la lista.</span>
        </div>
      );
    }

    // idle
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-lg font-semibold text-st-ink">{words.length ? `${words.length} ${words.length === 1 ? "palabra lista" : "palabras listas"}` : "Agrega tus palabras"}</span>
          <span className="text-sm text-st-subtle">
            {words.length
              ? "Al empezar sale la primera. El primero que la escribe en el chat gana sus puntos (sin importar mayúsculas ni acentos)."
              : wide
                ? "Escríbelas en «Palabras» → (con pista si quieres) y luego empieza."
                : "Escríbelas abajo en «Palabras» (con pista si quieres) y luego empieza."}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <StudioBadge>{game.target ? `Gana con ${game.target} pts` : "Sin meta: tú terminas"}</StudioBadge>
          <StudioBadge>{game.autoHintSec ? `Letra sola cada ${game.autoHintSec} s` : "Letras a mano"}</StudioBadge>
          <StudioBadge>{game.autoNext ? "Siguiente sola" : "Siguiente a mano"}</StudioBadge>
        </div>
        <div>
          <StudioButton size="lg" variant="primary" disabled={!game.words.length || busy("word-start")} onClick={() => act({ action: "word_start" }, "word-start")}>
            {busy("word-start") ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            Empezar juego
          </StudioButton>
        </div>
        {!game.active && game.words.length ? (
          <span className="text-[11px] text-st-subtle">Al empezar se prende solo en OBS.</span>
        ) : null}
      </div>
    );
  })();

  // ── Tabla de puntos ──
  const board = (
    <div className="rounded-xl border border-st-border bg-st-surface">
      <SectionTitle
        right={
          <span className="text-[11px] text-st-subtle">
            {game.target ? `Meta ${game.target} pts` : "Sin meta"}
          </span>
        }
      >
        Puntos{scores.length ? ` · ${scores.length}` : ""}
      </SectionTitle>
      {scores.length ? (
        <ol className="divide-y divide-st-border-soft">
          {scores.map((s, i) => (
            <li key={s.key} className="group flex items-center gap-2.5 px-3.5 py-2">
              <span className="w-5 text-center text-xs font-semibold tabular-nums text-st-subtle">
                {i === 0 ? <Crown className="mx-auto h-4 w-4 text-st-warn-ink" /> : i + 1}
              </span>
              <Avatar s={s} />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium text-st-ink">
                  @{s.username}
                  {s.streak >= 2 ? <span className="ml-1 text-xs">🔥{s.streak}</span> : null}
                </span>
                {game.target ? (
                  <div className="mt-1 h-1 overflow-hidden rounded-full bg-st-muted">
                    <div className="h-full rounded-full bg-st-primary" style={{ width: `${Math.min(100, (s.points / game.target) * 100)}%` }} />
                  </div>
                ) : (
                  <span className="text-[11px] text-st-subtle">
                    {s.words} {s.words === 1 ? "palabra" : "palabras"}
                  </span>
                )}
              </div>
              <span className={`flex items-center gap-0.5 ${wide ? "opacity-0 transition-opacity group-hover:opacity-100" : ""}`}>
                <StudioIconButton size="icon-sm" aria-label={`Quitar 1 punto a ${s.username}`} onClick={() => act({ action: "word_award", key: s.key, points: -1 }, `word-pt-${s.key}`)}>
                  <Minus className="h-3.5 w-3.5" />
                </StudioIconButton>
                <StudioIconButton size="icon-sm" aria-label={`Sumar 1 punto a ${s.username}`} onClick={() => act({ action: "word_award", key: s.key, points: 1 }, `word-pt-${s.key}`)}>
                  <Plus className="h-3.5 w-3.5" />
                </StudioIconButton>
              </span>
              <span className="w-9 text-right text-lg font-bold tabular-nums text-st-ink">{s.points}</span>
            </li>
          ))}
        </ol>
      ) : (
        <div className="px-3.5 py-6 text-center text-xs text-st-subtle">{started ? "Nadie ha atinado todavía." : "Aquí sale quién va ganando."}</div>
      )}
    </div>
  );

  // ── Terminar / deshacer: siempre a la vista mientras se juega ──
  const secondary =
    started && game.phase !== "finished" ? (
      <div className="flex flex-col gap-2 border-t border-st-border-soft pt-3">
        {confirm === "finish" ? (
          <div className="flex flex-col gap-2 rounded-lg border border-st-warn-line bg-st-warn-soft p-3">
            <span className="text-sm font-medium text-st-warn-ink">
              {leader ? (
                <>
                  ¿Terminar el juego? Gana <b>@{leader.username}</b> con {leader.points} {leader.points === 1 ? "punto" : "puntos"}.
                </>
              ) : (
                "¿Terminar el juego? Nadie tiene puntos: termina sin ganador."
              )}
            </span>
            {leader ? <span className="text-[11px] text-st-warn-ink">¿Debe ganar otro? Ajusta sus puntos con ± en la tabla antes de terminar.</span> : null}
            <div className="flex gap-2">
              <StudioButton variant="primary" disabled={busy("word-finish")} onClick={() => act({ action: "word_finish" }, "word-finish")}>
                {busy("word-finish") ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trophy className="h-4 w-4" />}
                {leader ? `Terminar · gana @${leader.username}` : "Terminar sin ganador"}
              </StudioButton>
              <StudioButton variant="ghost" onClick={() => setConfirm(null)}>
                Seguir jugando
              </StudioButton>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <StudioButton onClick={() => setConfirm("finish")}>
              <Flag className="h-4 w-4" /> Terminar juego
              {leader ? <span className="text-st-subtle">· gana @{leader.username}</span> : null}
            </StudioButton>
            <StudioButton variant="ghost" disabled={!game.log.length || busy("word-undo")} onClick={() => act({ action: "word_undo" }, "word-undo")}>
              <Undo2 className="h-4 w-4" /> Deshacer último punto
            </StudioButton>
          </div>
        )}
      </div>
    ) : null;

  return (
    <StudioCard className="w-full">
      {/* Encabezado */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-st-border-soft px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-st-primary text-sm">💬</span>
          <div className="flex min-w-0 flex-col">
            <h2 className="text-sm font-semibold text-st-ink">Adivina la palabra</h2>
            <span className="truncate text-xs text-st-subtle">
              {loaded ? (game.title ? `En pantalla: «${game.title}»` : "El primero que la escribe en el chat gana") : "Cargando…"}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-st-border px-2.5 py-1">
          <StudioBadge tone={game.active ? "success" : "neutral"} dot>
            {game.active ? "En OBS" : "Oculto"}
          </StudioBadge>
          <div className="w-12">
            <Switch on={game.active} disabled={busy("word-active")} label="" onChange={(on) => act({ action: "word_active", active: on }, "word-active")} />
          </div>
        </div>
      </div>

      {error ? (
        <div className="px-4 pt-3">
          <StudioBanner tone="danger" onDismiss={() => setError(null)}>
            {error}
          </StudioBanner>
        </div>
      ) : null}

      <div className={`grid gap-4 p-4 ${wide ? "grid-cols-[repeat(auto-fit,minmax(min(100%,420px),1fr))]" : ""}`}>
        {/* Izquierda: mesa + puntos */}
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-col gap-4 rounded-xl border border-st-border bg-st-surface p-4">
            {stage}
            {secondary}
          </div>
          {board}
        </div>

        {/* Derecha: palabras + reglas */}
        <div className="flex min-w-0 flex-col gap-3">
          <WordList
            words={words}
            game={game}
            defaultPoints={game.defaultPoints}
            saving={busy("word-list")}
            onSave={saveWords}
            onShuffle={() => act({ action: "word_shuffle" }, "word-shuffle")}
            onPlay={(id) => act({ action: "word_play", wordId: id }, `word-play-${id}`)}
          />
          <Rules game={game} onChange={settings} />
          <More
            game={game}
            started={started}
            confirmReset={confirm === "reset"}
            onAskReset={() => setConfirm("reset")}
            onReset={() => act({ action: "word_reset" }, "word-reset")}
            onTitle={(title) => settings({ title })}
            onTest={(username, text) => act({ action: "word_test_guess", username, text }, "word-test")}
            testing={busy("word-test")}
          />
        </div>
      </div>
    </StudioCard>
  );
}

// ─── Dársela a alguien ────────────────────────────────────────────────────

function GiveForm({ onGive, busy }: { onGive: (username: string) => Promise<boolean>; busy: boolean }) {
  const [value, setValue] = useState("");
  return (
    <form
      className="flex flex-col gap-1.5"
      onSubmit={async (e) => {
        e.preventDefault();
        const name = value.trim().replace(/^@+/, "");
        if (name && (await onGive(name))) setValue("");
      }}
    >
      <span className="text-[11px] text-st-subtle">¿Alguien la dijo distinto o en voz? Dale la palabra:</span>
      <div className="flex gap-2">
        <StudioInput value={value} onChange={(e) => setValue(e.target.value)} placeholder="@usuario" />
        <StudioButton type="submit" disabled={!value.trim() || busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Dársela
        </StudioButton>
      </div>
    </form>
  );
}

// ─── Lista de palabras ────────────────────────────────────────────────────

const splitAnswers = (text: string) =>
  text
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean);

function WordList({
  words,
  game,
  defaultPoints,
  saving,
  onSave,
  onShuffle,
  onPlay,
}: {
  words: WordEntry[];
  game: WordGameState;
  defaultPoints: number;
  saving: boolean;
  onSave: (next: WordEntry[]) => Promise<void>;
  onShuffle: () => void;
  onPlay: (id: string) => void;
}) {
  const [word, setWord] = useState("");
  const [hint, setHint] = useState("");
  const [points, setPoints] = useState(defaultPoints);
  const [paste, setPaste] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const wordInput = useRef<HTMLInputElement>(null);
  const started = game.phase !== "idle";
  const live = game.phase !== "idle" && game.phase !== "finished";


  const add = async () => {
    const answers = splitAnswers(word);
    if (!answers.length) return;
    await onSave([...words, { id: `new-${Date.now()}`, answers, hint: hint.trim(), points: clampPoints(points) }]);
    setWord("");
    setHint("");
    wordInput.current?.focus();
  };

  const addPasted = async () => {
    const lines = pasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) return;
    // «palabra», «palabra | pista» o «palabra | 3 | pista» (lo de antes también sirve).
    const fresh: WordEntry[] = lines.flatMap((line, i) => {
      const [w, ...rest] = line.split("|").map((s) => s.trim());
      const answers = splitAnswers(w ?? "");
      if (!answers.length) return [];
      const num = rest.find((r) => /^\d+$/.test(r));
      return [{ id: `paste-${Date.now()}-${i}`, answers, points: clampPoints(num ? Number(num) : points), hint: rest.filter((r) => r !== num).join(" · ") }];
    });
    await onSave([...words, ...fresh]);
    setPasteText("");
    setPaste(false);
  };

  const update = (id: string, patch: Partial<WordEntry>) => onSave(words.map((w) => (w.id === id ? { ...w, ...patch } : w)));
  const remove = (id: string) => onSave(words.filter((w) => w.id !== id));
  const played = words.filter((w) => game.played.includes(w.id)).length;

  return (
    <div className="rounded-xl border border-st-border bg-st-surface">
      <SectionTitle
        right={
          <span className="flex items-center gap-1">
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin text-st-subtle" /> : null}
            <StudioButton size="xs" variant="ghost" onClick={() => setPaste((p) => !p)}>
              <ClipboardPaste className="h-3.5 w-3.5" /> Pegar varias
            </StudioButton>
            <StudioButton size="xs" variant="ghost" disabled={words.length < 2} onClick={onShuffle}>
              <Shuffle className="h-3.5 w-3.5" /> Mezclar
            </StudioButton>
          </span>
        }
      >
        Palabras{words.length ? ` · ${words.length}${started ? ` (${played} jugadas)` : ""}` : ""}
      </SectionTitle>

      {/* Agregar una */}
      <form
        className="flex flex-col gap-2 border-b border-st-border-soft p-3"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <div className="flex gap-2">
          <StudioInput ref={wordInput} value={word} onChange={(e) => setWord(e.target.value)} placeholder="Palabra, ej. Luffy" aria-label="Palabra" />
          <Stepper value={points} onChange={setPoints} label="puntos" />
        </div>
        <div className="flex gap-2">
          <StudioInput value={hint} onChange={(e) => setHint(e.target.value)} placeholder="Pista o adivinanza (opcional)" aria-label="Pista" />
          <StudioButton type="submit" variant="primary" disabled={!splitAnswers(word).length}>
            <Plus className="h-4 w-4" /> Agregar
          </StudioButton>
        </div>
        <span className="text-[11px] text-st-subtle">Varias formas que valen: «Luffy / Monkey D Luffy». Enter para agregar.</span>
      </form>

      {paste ? (
        <div className="flex flex-col gap-2 border-b border-st-border-soft bg-st-hover/60 p-3">
          <StudioTextarea
            rows={5}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={`Una por renglón; sin número valen ${points}. Con pista: «Zoro | Se pierde hasta en línea recta»\nLuffy\nZoro | Se pierde hasta en línea recta\nNami | 2 | Le encanta el dinero`}
            className="font-mono text-xs"
          />
          <div className="flex justify-end gap-2">
            <StudioButton size="sm" variant="ghost" onClick={() => setPaste(false)}>
              Cancelar
            </StudioButton>
            <StudioButton size="sm" variant="primary" disabled={!pasteText.trim()} onClick={addPasted}>
              Agregar {pasteText.split(/\r?\n/).filter((l) => l.trim()).length || ""}
            </StudioButton>
          </div>
        </div>
      ) : null}

      {words.length ? (
        <ol className="max-h-[22rem] divide-y divide-st-border-soft overflow-y-auto">
          {words.map((w, i) => {
            const isCurrent = w.id === game.currentId && game.phase === "playing";
            const done = game.played.includes(w.id);
            if (editing === w.id) {
              return (
                <li key={w.id} className="bg-st-hover px-3 py-2.5">
                  <EditRow
                    entry={w}
                    onDone={async (patch) => {
                      setEditing(null);
                      if (patch) await update(w.id, patch);
                    }}
                  />
                </li>
              );
            }
            return (
              <li key={w.id} className={`group flex items-center gap-2.5 px-3 py-2 ${isCurrent ? "bg-st-live-soft/60" : ""}`}>
                <span className="w-5 shrink-0 text-right text-xs tabular-nums text-st-subtle">{i + 1}</span>
                <button type="button" onClick={() => setEditing(w.id)} className="flex min-w-0 flex-1 flex-col text-left" title="Editar">
                  <span className={`truncate text-sm font-medium ${done ? "text-st-subtle line-through" : "text-st-ink"}`}>
                    {w.answers[0]}
                    {w.answers.length > 1 ? <span className="ml-1.5 text-xs font-normal text-st-subtle">+{w.answers.length - 1}</span> : null}
                  </span>
                  {w.hint ? <span className="truncate text-xs text-st-subtle">{w.hint}</span> : null}
                </button>
                <span className="shrink-0 text-xs font-medium tabular-nums text-st-subtle">+{w.points}</span>
                {isCurrent ? (
                  <StudioBadge tone="live" dot>
                    Ahora
                  </StudioBadge>
                ) : live ? (
                  <StudioButton size="xs" variant="ghost" onClick={() => onPlay(w.id)}>
                    <Play className="h-3 w-3" /> {done ? "Repetir" : "Jugar"}
                  </StudioButton>
                ) : null}
                {!isCurrent ? (
                  <StudioIconButton size="icon-sm" aria-label={`Quitar ${w.answers[0]}`} className="opacity-0 transition-opacity group-hover:opacity-100" onClick={() => remove(w.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </StudioIconButton>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="px-3 py-6 text-center text-xs text-st-subtle">Todavía no hay palabras.</div>
      )}
    </div>
  );
}

function EditRow({ entry, onDone }: { entry: WordEntry; onDone: (patch: Partial<WordEntry> | null) => void }) {
  const [word, setWord] = useState(entry.answers.join(" / "));
  const [hint, setHint] = useState(entry.hint);
  const [points, setPoints] = useState(entry.points);
  const save = () => {
    const answers = splitAnswers(word);
    if (!answers.length) return onDone(null);
    const same = answers.join("/") === entry.answers.join("/") && hint.trim() === entry.hint && points === entry.points;
    onDone(same ? null : { answers, hint: hint.trim(), points: clampPoints(points) });
  };
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onDone(null);
      }}
    >
      <div className="flex gap-2">
        <StudioInput autoFocus value={word} onChange={(e) => setWord(e.target.value)} aria-label="Palabra" />
        <Stepper value={points} onChange={setPoints} label="puntos" />
      </div>
      <div className="flex gap-2">
        <StudioInput value={hint} onChange={(e) => setHint(e.target.value)} placeholder="Pista (opcional)" aria-label="Pista" />
        <StudioButton type="submit" variant="primary">
          Listo
        </StudioButton>
      </div>
    </form>
  );
}

// ─── Reglas ───────────────────────────────────────────────────────────────

function Rules({ game, onChange }: { game: WordGameState; onChange: (patch: Record<string, unknown>) => void }) {
  const [target, setTarget] = useState(game.target ? String(game.target) : "");
  useEffect(() => setTarget(game.target ? String(game.target) : ""), [game.target]);
  const commitTarget = () => {
    const next = target.trim() === "" ? null : Number(target);
    if (next !== game.target) onChange({ target: next });
  };
  return (
    <div className="rounded-xl border border-st-border bg-st-surface">
      <SectionTitle>Reglas</SectionTitle>
      <div className="flex flex-col gap-3 p-3.5">
        <div className="flex items-center justify-between gap-3">
          <span className="flex flex-col">
            <span className="text-xs font-medium text-st-text">Gana el primero en llegar a</span>
            <span className="text-[11px] text-st-subtle">Vacío = tú decides cuándo termina</span>
          </span>
          <div className="flex items-center gap-1.5">
            <StudioInput
              type="number"
              inputMode="numeric"
              min={1}
              className="w-20 text-right tabular-nums"
              placeholder="—"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              onBlur={commitTarget}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            />
            <span className="text-xs text-st-subtle">pts</span>
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="flex flex-col">
            <span className="text-xs font-medium text-st-text">Destapar una letra sola cada</span>
            <span className="text-[11px] text-st-subtle">Hasta la mitad de la palabra. También puedes darlas a mano.</span>
          </span>
          <StudioSegmented<number>
            fullWidth
            value={HINT_OPTIONS.some((o) => o.value === game.autoHintSec) ? game.autoHintSec : -1}
            onChange={(v) => onChange({ autoHintSec: v })}
            options={HINT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          />
        </div>
        <div className="flex flex-col divide-y divide-st-border-soft border-t border-st-border-soft pt-1">
          <Switch on={game.showMask} label="Mostrar rayitas _ _ _" hint="El chat ve cuántas letras tiene" onChange={(on) => onChange({ showMask: on })} />
          <Switch on={game.autoNext} label="Siguiente palabra sola" hint="Unos segundos después de que alguien atina" onChange={(on) => onChange({ autoNext: on })} />
        </div>
      </div>
    </div>
  );
}

// ─── Más opciones ─────────────────────────────────────────────────────────

function More({
  game,
  started,
  confirmReset,
  onAskReset,
  onReset,
  onTitle,
  onTest,
  testing,
}: {
  game: WordGameState;
  started: boolean;
  confirmReset: boolean;
  onAskReset: () => void;
  onReset: () => void;
  onTitle: (title: string) => void;
  onTest: (username: string, text: string) => Promise<boolean>;
  testing: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(game.title);
  const [testUser, setTestUser] = useState("prueba");
  const [testText, setTestText] = useState("");
  useEffect(() => setTitle(game.title), [game.title]);
  return (
    <div className="rounded-xl border border-st-border bg-st-surface">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-st-text">
        Más opciones
        <ChevronDown className={`h-4 w-4 text-st-subtle transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <div className="flex flex-col gap-4 border-t border-st-border-soft p-3.5">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-st-text">Título en pantalla</span>
            <StudioInput
              value={title}
              maxLength={40}
              placeholder="Adivina la palabra"
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => title.trim() !== game.title && onTitle(title)}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            />
          </label>

          <form
            className="flex flex-col gap-1.5"
            onSubmit={async (e) => {
              e.preventDefault();
              if (testText.trim() && (await onTest(testUser, testText))) setTestText("");
            }}
          >
            <span className="text-xs font-medium text-st-text">Probar como si fuera el chat</span>
            <div className="flex gap-2">
              <StudioInput className="w-28" value={testUser} onChange={(e) => setTestUser(e.target.value)} placeholder="usuario" />
              <StudioInput value={testText} onChange={(e) => setTestText(e.target.value)} placeholder="ej. es luffy!" />
              <StudioButton type="submit" disabled={testing || !testText.trim()}>
                Enviar
              </StudioButton>
            </div>
            <span className="text-[11px] text-st-subtle">Suma puntos de verdad: úsalo antes del live y luego borra los puntos.</span>
          </form>

          {started ? (
            confirmReset ? (
              <StudioButton variant="danger" size="sm" className="self-start" onClick={onReset}>
                <RotateCcw className="h-3.5 w-3.5" /> Sí, borrar todos los puntos (la lista se queda)
              </StudioButton>
            ) : (
              <StudioButton variant="danger-ghost" size="sm" className="self-start" onClick={onAskReset}>
                <RotateCcw className="h-3.5 w-3.5" /> Borrar puntos y volver a empezar
              </StudioButton>
            )
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
