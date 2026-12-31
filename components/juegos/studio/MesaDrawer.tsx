"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Check, Pin, Plus, Shuffle, X } from "lucide-react";
import { ensurePerson } from "@/components/customers/useFindPeople";
import { DrawerFrame, useLast } from "@/components/juegos/studio/DrawerFrame";
import { MesaRules, PrizeField, PrizeView, type Rules } from "@/components/juegos/studio/MesaRules";
import { BossMark, GamePick, Group, HOST_HINT, SizePick, WayIcon } from "@/components/juegos/studio/parts";
import { PersonOption, nobody, usePeople, type Pick } from "@/components/juegos/studio/people";
import { NoticeBar } from "@/components/juegos/studio/NoticeBar";
import { errorText } from "@/components/juegos/studio/shared";
import { canSwap, findSpot, gameName, keyOf, moves, roomIn, seatName, spotName, spotsOf, waysIn, type Spot, type SpotKey, type SpotPerson } from "@/components/juegos/studio/spots";
import type { SalaState } from "@/components/juegos/studio/useSalaBoard";
import { Avatar } from "@/components/live-stream/ui";
import { STUDIO_FOCUS, StudioBanner, StudioButton, StudioIconButton, StudioSearchInput, StudioSegmented } from "@/components/studio/ui";
import { GAMES, TEAMS, isTableGame, mixText, optionsOfMesa, type GameKey } from "@/lib/chests/rules";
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
  const change = (patch: Partial<Draft> & { game?: GameKey }) => act({ op: "mesa_set", ref: spot!.ref, ...patch });
  const drop = async () => {
    if (spot && (await moves(sala).drop(spot))) onClose();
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
        <PrizeView busy={busy} onPick={(prize) => void act({ op: "mesa_prize", ref: spot.ref, prizeId: prize.id, add: true }).then((ok) => ok && setView("main"))} />
      ) : (
        <>
          <Seats spot={spot} sala={sala} onAdd={() => setView("people")} onPerson={onPerson} />
          <div className="h-px shrink-0 bg-st-border-soft" />
          <HowItPlays key={`${spot.ref}-${spot.game}`} spot={spot} rules={board.rules} busy={busy} onGame={() => setView("game")} onPrize={() => setView("prize")} onDropPrize={(prizeId) => void act({ op: "mesa_prize", ref: spot.ref, prizeId, add: false })} change={change} />
        </>
      )}
    </DrawerFrame>
  );
}

const stateOf = (p: SpotPerson, spot: Spot): [string, string] =>
  p.ready ? ["Listo", "text-st-ok-ink"] : p.host ? ["Entras al empezar", "text-st-ok-ink"] : p.away ? ["Se salió", "text-st-warn-ink"] : p.inside ? [spot.kind === "next" ? "Adentro" : "Entrando…", "text-st-ok-ink"] : ["No ha llegado", "text-st-subtle"];

function Seats({ spot, sala, onAdd, onPerson }: { spot: Spot; sala: SalaState; onAdd: () => void; onPerson: (id: number) => void }) {
  const { busy, act } = sala;
  const { boss, kick, swap, join } = moves(sala);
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
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-st-ink">{seatName(p)}</span>
                  <PinMark on={p.fixed && spot.kind !== "quick"} />
                  <span className={cn("shrink-0 pr-1 text-xs font-medium", tone)}>{text}</span>
                </button>
                {p.boss == null ? null : <BossMark game={spot.game} boss={p.boss} who={seatName(p)} disabled={busy} onPick={() => void boss(p, spot)} />}
                <StudioIconButton label={p.host ? "Salirte" : `Quitar a @${p.name}`} title={p.host ? "Salirte de esta mesa" : "Quitar de esta mesa"} disabled={busy} onClick={() => void kick(p, spot)}>
                  <X className="h-4 w-4" />
                </StudioIconButton>
              </li>
            );
          })}
        </ul>
      ) : null}
      {canSwap(spot) ? (
        <StudioButton size="lg" className="h-11 w-full" disabled={busy} onClick={() => void swap(spot)}>
          <Shuffle className="h-4 w-4" /> {mixText(spot.game).es}
        </StudioButton>
      ) : null}
      {left ? (
        <StudioButton size="lg" className="h-12 w-full" disabled={busy} onClick={onAdd}>
          <Plus className="h-4 w-4" /> Agregar persona{left > 1 && spot.people.length ? ` · quedan ${left} lugares` : ""}
        </StudioButton>
      ) : null}
      {waysIn(spot).length ? (
        <div className="flex flex-wrap gap-2">
          {waysIn(spot).map(({ label, corre }) => (
            <StudioButton key={label} size="lg" className="h-12 min-w-40 flex-1" disabled={busy} title={HOST_HINT} onClick={() => void join(spot, corre)}>
              <WayIcon game={spot.game} corre={corre} className="h-4 w-4" /> {label}
            </StudioButton>
          ))}
        </div>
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
  const here = spot.people.map((p): Pick => line.find((l) => l.customerId === p.customerId) ?? { key: `c${p.customerId}`, customerId: p.customerId, name: p.name, avatarUrl: p.avatarUrl, here: p.inside, fichas: 0, hint: p.host ? "Juegas tú" : "Sin fichas: juega de regalo" });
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

type Draft = Rules & { size: number };

/** El juego y cómo se juega SOLO en esta mesa. Empieza con las reglas de siempre. */
function HowItPlays({ spot, rules, busy, onGame, onPrize, onDropPrize, change }: { spot: Spot; rules: SalaBoard["rules"]; busy: boolean; onGame: () => void; onPrize: () => void; onDropPrize: (id: number) => void; change: (patch: Partial<Draft>) => Promise<unknown> }) {
  // Lo que se acaba de tocar se ve al instante, aunque el servidor no haya contestado.
  const [draft, setDraft] = useState<Partial<Draft>>({});
  const { game } = spot;
  const [size, level, own] = [draft.size ?? spot.size, draft.level !== undefined ? draft.level : spot.level, draft.own ?? spot.own];
  const put = (patch: Partial<Draft>) => {
    setDraft((now) => ({ ...now, ...patch }));
    void change(patch).then(() => setDraft((now) => (Object.entries(patch).every(([k, v]) => now[k as keyof Draft] === v) ? {} : now)));
  };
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
      <SizePick game={game} options={optionsOfMesa(game, rules.options, level, own)} value={size} onChange={(next) => put({ size: next })} />
      <MesaRules game={game} size={size} level={level} own={own} rules={rules} free={spot.free} disabled={busy} onChange={put}>
        {/* Si es de una persona y la juega el dueño, no hay a quién darle premio. */}
        {!spot.prizes.length && !isTableGame(game) && spot.people.some((p) => p.host) ? null : <PrizeField game={game} prizes={spot.prizes} busy={busy} onAdd={onPrize} onDrop={onDropPrize} />}
      </MesaRules>
    </>
  );
}
