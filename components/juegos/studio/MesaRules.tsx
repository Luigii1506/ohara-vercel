"use client";

import { useEffect, useState } from "react";
import { Gift, X } from "lucide-react";
import { Group, Switch, useLater } from "@/components/juegos/studio/parts";
import { PrizeList, PrizeThumb } from "@/components/juegos/studio/PrizePicker";
import { chestApi, errorText } from "@/components/juegos/studio/shared";
import { StudioBanner, StudioButton, StudioChips, StudioIconButton, StudioInput } from "@/components/studio/ui";
import type { PrizeGroup } from "@/lib/chests/prizes";
import { CAMBIA, GAMES, MALDADES, MAX_BERRIES, PUBLICO, QUIETOS, TREN_MODES, berryLabels, cambiaOn, cambiaTo, countsOf, hasCambia, hasKamikaze, hasLado, hasMaldad, hasPublico, hasQuietos, isTableGame, isTeamGame, kamikazeSeconds, ladoText, levelOf, levelsOf, optionsOfMesa, publicoOn, publicoTo, ESCONDE, hasEsconde, type GameKey, type GameLevel, type MesaOwn, type PrizeCard } from "@/lib/chests/rules";
import type { SalaBoard } from "@/lib/chests/sala";
import { cn } from "@/lib/utils";

/**
 * Cómo se juega UNA mesa, con todas las opciones de cada juego: lo usan el cajón de una mesa y el juego rápido (dueño 2026-12-29: «falta poner todas las
 * opciones»). Lo que no se toca queda como en Juegos → Reglas. Una opción nueva se agrega aquí y sale en los dos.
 */
export type Rules = { level: GameLevel | null; own: MesaOwn };

/** `extra` = todavía se le puede sumar gente: el kamikaze pide 3 o más, pero ya se puede dejar listo. `instant` = es un borrador: no espera a que dejes de escribir. */
export function MesaRules({ game, size, level, own, rules, free, extra, instant, disabled, lead, onChange, children }: Rules & { game: GameKey; size: number; /** Las de siempre. */ rules: SalaBoard["rules"]; /** Regalado: no da Berries. */ free: boolean; extra?: boolean; instant?: boolean; disabled?: boolean; /** Otro interruptor, arriba de los del juego. */ lead?: React.ReactNode; onChange: (patch: Partial<Rules>) => void; /** El premio. */ children?: React.ReactNode }) {
  const set = (patch: MesaOwn) => onChange({ own: { ...own, ...patch } });
  const options = optionsOfMesa(game, rules.options, level, own);
  const levels = levelsOf(game, options);
  const picked = levels.find((l) => l.value === levelOf(game, options));
  const counts = countsOf(game, options);
  const mode = TREN_MODES.find((m) => m.value === options.tren.mode)!;
  const kamikaze = hasKamikaze(game) && (extra || size > 2) ? options.kamikaze[game] : null;
  const berries = own.berries ?? rules.berries[game];
  // Quién juega no es una regla: «Volver a las de siempre» no saca a nadie.
  const { manual, yo, corro, ...mine } = own;
  const special = level !== null || Object.keys(mine).length > 0;
  return (
    <>
      {game === "tren" ? (
        <Group label="Cómo se maneja">
          <StudioChips label="Cómo se maneja" value={mode.value} onChange={(next) => set({ mode: next })} options={TREN_MODES.map((m) => ({ value: m.value, label: m.label }))} />
          <p className="text-xs text-st-subtle">{mode.hint}</p>
        </Group>
      ) : null}
      <Group label="Dificultad">
        <StudioChips label="Dificultad" value={picked?.value ?? null} onChange={(next) => onChange({ level: next })} options={levels.map((l) => ({ value: l.value as GameLevel | null, label: l.label }))} />
        {picked ? <p className="text-xs text-st-subtle">{picked.hint}</p> : null}
      </Group>
      {counts.map((count) => (
        <Group key={count.key} label={count.label}>
          <StudioChips label={count.label} value={count.value} onChange={(n) => set(count.own(n))} options={count.options} />
          {count.hint ? <p className="text-xs text-st-subtle">{count.hint}</p> : null}
        </Group>
      ))}
      {isTableGame(game) || lead ? (
        <div className="divide-y divide-st-border-soft rounded-st-md border border-st-border bg-st-surface [&>*]:px-3.5 [&>*]:py-3">
          {lead}
          {kamikaze && hasKamikaze(game) ? (
            <div className="flex flex-col gap-2.5">
              <Switch label="Kamikaze" hint={kamikaze.on ? `${size > 2 ? "El" : "Con 3 personas o más, el"} botón «Sacrificio» se prende a los:` : "Sin botón de «Sacrificio»."} checked={kamikaze.on} onChange={(on) => set({ kamikaze: { ...kamikaze, on } })} />
              {kamikaze.on ? (
                <StudioChips label="A los cuántos segundos" value={kamikaze.sec} onChange={(sec) => set({ kamikaze: { on: true, sec } })} options={kamikazeSeconds(game, kamikaze.sec).map((n) => ({ value: n, label: `${n} s` }))} />
              ) : null}
            </div>
          ) : null}
          {hasMaldad(game) ? <Switch label={`Maldad: ${MALDADES[game].name.toLowerCase()}`} hint={options.maldad[game] ? MALDADES[game].hint : "Apagada: se juega como siempre."} checked={options.maldad[game]} onChange={(maldad) => set({ maldad })} /> : null}
          {hasLado(game) ? <Switch label={ladoText(game).name} hint={options[game].lado ? ladoText(game).hint : ladoText(game).off} checked={options[game].lado} onChange={(lado) => set({ lado })} /> : null}
          {hasQuietos(game) ? <Switch label={QUIETOS.name} hint={options[game].quietos ? QUIETOS.hint : QUIETOS.off} checked={options[game].quietos} onChange={(quietos) => set({ quietos })} /> : null}
          {hasEsconde(game) ? <Switch label={ESCONDE.name} hint={options[game].esconde ? ESCONDE.hint : ESCONDE.off} checked={options[game].esconde} onChange={(esconde) => set({ esconde })} /> : null}
          {hasPublico(game) ? <Switch label={PUBLICO.name} hint={publicoOn(options) ? PUBLICO.hint : PUBLICO.off} checked={publicoOn(options)} onChange={(on) => set({ publico: publicoTo(options, on) })} /> : null}
          {hasCambia(game) ? <Switch label={CAMBIA.name} hint={cambiaOn(options) ? CAMBIA.hint : CAMBIA.off} checked={cambiaOn(options)} onChange={(on) => set({ cambia: cambiaTo(options, on) })} /> : null}
          {isTableGame(game) ? <Switch label="Empieza sola" hint={options.dice.auto ? "En cuanto entren todos." : "Empieza cuando tú toques «Empezar»."} checked={options.dice.auto} onChange={(auto) => set({ auto })} /> : null}
        </div>
      ) : null}
      {free ? null : <BerryInputs key={`${game}-${berries.length}`} game={game} size={size} saved={berries} instant={instant} onSave={(next) => set({ berries: next })} />}
      {children}
      {special ? (
        <StudioButton variant="ghost" className="-ml-3.5 self-start" disabled={disabled} onClick={() => onChange({ level: null, own: { manual, yo, corro } })}>
          Volver a las reglas de siempre
        </StudioButton>
      ) : null}
    </>
  );
}

/** Lo que se gana en esta mesa. Se guarda al dejar de escribir. */
function BerryInputs({ game, size, saved, instant, onSave }: { game: GameKey; size: number; saved: number[]; instant?: boolean; onSave: (next: number[]) => void }) {
  const [value, setValue] = useState(saved);
  const [typing, setTyping] = useState(false);
  const shown = typing ? value : saved;
  useLater(shown.join(), saved.join(), () => {
    onSave(value);
    setTyping(false);
  });
  const table = isTableGame(game);
  const teams = isTeamGame(game);
  const labels = teams ? berryLabels(game, size) : table ? saved.slice(0, size).map((_, i) => `${i + 1}.º`) : game === "tren" ? ["Máximo por partida"] : ["Por cada cofre", "Máximo por partida"];
  return (
    <Group label="Berries que gana">
      <div className={cn("grid gap-2", table && !teams ? "grid-cols-4" : "grid-cols-2")}>
        {labels.map((label, i) => (
          <label key={label} className="flex min-w-0 flex-col gap-1 text-xs text-st-subtle">
            {label}
            <StudioInput
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_BERRIES}
              value={shown[i]}
              onChange={(e) => {
                const n = Math.min(MAX_BERRIES, Math.max(0, Math.floor(Number(e.target.value)) || 0));
                const next = shown.map((x, k) => (k === i ? n : x));
                if (instant) return onSave(next);
                setValue(next);
                setTyping(true);
              }}
            />
          </label>
        ))}
      </div>
    </Group>
  );
}

export type Prize = PrizeCard & { id: number };
export function PrizeField({ game, prizes, busy, onAdd, onDrop }: { game: GameKey; prizes: Prize[]; busy: boolean; onAdd: () => void; onDrop: (id: number) => void }) {
  const teams = isTeamGame(game);
  return (
    <Group label={teams ? "Premio al equipo ganador" : isTableGame(game) ? "Premio al 1.er lugar" : "Premio"}>
      {teams ? <p className="text-xs text-st-subtle">{(GAMES[game].table?.max ?? 0) > 4 ? "Ganan todos los del equipo: pon un premio para cada quien." : "Ganan 2: pon 2 premios, uno para cada quien."}</p> : null}
      {prizes.map((p) => (
        <div key={p.id} className="flex items-center gap-3">
          <PrizeThumb src={p.image} />
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-st-ink">{[p.name, p.code].filter(Boolean).join(" ")}</span>
          <StudioIconButton label={`Quitar el premio ${p.name}`} disabled={busy} onClick={() => onDrop(p.id)}>
            <X className="h-4 w-4" />
          </StudioIconButton>
        </div>
      ))}
      <StudioButton className="self-start" disabled={busy} onClick={onAdd}>
        <Gift className="h-4 w-4" /> {prizes.length ? "Poner otro" : "Poner un premio"}
      </StudioButton>
    </Group>
  );
}

/** Los premios libres para elegir uno. `taken` = los que ya están puestos en el borrador. */
export function PrizeView({ busy, taken = [], onPick }: { busy: boolean; taken?: number[]; onPick: (prize: Prize) => void }) {
  const [stock, setStock] = useState<PrizeGroup[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    chestApi<{ stock: PrizeGroup[] }>("?prizes=1")
      .then((res) => setStock(res.stock))
      .catch((e) => setError(errorText(e)));
  }, []);
  if (error) return <StudioBanner tone="danger">{error}</StudioBanner>;
  if (!stock) return <div className="h-40 animate-pulse rounded-st-md bg-st-muted" />;
  const free = stock.map((g) => ({ ...g, free: g.free.filter((id) => !taken.includes(id)) }));
  return <PrizeList stock={free} busy={busy} onPick={(id) => onPick({ id, ...free.find((g) => g.free.includes(id))!.card })} />;
}
