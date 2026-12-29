"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Check, Gift, Pin, Plus, Shuffle, X } from "lucide-react";
import { ensurePerson } from "@/components/customers/useFindPeople";
import { DrawerFrame, useLast } from "@/components/juegos/studio/DrawerFrame";
import { GamePick, Group, Switch, useLater } from "@/components/juegos/studio/parts";
import { PersonOption, nobody, usePeople, type Pick } from "@/components/juegos/studio/people";
import { PrizeList, PrizeThumb } from "@/components/juegos/studio/PrizePicker";
import { NoticeBar } from "@/components/juegos/studio/NoticeBar";
import { chestApi, errorText } from "@/components/juegos/studio/shared";
import { canSwap, findSpot, gameName, keyOf, moves, roomIn, sizesFor, spotName, spotsOf, type Spot, type SpotKey, type SpotPerson } from "@/components/juegos/studio/spots";
import type { SalaState } from "@/components/juegos/studio/useSalaBoard";
import { Avatar } from "@/components/live-stream/ui";
import { STUDIO_FOCUS, StudioBanner, StudioButton, StudioChips, StudioIconButton, StudioInput, StudioSearchInput, StudioSegmented } from "@/components/studio/ui";
import type { PrizeGroup } from "@/lib/chests/prizes";
import { GAMES, MALDADES, MANTRA_CARDS, MAX_BERRIES, TEAMS, TREN_MODES, berryLabels, hasKamikaze, hasMaldad, isTableGame, isTeamGame, kamikazeMax, levelOf, levelsOf, optionsOfMesa, sizeLabel, type GameKey, type GameLevel, type MesaOwn } from "@/lib/chests/rules";
import type { SalaBoard } from "@/lib/chests/sala";
import { cn } from "@/lib/utils";

type View = "main" | "people" | "game" | "prize";
/** `key` null = una mesa nueva. */
export type MesaOpen = { key: SpotKey | null; view?: "people" };

/**
 * TODO lo de una mesa en un solo lugar (dueño 2026-12-27: «necesito una forma sencilla de hacer todo esto»): quién juega, el juego y cómo se
 * juega. Sirve igual para la que se está llenando, las que siguen y los juegos rápidos. Cada toque se guarda solo.
 */
export function MesaDrawer({ target, sala, onTarget, onPerson, onClose }: { target: MesaOpen | null; sala: SalaState; onTarget: (next: MesaOpen) => void; onPerson: (id: number) => void; onClose: () => void }) {
  const { board, busy, act, error, setError } = sala;
  const [view, setView] = useState<View>("main");
  const open = target !== null;
  const last = useLast(target);
  const isNew = last !== null && last.key === null;
  const spots = spotsOf(board);
  const spot = useLast(findSpot(spots, last?.key ?? null));
  useEffect(() => {
    if (!target) return;
    setError(null);
    setView(target.key === null ? "game" : (target.view ?? "main"));
    // Solo al abrirlo o cambiar de mesa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  const create = async (game: GameKey) => {
    const before = new Set(spots.map((s) => s.mesaId));
    const after = await act({ op: "mesa_add", game });
    const made = after && after !== true ? spotsOf(after).find((s) => s.mesaId && !before.has(s.mesaId)) : null;
    if (made) onTarget({ key: keyOf(made) });
    else if (after) onClose();
  };
  const change = (patch: { game?: GameKey; size?: number; level?: GameLevel | null; own?: MesaOwn }) => act({ op: "mesa_set", ref: spot!.ref, ...patch });
  const drop = async () => {
    if (!spot) return;
    const at = spot.kind === "next" ? board!.next.findIndex((m) => m.ref === spot.ref) : "now";
    const { mesaId: id, game, size, level, own } = spot;
    const mesa = { id, game, size, level, own, prizes: spot.prizes.map((p) => p.id), fixed: spot.people.filter((p) => p.fixed).map((p) => p.customerId), out: [] };
    const done = await act(
      { op: "mesa_drop", ref: spot.ref },
      spot.kind === "quick" ? { text: "Juego rápido cancelado. Nadie perdió su ficha." } : { text: `Se quitó la ${spotName(spot)}. Nadie perdió su ficha.`, undo: { op: "mesa_back", mesa, at } },
    );
    if (done) onClose();
  };

  const back = isNew || (view === "people" && last?.view === "people") ? null : view === "main" ? null : () => setView("main");
  const name = spot ? (spot.kind === "quick" ? "Juego rápido" : spotName(spot)) : "";
  const title = isNew ? "¿Qué juego?" : view === "people" ? `${name} · ¿Quién juega?` : view === "game" ? `${name} · ¿Qué juego?` : view === "prize" ? `${name} · Premio` : name;
  return (
    <DrawerFrame
      open={open}
      title={title}
      lead={
        back ? (
          <StudioIconButton label="Regresar" onClick={back}>
            <ArrowLeft className="h-4 w-4" />
          </StudioIconButton>
        ) : undefined
      }
      onClose={onClose}
      width="max-w-xl"
      footer={
        <>
          {error ? <StudioBanner tone="danger">{error}</StudioBanner> : <NoticeBar sala={sala} />}
          {isNew || !spot ? null : (
            <div className="flex gap-2">
              {view === "main" ? (
                <StudioButton size="lg" variant="danger-ghost" className="h-12" disabled={busy} onClick={() => void drop()}>
                  {spot.kind === "quick" ? "Cancelar juego" : spot.repeat ? "No repetirla" : "Quitar mesa"}
                </StudioButton>
              ) : null}
              <StudioButton size="lg" className="h-12 flex-1 text-base" onClick={back ?? onClose}>
                Listo
              </StudioButton>
            </div>
          )}
        </>
      }
    >
      {isNew ? (
        <GamePick value={null} disabled={busy} onChange={(game) => void create(game)} />
      ) : !spot || !board ? null : view === "game" ? (
        <GamePick value={spot.game} disabled={busy} onChange={(game) => (game === spot.game ? setView("main") : void change({ game }).then((ok) => ok && setView("main")))} />
      ) : view === "people" ? (
        <PeopleView spot={spot} spots={spots} sala={sala} />
      ) : view === "prize" ? (
        <PrizeView busy={busy} onPick={(prizeId) => void act({ op: "mesa_prize", ref: spot.ref, prizeId, add: true }).then((ok) => ok && setView("main"))} />
      ) : (
        <>
          <Seats spot={spot} sala={sala} onAdd={() => setView("people")} onPerson={onPerson} />
          <div className="h-px shrink-0 bg-st-border-soft" />
          <Rules key={`${spot.ref}-${spot.game}`} spot={spot} rules={board.rules} busy={busy} onGame={() => setView("game")} onPrize={() => setView("prize")} onDropPrize={(prizeId) => void act({ op: "mesa_prize", ref: spot.ref, prizeId, add: false })} change={change} />
        </>
      )}
    </DrawerFrame>
  );
}

const stateOf = (p: SpotPerson, spot: Spot): [string, string] =>
  p.ready ? ["Listo", "text-st-ok-ink"] : p.away ? ["Se salió", "text-st-warn-ink"] : p.inside ? [spot.kind === "next" ? "Adentro" : "Entrando…", "text-st-ok-ink"] : ["No ha llegado", "text-st-subtle"];

function Seats({ spot, sala, onAdd, onPerson }: { spot: Spot; sala: SalaState; onAdd: () => void; onPerson: (id: number) => void }) {
  const { busy, act } = sala;
  const { kick, swap } = moves(sala);
  const left = roomIn(spot);
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[13px] font-medium text-st-text">Quién juega</h3>
        <span className="text-xs tabular-nums text-st-subtle">{`${spot.people.length} de ${spot.size}`}</span>
      </div>
      {spot.people.length ? (
        <ul className="flex flex-col gap-1">
          {spot.people.map((p) => {
            const [text, tone] = stateOf(p, spot);
            return (
              <li key={p.customerId} className="flex h-12 items-center gap-1 rounded-st bg-st-muted/60 pr-1.5">
                <button type="button" onClick={() => onPerson(p.customerId)} className={cn("flex h-full min-w-0 flex-1 items-center gap-2.5 rounded-st pl-3 text-left hover:bg-st-hover", STUDIO_FOCUS)}>
                  {p.team == null ? null : <i className="h-2.5 w-2.5 shrink-0 rounded-full" role="img" aria-label={TEAMS[p.team].name.es} style={{ background: TEAMS[p.team].color }} />}
                  <Avatar url={p.avatarUrl} name={p.name} size={28} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-st-ink">@{p.name}</span>
                  <PinMark on={p.fixed && spot.kind !== "quick"} />
                  <span className={cn("shrink-0 pr-1 text-xs font-medium", tone)}>{text}</span>
                </button>
                <StudioIconButton label={`Quitar a @${p.name}`} title="Quitar de esta mesa" disabled={busy} onClick={() => void kick(p, spot)}>
                  <X className="h-4 w-4" />
                </StudioIconButton>
              </li>
            );
          })}
        </ul>
      ) : null}
      {canSwap(spot) ? (
        <StudioButton size="lg" className="h-11 w-full" disabled={busy} onClick={() => void swap(spot)}>
          <Shuffle className="h-4 w-4" /> Cambiar parejas
        </StudioButton>
      ) : null}
      {left ? (
        <StudioButton size="lg" className="h-12 w-full" disabled={busy} onClick={onAdd}>
          <Plus className="h-4 w-4" /> Agregar persona{left > 1 && spot.people.length ? ` · quedan ${left} lugares` : ""}
        </StudioButton>
      ) : null}
      {spot.kind === "quick" ? null : (
        <div className="flex flex-col gap-1.5 pt-1">
          <span className="text-[13px] font-medium text-st-text">Los lugares libres</span>
          <StudioSegmented
            fullWidth
            value={spot.own.manual ? "me" : "line"}
            onChange={(who) => {
              const { manual: _manual, ...own } = spot.own;
              void act({ op: "mesa_set", ref: spot.ref, own: who === "me" ? { ...own, manual: true } : own });
            }}
            options={[
              { value: "line", label: "Los llena la fila" },
              { value: "me", label: "Solo entra quien yo ponga" },
            ]}
          />
        </div>
      )}
    </section>
  );
}

export const PinMark = ({ on }: { on: boolean }) =>
  on ? (
    <span title="Lo pusiste tú: la fila no lo mueve" className="shrink-0 text-st-gold-ink">
      <Pin className="h-3.5 w-3.5" aria-label="Lo pusiste tú" />
    </span>
  ) : null;

/** Tocar a alguien lo sienta o lo quita, sin salir: se llena la mesa de corrido. */
function PeopleView({ spot, spots, sala }: { spot: Spot; spots: Spot[]; sala: SalaState }) {
  const { board, busy, setError } = sala;
  const [query, setQuery] = useState("");
  const { line, found } = usePeople(board, query, true);
  const { put, kick } = moves(sala);
  const here = spot.people.map((p): Pick => line.find((l) => l.customerId === p.customerId) ?? { key: `c${p.customerId}`, customerId: p.customerId, name: p.name, avatarUrl: p.avatarUrl, here: p.inside, fichas: 0, hint: "Sin fichas: juega de regalo" });
  // Arriba quienes ya estaban al abrir; al tocar a alguien nadie se mueve de su renglón.
  const [first] = useState(() => spot.people.map((p) => p.customerId));
  const at = (p: Pick) => (p.customerId !== null && first.includes(p.customerId) ? first.indexOf(p.customerId) : 100 + line.findIndex((l) => l.key === p.key));
  const listed = found ?? [...here.filter((h) => !line.some((l) => l.key === h.key)), ...line].sort((a, b) => at(a) - at(b));
  const full = !roomIn(spot);
  /** En qué otra mesa va. Una ficha = una mesa: con una sola, sentarlo aquí lo saca de allá. */
  const whereIs = (p: Pick) => (p.customerId === null ? null : (spots.find((s) => s.ref !== spot.ref && s.people.some((x) => x.customerId === p.customerId)) ?? null));
  const noFicha = (p: Pick) => !p.fichas && !spot.free;
  const toggle = async (p: Pick, on: boolean) => {
    if (on) return void kick(spot.people.find((x) => x.customerId === p.customerId)!, spot);
    try {
      const customerId = p.customerId ?? (await ensurePerson({ key: p.key, customerId: null, name: p.name }));
      if (await put({ customerId, name: p.name }, spot, { from: p.fichas === 1 ? whereIs(p) : null, gives: noFicha(p) })) setQuery("");
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <StudioSearchInput value={query} onChange={setQuery} placeholder="Buscar @usuario" />
      <span className="flex items-center gap-1.5 text-[13px] text-st-subtle">
        {full ? <Check className="h-4 w-4 text-st-ok-ink" aria-hidden /> : null}
        {full ? "Mesa llena. Toca a alguien para quitarlo." : `Toca para sentarlos · ${spot.people.length} de ${spot.size}`}
      </span>
      <ul className="flex flex-col gap-1">
        {listed.map((p) => {
          const on = p.customerId !== null && spot.people.some((x) => x.customerId === p.customerId);
          const where = on ? null : whereIs(p);
          return <PersonOption key={p.key} person={p} on={on} hint={where ? `${p.hint} · ahorita en la ${where.kind === "quick" ? "de juego rápido" : spotName(where)}` : !on && noFicha(p) ? `${p.hint}: le das 1` : p.hint} disabled={busy || (full && !on)} onClick={() => void toggle(p, on)} />;
        })}
        {listed.length ? null : nobody(found !== null)}
      </ul>
    </div>
  );
}

function PrizeView({ busy, onPick }: { busy: boolean; onPick: (prizeId: number) => void }) {
  const [stock, setStock] = useState<PrizeGroup[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    chestApi<{ stock: PrizeGroup[] }>("?prizes=1")
      .then((res) => setStock(res.stock))
      .catch((e) => setError(errorText(e)));
  }, []);
  return error ? <StudioBanner tone="danger">{error}</StudioBanner> : stock ? <PrizeList stock={stock} busy={busy} onPick={onPick} /> : <div className="h-40 animate-pulse rounded-st-md bg-st-muted" />;
}

type Draft = { size: number; level: GameLevel | null; own: MesaOwn };

/** El juego y cómo se juega SOLO en esta mesa. Empieza con las reglas de siempre. */
function Rules({ spot, rules, busy, onGame, onPrize, onDropPrize, change }: { spot: Spot; rules: SalaBoard["rules"]; busy: boolean; onGame: () => void; onPrize: () => void; onDropPrize: (id: number) => void; change: (patch: Partial<Draft>) => Promise<unknown> }) {
  // Lo que se acaba de tocar se ve al instante, aunque el servidor no haya contestado.
  const [draft, setDraft] = useState<Partial<Draft>>({});
  const { game } = spot;
  const [size, level, own] = [draft.size ?? spot.size, draft.level !== undefined ? draft.level : spot.level, draft.own ?? spot.own];
  const put = (patch: Partial<Draft>) => {
    setDraft((now) => ({ ...now, ...patch }));
    void change(patch).then(() => setDraft((now) => (Object.entries(patch).every(([k, v]) => now[k as keyof Draft] === v) ? {} : now)));
  };
  const setOwn = (patch: Partial<MesaOwn>) => put({ own: { ...own, ...patch } });
  const options = optionsOfMesa(game, rules.options, level, own);
  const levels = levelsOf(game, options);
  const picked = levels.find((l) => l.value === levelOf(game, options));
  const table = isTableGame(game);
  const berries = own.berries ?? rules.berries[game];
  const kamikaze = hasKamikaze(game) && size > 2 ? options.kamikaze[game] : null;
  const { manual, ...mine } = own;
  const special = level !== null || Object.keys(mine).length > 0;
  const seconds = hasKamikaze(game) ? (kamikazeMax(game) < 15 ? [3, 5, 7, 9] : [5, 10, 15, 20, 30]) : [];
  const three = (label: string, value: 1 | 2 | 3, text: (n: number) => string, save: (n: 1 | 2 | 3) => void) => (
    <Group label={label}>
      <StudioChips label={label} value={value} onChange={save} options={([1, 2, 3] as const).map((n) => ({ value: n, label: text(n) }))} />
    </Group>
  );
  return (
    <>
      <Group label="Juego">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={GAMES[game].cover} alt="" className="h-12 w-12 shrink-0 rounded-st bg-st-muted object-cover" />
          <span className="min-w-0 flex-1 truncate text-base font-semibold text-st-ink">{gameName(game)}</span>
          {spot.kind === "quick" ? null : (
            <StudioButton disabled={busy} onClick={onGame}>
              Cambiar
            </StudioButton>
          )}
        </div>
      </Group>
      {sizesFor(game).length > 1 ? (
        <Group label="Para cuántos">
          <StudioChips label="Para cuántos" value={size} onChange={(next) => put({ size: next })} options={sizesFor(game).map((n) => ({ value: n, label: sizeLabel(game, n) }))} />
          {isTeamGame(game) && size < 4 ? <p className="text-xs text-st-subtle">Son parejas: a quien le falte, la computadora le ayuda.</p> : null}
        </Group>
      ) : null}
      {game === "tren" ? (
        <Group label="Cómo se maneja">
          <StudioChips label="Cómo se maneja" value={options.tren.mode} onChange={(mode) => setOwn({ mode })} options={TREN_MODES.map((m) => ({ value: m.value, label: m.label }))} />
        </Group>
      ) : null}
      <Group label="Dificultad">
        <StudioChips label="Dificultad" value={picked?.value ?? null} onChange={(next) => put({ level: next })} options={levels.map((l) => ({ value: l.value as GameLevel | null, label: l.label }))} />
        {picked ? <p className="text-xs text-st-subtle">{picked.hint}</p> : null}
      </Group>
      {game === "carta" ? three("Cartas para ganar", options.carta.cartas, String, (cartas) => setOwn({ cartas })) : null}
      {game === "mantra" ? (
        <Group label="Cuántas cartas salen">
          <StudioChips label="Cuántas cartas salen" value={options.mantra.cartas} onChange={(cartas) => setOwn({ cartas })} options={MANTRA_CARDS.map((n) => ({ value: n, label: `${n} cartas` }))} />
        </Group>
      ) : null}
      {game === "puente" ? three("Puentes para ganar", options.puente.gana, String, (gana) => setOwn({ gana })) : null}
      {game === "kaido" ? three("Robos para ganar", options.kaido.gana, String, (gana) => setOwn({ gana })) : null}
      {game === "mueca" ? three("Cuántas caras", options.mueca.caras, String, (caras) => setOwn({ caras })) : null}
      {game === "bombas" ? three("Rondas para ganar", options.bombas.gana, String, (gana) => setOwn({ gana })) : null}
      {game === "estampida" ? three("Rondas para ganar", options.estampida.gana, String, (gana) => setOwn({ gana })) : null}
      {game === "coliseo" ? three("Rondas para ganar", options.coliseo.gana, String, (gana) => setOwn({ gana })) : null}
      {game === "espadas" ? three("Rondas para ganar", options.espadas.gana, String, (gana) => setOwn({ gana })) : null}
      {game === "devuelvela" ? three("Puntos para ganar", options.devuelvela.gana, String, (gana) => setOwn({ gana })) : null}
      {game === "manotas" ? three("Rondas para ganar", options.manotas.gana, String, (gana) => setOwn({ gana })) : null}
      {game === "dice" ? three("Corazones", options.dice.lives, String, (lives) => setOwn({ lives })) : null}
      {kamikaze ? (
        <div className="flex flex-col gap-2.5">
          <Switch label="Kamikaze" hint={kamikaze.on ? "El botón «Sacrificio» se prende a los:" : "Sin botón de «Sacrificio»."} checked={kamikaze.on} onChange={(on) => setOwn({ kamikaze: { ...kamikaze, on } })} />
          {kamikaze.on ? (
            <StudioChips
              label="A los cuántos segundos"
              value={kamikaze.sec}
              onChange={(sec) => setOwn({ kamikaze: { on: true, sec } })}
              options={(seconds.includes(kamikaze.sec) ? seconds : [...seconds, kamikaze.sec].sort((a, b) => a - b)).map((n) => ({ value: n, label: `${n} s` }))}
            />
          ) : null}
        </div>
      ) : null}
      {hasMaldad(game) ? <Switch label={`Maldad: ${MALDADES[game].name.toLowerCase()}`} hint={options.maldad[game] ? MALDADES[game].hint : "Apagada: se juega como siempre."} checked={options.maldad[game]} onChange={(maldad) => setOwn({ maldad })} /> : null}
      {table ? <Switch label="Empieza sola" hint={options.dice.auto ? "En cuanto entren todos." : "Empieza cuando tú toques «Empezar»."} checked={options.dice.auto} onChange={(auto) => setOwn({ auto })} /> : null}
      {spot.free ? null : <BerryInputs key={berries.length} game={game} size={size} saved={berries} onSave={(next) => setOwn({ berries: next })} />}
      <Group label={isTeamGame(game) ? "Premio al equipo ganador" : table ? "Premio al 1.er lugar" : "Premio"}>
        {isTeamGame(game) ? <p className="text-xs text-st-subtle">Ganan 2: pon 2 premios, uno para cada quien.</p> : null}
        {spot.prizes.map((p) => (
          <div key={p.id} className="flex items-center gap-3">
            <PrizeThumb src={p.image} />
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-st-ink">{[p.name, p.code].filter(Boolean).join(" ")}</span>
            <StudioIconButton label={`Quitar el premio ${p.name}`} disabled={busy} onClick={() => onDropPrize(p.id)}>
              <X className="h-4 w-4" />
            </StudioIconButton>
          </div>
        ))}
        <StudioButton className="self-start" disabled={busy} onClick={onPrize}>
          <Gift className="h-4 w-4" /> {spot.prizes.length ? "Poner otro" : "Poner un premio"}
        </StudioButton>
      </Group>
      {special ? (
        <StudioButton variant="ghost" className="self-start" disabled={busy} onClick={() => put({ level: null, own: manual ? { manual } : {} })}>
          Volver a las reglas de siempre
        </StudioButton>
      ) : null}
    </>
  );
}

/** Lo que se gana en esta mesa. Se guarda al dejar de escribir. */
function BerryInputs({ game, size, saved, onSave }: { game: GameKey; size: number; saved: number[]; onSave: (next: number[]) => void }) {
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
                setValue(shown.map((x, k) => (k === i ? n : x)));
                setTyping(true);
              }}
            />
          </label>
        ))}
      </div>
    </Group>
  );
}
