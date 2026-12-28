"use client";

import { useEffect, useRef } from "react";
import { Check } from "lucide-react";
import { GAMES, GAME_KEYS, GAME_LEVELS, isTableGame, sizesOf, type GameKey, type GameLevel } from "@/lib/chests/rules";
import { STUDIO_FOCUS, StudioChips, StudioSelect } from "@/components/studio/ui";
import { cn } from "@/lib/utils";

/** Piezas que se repiten en los cajones de la sala. */

/** Los juegos con su portada: tocar uno lo elige. */
export function GamePick({ value, disabled, onChange }: { value: GameKey | null; disabled?: boolean; onChange: (game: GameKey) => void }) {
  return (
    <div role="radiogroup" aria-label="Juego" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {GAME_KEYS.map((game) => {
        const on = value === game;
        return (
          <button
            key={game}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(game)}
            className={cn("relative flex flex-col overflow-hidden rounded-st-md border bg-st-surface text-left transition-colors", STUDIO_FOCUS, on ? "border-st-gold ring-[3px] ring-st-gold/20" : "border-st-border hover:border-st-subtle/40")}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={GAMES[game].cover} alt="" className="aspect-[4/3] w-full bg-st-muted object-cover" />
            <span className="flex flex-1 flex-col px-2 py-1.5">
              <span className="line-clamp-2 text-[13px] font-semibold leading-tight text-st-ink">{GAMES[game].name.es}</span>
              <span className="mt-auto pt-0.5 text-[11px] text-st-subtle">{isTableGame(game) ? GAMES[game].table?.max === 2 ? "1 vs 1" : `${GAMES[game].table?.min} a ${GAMES[game].table?.max}` : "1 persona"}</span>
            </span>
            {on ? (
              <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-st-gold text-st-on-primary">
                <Check className="h-4 w-4" aria-hidden />
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

const sizeLabel = (size: number) => (size === 1 ? "1" : size === 2 ? "1 vs 1" : String(size));
/** Para cuántas personas: solo si el juego deja elegir. */
export function SizePick({ game, value, onChange }: { game: GameKey; value: number; onChange: (size: number) => void }) {
  const sizes = sizesOf(game);
  if (sizes.length < 2) return null;
  return (
    <Group label="Para cuántos">
      <StudioChips label="Para cuántos" value={value} onChange={onChange} options={sizes.map((size) => ({ value: size, label: sizeLabel(size) }))} />
    </Group>
  );
}

/** Lo que se escribe se guarda al dejar de escribir. */
export function useLater(value: string, saved: string, save: () => void) {
  const latest = useRef(save);
  latest.current = save;
  useEffect(() => {
    if (value === saved) return;
    const timer = window.setTimeout(() => latest.current(), 700);
    return () => window.clearTimeout(timer);
  }, [value, saved]);
}

/** null = la que tiene en Juegos → Reglas. */
export function LevelPick({ game, value, onChange }: { game: GameKey; value: GameLevel | null; onChange: (level: GameLevel | null) => void }) {
  return (
    <Group label="Dificultad">
      <StudioSelect aria-label="Dificultad" value={value === null ? "" : String(value)} onChange={(e) => onChange(e.target.value === "" ? null : (Number(e.target.value) as GameLevel))}>
        <option value="">La de siempre</option>
        {GAME_LEVELS[game].map((level) => (
          <option key={level.value} value={level.value}>
            {level.label}
          </option>
        ))}
      </StudioSelect>
    </Group>
  );
}

export function Group({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <span className="text-[13px] font-medium text-st-text">{label}</span>
      {children}
    </div>
  );
}

export function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4">
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-medium text-st-ink">{label}</span>
        {hint ? <span className="text-xs text-st-subtle">{hint}</span> : null}
      </span>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", STUDIO_FOCUS, checked ? "bg-st-ok-strong" : "bg-st-border")}>
        <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-st-surface shadow-sm transition-all", checked ? "left-[22px]" : "left-0.5")} />
      </button>
    </label>
  );
}
