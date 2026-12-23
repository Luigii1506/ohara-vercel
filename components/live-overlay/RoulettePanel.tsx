"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ClipboardList, Loader2, Plus, RotateCcw, Shuffle, Trash2, X } from "lucide-react";
import type { CounterActionResult } from "@/components/live-overlay/LiveCountersManager";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";
import {
  ROULETTE_COLORS,
  ROULETTE_MAX,
  ROULETTE_MIN_TO_SPIN,
  ROULETTE_SPEEDS,
  cleanLabel,
  createDefaultRoulette,
  rouletteColor,
  type RouletteOption,
  type RouletteSpeed,
} from "@/lib/live-overlay/roulette";
import { RoulettePointer, RouletteWheel, rouletteFromScenes, rouletteView } from "@/components/live-overlay/scenes/Roulette";
import { StudioBadge, StudioBanner, StudioButton, StudioCard, StudioIconButton, StudioInput, StudioSegmented, StudioTextarea } from "@/components/studio/ui";

/**
 * Ruleta (Live Desk → Juegos → Ruleta; dueño 2026-12-22). Escribe las opciones (hasta ROULETTE_MAX), muéstrala en OBS y
 * gírala. El ganador lo decide el servidor; la vista previa de aquí gira igual que el overlay. Todo se guarda solo.
 */

type RunAction = (payload: Record<string, unknown>, loadingKey: string) => Promise<CounterActionResult>;

const SAVE_DELAY_MS = 600;

let localSeq = 0;
const localId = () => `n${Date.now().toString(36)}${(localSeq += 1)}`;

/** Reloj del panel: cuadro a cuadro mientras gira o festeja; si no, cada segundo. */
function usePanelClock(fast: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!fast) {
      setNow(Date.now());
      const t = window.setInterval(() => setNow(Date.now()), 1000);
      return () => window.clearInterval(t);
    }
    let raf = 0;
    const loop = () => {
      setNow(Date.now());
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [fast]);
  return now;
}

export default function RoulettePanel({
  scenes,
  runAction,
  actionLoading,
  variant,
}: {
  scenes: LiveOverlayScene[];
  runAction: RunAction;
  actionLoading: string | null;
  variant: "desktop" | "mobile";
}) {
  const live = useMemo(() => rouletteFromScenes(scenes), [scenes]);
  const game = live ?? { ...createDefaultRoulette(), visible: false, shownAt: null };
  const [error, setError] = useState<string | null>(null);

  const act = async (payload: Record<string, unknown>, key: string) => {
    setError(null);
    const result = await runAction(payload, key);
    if (!result.ok) setError(result.error ?? "No se pudo guardar el cambio");
    return result.ok;
  };

  // ── Opciones: se editan aquí y se guardan solas (la lista completa) ──
  const [options, setOptions] = useState<RouletteOption[]>(game.options);
  const dirty = useRef(false);
  const saveTimer = useRef<number | null>(null);
  const serverKey = JSON.stringify(game.options);
  useEffect(() => {
    if (!dirty.current) setOptions(JSON.parse(serverKey) as RouletteOption[]);
  }, [serverKey]);

  const saveOptions = (next: RouletteOption[]) => {
    dirty.current = true;
    setOptions(next);
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      saveTimer.current = null;
      const clean = next.map((o) => ({ ...o, label: cleanLabel(o.label) })).filter((o) => o.label);
      await act({ action: "roulette_options", options: clean }, "roulette-options");
      dirty.current = false;
    }, SAVE_DELAY_MS);
  };
  const flushOptions = async () => {
    if (!saveTimer.current) return;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = null;
    const clean = options.map((o) => ({ ...o, label: cleanLabel(o.label) })).filter((o) => o.label);
    await act({ action: "roulette_options", options: clean }, "roulette-options");
    dirty.current = false;
  };

  const [draft, setDraft] = useState("");
  const addOption = () => {
    const label = cleanLabel(draft);
    if (!label || options.length >= ROULETTE_MAX) return;
    saveOptions([...options, { id: localId(), label, color: ROULETTE_COLORS[options.length % ROULETTE_COLORS.length].id }]);
    setDraft("");
  };
  const cycleColor = (id: string) =>
    saveOptions(
      options.map((o) => {
        if (o.id !== id) return o;
        const i = ROULETTE_COLORS.findIndex((c) => c.id === o.color);
        return { ...o, color: ROULETTE_COLORS[(i + 1) % ROULETTE_COLORS.length].id };
      })
    );

  const [pasting, setPasting] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const paste = async (replace: boolean) => {
    await flushOptions();
    if (await act({ action: "roulette_paste", text: pasteText, replace }, "roulette-paste")) {
      setPasteText("");
      setPasting(false);
    }
  };

  // ── Título (se guarda solo) ──
  const [title, setTitle] = useState(game.title);
  const titleTimer = useRef<number | null>(null);
  const titleDirty = useRef(false);
  useEffect(() => {
    if (!titleDirty.current) setTitle(game.title);
  }, [game.title]);
  const changeTitle = (value: string) => {
    titleDirty.current = true;
    setTitle(value);
    if (titleTimer.current) window.clearTimeout(titleTimer.current);
    titleTimer.current = window.setTimeout(async () => {
      await act({ action: "roulette_settings", settings: { title: value } }, "roulette-title");
      titleDirty.current = false;
    }, SAVE_DELAY_MS);
  };

  // ── Vista previa y giro ──
  const [fast, setFast] = useState(false);
  const now = usePanelClock(fast);
  const view = rouletteView(game, now);
  const spinning = view.phase === "spinning";
  const busy = spinning || view.celebrating;
  useEffect(() => {
    setFast(busy);
  }, [busy]);

  const spin = async () => {
    await flushOptions();
    await act({ action: "roulette_spin" }, "roulette-spin");
  };

  const validCount = options.filter((o) => cleanLabel(o.label)).length;
  const canSpin = validCount >= ROULETTE_MIN_TO_SPIN && !spinning;
  // El resultado no se enseña aquí antes de que caiga en pantalla.
  const history = game.history.filter((h) => Date.parse(h.at) <= now);
  const landed = game.spin && view.phase === "landed" ? game.spin : null;
  const previewSize = variant === "desktop" ? 300 : 240;

  const switchButton = (
    <button
      type="button"
      role="switch"
      aria-checked={game.visible}
      disabled={actionLoading === "roulette-visible"}
      onClick={() => act({ action: "roulette_visible", visible: !game.visible }, "roulette-visible")}
      className={`flex items-center gap-3 rounded-lg border px-3 py-1.5 text-left transition-colors disabled:opacity-50 ${
        game.visible ? "border-st-ok-line bg-st-ok-soft/70" : "border-st-border bg-st-hover hover:border-st-subtle/40"
      }`}
    >
      <span className="text-xs font-medium text-st-text">{game.visible ? "Visible en OBS" : "Mostrar en OBS"}</span>
      <span aria-hidden className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${game.visible ? "bg-st-ok-strong" : "bg-st-faint/50"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-st-surface shadow-sm transition-all ${game.visible ? "left-[18px]" : "left-0.5"}`} />
      </span>
    </button>
  );

  return (
    <StudioCard className="w-full">
      {/* Encabezado estándar de juego */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-st-border-soft px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden
            className="h-8 w-8 shrink-0 rounded-full border-2 border-st-ink bg-[conic-gradient(#FF3B3B_0_60deg,#FFC21A_60deg_120deg,#2F7BFF_120deg_180deg,#FFFFFF_180deg_240deg,#7C4DFF_240deg_300deg,#FF7A1A_300deg_360deg)]"
          />
          <div className="flex min-w-0 flex-col">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-st-ink">Ruleta</h2>
              <StudioBadge tone={game.visible ? "success" : "neutral"} dot>
                {game.visible ? "En pantalla" : "Oculta"}
              </StudioBadge>
            </div>
            <span className="truncate text-xs text-st-subtle">
              {spinning ? "Girando…" : `${validCount} opciones · gira y el servidor decide al azar`}
            </span>
          </div>
        </div>
        {switchButton}
      </div>

      {error ? (
        <div className="px-4 pt-3">
          <StudioBanner tone="danger">{error}</StudioBanner>
        </div>
      ) : null}

      <div className={variant === "desktop" ? "grid grid-cols-[auto_minmax(0,1fr)] gap-6 p-4" : "flex flex-col gap-5 p-3"}>
        {/* Vista previa + Girar (en escritorio se queda a la vista al bajar por una lista larga) */}
        <div className={variant === "desktop" ? "sticky top-4 flex flex-col items-center gap-3 self-start" : "flex flex-col items-center gap-3"}>
          <div className="relative p-3" style={{ width: previewSize + 24 }}>
            <div className="relative" style={{ width: previewSize, height: previewSize }}>
              <RouletteWheel
                options={view.options}
                rotation={view.rotation}
                winnerId={view.winnerId}
                size={previewSize}
                lights={spinning ? "spin" : view.celebrating ? "win" : "idle"}
                now={now}
              />
              <div className="absolute left-1/2 -translate-x-1/2" style={{ top: -previewSize * 0.07 }}>
                <RoulettePointer size={previewSize} flap={0} />
              </div>
            </div>
          </div>
          <div className="flex w-full max-w-[300px] gap-2">
            <StudioButton variant="primary" size="lg" className="flex-1" disabled={!canSpin || actionLoading === "roulette-spin"} onClick={spin}>
              {actionLoading === "roulette-spin" || spinning ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
              {spinning ? "Girando…" : "Girar"}
            </StudioButton>
            {/* Regresa a neutral: sin resultado ni la ganadora brillando. Las opciones se quedan. */}
            <StudioButton
              size="lg"
              title="Quita el resultado y deja la ruleta derecha (las opciones se quedan)"
              disabled={!game.spin || spinning || actionLoading === "roulette-reset"}
              onClick={() => act({ action: "roulette_reset" }, "roulette-reset")}
            >
              <RotateCcw className="h-4 w-4" aria-hidden /> Reiniciar
            </StudioButton>
          </div>
          <div className="min-h-[22px] text-center text-sm">
            {landed ? (
              <span className="inline-flex items-center gap-2 font-semibold text-st-ink">
                <span aria-hidden className="h-3 w-3 rounded-full border border-st-ink/40" style={{ background: rouletteColor(landed.winnerColor).fill }} />
                Salió: {landed.winnerLabel}
              </span>
            ) : validCount < ROULETTE_MIN_TO_SPIN ? (
              <span className="text-xs text-st-subtle">Agrega al menos {ROULETTE_MIN_TO_SPIN} opciones</span>
            ) : !game.visible ? (
              <span className="text-xs text-st-subtle">Al girar sale sola en OBS</span>
            ) : null}
          </div>
        </div>

        {/* Opciones y ajustes */}
        <div className="flex min-w-0 flex-col gap-5">
          <section className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-st-ink">
                Opciones <span className="font-normal text-st-subtle">· {options.length} / {ROULETTE_MAX}</span>
              </h3>
              <div className="flex items-center gap-1">
                <StudioButton size="xs" variant="ghost" onClick={() => setPasting((v) => !v)}>
                  <ClipboardList className="h-3.5 w-3.5" aria-hidden /> Pegar varias
                </StudioButton>
                <StudioButton
                  size="xs"
                  variant="ghost"
                  disabled={options.length < 2 || spinning}
                  onClick={async () => {
                    await flushOptions();
                    await act({ action: "roulette_shuffle" }, "roulette-shuffle");
                  }}
                >
                  <Shuffle className="h-3.5 w-3.5" aria-hidden /> Mezclar
                </StudioButton>
              </div>
            </div>

            {pasting ? (
              <div className="flex flex-col gap-2 rounded-lg border border-st-border-soft bg-st-hover/60 p-2.5">
                <StudioTextarea
                  rows={5}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={"Una opción por renglón\nSobre extra\nCarta sorpresa\nOtra vez"}
                />
                <div className="flex justify-end gap-2">
                  <StudioButton size="sm" variant="ghost" onClick={() => setPasting(false)}>
                    Cancelar
                  </StudioButton>
                  <StudioButton size="sm" disabled={!pasteText.trim()} onClick={() => paste(true)}>
                    Reemplazar
                  </StudioButton>
                  <StudioButton size="sm" disabled={!pasteText.trim() || options.length >= ROULETTE_MAX} onClick={() => paste(false)}>
                    Sumar al final
                  </StudioButton>
                </div>
              </div>
            ) : null}

            <ul className="flex flex-col gap-1.5">
              {options.map((o, i) => {
                const color = rouletteColor(o.color);
                return (
                  <li key={o.id} className="flex items-center gap-2">
                    <span className="w-5 shrink-0 text-right font-mono text-xs text-st-subtle">{i + 1}</span>
                    <button
                      type="button"
                      onClick={() => cycleColor(o.id)}
                      title="Cambiar color"
                      aria-label={`Cambiar color de ${o.label || "la opción"}`}
                      className="h-7 w-7 shrink-0 rounded-md border-2 border-st-ink/70 transition-transform active:scale-90"
                      style={{ background: color.fill }}
                    />
                    <StudioInput
                      controlSize="sm"
                      value={o.label}
                      maxLength={40}
                      onChange={(e) => saveOptions(options.map((x) => (x.id === o.id ? { ...x, label: e.target.value } : x)))}
                      aria-label={`Opción ${i + 1}`}
                    />
                    <StudioIconButton
                      label="Quitar opción"
                      variant="danger-ghost"
                      onClick={() => saveOptions(options.filter((x) => x.id !== o.id))}
                    >
                      <X className="h-4 w-4" aria-hidden />
                    </StudioIconButton>
                  </li>
                );
              })}
            </ul>

            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                addOption();
              }}
            >
              <span className="w-5 shrink-0" />
              <StudioInput
                controlSize="sm"
                value={draft}
                maxLength={40}
                disabled={options.length >= ROULETTE_MAX}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={options.length >= ROULETTE_MAX ? `Llegaste al máximo (${ROULETTE_MAX})` : "Nueva opción y Enter"}
              />
              <StudioButton type="submit" size="sm" disabled={!cleanLabel(draft) || options.length >= ROULETTE_MAX}>
                <Plus className="h-3.5 w-3.5" aria-hidden /> Agregar
              </StudioButton>
            </form>

            {game.removed.length ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-st-border-soft px-3 py-2 text-xs text-st-subtle">
                <span>
                  Ya salieron y se quitaron: <b className="font-medium text-st-text">{game.removed.map((o) => o.label).join(", ")}</b>
                </span>
                <StudioButton size="xs" onClick={() => act({ action: "roulette_restore" }, "roulette-restore")}>
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Regresar todas
                </StudioButton>
              </div>
            ) : null}
          </section>

          <section className="flex flex-col gap-3">
            <h3 className="text-[13px] font-semibold text-st-ink">Ajustes</h3>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-st-text">Título arriba de la ruleta</span>
              <StudioInput controlSize="sm" value={title} maxLength={40} onChange={(e) => changeTitle(e.target.value)} placeholder="Sin título" />
            </label>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-st-text">Duración del giro</span>
              <StudioSegmented<RouletteSpeed>
                value={game.speed}
                onChange={(speed) => act({ action: "roulette_settings", settings: { speed } }, "roulette-speed")}
                options={(Object.keys(ROULETTE_SPEEDS) as RouletteSpeed[]).map((key) => ({
                  value: key,
                  label: `${ROULETTE_SPEEDS[key].label} · ${ROULETTE_SPEEDS[key].ms / 1000} s`,
                }))}
              />
            </div>
            <ToggleRow
              label="Quitar la que salga"
              hint="Para sortear sin repetir: la opción ganadora sale de la lista."
              checked={game.removeWinner}
              onChange={(v) => act({ action: "roulette_settings", settings: { removeWinner: v } }, "roulette-remove")}
            />
            <ToggleRow
              label="Ocultar sola al terminar"
              hint="La ruleta se va de OBS unos segundos después de caer."
              checked={game.autoHide}
              onChange={(v) => act({ action: "roulette_settings", settings: { autoHide: v } }, "roulette-autohide")}
            />
          </section>

          {history.length ? (
            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h3 className="text-[13px] font-semibold text-st-ink">Lo que ha salido</h3>
                <StudioButton size="xs" variant="ghost" onClick={() => act({ action: "roulette_clear_history" }, "roulette-history")}>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden /> Borrar
                </StudioButton>
              </div>
              <ol className="flex flex-col divide-y divide-st-border-soft rounded-lg border border-st-border-soft">
                {history.map((h) => (
                  <li key={h.id} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                    <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full border border-st-ink/40" style={{ background: rouletteColor(h.color).fill }} />
                    <span className="min-w-0 flex-1 truncate text-st-text">{h.label}</span>
                    <span className="font-mono text-xs text-st-subtle">
                      {new Date(h.at).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </div>
      </div>
    </StudioCard>
  );
}

function ToggleRow({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex items-start justify-between gap-3 rounded-lg border border-st-border-soft px-3 py-2 text-left hover:bg-st-hover"
    >
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-medium text-st-text">{label}</span>
        <span className="text-xs text-st-subtle">{hint}</span>
      </span>
      <span aria-hidden className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors ${checked ? "bg-st-ok-strong" : "bg-st-faint/50"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-st-surface shadow-sm transition-all ${checked ? "left-[18px]" : "left-0.5"}`} />
      </span>
    </button>
  );
}
