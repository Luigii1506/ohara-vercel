"use client";

import { Fragment, useState } from "react";
import { DndContext, DragOverlay, MouseSensor, TouchSensor, pointerWithin, useDndContext, useDraggable, useDroppable, useSensor, useSensors, type CollisionDetection, type DragEndEvent, type Modifier } from "@dnd-kit/core";
import { getEventCoordinates } from "@dnd-kit/utilities";
import { ArrowUp, Check, ChevronDown, Crown, DoorOpen, Eye, EyeOff, Gamepad2, Gift, Megaphone, MonitorPlay, MonitorX, Pause, Play, Plus, Shuffle, SkipForward, SlidersHorizontal, Square, Ticket, Trash2, Trophy, X, Zap } from "lucide-react";
import { ObsCamera } from "@/components/juegos/ObsCamera";
import { GameFrame } from "@/components/juegos/envivo/GameFrame";
import { useSonidoDeLaSala } from "@/components/juegos/envivo/sonido";
import { GiveDrawer } from "@/components/juegos/studio/GiveDrawer";
import { MesaDrawer, PinMark, type MesaOpen } from "@/components/juegos/studio/MesaDrawer";
import { NoticeBar } from "@/components/juegos/studio/NoticeBar";
import { BossMark, HOST_HINT, Switch, WayIcon } from "@/components/juegos/studio/parts";
import { PersonDrawer } from "@/components/juegos/studio/PersonDrawer";
import { PrizePicker } from "@/components/juegos/studio/PrizePicker";
import { QuickDrawer } from "@/components/juegos/studio/QuickDrawer";
import { ResultsDrawer, showResults } from "@/components/juegos/studio/ResultsDrawer";
import { LEVELS, chestApi, errorText, fichasLabel, score } from "@/components/juegos/studio/shared";
import { canSwap, gameName, keyOf, moves, roomIn, rulesLine, seatName, spotsOf, waysIn, type Spot, type SpotPerson, type Way } from "@/components/juegos/studio/spots";
import { hostSeat } from "@/components/juegos/studio/useHostGame";
import type { SalaState } from "@/components/juegos/studio/useSalaBoard";
import { phoneKey } from "@/components/juegos/useSala";
import { Avatar } from "@/components/live-stream/ui";
import { STUDIO_FOCUS, StudioAlerts, StudioBadge, StudioBanner, StudioButton, StudioCard, StudioIconButton } from "@/components/studio/ui";
import type { PrizeGroup } from "@/lib/chests/prizes";
import { GAMES, SALA_URL, TEAMS, bossName, isBossGame, isTableGame, isTeamGame, mixText, seatColor } from "@/lib/chests/rules";
import type { MesaView, SalaBoard, Turn } from "@/lib/chests/sala";
import { cn } from "@/lib/utils";

/**
 * La sala de juegos para manejarla en pleno live (dueño 2026-12-27: «que todo sea muy fácil de usar, estaré en stream»): la mesa de ahorita con
 * UN botón que va cambiando, juego rápido, las que siguen y la fila. Cada mesa enseña sus lugares: ✕ quita, «Agregar» sienta y arrastrar a alguien
 * lo pasa de mesa (soltarlo sobre otra persona = cambian de lugar; sobre la fila = sale de su mesa). La misma en En vivo (columna de la derecha) y, `wide`, en Juegos → Sala.
 */
const BIG = "h-14 w-full text-base";
const FIRST = 12;
/** El resultado de la última mesa se queda un rato, para darle su premio. */
const RESULT_MS = 10 * 60_000;

export function SalaPanel({ sala, wide = false }: { sala: SalaState; wide?: boolean }) {
  const { board, error, busy, act, setError } = sala;
  const [quick, setQuick] = useState<{ who: number | null } | null>(null);
  const [mesa, setMesa] = useState<MesaOpen | null>(null);
  const [give, setGive] = useState(false);
  const [results, setResults] = useState(false);
  const [person, setPersonIn] = useState<{ id: number; into?: string } | null>(null);
  const setPerson = (id: number) => setPersonIn({ id });
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }));
  const [prize, setPrize] = useState<{ table: MesaView; stock: PrizeGroup[] } | null>(null);
  if (!board) return error ? <StudioBanner tone="danger">{error}</StudioBanner> : <div className="h-48 animate-pulse rounded-st-lg bg-st-muted" />;

  const now = board.playing[0] ?? board.waiting[0] ?? null;
  const spots = spotsOf(board);
  const current = spots.find((s) => s.ref === now?.ref) ?? null;
  const rest = spots.filter((s) => s !== current);
  const last = board.last && Date.now() - Date.parse(board.last.endedAt ?? "") < RESULT_MS ? board.last : null;
  const drop = ({ active, over }: DragEndEvent) => {
    const { who, from } = active.data.current as Dragged;
    const to = over?.data.current as DropAt | undefined;
    if (!to) return;
    if (to.line) return void (from && moves(sala).kick(who, from));
    const spot = to.spot!;
    if (spot === from || spot.ref === from?.ref || spot.people.some((p) => p.customerId === who.customerId)) return;
    if (to.instead) void moves(sala).put(who, spot, { from, instead: to.instead });
    else if (roomIn(spot)) void moves(sala).put(who, spot, { from });
    else setPersonIn({ id: who.customerId, into: spot.ref });
  };
  const open = (s: Spot, view?: "people") => setMesa({ key: keyOf(s), view });
  const pickPrize = (table: MesaView) =>
    chestApi<{ stock: PrizeGroup[] }>("?prizes=1")
      .then(({ stock }) => setPrize({ table, stock }))
      .catch((e) => setError(errorText(e)));

  const main = (
    <div className="flex min-w-0 flex-col gap-3">
      <StudioAlerts
        alerts={[
          ...(error ? [{ key: "error", tone: "danger" as const, content: error }] : []),
          ...(board.ready ? [] : [{ key: "ready", tone: "danger" as const, content: "Falta conectar las mesas (JUEGOS_URL)." }]),
          ...(board.ready && !board.presence ? [{ key: "presence", tone: "warning" as const, content: "La sala no contesta: ahorita no se sabe quién está adentro." }] : []),
        ]}
      />
      {last ? <Result key={last.id} table={last} sala={sala} onPerson={setPerson} onPrize={() => void pickPrize(last)} /> : null}
      {now ? (
        <NowCard key={now.id} table={now} spot={current} rules={board.rules} sala={sala} onPerson={setPerson} onOpen={(view) => current && open(current, view)} onPrize={() => void pickPrize(now)} />
      ) : (
        <StudioCard className="flex flex-col gap-3 p-4">
          <div className="flex flex-col gap-0.5">
            <span className="text-base font-semibold text-st-ink">{board.next.length ? (board.open ? "Preparando la mesa…" : "La sala está cerrada") : "Todavía no hay mesas"}</span>
            <span className="text-[13px] text-st-subtle">{board.next.length ? `La gente entra en ${SALA_URL} con su usuario y las mesas se llenan solas.` : "Déjalas listas aquí: el juego y para cuántas personas. Se guardan para tus próximos lives."}</span>
          </div>
          {board.next.length ? (
            <StudioButton variant="primary" className={BIG} disabled={busy || board.open} onClick={() => void act({ op: "sala_open" })}>
              <DoorOpen className="h-5 w-5" /> Abrir sala
            </StudioButton>
          ) : (
            <StudioButton variant="primary" className={BIG} onClick={() => setMesa({ key: null })}>
              <Plus className="h-5 w-5" /> Agregar mesa
            </StudioButton>
          )}
        </StudioCard>
      )}
      {now || board.next.length ? (
        <StudioCard className={cn("px-4 py-3", board.me && "border-st-gold")}>
          <Switch
            label="Yo también juego"
            hint={board.me ? "Tienes un lugar en todas las mesas. Tu juego se abre aquí al tocar «Empezar»." : "En todas las mesas de la sala, sin gastar ficha. Los demás lugares los llena la fila."}
            checked={board.me}
            onChange={(on) => void (busy ? null : act({ op: "sala_me", on, key: phoneKey() }, { text: on ? "Juegas en todas las mesas. Con la ✕ te sales solo de una." : "Ya no juegas. Los demás siguen." }))}
          />
        </StudioCard>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <StudioButton size="lg" className="h-11 w-full px-1.5 text-[13px]" onClick={() => setQuick({ who: null })}>
          <Zap className="h-4 w-4 text-st-gold-ink" /> Juego rápido
        </StudioButton>
        <StudioButton
          size="lg"
          variant={board.shown ? "gold" : "secondary"}
          className="h-11 w-full px-1.5 text-[13px]"
          title={board.shown ? "Se ve en el stream quién está y quién falta" : board.open || now ? "Que el stream vea quién está y quién falta" : "Primero abre la sala"}
          disabled={busy || board.shown === null || (!board.shown && !board.open && !now)}
          onClick={() => void act({ op: "sala_show", show: !board.shown })}
        >
          {board.shown ? <MonitorX className="h-4 w-4" /> : <MonitorPlay className="h-4 w-4" />} {board.shown ? "Quitar del stream" : "Sala en el stream"}
        </StudioButton>
        <StudioButton size="lg" className={cn("h-11 w-full px-1.5 text-[13px]", board.results.show === null && "col-span-2")} title={board.results.count ? "Cómo quedó cada mesa de hoy, para verlo o ponerlo en el stream" : "Todavía no termina ninguna mesa"} disabled={!board.results.count} onClick={() => setResults(true)}>
          <Trophy className="h-4 w-4 text-st-gold-ink" /> {`Resultados${board.results.show === null ? " de hoy" : ""}${board.results.count ? ` · ${board.results.count}` : ""}`}
        </StudioButton>
        {board.results.show === null ? null : (
          <StudioButton size="lg" variant="gold" className="h-11 w-full px-1.5 text-[13px]" title="Los resultados se ven en el stream" disabled={busy} onClick={() => void showResults(sala, null)}>
            <MonitorX className="h-4 w-4" /> Quitar resultados
          </StudioButton>
        )}
      </div>

      {rest.length ? (
        <StudioCard>
          <Heading title="Siguen" note="Arrastra a alguien para pasarlo de mesa" />
          <ul className="divide-y divide-st-border-soft">
            {rest.map((s) => (
              <MesaRow key={`${s.ref}-${s.number}`} spot={s} rules={board.rules} busy={busy} onOpen={(view) => open(s, view)} onPerson={setPerson} onKick={(p) => void moves(sala).kick(p, s)} onJoin={(corre) => void moves(sala).join(s, corre)} onDrop={() => void moves(sala).drop(s)}>
                {s.kind === "next" ? (
                  <StudioButton size="sm" className="grow" aria-label={`Que siga la Mesa ${s.number}`} disabled={busy} onClick={() => void act({ op: "mesa_first", id: s.ref })}>
                    <ArrowUp className="h-3.5 w-3.5" /> Que siga
                  </StudioButton>
                ) : null}
              </MesaRow>
            ))}
          </ul>
          <button type="button" onClick={() => setMesa({ key: null })} className={cn("flex h-11 w-full items-center justify-center gap-1.5 border-t border-st-border-soft text-[13px] font-semibold text-st-ink hover:bg-st-hover", STUDIO_FOCUS)}>
            <Plus className="h-4 w-4" /> Agregar mesa
          </button>
        </StudioCard>
      ) : null}
    </div>
  );

  const side = (
    <div className="flex min-w-0 flex-col gap-3">
      <Line sala={sala} wide={wide} onPerson={setPerson} onGive={() => setGive(true)} />
      <StudioCard className="flex flex-col divide-y divide-st-border-soft">
        <div className="flex items-center gap-3 px-4 py-2.5">
          <Megaphone className={cn("h-4 w-4 shrink-0", board.notice ? "text-st-gold-ink" : "text-st-subtle")} />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-[13px] font-medium text-st-ink">Cómo entrar, en el stream</span>
            <span className="truncate text-xs text-st-subtle">{SALA_URL}</span>
          </div>
          <StudioButton size="sm" variant={board.notice ? "gold" : "secondary"} disabled={busy || board.notice === null} onClick={() => void act({ op: "notice", show: !board.notice })}>
            {board.notice ? "Quitar" : "Mostrar"}
          </StudioButton>
        </div>
        {board.open ? (
          <div className="flex items-center gap-3 px-4 py-2.5">
            <DoorOpen className="h-4 w-4 shrink-0 text-st-ok-ink" />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-[13px] font-medium text-st-ink">Sala abierta</span>
              <span className="truncate text-xs text-st-subtle">Se cierra sola al terminar el live</span>
            </div>
            <StudioButton size="sm" variant="danger-ghost" disabled={busy} onClick={() => void act({ op: "sala_close" }, { text: "Sala cerrada. Todos conservan sus fichas.", undo: { op: "sala_open" } })}>
              Cerrar
            </StudioButton>
          </div>
        ) : null}
      </StudioCard>
    </div>
  );

  return (
    <>
      <DndContext sensors={sensors} collisionDetection={seatFirst} onDragEnd={drop}>
        <div className={cn("grid items-start gap-3", wide && "gap-[18px] lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]")}>
          {main}
          {side}
        </div>
        <Carried />
      </DndContext>
      <MyGame sala={sala} />
      {/* Flota: si empujara la página, el siguiente toque caería en otro botón. */}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-20 z-30 flex justify-center md:bottom-6">
        <div className="pointer-events-auto w-full max-w-xl rounded-st shadow-st-pop empty:hidden">{mesa || person || quick || give || results ? null : <NoticeBar sala={sala} />}</div>
      </div>
      <ResultsDrawer open={results} sala={sala} onClose={() => setResults(false)} />
      <GiveDrawer open={give} sala={sala} onClose={() => setGive(false)} />
      <QuickDrawer open={quick !== null} who={quick?.who ?? null} sala={sala} onClose={() => setQuick(null)} />
      <MesaDrawer
        target={mesa}
        sala={sala}
        onTarget={setMesa}
        onPerson={(id) => {
          setMesa(null);
          setPerson(id);
        }}
        onClose={() => setMesa(null)}
      />
      <PersonDrawer
        id={person?.id ?? null}
        into={person?.into}
        sala={sala}
        onClose={() => setPersonIn(null)}
        onQuick={(who) => {
          setPersonIn(null);
          setQuick({ who });
        }}
      />
      <PrizePicker
        title={prize ? `Premio para ${prize.table.status === "DONE" ? "quien ganó" : isTeamGame(prize.table.game) ? "el equipo ganador" : "el 1.er lugar"} · Mesa ${prize.table.number}` : null}
        stock={prize?.stock ?? []}
        busy={busy}
        onClose={() => setPrize(null)}
        onPick={(prizeId) => {
          const table = prize!.table;
          setPrize(null);
          void act({ op: "mesa_prize", ref: table.ref, prizeId, add: true }, { text: table.status === "DONE" ? "Listo: ya está en Pedidos → Empaque a su nombre." : "Premio puesto." });
        }}
      />
    </>
  );
}

/** Su propio juego, abierto aquí mismo cuando también juega. */
export function MyGame({ sala }: { sala: SalaState }) {
  const { board, mine } = sala;
  return (
    <>
      {board && [...board.playing, ...board.waiting].some(hostSeat) ? <Sound /> : null}
      {mine.game ? <GameFrame key={mine.game.href} href={mine.game.href} live={false} watching={false} onClose={mine.close} /> : null}
    </>
  );
}

/** El toque de «Empezar y jugar» también prende el sonido de su juego. */
function Sound() {
  useSonidoDeLaSala();
  return null;
}

const Heading = ({ title, note, children }: { title: string; note?: string; children?: React.ReactNode }) => (
  <div className={cn("flex items-center justify-between gap-3 border-b border-st-border-soft pl-4", children ? "py-1.5 pr-2" : "py-2.5 pr-4")}>
    <h2 className="shrink-0 text-sm font-semibold text-st-ink">{title}</h2>
    {note ? <span className={cn("min-w-0 truncate text-xs text-st-subtle", children && "flex-1")}>{note}</span> : null}
    {children}
  </div>
);

// ─── Arrastrar ───────────────────────────────────────────────────────────
type Dragged = { who: Pick<SpotPerson, "customerId" | "name" | "avatarUrl" | "fixed">; from: Spot | null };
type DropAt = { spot?: Spot; instead?: SpotPerson; line?: boolean };
/** Encima de alguien manda el lugar de esa persona, no la mesa completa. */
const seatFirst: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const seats = hits.filter((h) => String(h.id).startsWith("seat:"));
  return seats.length ? seats : hits;
};
const useDrag = (id: string, who: Dragged["who"], from: Spot | null, disabled = false) => useDraggable({ id, data: { who, from } satisfies Dragged, disabled });
const useCarried = () => (useDndContext().active?.data.current as Dragged | undefined) ?? null;
/** La etiqueta va junto al dedo o el mouse, no en la orilla del renglón del que salió. */
const atPointer: Modifier = ({ activatorEvent, activeNodeRect, transform }) => {
  const at = activatorEvent && getEventCoordinates(activatorEvent);
  return at && activeNodeRect ? { ...transform, x: transform.x + at.x - activeNodeRect.left - 24, y: transform.y + at.y - activeNodeRect.top - 20 } : transform;
};
/** A quién trae en la mano. */
function Carried() {
  const it = useCarried();
  return (
    <DragOverlay dropAnimation={null} modifiers={[atPointer]}>
      {it ? (
        <span className="inline-flex h-10 max-w-[220px] cursor-grabbing items-center gap-2 rounded-st border border-st-gold bg-st-surface pl-2 pr-3 text-sm font-semibold text-st-ink shadow-st-pop">
          <Avatar url={it.who.avatarUrl} name={it.who.name} size={26} />
          <span className="truncate">@{it.who.name}</span>
        </span>
      ) : null}
    </DragOverlay>
  );
}
/** `touch-manipulation`: con el dedo se arrastra dejándolo puesto; deslizar sigue moviendo la página. */
const GRAB = "touch-manipulation select-none";
const OVER = "outline outline-2 -outline-offset-1 outline-st-gold";

/** Cuántos pueden empezar: quien ya entró y el dueño, que entra al tocar «Empezar». */
const readyOf = (table: MesaView) => table.seats.filter((s) => s.ready || (s.host && table.status === "WAITING")).length;

/** La mesa de ahorita: quién está listo y el botón grande. `spot` = se puede acomodar (todavía no empieza); en un torneo no: su gente la dice la llave (`torneo` = qué partida es). */
export function NowCard({ table, spot, rules, sala, torneo, onPerson, onOpen, onPrize }: { table: MesaView; torneo?: string; spot: Spot | null; rules: SalaBoard["rules"]; sala: SalaState; onPerson: (id: number) => void; onOpen: (view?: "people") => void; onPrize: () => void }) {
  const { act, mine } = sala;
  const busy = sala.busy || mine.starting;
  const area = useDroppable({ id: `mesa:${table.ref}`, data: { spot } satisfies { spot: Spot | null }, disabled: !spot });
  const [ending, setEnding] = useState(false);
  const game = GAMES[table.game];
  const playing = table.status === "PLAYING";
  const mesa = isTableGame(table.game);
  const min = game.table?.min ?? 1;
  const teams = isTeamGame(table.game);
  /** Cada equipo junto. */
  const seats = teams ? [...table.seats].sort((a, b) => (a.team ?? 0) - (b.team ?? 0)) : table.seats;
  const me = hostSeat(table);
  /** Tiene su juego abierto aquí. */
  const inside = mine.game?.id === table.id;
  const ready = readyOf(table);
  const late = table.seats.filter((s) => !s.ready && !s.host);
  const free = Array.from({ length: table.size }, (_, i) => i).filter((i) => !table.seats.some((s) => s.color === i));
  const names = (list: typeof late) => new Intl.ListFormat("es").format(list.map((s) => `@${s.name}`));
  const hint = playing
    ? null
    : table.mode === "rapidos" && ready < min && !late.length
      ? "En el stream y en los teléfonos ya sale «¿Quién juega?»."
      : !table.seats.length
        ? `En cuanto entre alguien con ficha a ${SALA_URL}, se sienta solo.`
        : ready < min
          ? mesa
            ? `Se ${min - ready === 1 ? "necesita" : "necesitan"} ${min - ready} más adentro.`
            : `${names(late)} se salió: puedes empezar o quitarlo.`
          : late.length
            ? late.every((s) => s.inside && s.bet === false)
              ? `${names(late)} ${late.length > 1 ? "tienen" : "tiene"} que aceptar la entrada con Berries en su teléfono. Si empiezas sin ${late.length > 1 ? "ellos, conservan su ficha" : "esa persona, conserva su ficha"}.`
              : table.own.torneo
                ? `${names(late)} no ${late.length > 1 ? "están" : "está"}: si empiezas, ${late.length > 1 ? "quedan" : "queda"} hasta abajo en esta partida.`
                : `${names(late)} no ${late.length > 1 ? "están" : "está"}: si empiezas, ${late.length > 1 ? "conservan su ficha" : "conserva su ficha"}.`
            : teams && (ready % 2 || (ready < 4 && game.table?.max === 4))
              ? game.table?.max === 4
                ? "Si empiezas así, la computadora completa las parejas."
                : "Son número impar: la computadora completa el equipo que tiene uno menos."
              : isBossGame(table.game) && !playing
                ? table.seats.filter((s) => s.boss).length > 1
                  ? "Son dos Kizarus: toca la corona de quien quieras y entra en lugar del segundo."
                  : `Toca la corona de quien quieras para que sea ${bossName(table.game)}.`
                : null;

  return (
    <div ref={area.setNodeRef}>
    <StudioCard className={cn(playing ? "border-st-live-line" : ready >= min && "border-st-gold", area.isOver && OVER)}>
      <div className="flex items-center gap-3 px-4 pt-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={game.cover} alt="" className="h-12 w-12 shrink-0 rounded-st bg-st-muted object-cover" />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-xs text-st-subtle">{table.own.torneo ? ["Torneo", torneo].filter(Boolean).join(" · ") : [`Mesa ${table.number}`, table.mode === "fila" ? "" : table.free ? "Regalo" : "Juego rápido"].filter(Boolean).join(" · ")}</span>
          <span className="truncate text-lg font-semibold leading-tight text-st-ink">{game.name.es}</span>
          <span className="truncate text-xs text-st-subtle">{rulesLine(table, rules)}</span>
        </div>
        {playing ? (
          <StudioBadge tone={table.paused ? "warning" : "live"}>{table.paused ? "Pausa" : table.tiebreak ? "Desempate" : table.round ? `Ronda ${table.round}` : "Jugando"}</StudioBadge>
        ) : (
          <StudioBadge tone={ready >= table.size ? "success" : "warning"}>{`${ready} de ${table.size}`}</StudioBadge>
        )}
      </div>
      <div className="flex flex-col gap-3 p-4">
        {table.error ? <StudioBanner tone="danger">{table.error}</StudioBanner> : null}
        <ul className="flex flex-col gap-1">
          {seats.map((seat, i) => (
            <Fragment key={seat.customerId ?? seat.color}>
            {seat.team !== null && seat.team !== seats[i - 1]?.team ? <li className={cn("px-1 text-xs font-medium text-st-subtle", i > 0 && "pt-1.5")}>{TEAMS[seat.team].name.es}</li> : null}
            <SeatRow game={table.game} seat={seat} spot={spot} color={mesa ? seatColor(seat) : null} busy={busy} onPerson={onPerson} onKick={() => spot && seat.customerId !== null && void moves(sala).kick({ customerId: seat.customerId, name: seat.name, fixed: seat.fixed }, spot)} onBoss={() => spot && seat.customerId !== null && void moves(sala).boss({ customerId: seat.customerId, name: seat.name }, spot)}>
              {playing ? (
                <span className={cn("shrink-0 text-xs", seat.ready || (seat.host && !mesa) ? "text-st-subtle" : "text-st-warn-ink")}>{seat.ready || (seat.host && !mesa) ? (mesa ? "En juego" : score(table.game, seat.score)) : seat.host ? "Te saliste" : "Se salió"}</span>
              ) : (
                <span className={cn("flex shrink-0 items-center gap-1 text-xs font-medium", seat.ready || seat.host ? "text-st-ok-ink" : seat.away || seat.inside ? "text-st-warn-ink" : "text-st-subtle")}>
                  {seat.ready ? <Check className="h-4 w-4" aria-hidden /> : null}
                  {seat.ready ? "Listo" : seat.host ? "Al empezar" : seat.away ? "Se salió" : seat.inside ? (seat.bet === false ? "Falta que acepte" : "Entrando…") : "No ha llegado"}
                </span>
              )}
            </SeatRow>
            </Fragment>
          ))}
          {spot
            ? free.map((i) => (
                <li key={`libre-${i}`}>
                  <button type="button" onClick={() => onOpen("people")} className={cn("flex h-12 w-full items-center gap-2 rounded-st border border-dashed border-st-border px-3 text-[13px] font-medium text-st-text hover:border-st-subtle/40 hover:bg-st-hover", STUDIO_FOCUS)}>
                    <Plus className="h-4 w-4" aria-hidden /> Agregar persona
                  </button>
                </li>
              ))
            : null}
        </ul>
        {table.prizes.map((p) => (
          <div key={p.id} className="flex items-center gap-2 text-[13px] text-st-gold-ink">
            <Gift className="h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate font-medium">{[p.name, p.code].filter(Boolean).join(" ")}</span>
            <StudioIconButton label={`Quitar el premio ${p.name}`} disabled={busy} onClick={() => void act({ op: "mesa_prize", ref: table.ref, prizeId: p.id, add: false })}>
              <X className="h-4 w-4" />
            </StudioIconButton>
          </div>
        ))}

        {ending ? (
          <StudioBanner
            tone="warning"
            action={
              <span className="flex gap-1.5">
                <StudioButton size="sm" onClick={() => setEnding(false)}>
                  No
                </StudioButton>
                <StudioButton size="sm" variant="danger" disabled={busy} onClick={() => void act({ op: "table_end", id: table.id }).then(() => setEnding(false))}>
                  Sí, terminar
                </StudioButton>
              </span>
            }
          >
            {table.own.torneo ? "Esa partida no cuenta: se vuelve a jugar." : mesa ? "Nadie gana y cada quien conserva su ficha." : "Se queda con lo que llevaba."}
          </StudioBanner>
        ) : playing && mesa ? (
          <StudioButton variant="primary" className={BIG} disabled={busy} onClick={() => void act({ op: "table_pause", id: table.id, stop: !table.paused })}>
            {table.paused ? <Play className="h-5 w-5 fill-current" /> : <Pause className="h-5 w-5 fill-current" />} {table.paused ? "Seguir" : "Pausar"}
          </StudioButton>
        ) : playing ? null : (
          <StudioButton variant="primary" className={BIG} disabled={busy || !table.seats.length || (mesa && ready < min)} onClick={() => void mine.start(table)}>
            <Play className="h-5 w-5 fill-current" /> {mine.starting ? "Abriendo tu juego…" : mesa && ready >= min && ready < table.seats.length ? `Empezar con ${ready}` : me && !me.ready ? "Empezar y jugar" : "Empezar"}
          </StudioButton>
        )}
        {me && !inside && (playing || (mesa && me.ready)) ? (
          <StudioButton size="lg" className="h-12 w-full" disabled={busy} onClick={() => mine.open(table)}>
            <Gamepad2 className="h-4 w-4" /> {playing && !me.ready ? "Volver a mi juego" : "Jugar aquí"}
          </StudioButton>
        ) : null}
        {table.cam !== null ? <ObsCamera studio game={table.game} seats={table.seats} cam={table.cam} onChange={(cam) => act({ op: "obs_cam", id: table.id, cam })} /> : null}
        {hint ? <p className="text-center text-xs text-st-subtle">{hint}</p> : null}
        <div className="-mb-1.5 flex flex-wrap items-center justify-center gap-1">
          {spot ? (
            <StudioButton size="sm" onClick={() => onOpen()}>
              <SlidersHorizontal className="h-3.5 w-3.5" /> Cambiar
            </StudioButton>
          ) : null}
          {spot
            ? waysIn(spot).map(({ label, corre }) => (
                <StudioButton key={label} size="sm" disabled={busy} title={HOST_HINT} onClick={() => void moves(sala).join(spot, corre)}>
                  <WayIcon game={spot.game} corre={corre} className="h-3.5 w-3.5" /> {label}
                </StudioButton>
              ))
            : null}
          {spot && canSwap(spot) ? (
            <StudioButton size="sm" disabled={busy} onClick={() => void moves(sala).swap(spot)}>
              <Shuffle className="h-3.5 w-3.5" /> {mixText(spot.game).es}
            </StudioButton>
          ) : null}
          {table.watch ? (
            <a href={table.watch} target="_blank" rel="noreferrer" className={cn("inline-flex h-8 items-center gap-1.5 rounded-st-sm px-2.5 text-xs font-medium text-st-subtle hover:bg-st-hover hover:text-st-ink", STUDIO_FOCUS)}>
              <Eye className="h-3.5 w-3.5" /> Ver
            </a>
          ) : null}
          {table.prizes.length || table.own.torneo || (me && !mesa) ? null : (
            <StudioButton size="sm" variant="ghost" disabled={busy} onClick={onPrize}>
              <Gift className="h-3.5 w-3.5" /> {teams ? "Premio al equipo" : mesa ? "Premio al 1.º" : "Darle un premio"}
            </StudioButton>
          )}
          {playing ? (
            <StudioButton size="sm" variant="ghost" disabled={busy || ending} onClick={() => setEnding(true)}>
              <Square className="h-3.5 w-3.5" /> Terminar
            </StudioButton>
          ) : (
            <StudioButton size="sm" variant="ghost" disabled={busy} onClick={() => void act({ op: "table_end", id: table.id }, { text: table.mode === "fila" ? "Mesa saltada: queda al final y su gente pasa a la que sigue." : table.own.torneo ? "Mesa cancelada. Vuelve a llamarla desde Torneos." : "Juego rápido cancelado. Nadie perdió su ficha." })}>
              {table.mode === "fila" ? <SkipForward className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />} {table.mode === "fila" ? "Saltar mesa" : table.own.torneo ? "Quitar mesa" : "Cancelar"}
            </StudioButton>
          )}
          {spot?.kind === "now" ? (
            <StudioButton size="sm" variant="danger-ghost" disabled={busy} onClick={() => void moves(sala).drop(spot)}>
              <Trash2 className="h-3.5 w-3.5" /> Quitar mesa
            </StudioButton>
          ) : null}
        </div>
      </div>
    </StudioCard>
    </div>
  );
}

function SeatRow({ game, seat, spot, color, busy, children, onPerson, onKick, onBoss }: { game: MesaView["game"]; seat: MesaView["seats"][number]; spot: Spot | null; color: string | null; busy: boolean; children: React.ReactNode; onPerson: (id: number) => void; onKick: () => void; onBoss: () => void }) {
  const id = seat.customerId;
  const who = spot?.people.find((p) => p.customerId === id) ?? null;
  // El lugar del dueño no se arrastra ni se cambia por otro: se quita con la ✕.
  const fixed = !who || seat.host;
  const drag = useDrag(`de:${spot?.ref}:${id}`, who ?? { customerId: 0, name: seat.name, avatarUrl: null, fixed: false }, spot, fixed || busy);
  const over = useDroppable({ id: `seat:${spot?.ref}:${id}`, data: { spot, instead: who }, disabled: fixed });
  return (
    <li ref={over.setNodeRef} className={cn("flex h-12 items-center gap-1 rounded-st bg-st-muted/60", spot && "pr-1.5", over.isOver && !drag.isDragging && OVER, drag.isDragging && "opacity-40")}>
      <button ref={drag.setNodeRef} {...(fixed ? {} : drag.listeners)} type="button" disabled={id === null} onClick={() => id !== null && onPerson(id)} className={cn("flex h-full min-w-0 flex-1 items-center gap-2.5 rounded-st px-3 text-left enabled:hover:bg-st-hover", !fixed && GRAB, STUDIO_FOCUS)}>
        {color ? <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} /> : null}
        <Avatar url={seat.avatarUrl} name={seat.name} size={28} />
        {/* Con la corona ya no cabe todo en un renglón: cómo va cada quien baja, y el nombre se lee completo. */}
        <span className={cn("flex min-w-0 flex-1", seat.boss === null ? "items-center gap-2.5" : "flex-col items-start")}>
          <span className={cn("flex min-w-0 max-w-full items-center gap-2", seat.boss === null && "flex-1")}>
            <span className={cn("truncate text-sm font-medium text-st-ink", seat.boss === null && "min-w-0 flex-1")}>{seatName(seat)}</span>
            <PinMark on={seat.fixed && spot?.kind === "now"} />
          </span>
          {children}
        </span>
        {seat.boss && !spot ? <BossMark game={game} boss who="" /> : null}
      </button>
      {seat.boss === null || !spot ? null : <BossMark game={spot.game} boss={seat.boss} who={seatName(seat)} disabled={busy} onPick={onBoss} />}
      {who ? (
        <StudioIconButton label={seat.host ? "Salirte" : `Quitar a @${seat.name}`} title={seat.host ? "Salirte de esta mesa" : "Quitar de esta mesa"} disabled={busy} onClick={onKick}>
          <X className="h-4 w-4" />
        </StudioIconButton>
      ) : null}
    </li>
  );
}

/** Cómo quedó la que acaba de terminar. */
function Result({ table, sala, onPerson, onPrize }: { table: MesaView; sala: SalaState; onPerson: (id: number) => void; onPrize: () => void }) {
  const { busy } = sala;
  const shown = sala.board?.results.show === table.id;
  const [gone, setGone] = useState(false);
  const winner = table.seats[0];
  const won = isTeamGame(table.game) ? table.seats.filter((s) => s.place === 1).sort((a, b) => Number(a.host) - Number(b.host)) : [];
  if (gone || !winner) return null;
  const solo = !isTableGame(table.game);
  /** Si ganó el dueño no hay a quién dárselo. */
  const forWhom = solo ? !winner.host : table.seats.some((s) => s.place === 1 && !s.host);
  const kept = table.seats.filter((s) => s.kept).length;
  const odd = table.seats.filter((s) => s.taps === "maquina" || s.taps === "revisar");
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-col gap-2 rounded-st-md border border-st-gold/50 bg-st-gold-soft px-3 py-2">
        <div className="flex items-center gap-2.5">
          <Trophy className="h-4 w-4 shrink-0 text-st-gold-ink" />
          <button type="button" disabled={winner.customerId === null} onClick={() => winner.customerId !== null && onPerson(winner.customerId)} className={cn("flex min-w-0 flex-1 flex-col text-left", STUDIO_FOCUS)}>
            <span className={cn("text-[13px] font-semibold text-st-ink", won.length > 1 ? "line-clamp-2" : "truncate")}>{solo ? `${seatName(winner)}: ${score(table.game, winner.score)}` : won.length > 1 ? `Ganaron ${won.map((s) => (s.host ? "tú" : `@${s.name}`)).join(" y ")}` : winner.host ? "Ganaste tú" : `Ganó @${winner.name}`}</span>
            <span className="truncate text-xs text-st-subtle">{[`Mesa ${table.number}`, won.length > 1 ? "" : GAMES[table.game].name.es, winner.berries ? `+${winner.berries} ฿${won.length > 1 ? " cada quien" : ""}` : "", kept ? (kept > 1 ? "conservan su ficha" : "conserva su ficha") : ""].filter(Boolean).join(" · ")}</span>
          </button>
          {table.prizes.length ? <StudioBadge tone="gold">{table.prizes.length > 1 ? `${table.prizes.length} premios` : table.prizes[0].code || table.prizes[0].name}</StudioBadge> : null}
          <StudioIconButton label="Ya no enseñar aquí" onClick={() => setGone(true)}>
            <X className="h-4 w-4" />
          </StudioIconButton>
        </div>
        <div className="flex gap-2 pb-0.5">
          <StudioButton size="sm" className="flex-1" disabled={busy} onClick={() => void showResults(sala, shown ? null : table.id)}>
            {shown ? <MonitorX className="h-3.5 w-3.5" /> : <MonitorPlay className="h-3.5 w-3.5" />} {shown ? "Quitar del stream" : "Poner en el stream"}
          </StudioButton>
          {table.prizes.length || !forWhom ? null : (
            <StudioButton size="sm" className="flex-1" disabled={busy} onClick={onPrize}>
              <Gift className="h-3.5 w-3.5" /> Darle premio
            </StudioButton>
          )}
        </div>
      </div>
      {odd.length ? (
        <StudioBanner
          tone="warning"
          action={
            <a href={`/studio/juegos/todos?juego=${table.game}&ver=trampas`} target="_blank" rel="noreferrer" className="shrink-0 text-[13px] font-semibold underline underline-offset-2">
              Ver por qué
            </a>
          }
        >
          Revisa cómo tocó {odd.map((s) => `@${s.name}`).join(", ")}.
        </StudioBanner>
      ) : null}
    </div>
  );
}

/** Una de las que siguen: su juego y sus lugares. */
function MesaRow({ spot, rules, busy, onOpen, onPerson, onKick, onJoin, onDrop, children }: { spot: Spot; rules: SalaBoard["rules"]; busy: boolean; onOpen: (view?: "people") => void; onPerson: (id: number) => void; onKick: (p: SpotPerson) => void; onJoin: (corre: boolean) => void; onDrop: () => void; children: React.ReactNode }) {
  const area = useDroppable({ id: `mesa:${spot.ref}`, data: { spot } });
  const left = roomIn(spot);
  /** Ya sentado, cambiar de lado se hace en «Cambiar». */
  const ways: Way[] = spot.people.some((p) => p.host) ? [] : waysIn(spot);
  return (
    <li ref={area.setNodeRef} className={cn("flex flex-col gap-2 p-3", area.isOver && OVER)}>
      {/* En la columna angosta los botones pasan abajo: el nombre del juego se lee completo. */}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => onOpen()} aria-label={`Cambiar la Mesa ${spot.number}`} className={cn("flex min-w-0 shrink-0 grow-[999] basis-60 items-center gap-2.5 rounded-st-sm text-left", STUDIO_FOCUS)}>
          <span className="w-4 shrink-0 text-center text-sm font-semibold tabular-nums text-st-subtle">{spot.number}</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={GAMES[spot.game].cover} alt="" className="h-9 w-9 shrink-0 rounded-st-sm bg-st-muted object-cover" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-medium text-st-ink">{gameName(spot.game)}</span>
            <span className="truncate text-xs text-st-subtle">{[spot.kind === "quick" ? "Juego rápido" : spot.repeat ? "Otra vuelta" : "", rulesLine(spot, rules)].filter(Boolean).join(" · ")}</span>
          </span>
        </button>
        <div className="flex grow gap-1.5">
          {children}
          <StudioButton size="sm" className="grow" onClick={() => onOpen()}>
            Cambiar
          </StudioButton>
          <StudioButton size="sm" className="grow" aria-label={spot.kind === "quick" ? "Cancelar este juego rápido" : `Quitar la Mesa ${spot.number}`} title={spot.repeat ? "Que ya no se repita. La que se está llenando se queda." : undefined} disabled={busy} onClick={onDrop}>
            <Trash2 className="h-3.5 w-3.5" /> {spot.kind === "quick" ? "Cancelar" : "Quitar"}
          </StudioButton>
        </div>
      </div>
      <ul className="grid grid-cols-2 gap-1.5">
        {spot.people.map((p) => (
          <SeatChip key={p.customerId} person={p} spot={spot} busy={busy} onPerson={() => onPerson(p.customerId)} onKick={() => onKick(p)} />
        ))}
        {left ? (
          <li className={cn(!spot.people.length && ways.length !== 1 && "col-span-2")}>
            <button type="button" onClick={() => onOpen("people")} aria-label={`Agregar persona a la Mesa ${spot.number}`} className={cn("flex h-9 w-full items-center gap-1 whitespace-nowrap rounded-st-sm border border-dashed border-st-border px-1.5 text-xs font-medium text-st-text hover:border-st-subtle/40 hover:bg-st-hover hover:text-st-ink", STUDIO_FOCUS)}>
              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden /> {spot.people.length || ways.length === 1 ? "Agregar" : "Agregar persona"}
              <span className="ml-auto text-st-subtle">{left === 1 ? "1 lugar" : `${left} lugares`}</span>
            </button>
          </li>
        ) : null}
        {ways.map(({ label, corre }) => (
          <li key={label}>
            <button type="button" disabled={busy} title={HOST_HINT} onClick={() => onJoin(corre)} className={cn("flex h-9 w-full min-w-0 items-center gap-1.5 rounded-st-sm border border-st-border bg-st-surface px-1.5 text-xs font-medium text-st-ink hover:bg-st-hover disabled:opacity-45", STUDIO_FOCUS)}>
              <WayIcon game={spot.game} corre={corre} className="h-3.5 w-3.5 shrink-0 text-st-gold-ink" />
              <span className="truncate">{label}</span>
            </button>
          </li>
        ))}
      </ul>
      {spot.prizes.length ? (
        <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-st-gold-ink">
          <Gift className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{spot.prizes.map((p) => [p.name, p.code].filter(Boolean).join(" ")).join(", ")}</span>
        </span>
      ) : null}
    </li>
  );
}

function SeatChip({ person, spot, busy, onPerson, onKick }: { person: SpotPerson; spot: Spot; busy: boolean; onPerson: () => void; onKick: () => void }) {
  const drag = useDrag(`de:${spot.ref}:${person.customerId}`, person, spot, busy || person.host);
  const over = useDroppable({ id: `seat:${spot.ref}:${person.customerId}`, data: { spot, instead: person }, disabled: person.host });
  return (
    <li ref={over.setNodeRef} className={cn("flex h-9 min-w-0 items-center rounded-st-sm bg-st-muted/60 pr-0.5", over.isOver && !drag.isDragging && OVER, drag.isDragging && "opacity-40")}>
      <button ref={drag.setNodeRef} {...(person.host ? {} : drag.listeners)} type="button" onClick={onPerson} title={person.host ? "Juegas tú" : person.inside ? "Adentro de la sala" : "No ha llegado"} className={cn("flex h-full min-w-0 flex-1 items-center gap-1.5 rounded-st-sm pl-1.5 text-left hover:bg-st-hover", !person.host && GRAB, STUDIO_FOCUS)}>
        <span className={cn("flex shrink-0", !person.inside && "opacity-45")}>
          <Avatar url={person.avatarUrl} name={person.name} size={22} />
        </span>
        <span className={cn("min-w-0 flex-1 truncate text-xs font-medium", person.inside ? "text-st-ink" : "text-st-subtle")}>{person.host ? "Tú" : person.name}</span>
        {person.boss ? <Crown className="h-3.5 w-3.5 shrink-0 text-st-gold-ink" aria-label={bossName(spot.game)} /> : null}
        <PinMark on={person.fixed && spot.kind === "next"} />
      </button>
      <button type="button" disabled={busy} onClick={onKick} aria-label={person.host ? "Salirte" : `Quitar a @${person.name}`} title={person.host ? "Salirte de esta mesa" : "Quitar de esta mesa"} className={cn("grid h-8 w-7 shrink-0 place-items-center rounded-st-sm text-st-subtle hover:bg-st-hover hover:text-st-ink disabled:opacity-45", STUDIO_FOCUS)}>
        <X className="h-3.5 w-3.5" />
      </button>
    </li>
  );
}

/** Con más que estos en espera, empiezan plegados. */
const HELD = 6;
/**
 * Quién tiene fichas de este live, en qué orden y quién ya está adentro. «En espera» = las de otros lives (solas) y las de quien él le cerró el ojo: ni salen en el stream ni
 * la fila las usa. Quien tiene de las dos sale en los dos lados, cada uno con su cuenta.
 */
function Line({ sala, wide, onPerson, onGive }: { sala: SalaState; wide: boolean; onPerson: (id: number) => void; onGive: () => void }) {
  const { busy } = sala;
  const board = sala.board!;
  const area = useDroppable({ id: "line", data: { line: true } });
  /** Trae a alguien de una mesa: soltarlo aquí lo quita. */
  const dropping = Boolean(useCarried()?.from);
  const [all, setAll] = useState(false);
  const [heldOpen, setHeldOpen] = useState<boolean | null>(null);
  const mesaOf = new Map<number, number>();
  for (const m of board.next.slice().reverse()) for (const p of m.people) mesaOf.set(p.customerId, m.number);
  for (const t of board.waiting.slice().reverse()) for (const s of t.seats) if (s.customerId !== null) mesaOf.set(s.customerId, t.number);
  const playing = new Set(board.playing.flatMap((t) => t.seats.map((s) => s.customerId)));
  // Los números son los mismos que en el stream: quien está en espera no cuenta.
  const line = board.line.filter((t) => !t.rest);
  const held = board.line.filter((t) => t.held > 0);
  const shown = all || wide ? line : line.slice(0, FIRST);
  const openHeld = heldOpen ?? held.length <= HELD;
  const state = (t: Turn) => (playing.has(t.customerId) ? ["Jugando", "text-st-live-ink"] : t.here === "here" ? [mesaOf.has(t.customerId) ? `Mesa ${mesaOf.get(t.customerId)}` : "Adentro", "text-st-ok-ink"] : t.here === "away" ? ["Se salió", "text-st-warn-ink"] : ["No ha llegado", "text-st-subtle"]);
  const row = (t: Turn, place?: number) => {
    const waits = place === undefined;
    // Si también está en la fila, ahí dice dónde anda.
    const [text, tone] = waits && !t.rest ? ["", ""] : state(t);
    return (
      <LineRow key={t.customerId} turn={t} waits={waits} busy={busy} onPerson={() => onPerson(t.customerId)} onEye={() => void moves(sala).rest(t, !waits)}>
        <span className="w-5 shrink-0 text-center text-xs tabular-nums text-st-subtle">{place}</span>
        <Avatar url={t.avatarUrl} name={t.name} size={28} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-sm font-medium text-st-ink">@{t.name}</span>
            {t.level ? <StudioBadge tone="gold">{LEVELS[t.level]}</StudioBadge> : null}
          </span>
          <span className="truncate text-xs text-st-subtle">{[fichasLabel(waits ? t.held : t.fichas - t.held), waits && (!t.shut || !t.today) ? "de otro live" : "", t.played ? (t.played === 1 ? "ya jugó 1 vez" : `ya jugó ${t.played} veces`) : "", waits || t.today ? "" : "de otro live"].filter(Boolean).join(" · ")}</span>
        </span>
        <span className={cn("shrink-0 text-xs font-medium", tone)}>{text}</span>
      </LineRow>
    );
  };
  return (
    <div ref={area.setNodeRef}>
    <StudioCard className={cn(dropping && "outline-dashed outline-2 -outline-offset-1 outline-st-border", dropping && area.isOver && OVER)}>
      <Heading title="Fila de juegos" note={dropping ? "Suéltalo aquí para quitarlo" : line.length ? `${line.filter((t) => t.here === "here").length}/${line.length} adentro` : undefined}>
        <StudioButton size="sm" title="A cualquiera, aunque no haya comprado" onClick={onGive}>
          <Ticket className="h-3.5 w-3.5" /> Dar fichas
        </StudioButton>
      </Heading>
      {line.length ? (
        <ol className="divide-y divide-st-border-soft">{shown.map((t, i) => row(t, i + 1))}</ol>
      ) : (
        <p className="px-4 py-6 text-center text-[13px] text-st-subtle">{held.length ? "Nadie tiene fichas de este live. Abre el ojo de alguien para usar las que tiene en espera." : "Nadie tiene fichas. Cada sobre que compren da una y salen aquí solos."}</p>
      )}
      {shown.length < line.length ? (
        <button type="button" onClick={() => setAll(true)} className={cn("h-10 w-full border-t border-st-border-soft text-[13px] font-semibold text-st-ink hover:bg-st-hover", STUDIO_FOCUS)}>
          Ver los {line.length}
        </button>
      ) : null}
      {held.length ? (
        <div className="border-t border-st-border-soft">
          <button type="button" aria-expanded={openHeld} onClick={() => setHeldOpen(!openHeld)} className={cn("flex h-10 w-full items-center gap-2 bg-st-muted/60 px-4 text-left hover:bg-st-hover", STUDIO_FOCUS)}>
            <span className="shrink-0 text-[13px] font-semibold text-st-text">En espera · {held.length}</span>
            <span className="min-w-0 flex-1 truncate text-xs text-st-subtle">De otros lives · conservan sus fichas</span>
            <ChevronDown className={cn("h-4 w-4 shrink-0 text-st-subtle transition-transform", openHeld && "rotate-180")} aria-hidden />
          </button>
          {openHeld ? <ul className="divide-y divide-st-border-soft">{held.map((t) => row(t))}</ul> : null}
        </div>
      ) : null}
    </StudioCard>
    </div>
  );
}

function LineRow({ turn, waits, busy, children, onPerson, onEye }: { turn: Turn; waits: boolean; busy: boolean; children: React.ReactNode; onPerson: () => void; onEye: () => void }) {
  const drag = useDrag(`${waits ? "espera" : "fila"}:${turn.customerId}`, { ...turn, fixed: false }, null);
  const Icon = waits ? EyeOff : Eye;
  return (
    <li className={cn("flex items-center pr-1.5", drag.isDragging && "opacity-40")}>
      <button ref={drag.setNodeRef} {...drag.listeners} type="button" onClick={onPerson} className={cn("flex min-w-0 flex-1 items-center gap-2.5 py-2 pl-3 pr-1.5 text-left hover:bg-st-hover", GRAB, STUDIO_FOCUS, waits && "opacity-60")}>
        {children}
      </button>
      <StudioIconButton
        size="icon"
        label={waits ? `Regresar a @${turn.name} a la fila` : `Dejar en espera a @${turn.name}`}
        title={waits ? "En espera. Toca para usar estas fichas en este live" : "En la fila. Toca para dejar sus fichas en espera"}
        disabled={busy}
        onClick={onEye}
      >
        <Icon className="h-4 w-4" />
      </StudioIconButton>
    </li>
  );
}

/** En Despacho: la mesa de ahorita en un renglón, para empezarla sin cambiar de vista. */
export function SalaStrip({ sala, onOpen }: { sala: SalaState; onOpen: () => void }) {
  const { board, mine } = sala;
  const busy = sala.busy || mine.starting;
  const now = board?.playing[0] ?? board?.waiting[0];
  if (!now) return null;
  const ready = readyOf(now);
  const me = hostSeat(now);
  const playing = now.status === "PLAYING";
  const can = !playing && now.seats.length > 0 && ready >= (GAMES[now.game].table?.min ?? 1);
  return (
    <div className={cn("flex shrink-0 items-center gap-2 border-b border-st-border px-3 py-2", can ? "bg-st-gold-soft" : "bg-st-surface")}>
      <button type="button" onClick={onOpen} className={cn("flex min-w-0 flex-1 flex-col text-left", STUDIO_FOCUS)}>
        <span className="truncate text-[13px] font-semibold text-st-ink">
          Mesa {now.number} · {GAMES[now.game].name.es}
        </span>
        <span className="truncate text-xs text-st-subtle">{playing ? `Jugando: ${now.seats.map((s) => `@${s.name}`).join(", ")}` : `${ready} de ${now.size} ${ready === 1 ? "listo" : "listos"}`}</span>
      </button>
      {can ? (
        <StudioButton size="sm" disabled={busy} onClick={() => void mine.start(now)}>
          <Play className="h-3.5 w-3.5 fill-current" /> {me && !me.ready ? "Empezar y jugar" : "Empezar"}
        </StudioButton>
      ) : null}
    </div>
  );
}
