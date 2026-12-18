"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Flag, Lightbulb, Loader2, Minus, Play, Plus, RotateCcw, Shuffle, SkipForward, StepForward, Undo2 } from "lucide-react";
import {
  WORD_MODE_META,
  createEmptyWordGame,
  currentWord,
  hintSchedule,
  remainingWords,
  sortScores,
  wordListToText,
  type LiveOverlayWordGame,
  type WordGameState,
  type WordMode,
} from "@/lib/live-overlay/wordGame";
import type { CounterActionResult } from "@/components/live-overlay/LiveCountersManager";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioField,
  StudioIconButton,
  StudioInput,
  StudioSegmented,
  StudioSelect,
  StudioTextarea,
} from "@/components/studio/ui";

/**
 * Adivina la palabra (Juegos → Adivina):
 *   1. Escribe la lista (una palabra por renglón: «respuesta / otra | puntos | pista»). Se guarda sola.
 *   2. «Empezar juego» → sale la primera. El primero del chat que la escribe gana sus puntos y sale la siguiente.
 *   3. «Dar letra», «Pasar», «Dársela a…», ± puntos, «Deshacer». «Terminar» = gana el primer lugar (o la meta).
 *
 * El panel lee el juego CON respuestas (`GET ?wordGame=1`); el estado del overlay nunca las trae.
 */

type RunAction = (payload: Record<string, unknown>, loadingKey: string) => Promise<CounterActionResult>;

const HINT_OPTIONS = [
  { value: "0", label: "Solo a mano" },
  { value: "15", label: "Cada 15 s" },
  { value: "20", label: "Cada 20 s" },
  { value: "30", label: "Cada 30 s" },
  { value: "45", label: "Cada 45 s" },
  { value: "60", label: "Cada 60 s" },
];

const EXAMPLE = "Luffy / Monkey D Luffy | 3 | El capitán del sombrero de paja\nZoro | 2 | Se pierde hasta en línea recta\nSanji";

function Switch({ on, onChange, disabled, label }: { on: boolean; onChange: (on: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-left text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 disabled:opacity-50"
    >
      <span>{label}</span>
      <span aria-hidden className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? "bg-zinc-900" : "bg-zinc-300"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
      </span>
    </button>
  );
}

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
  const [listText, setListText] = useState("");
  const listDirty = useRef(false);
  /** Mientras escribes en la lista no se reacomoda con lo del servidor. */
  const listFocused = useRef(false);
  const serverList = useRef("");
  const [giveTo, setGiveTo] = useState("");
  const [testUser, setTestUser] = useState("prueba");
  const [testText, setTestText] = useState("");
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    if (!overlayToken) return;
    const res = await fetch(`/api/admin/live-overlay?token=${encodeURIComponent(overlayToken)}&wordGame=1`, { cache: "no-store" });
    const data = await res.json().catch(() => null);
    if (data?.wordGame) {
      setGame(data.wordGame as WordGameState);
      serverList.current = wordListToText((data.wordGame as WordGameState).words);
      if (!listDirty.current && !listFocused.current) setListText(serverList.current);
      setLoaded(true);
    }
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

  // La lista se guarda sola (0.8 s después de escribir).
  useEffect(() => {
    if (!listDirty.current) return;
    const t = window.setTimeout(async () => {
      listDirty.current = false;
      await act({ action: "word_list", text: listText }, "word-list");
    }, 800);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listText]);

  const settings = (patch: Record<string, unknown>) => act({ action: "word_settings", settings: patch }, "word-settings");

  const word = currentWord(game);
  const scores = useMemo(() => sortScores(game.scores), [game.scores]);
  const left = remainingWords(game);
  const hintsShown = word ? hintSchedule(game, word).filter((h) => Date.parse(h.at) <= now).length : 0;
  const hintMax = word ? Math.floor(Array.from(word.answers[0]).filter((ch) => /[a-zA-Z0-9À-ÿ]/.test(ch)).length * 0.5) : 0;
  const elapsed = game.startedAt && game.phase === "playing" ? Math.max(0, Math.floor((now - Date.parse(game.startedAt)) / 1000)) : 0;
  const started = game.phase !== "idle";
  const meta = WORD_MODE_META[game.mode];

  const phaseLabel =
    game.phase === "idle"
      ? game.words.length
        ? `${game.words.length} palabras listas`
        : "Escribe tu lista de palabras"
      : game.phase === "playing"
        ? `Palabra ${game.played.length + 1} de ${game.words.length} · en juego`
        : game.phase === "solved"
          ? game.solved?.skipped
            ? "Nadie la sacó"
            : `¡@${game.solved?.username} la atinó!`
          : game.phase === "waiting"
            ? left
              ? "Esperando la siguiente palabra"
              : "Ya no quedan palabras"
            : "Juego terminado";

  const wide = variant === "desktop";

  return (
    <StudioCard className="w-full">
      {/* Encabezado */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-sm">{meta.icon}</span>
          <div className="flex min-w-0 flex-col">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-zinc-950">Adivina la palabra</h2>
              <StudioBadge tone={game.active ? "success" : "neutral"} dot>
                {game.active ? "En pantalla" : "Oculto"}
              </StudioBadge>
            </div>
            <span className="truncate text-xs text-zinc-500">{loaded ? phaseLabel : "Cargando…"}</span>
          </div>
        </div>
        <Switch on={game.active} disabled={busy("word-active")} label={game.active ? "Visible en OBS" : "Mostrar en OBS"} onChange={(on) => act({ action: "word_active", active: on }, "word-active")} />
      </div>

      <div className="border-b border-zinc-100 bg-zinc-50/80 px-4 py-2 text-xs text-zinc-500">
        1 · Escribe la lista → 2 · Empezar juego → el primero que la escriba en el chat gana (sin importar mayúsculas ni acentos) → sale la siguiente sola.
      </div>

      {error ? (
        <div className="px-4 pt-3">
          <StudioBanner tone="danger" onDismiss={() => setError(null)}>
            {error}
          </StudioBanner>
        </div>
      ) : null}

      <div className={`grid gap-4 p-4 ${wide ? "lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]" : ""}`}>
        {/* ── En juego ── */}
        <div className="flex min-w-0 flex-col gap-3">
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-4">
            {game.phase === "playing" && word ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                  <span>Palabra en juego (solo tú la ves)</span>
                  <span className="tabular-nums">
                    ⏱ {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
                  </span>
                </div>
                <div className="text-3xl font-semibold tracking-wide text-zinc-950">{word.answers[0].toUpperCase()}</div>
                {word.answers.length > 1 ? <div className="text-xs text-zinc-500">También vale: {word.answers.slice(1).join(", ")}</div> : null}
                <div className="flex flex-wrap items-center gap-1.5">
                  <StudioBadge tone="info">+{word.points} pts</StudioBadge>
                  <StudioBadge>
                    Letras {hintsShown}/{hintMax}
                  </StudioBadge>
                  {game.close.length ? <StudioBadge tone="warning">Casi: {game.close.slice(-3).map((c) => `@${c.username}`).join(", ")}</StudioBadge> : null}
                </div>
                {word.hint ? <div className="text-sm italic text-zinc-600">«{word.hint}»</div> : null}
              </div>
            ) : game.phase === "solved" || game.phase === "waiting" ? (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs text-zinc-500">{game.solved?.skipped ? "La palabra era" : "Última palabra"}</span>
                <div className="text-2xl font-semibold text-zinc-950">{game.solved?.word.toUpperCase() ?? "—"}</div>
                {game.solved && !game.solved.skipped ? (
                  <div className="text-sm text-zinc-600">
                    @{game.solved.username} +{game.solved.points}
                    {game.solved.text ? <span className="text-zinc-400"> · escribió «{game.solved.text}»</span> : null}
                    {game.solved.seconds != null ? <span className="text-zinc-400"> · {game.solved.seconds} s</span> : null}
                  </div>
                ) : null}
                {game.phase === "solved" && game.nextAt ? (
                  <span className="text-xs text-zinc-500">La siguiente sale en {Math.max(0, Math.ceil((Date.parse(game.nextAt) - now) / 1000))} s</span>
                ) : (
                  <span className="text-xs text-zinc-500">{left ? `Quedan ${left}. Dale «Siguiente» cuando estés listo.` : "Ya no quedan palabras: agrega más o termina el juego."}</span>
                )}
              </div>
            ) : game.phase === "finished" ? (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs text-zinc-500">Ganador</span>
                <div className="text-2xl font-semibold text-zinc-950">🏆 @{scores[0]?.username ?? "—"}</div>
                <span className="text-sm text-zinc-600">{scores[0]?.points ?? 0} puntos</span>
              </div>
            ) : (
              <div className="flex flex-col gap-1 text-sm text-zinc-600">
                <span className="font-medium text-zinc-900">Listo para empezar</span>
                <span className="text-xs text-zinc-500">
                  {game.words.length ? `${game.words.length} palabras. Al empezar, los puntos van en cero.` : "Primero agrega palabras a la lista →"}
                </span>
              </div>
            )}
          </div>

          {/* Botones */}
          <div className="flex flex-wrap gap-2">
            {game.phase === "idle" || game.phase === "finished" ? (
              <StudioButton variant="primary" disabled={!game.words.length || busy("word-start")} onClick={() => act({ action: "word_start" }, "word-start")}>
                {busy("word-start") ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                {game.phase === "finished" ? "Juego nuevo" : "Empezar juego"}
              </StudioButton>
            ) : null}
            {game.phase === "playing" ? (
              <>
                <StudioButton disabled={busy("word-hint") || hintsShown >= hintMax} onClick={() => act({ action: "word_hint" }, "word-hint")}>
                  <Lightbulb className="h-4 w-4" /> Dar letra
                </StudioButton>
                <StudioButton disabled={busy("word-skip")} onClick={() => act({ action: "word_skip" }, "word-skip")}>
                  <SkipForward className="h-4 w-4" /> Pasar (nadie)
                </StudioButton>
              </>
            ) : null}
            {game.phase === "solved" || game.phase === "waiting" ? (
              <StudioButton variant="primary" disabled={!left || busy("word-next")} onClick={() => act({ action: "word_next" }, "word-next")}>
                <StepForward className="h-4 w-4" /> Siguiente
              </StudioButton>
            ) : null}
            {started && game.phase !== "finished" ? (
              <StudioButton disabled={!game.log.length || busy("word-undo")} onClick={() => act({ action: "word_undo" }, "word-undo")}>
                <Undo2 className="h-4 w-4" /> Deshacer
              </StudioButton>
            ) : null}
            {game.phase === "finished" ? (
              <StudioButton disabled={busy("word-resume")} onClick={() => act({ action: "word_resume" }, "word-resume")}>
                <Play className="h-4 w-4" /> Seguir jugando
              </StudioButton>
            ) : null}
            {started && game.phase !== "finished" ? (
              confirm === "finish" ? (
                <StudioButton variant="danger" onClick={() => act({ action: "word_finish" }, "word-finish")}>
                  <Flag className="h-4 w-4" /> ¿Terminar? Gana @{scores[0]?.username ?? "—"}
                </StudioButton>
              ) : (
                <StudioButton disabled={!scores.length} onClick={() => setConfirm("finish")}>
                  <Flag className="h-4 w-4" /> Terminar juego
                </StudioButton>
              )
            ) : null}
          </div>

          {/* Dársela a alguien (el chat la escribió distinto) */}
          {game.phase === "playing" ? (
            <form
              className="flex gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!giveTo.trim()) return;
                if (await act({ action: "word_award", username: giveTo.trim(), solve: true }, "word-give")) setGiveTo("");
              }}
            >
              <StudioInput value={giveTo} onChange={(e) => setGiveTo(e.target.value)} placeholder="@usuario que sí la atinó" />
              <StudioButton type="submit" disabled={!giveTo.trim() || busy("word-give")}>
                Dársela
              </StudioButton>
            </form>
          ) : null}

          {/* Tabla */}
          <div className="rounded-xl border border-zinc-200">
            <div className="flex items-center justify-between border-b border-zinc-100 px-3 py-2">
              <span className="text-xs font-medium text-zinc-700">Puntos</span>
              <span className="text-[11px] text-zinc-400">
                {game.target ? `Meta: ${game.target} pts` : "Sin meta: tú decides cuándo termina"}
              </span>
            </div>
            {scores.length ? (
              <ol className="divide-y divide-zinc-100">
                {scores.map((s, i) => (
                  <li key={s.key} className="flex items-center gap-2.5 px-3 py-2">
                    <span className="w-5 text-center text-xs tabular-nums text-zinc-400">{i === 0 ? "👑" : i + 1}</span>
                    {s.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={s.avatarUrl} alt="" className="h-7 w-7 rounded-full object-cover" />
                    ) : (
                      <span className="grid h-7 w-7 place-items-center rounded-full bg-zinc-100 text-xs uppercase text-zinc-500">{s.username.slice(0, 1)}</span>
                    )}
                    <span className="min-w-0 flex-1 truncate text-sm text-zinc-900">
                      @{s.username}
                      {s.streak >= 2 ? <span className="ml-1 text-xs">🔥{s.streak}</span> : null}
                    </span>
                    <span className="text-xs text-zinc-400 tabular-nums">{s.words} palabras</span>
                    <span className="w-8 text-right text-sm font-semibold tabular-nums text-zinc-950">{s.points}</span>
                    <StudioIconButton size="icon-sm" aria-label="Quitar 1 punto" onClick={() => act({ action: "word_award", key: s.key, points: -1 }, `word-pt-${s.key}`)}>
                      <Minus className="h-3.5 w-3.5" />
                    </StudioIconButton>
                    <StudioIconButton size="icon-sm" aria-label="Sumar 1 punto" onClick={() => act({ action: "word_award", key: s.key, points: 1 }, `word-pt-${s.key}`)}>
                      <Plus className="h-3.5 w-3.5" />
                    </StudioIconButton>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="px-3 py-4 text-center text-xs text-zinc-400">Nadie tiene puntos todavía.</div>
            )}
          </div>

          {started ? (
            confirm === "reset" ? (
              <StudioButton variant="danger-ghost" size="sm" onClick={() => act({ action: "word_reset" }, "word-reset")}>
                <RotateCcw className="h-3.5 w-3.5" /> ¿Borrar todos los puntos? La lista se queda
              </StudioButton>
            ) : (
              <StudioButton variant="ghost" size="sm" className="self-start" onClick={() => setConfirm("reset")}>
                <RotateCcw className="h-3.5 w-3.5" /> Borrar puntos y volver a armar
              </StudioButton>
            )
          ) : null}
        </div>

        {/* ── Palabras y ajustes ── */}
        <div className="flex min-w-0 flex-col gap-3">
          <StudioSegmented<WordMode>
            fullWidth
            value={game.mode}
            onChange={(mode) => settings({ mode })}
            options={(Object.keys(WORD_MODE_META) as WordMode[]).map((m) => ({ value: m, label: `${WORD_MODE_META[m].icon} ${WORD_MODE_META[m].label}` }))}
          />

          <div className="grid grid-cols-2 gap-2">
            <StudioField label="Puntos por palabra" hint="Si el renglón no dice otros">
              <StudioInput
                type="number"
                min={1}
                max={100}
                defaultValue={game.defaultPoints}
                key={`dp-${game.defaultPoints}`}
                onBlur={(e) => Number(e.target.value) !== game.defaultPoints && settings({ defaultPoints: Number(e.target.value) })}
              />
            </StudioField>
            <StudioField label="Meta de puntos" hint="Vacío = terminas tú">
              <StudioInput
                type="number"
                min={1}
                placeholder="Sin meta"
                defaultValue={game.target ?? ""}
                key={`t-${game.target}`}
                onBlur={(e) => (e.target.value === "" ? null : Number(e.target.value)) !== game.target && settings({ target: e.target.value === "" ? null : Number(e.target.value) })}
              />
            </StudioField>
            <StudioField label="Letras de pista">
              <StudioSelect value={String(game.autoHintSec)} onChange={(e) => settings({ autoHintSec: Number(e.target.value) })}>
                {HINT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </StudioSelect>
            </StudioField>
            <StudioField label="Título en pantalla">
              <StudioInput
                placeholder={meta.title}
                defaultValue={game.title}
                key={`title-${game.title}`}
                maxLength={40}
                onBlur={(e) => e.target.value.trim() !== game.title && settings({ title: e.target.value })}
              />
            </StudioField>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Switch on={game.showMask} label="Mostrar rayitas _ _ _" onChange={(on) => settings({ showMask: on })} />
            <Switch on={game.autoNext} label="Siguiente sola" onChange={(on) => settings({ autoNext: on })} />
          </div>

          <StudioField label="Lista de palabras" hint="Una por renglón: respuesta / otra forma | puntos | pista. Se guarda sola.">
            <StudioTextarea
              rows={wide ? 8 : 6}
              value={listText}
              placeholder={EXAMPLE}
              onChange={(e) => {
                listDirty.current = true;
                setListText(e.target.value);
              }}
              onFocus={() => {
                listFocused.current = true;
              }}
              onBlur={() => {
                listFocused.current = false;
                if (!listDirty.current) setListText(serverList.current);
              }}
              className="font-mono text-xs"
            />
          </StudioField>

          {game.words.length ? (
            <div className="rounded-xl border border-zinc-200">
              <div className="flex items-center justify-between border-b border-zinc-100 px-3 py-2">
                <span className="text-xs font-medium text-zinc-700">
                  {game.words.length} palabras · {game.played.length} jugadas
                </span>
                <StudioButton size="xs" variant="ghost" disabled={busy("word-shuffle")} onClick={() => act({ action: "word_shuffle" }, "word-shuffle")}>
                  <Shuffle className="h-3.5 w-3.5" /> Mezclar
                </StudioButton>
              </div>
              <ol className="max-h-64 divide-y divide-zinc-100 overflow-y-auto">
                {game.words.map((w, i) => {
                  const isCurrent = w.id === game.currentId && game.phase === "playing";
                  const done = game.played.includes(w.id);
                  return (
                    <li key={w.id} className={`flex items-center gap-2 px-3 py-1.5 text-sm ${isCurrent ? "bg-sky-50" : ""}`}>
                      <span className="w-5 text-right text-xs tabular-nums text-zinc-400">{i + 1}</span>
                      <span className={`min-w-0 flex-1 truncate ${done ? "text-zinc-400 line-through" : "text-zinc-900"}`}>
                        {w.answers[0]}
                        {w.hint ? <span className="ml-1.5 text-xs text-zinc-400">· {w.hint}</span> : null}
                      </span>
                      <span className="text-xs tabular-nums text-zinc-500">+{w.points}</span>
                      {isCurrent ? (
                        <StudioBadge tone="info" dot>
                          En juego
                        </StudioBadge>
                      ) : started && game.phase !== "finished" ? (
                        <StudioButton size="xs" variant="ghost" onClick={() => act({ action: "word_play", wordId: w.id }, `word-play-${w.id}`)}>
                          {done ? "Repetir" : "Jugar"}
                        </StudioButton>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : null}

          {/* Probar sin chat */}
          <details className="rounded-xl border border-dashed border-zinc-200 px-3 py-2">
            <summary className="cursor-pointer text-xs font-medium text-zinc-600">Probar como si fuera el chat</summary>
            <form
              className="mt-2 flex gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!testText.trim()) return;
                if (await act({ action: "word_test_guess", username: testUser, text: testText }, "word-test")) setTestText("");
              }}
            >
              <StudioInput className="w-28" value={testUser} onChange={(e) => setTestUser(e.target.value)} placeholder="usuario" />
              <StudioInput value={testText} onChange={(e) => setTestText(e.target.value)} placeholder="mensaje, ej. es luffy!" />
              <StudioButton type="submit" disabled={busy("word-test")}>
                Enviar
              </StudioButton>
            </form>
            <p className="mt-1.5 text-[11px] text-zinc-400">Suma puntos de verdad a ese usuario: úsalo antes del live y luego «Borrar puntos».</p>
          </details>
        </div>
      </div>
    </StudioCard>
  );
}
