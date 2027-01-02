"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Crown, Gamepad2, Users } from "lucide-react";
import { GAMES, GAME_KEYS, bossName, bossesIn, isBossGame, isTeamGame, sizeLabel, sizesOf, type GameKey, type GameOptions } from "@/lib/chests/rules";
import { STUDIO_FOCUS, StudioChips, StudioIconButton } from "@/components/studio/ui";
import { cn } from "@/lib/utils";

/** Piezas que se repiten en los cajones de la sala. */

/** Para cuántos es: así se buscan entre tantos. */
const KINDS = [
  { value: "solo", label: "1 persona" },
  { value: "duel", label: "1 vs 1" },
  { value: "teams", label: "Equipos" },
  { value: "four", label: "Hasta 4" },
  { value: "party", label: "Hasta 8" },
  { value: "boss", label: "1 vs todos" },
] as const;
type Kind = (typeof KINDS)[number]["value"];
const kindOf = (game: GameKey): Kind => {
  const max = sizesOf(game).at(-1)!;
  return max === 1 ? "solo" : isBossGame(game) ? "boss" : max === 2 ? "duel" : isTeamGame(game) ? "teams" : max > 4 ? "party" : "four";
};
export const kindLabel = (game: GameKey) => {
  const [kind, sizes] = [kindOf(game), sizesOf(game)];
  if (kind === "boss") return `1 vs ${sizes[0] - 1} a ${sizes.at(-1)! - 1}`;
  if (kind === "teams") return sizes.at(-1) === 4 ? "2 vs 2" : `Equipos · ${sizes[0]} a ${sizes.at(-1)}`;
  return kind === "four" || kind === "party" ? `${sizes[0]} a ${sizes.at(-1)}` : KINDS.find((k) => k.value === kind)!.label;
};

/** Los juegos con su portada: tocar uno lo elige. Con una lista en `value` se marcan varios; `only` = de cuáles (los que sirven en un torneo). */
export function GamePick({ value, only = GAME_KEYS, disabled, onChange }: { value: GameKey | GameKey[] | null; only?: GameKey[]; disabled?: boolean; onChange: (game: GameKey) => void }) {
  const [asked, setKind] = useState<Kind | null>(null);
  const many = Array.isArray(value);
  const kinds = KINDS.filter((k) => only.some((g) => kindOf(g) === k.value));
  const kind = kinds.some((k) => k.value === asked) ? asked : null;
  return (
    <div className="flex flex-col gap-4">
      {kinds.length > 1 ? <StudioChips label="Para cuántas personas" value={kind} onChange={setKind} options={[{ value: null, label: "Todos", count: only.length }, ...kinds.map((k) => ({ ...k, count: only.filter((g) => kindOf(g) === k.value).length }))]} /> : null}
      <div role={many ? "group" : "radiogroup"} aria-label={many ? "Juegos" : "Juego"} className="grid grid-cols-3 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] sm:gap-3">
        {only.filter((game) => !kind || kindOf(game) === kind).map((game) => {
          const on = many ? value.includes(game) : value === game;
          return (
            <button
              key={game}
              type="button"
              role={many ? "checkbox" : "radio"}
              aria-checked={on}
              disabled={disabled}
              onClick={() => onChange(game)}
              className={cn("relative flex flex-col overflow-hidden rounded-st-md border bg-st-surface text-left transition-colors", STUDIO_FOCUS, on ? "border-st-gold ring-[3px] ring-st-gold/20" : "border-st-border hover:border-st-subtle/40")}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={GAMES[game].cover} alt="" className="aspect-[4/3] w-full bg-st-muted object-cover" />
              <span className="flex flex-1 flex-col px-2 py-1.5">
                <span className="line-clamp-2 text-[13px] font-semibold leading-tight text-st-ink">{GAMES[game].name.es}</span>
                <span className="mt-auto pt-0.5 text-[11px] text-st-subtle">{kindLabel(game)}</span>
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
    </div>
  );
}

/** Para cuántas personas: solo si el juego deja elegir. */
export function SizePick({ game, options, value, onChange }: { game: GameKey; /** Cómo se juega: con dos Kizarus dice «2 vs 7». */ options: GameOptions; value: number; onChange: (size: number) => void }) {
  const sizes = sizesOf(game);
  if (sizes.length < 2) return null;
  return (
    <Group label="Para cuántos">
      <StudioChips label="Para cuántos" value={value} onChange={onChange} options={sizes.map((size) => ({ value: size, label: sizeLabel(game, size, bossesIn(game, options, size)) }))} />
      {isTeamGame(game) && (sizes.at(-1) === 4 ? value < 4 : value % 2) ? <p className="text-xs text-st-subtle">{sizes.at(-1) === 4 ? "Son parejas: a quien le falte, la computadora le ayuda." : "Con número impar, la computadora completa el equipo que tiene uno menos."}</p> : null}
    </Group>
  );
}

/** Cómo entra el dueño: de jefe, contra el jefe o como uno más (`waysIn`). */
export const WayIcon = ({ game, corre, className }: { game: GameKey; corre: boolean; className?: string }) => {
  const Icon = corre ? Users : isBossGame(game) ? Crown : Gamepad2;
  return <Icon className={className} aria-hidden />;
};
/** Lo que dicen los botones con los que el dueño se mete a jugar. */
export const HOST_HINT = "No gastas ficha ni ganas Berries. Tu partida cuenta en el ranking.";

/** Uno contra todos: la corona dice quién es el jefe, y en los demás sirve para dársela. Sin `onPick` ya no se puede cambiar. */
export function BossMark({ game, boss, who, disabled, onPick }: { game: GameKey; boss: boolean; who: string; disabled?: boolean; onPick?: () => void }) {
  const name = bossName(game);
  if (boss)
    return (
      <span title={`Va contra todos los demás`} className="inline-flex h-7 shrink-0 items-center gap-1 rounded-st-sm bg-st-gold-soft px-2 text-xs font-semibold text-st-gold-ink">
        <Crown className="h-3.5 w-3.5" aria-hidden /> {name}
      </span>
    );
  return onPick ? (
    <StudioIconButton label={`Que ${who} sea ${name}`} disabled={disabled} onClick={onPick}>
      <Crown className="h-4 w-4" />
    </StudioIconButton>
  ) : null;
}

/** Lo que se escribe se guarda al dejar de escribir. */
function useLater(value: string, saved: string, save: () => void) {
  const latest = useRef(save);
  latest.current = save;
  useEffect(() => {
    if (value === saved) return;
    const timer = window.setTimeout(() => latest.current(), 700);
    return () => window.clearTimeout(timer);
  }, [value, saved]);
}

/**
 * Un campo que se guarda solo, al dejar de escribir o al salirse de él. Si nadie está escribiendo enseña lo guardado: lo que cambió otro admin no se regresa a como estaba.
 * `ok` = si ya se puede guardar.
 */
export function useTyping<T extends string | number[]>(saved: T, save: (next: T) => void, ok: (next: T) => boolean = () => true) {
  const [draft, setDraft] = useState<T | null>(null);
  const flush = () => {
    if (draft !== null && ok(draft) && String(draft) !== String(saved)) save(draft);
    setDraft(null);
  };
  useLater(String(draft !== null && ok(draft) ? draft : saved), String(saved), flush);
  return { shown: draft ?? saved, type: setDraft, flush };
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
