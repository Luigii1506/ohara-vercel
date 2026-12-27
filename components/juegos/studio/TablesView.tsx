"use client";

import Link from "next/link";
import { useState } from "react";
import { DndContext, DragOverlay, PointerSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import QRCode from "react-qr-code";
import { ArrowLeftRight, Check, Copy, Eye, FlaskConical, Gift, GripVertical, Heart, KeyRound, MonitorPlay, Pause, Pencil, Play, Plus, RefreshCw, Smartphone, Trophy, UserMinus, Users, X } from "lucide-react";
import { CopyInvite } from "@/components/juegos/studio/CopyInvite";
import { NameDrawer, type NameTarget } from "@/components/juegos/studio/NameDrawer";
import { PrizePicker } from "@/components/juegos/studio/PrizePicker";
import { SeatDrawer, type SeatSpot } from "@/components/juegos/studio/SeatDrawer";
import { useTanda, type Who } from "@/components/juegos/studio/useTanda";
import { chestApi, score, sinceLabel, turnNote, type Done } from "@/components/juegos/studio/shared";
import { PalmstreetIcon } from "@/components/live-stream/PlatformIcon";
import { Avatar } from "@/components/live-stream/ui";
import { StudioBadge, StudioBanner, StudioButton, StudioCard, StudioCardHeader, StudioEmpty, StudioIconButton } from "@/components/studio/ui";
import type { ChestBoard } from "@/lib/chests";
import { GAMES, isTableGame, levelName, SEAT_COLORS, testName, type GameKey } from "@/lib/chests/rules";
import type { TablesBoard, Turn } from "@/lib/chests/tables";
import { cn } from "@/lib/utils";

/**
 * Las tandas de un juego de varios (dueño 2026-12-25: «separa todo súper bien, que sea muy fácil a la hora del stream»). Un paso a la vez y
 * un solo botón grande en cada uno:
 *   1 Elegir       la fila de compras la llena sola y la mueve (useTanda); se cambia a quien sea → «Darles acceso»
 *   2 Que entren   quién ya está adentro, código para quien no tiene cuenta, cambiar lugares → «Empezar»
 *   En 1 y 2 se acomodan igual: la ✕ quita a alguien de ESTA tanda y entra el que sigue; arrastrar a alguien a otro lugar los intercambia,
 *   arrastrar a alguien de la fila lo mete ahí; ⇄ hace lo mismo con botones (celular) y deja meter a quien no está en la fila.
 *   3 Jugar        ronda y corazones → «Pausar» / «Seguir», terminar sin ganador. Aquí ya nadie cambia de lugar.
 */

type Table = TablesBoard["tables"][number];
type Seat = Table["seats"][number];
type Act = (run: () => Promise<Done>) => Promise<void>;
export type Run = (body: Record<string, unknown>, text?: string | null) => void;
/** A quién avisarle que le toca. */
export type CallTarget = { customerId: number | null; name: string; code: string; palmstreet: Turn["palmstreet"] };

const BIG = "h-12 px-6 text-base max-sm:w-full";

export function TablesView({
  board,
  tables,
  busy,
  act,
  onAirTable,
  onObs,
  onWatch,
  onCall,
  onPerson,
  sent,
}: {
  board: ChestBoard;
  tables: TablesBoard;
  busy: boolean;
  act: Act;
  /** La mesa que está en OBS; undefined = no hay overlay configurado. */
  onAirTable: number | null | undefined;
  onObs: (tableId: number | null) => void;
  onWatch: (title: string, src: string) => void;
  onCall: (target: CallTarget) => void;
  /** Ver todo de alguien (PersonDrawer): se toca su nombre. */
  onPerson: (customerId: number) => void;
  /** A quién ya se le mandó su código (este navegador). */
  sent: Set<number>;
}) {
  const [prizeFor, setPrizeFor] = useState<Table | null>(null);
  const [preparing, setPreparing] = useState(false);
  /** El lugar que se está cambiando (⇄, un lugar vacío o alguien de la fila que quiere entrar). */
  const [spot, setSpot] = useState<{ group: string; color: number | null; turn?: Turn } | null>(null);
  /** El lugar de la mesa de prueba al que se le pone nombre. */
  const [naming, setNaming] = useState<NameTarget | null>(null);
  const [dragging, setDragging] = useState<{ name: string; avatarUrl: string | null } | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const game = board.game;
  const max = GAMES[game].table?.max ?? 4;
  const min = GAMES[game].table?.min ?? 2;
  const run: Run = (body, text = null) => void act(async () => (await chestApi("", body), text));
  const { queue } = tables;
  const real = tables.tables.filter((t) => t.status !== "DONE" && !t.test).sort((a, b) => a.id - b.id);
  const test = tables.tables.find((t) => t.status !== "DONE" && t.test);
  const done = tables.tables.filter((t) => t.status === "DONE" && !t.test);
  const waiting = real.some((t) => t.status === "WAITING");

  const picking = !waiting && (!real.length || preparing);

  // Mientras una espera, la fila la mueve el servidor: esta empieza cuando aquella ya tiene acceso.
  const tanda = useTanda(tables.live, waiting ? [] : queue.map((t) => t.customerId), max);
  const slots = tanda.places.map((place) => {
    const turn = place && queue.find((t) => t.customerId === place.id);
    const who = place && (turn ?? tanda.hand.find((h) => h.customerId === place.id));
    return who ? { customerId: who.customerId, name: who.name, avatarUrl: who.avatarUrl, note: [place!.keep ? "la pusiste tú" : "", turn ? turnNote(turn) : "no está en la fila"].filter(Boolean).join(" · ") } : null;
  });

  /** La tanda que se puede acomodar: la que se está eligiendo o la que espera. Las de cada una se mueven solo entre sí. */
  const lobby = real.find((t) => t.status === "WAITING");
  const spotsOf = (group: string): SeatSpot[] =>
    Array.from({ length: max }, (_, color) => {
      const who = group === PICK ? slots[color] : tables.tables.find((t) => String(t.id) === group)?.seats.find((s) => s.color === color);
      return { color, who: who?.customerId ? { customerId: who.customerId, name: who.name, avatarUrl: who.avatarUrl } : null };
    });
  const swap = (group: string, from: number, to: number) => {
    if (from === to) return;
    if (group !== PICK) return run({ op: "table_move", id: Number(group), from, to });
    tanda.swap(from, to);
  };
  const place = (group: string, color: number, who: Who) => {
    if (group !== PICK) return run({ op: "table_seat", id: Number(group), customerId: who.customerId, place: color });
    const at = tanda.places.findIndex((p) => p?.id === who.customerId);
    if (at >= 0) return swap(PICK, at, color);
    tanda.put(color, who);
  };
  /** Fuera de ESTA tanda: entra solo el que sigue y esta persona vuelve en la siguiente. */
  const remove = (group: string, color: number) => {
    const who = spotsOf(group)[color].who;
    if (!who) return;
    const text = `@${who.name} no va en esta tanda. Vuelve a entrar en la siguiente.`;
    if (group === PICK) {
      const back = tanda.skip(color);
      return void act(async () => ({ text, undo: async () => (back(), null) }));
    }
    const id = Number(group);
    const fixed = tables.tables.find((t) => t.id === id)?.seats.find((s) => s.color === color)?.fixed ?? false;
    void act(async () => {
      await chestApi("", { op: "table_skip", id, customerId: who.customerId });
      return { text, undo: async () => (await chestApi("", { op: "table_back", id, customerId: who.customerId, place: color, fixed }), null) };
    });
  };
  /** No quiere jugar: se queda sin turnos hasta que compre otra vez. Su compra sigue en la fila de compras. */
  const expel = (customerId: number, name: string) =>
    void act(async () => {
      const { ids } = await chestApi<{ ids: number[] }>("", { op: "expel", customerId });
      return {
        text: `@${name} ya no juega con lo que compró. Su compra sigue en tu fila.`,
        undo: async () => {
          await chestApi("", { op: "restore", ids });
          // Si iba en la tanda que espera, vuelve a contar para ella.
          if (lobby && seated.has(customerId)) await chestApi("", { op: "table_back", id: lobby.id, customerId });
          return `@${name} ya está otra vez en la fila de los juegos.`;
        },
      };
    });
  /** Desde la fila: al primer lugar libre; si no hay, se pregunta por quién entra. */
  const target = picking ? PICK : lobby ? String(lobby.id) : null;
  const seated = new Set(target ? spotsOf(target).flatMap((s) => (s.who ? [s.who.customerId] : [])) : []);
  const skipped = new Set(picking ? tanda.out : (lobby?.out ?? []));
  const bring = (turn: Turn) => {
    const free = spotsOf(target!).find((s) => !s.who);
    if (free) place(target!, free.color, turn);
    else setSpot({ group: target!, color: null, turn });
  };
  const onDrop = ({ active, over }: DragEndEvent) => {
    setDragging(null);
    const to = over?.data.current as { group: string; color: number } | undefined;
    const from = active.data.current as { group?: string; color?: number } & Who;
    if (!to || busy) return;
    if (from.group === undefined) place(to.group, to.color, from);
    else if (from.group === to.group) swap(to.group, from.color!, to.color);
  };

  if (!tables.ready)
    return <StudioBanner tone="warning">Falta conectar las mesas: hay que desplegar el servicio «ohara-juegos» y poner JUEGOS_URL en Vercel.</StudioBanner>;

  const card = (table: Table) => (
    <OpenTable
      key={table.id}
      table={table}
      board={board}
      queue={queue}
      min={min}
      max={max}
      busy={busy}
      primary={!table.test}
      inObs={onAirTable === undefined ? null : onAirTable === table.id}
      onObs={onObs}
      onWatch={() => onWatch(table.test ? "Mesa de prueba" : "Tanda en vivo", table.watch)}
      onPrize={() => setPrizeFor(table)}
      onCall={onCall}
      onPerson={onPerson}
      sent={sent}
      onChoose={(color) => setSpot({ group: String(table.id), color })}
      onSkip={(color) => remove(String(table.id), color)}
      onName={(seat) => setNaming({ tableId: table.id, color: seat.color, name: seat.name })}
      onNewLink={(seat) =>
        void act(async () => {
          const { href } = await chestApi<{ href: string }>("", { op: "table_link", id: table.id, place: seat.color });
          const copied = await navigator.clipboard.writeText(`${window.location.origin}${href}`).then(
            () => true,
            () => false,
          );
          return `Link nuevo de ${seat.name} ${copied ? "copiado: mándaselo" : "listo: cópialo y mándaselo"}. El de antes ya no sirve.`;
        })
      }
      onNext={waiting || preparing ? undefined : () => setPreparing(true)}
      run={run}
    />
  );

  return (
    <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragStart={({ active }) => setDragging(active.data.current as { name: string; avatarUrl: string | null })} onDragCancel={() => setDragging(null)} onDragEnd={onDrop}>
    <div className="grid items-start gap-[18px] xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-[18px]">
        {done[0] && !real.length ? <Winner table={done[0]} busy={busy} onPrize={() => setPrizeFor(done[0])} /> : null}
        {real.map(card)}
        {picking ? (
          <StudioCard>
            <Steps now={1} title="Siguiente tanda" />
            <div className="flex flex-col gap-4 px-4 pb-4">
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {slots.map((turn, i) => (
                  <SeatRow key={turn?.customerId ?? `libre-${i}`} group={PICK} color={i} who={turn}>
                    {turn ? (
                      <>
                        <Avatar url={turn.avatarUrl} name={turn.name} size={32} />
                        <div className="flex min-w-0 flex-1 flex-col">
                          <Name id={turn.customerId} name={turn.name} onOpen={onPerson} />
                          <span className="truncate text-xs text-st-subtle">{turn.note}</span>
                        </div>
                        <StudioIconButton label={`Mover o cambiar a @${turn.name}`} onClick={() => setSpot({ group: PICK, color: i })}>
                          <ArrowLeftRight className="h-4 w-4" />
                        </StudioIconButton>
                        <StudioIconButton label={`Quitar a @${turn.name} de esta tanda: entra el que sigue`} disabled={busy} onClick={() => remove(PICK, i)}>
                          <X className="h-4 w-4" />
                        </StudioIconButton>
                      </>
                    ) : (
                      <EmptySeat onClick={() => setSpot({ group: PICK, color: i })} />
                    )}
                  </SeatRow>
                ))}
              </ul>
              <Rules board={board} game={game} />
              <div className="flex flex-wrap items-center gap-2">
                <StudioButton
                  variant={real.length ? "secondary" : "primary"}
                  className={BIG}
                  disabled={busy || !tables.online || slots.filter(Boolean).length < min}
                  onClick={() =>
                    void act(async () => {
                      await chestApi("", { op: "table_call", places: tanda.places, out: tanda.out });
                      tanda.reset();
                      setPreparing(false);
                      return null;
                    })
                  }
                >
                  <KeyRound className="h-5 w-5" /> Darles acceso
                </StudioButton>
                {tanda.touched ? (
                  <StudioButton variant="ghost" onClick={tanda.reset}>
                    Volver al orden de la fila
                  </StudioButton>
                ) : null}
                <p className="min-w-[200px] flex-1 text-xs text-st-subtle">
                  {!tables.online ? (
                    <b className="text-st-warn-ink">Las tandas se juegan durante el live. Para practicar usa la mesa de prueba.</b>
                  ) : slots.filter(Boolean).length < min ? (
                    <b className="text-st-warn-ink">Se necesitan {min} personas. En cuanto compren, entran solas.</b>
                  ) : (
                    "Con cuenta, o si entraron por el chat, les sale «¡Te toca!». A los demás les mandas su código en el siguiente paso."
                  )}
                </p>
              </div>
            </div>
          </StudioCard>
        ) : null}

        {test ? card(test) : null}

        <Leaderboard tables={done} onPerson={onPerson} />
        {done.length ? (
          <StudioCard>
            <StudioCardHeader title={`Tandas jugadas · ${done.length}`} />
            <div className="divide-y divide-st-border-soft">
              {done.map((table) => (
                <div key={table.id} className="flex flex-col gap-2 px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="whitespace-nowrap text-xs text-st-subtle">{GAMES[table.game].name.es} · a {sinceLabel(table.at).replace(/^el /, "")}</span>
                    <StudioButton size="sm" variant="ghost" onClick={() => setPrizeFor(table)}>
                      <Gift className="h-3.5 w-3.5" /> Dar premio a @{table.seats[0]?.name}
                    </StudioButton>
                  </div>
                  <ol className="grid gap-x-5 gap-y-1.5 sm:grid-cols-2">
                    {table.seats.map((seat) => (
                      <li key={seat.color} className="flex items-center gap-2 text-sm">
                        <span className={cn("w-4 shrink-0 font-semibold tabular-nums", seat.place === 1 ? "text-st-gold-ink" : "text-st-subtle")}>{seat.place}</span>
                        <Avatar url={seat.avatarUrl} name={seat.name} size={24} />
                        <Name id={seat.customerId} name={seat.name} onOpen={onPerson} />
                        <span className="ml-auto shrink-0 text-xs tabular-nums text-st-subtle">
                          {score(table.game, seat.score)}
                          {seat.berries ? ` · +${seat.berries} ฿` : ""}
                        </span>
                      </li>
                    ))}
                  </ol>
                  <Prizes table={table} />
                </div>
              ))}
            </div>
          </StudioCard>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-col gap-[18px]">
        <StudioCard>
          <StudioCardHeader title={`Fila de compras · ${queue.length}`} description={queue.length ? "Llena la tanda sola. Quien ya jugó en este live va detrás." : undefined} />
          {queue.length ? (
            <ol className="max-h-[560px] divide-y divide-st-border-soft overflow-y-auto">
              {queue.map((turn, i) => (
                <QueueRow key={turn.customerId} turn={turn} at={i + 1} state={seated.has(turn.customerId) ? "in" : skipped.has(turn.customerId) ? "out" : null} grip={target !== null && !seated.has(turn.customerId)} onPerson={onPerson}>
                  {turn.hasAccount || turn.byChat ? null : <SendCode name={turn.name} account={false} sent={sent.has(turn.customerId)} busy={busy} onClick={() => onCall(turn)} />}
                  {target && !seated.has(turn.customerId) ? (
                    <StudioIconButton label={`Meter a @${turn.name} a la tanda`} disabled={busy} onClick={() => bring(turn)}>
                      <Plus className="h-4 w-4" />
                    </StudioIconButton>
                  ) : null}
                  <StudioIconButton label={`@${turn.name} no quiere jugar: sacarlo de la fila de los juegos`} disabled={busy} onClick={() => expel(turn.customerId, turn.name)}>
                    <UserMinus className="h-4 w-4" />
                  </StudioIconButton>
                </QueueRow>
              ))}
            </ol>
          ) : (
            <StudioEmpty icon={Users} title="Nadie en la fila" description="Cada compra del live los forma aquí sola." />
          )}
        </StudioCard>
        {test ? null : (
          <StudioButton disabled={busy} onClick={() => run({ op: "table_test", game }, "Lista la mesa de prueba: abre un código en cada teléfono.")}>
            <FlaskConical className="h-4 w-4" /> Mesa de prueba
          </StudioButton>
        )}
      </div>

      <SeatDrawer
        spot={spot}
        spots={spot ? spotsOf(spot.group) : []}
        queue={queue}
        busy={busy}
        onClose={() => setSpot(null)}
        onSwap={(from, to) => swap(spot!.group, from, to)}
        onPlace={(color, who) => place(spot!.group, color, who)}
        onRemove={(color) => remove(spot!.group, color)}
      />
      <NameDrawer target={naming} busy={busy} onClose={() => setNaming(null)} onPick={(who) => run({ op: "table_name", id: naming!.tableId, place: naming!.color, ...who })} />
      <PrizePicker
        title={prizeFor ? (prizeFor.status === "DONE" ? `Premio para @${prizeFor.seats[0]?.name}` : "Premio para el primer lugar") : null}
        stock={board.stock}
        busy={busy}
        onClose={() => setPrizeFor(null)}
        onPick={(prizeId) => {
          run({ op: "table_prize", id: prizeFor!.id, prizeId, add: true }, prizeFor!.status === "DONE" ? "Listo: ya está en Pedidos → Empaque a su nombre." : null);
          setPrizeFor(null);
        }}
      />
    </div>
    <DragOverlay dropAnimation={null}>
      {dragging ? (
        <div className="flex w-max items-center gap-2 rounded-st-md border border-st-gold bg-st-surface px-3 py-2 shadow-lg">
          <Avatar url={dragging.avatarUrl} name={dragging.name} size={28} />
          <span className="text-sm font-semibold text-st-ink">@{dragging.name}</span>
        </div>
      ) : null}
    </DragOverlay>
    </DndContext>
  );
}

/** «La tanda que se está eligiendo» entre los grupos de lugares; los demás son el id de su mesa. */
const PICK = "pick";

/** Un lugar: se le puede soltar a alguien encima y, si tiene a alguien, arrastrarlo desde su agarre. */
function SeatRow({ group, color, who, locked, className, children }: { group: string; color: number; who: { customerId: number | null; name: string; avatarUrl: string | null } | null; locked?: boolean; className?: string; children: React.ReactNode }) {
  const id = `${group}:${color}`;
  const drop = useDroppable({ id, data: { group, color }, disabled: locked });
  const drag = useDraggable({ id, data: { group, color, ...who }, disabled: locked || !who });
  return (
    <li
      ref={drop.setNodeRef}
      className={cn(
        "flex min-h-[60px] flex-wrap items-center gap-2.5 rounded-st-md",
        who && "border border-st-border px-3 py-2",
        className,
        drag.isDragging && "opacity-40",
        drop.isOver && !drag.isDragging && "ring-2 ring-st-gold",
      )}
    >
      {who ? (
        <span className="flex shrink-0 items-center gap-1">
          {locked ? null : <Grip label={`Arrastrar a @${who.name}`} drag={drag} />}
          <i className="h-8 w-1.5 rounded-full" style={{ background: SEAT_COLORS[color] }} />
        </span>
      ) : null}
      {children}
    </li>
  );
}

/** De aquí se agarra; `touch-none` para que en el teléfono arrastre en vez de bajar la página. */
function Grip({ label, drag }: { label: string; drag: ReturnType<typeof useDraggable> }) {
  return (
    <span ref={drag.setNodeRef} {...drag.listeners} aria-hidden title={label} className="-ml-2 grid h-9 w-7 cursor-grab touch-none place-items-center text-st-subtle hover:text-st-ink active:cursor-grabbing">
      <GripVertical className="h-4 w-4" />
    </span>
  );
}

/** Le escribe su código por el chat de Palmstreet: con él entra directo a la sala, sin cuenta. */
function SendCode({ name, account, sent, busy, onClick }: { name: string; account: boolean; sent: boolean; busy: boolean; onClick: () => void }) {
  return (
    <StudioButton size="sm" variant={sent || account ? "ghost" : "gold"} title={`${sent ? "Ya se lo mandaste. Mandar otra vez" : "Escribe el mensaje"} en su chat de Palmstreet (@${name})`} disabled={busy} onClick={onClick}>
      {sent ? <Check className="h-3.5 w-3.5 text-st-ok-ink" /> : <PalmstreetIcon className="h-3.5 w-3.5" />} {/* En celular, solo el ícono: el nombre es lo que hay que leer. */}
      <span className="max-sm:sr-only">{sent ? "Mandado" : account ? "Avisarle" : "Código"}</span>
    </StudioButton>
  );
}

const STEPS = ["Elegir", "Que entren", "Jugar"];
function Steps({ now, title, children }: { now: 1 | 2 | 3; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pb-3 pt-3.5">
      <h2 className="text-base font-semibold text-st-ink">{title}</h2>
      <ol className="flex items-center gap-1.5" aria-label="Pasos de la tanda">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i + 1 === now ? "step" : undefined} className={cn("flex items-center gap-1.5 text-xs", i + 1 === now ? "font-semibold text-st-gold-ink" : "text-st-subtle")}>
            <span className={cn("grid h-5 w-5 place-items-center rounded-full border text-[11px] tabular-nums", i + 1 === now ? "border-st-gold bg-st-gold-soft" : "border-st-border")}>{i + 1}</span>
            <span className={cn(i + 1 !== now && "max-sm:hidden")}>{label}</span>
          </li>
        ))}
      </ol>
      <div className="ml-auto flex items-center gap-1.5">{children}</div>
    </div>
  );
}

/** Con qué reglas va a empezar; se cambian en su pestaña. */
function Rules({ board, game }: { board: ChestBoard; game: GameKey }) {
  if (!isTableGame(game)) return null;
  const { lives, auto } = board.settings.options.dice;
  const kamikaze = board.settings.options.kamikaze[game];
  const berries = board.settings.berries[game];
  return (
    <p className="text-[13px] text-st-text">
      <b className="font-semibold text-st-ink">{levelName(board.settings.options.levels[game])}</b>
      {game === "dice" ? ` · ${lives === 1 ? "1 corazón" : `${lives} corazones`}` : ""} · {kamikaze.on ? `kamikaze a los ${kamikaze.sec} s` : "sin kamikaze"} · {auto ? "empieza sola al estar todos" : "la empiezas tú"} ·{" "}
      Berries por lugar {berries.join(" / ")} ·{" "}
      <Link href="/studio/juegos/reglas" className="font-semibold text-st-ink underline underline-offset-2">
        Cambiar reglas
      </Link>
    </p>
  );
}

function QueueRow({ turn, at, state, grip, onPerson, children }: { turn: Turn; at: number; /** Va en la tanda, o el dueño lo quitó de ella. */ state: "in" | "out" | null; grip: boolean; onPerson: (customerId: number) => void; children?: React.ReactNode }) {
  const drag = useDraggable({ id: `fila:${turn.customerId}`, data: { customerId: turn.customerId, name: turn.name, avatarUrl: turn.avatarUrl }, disabled: !grip });
  return (
    <li className={cn("flex items-center gap-2 py-2.5 pl-4 pr-3", state === "in" && "bg-st-gold/[0.07]", drag.isDragging && "opacity-40")}>
      {/* En celular la fila queda debajo de los lugares: ahí se usa el +. */}
      {grip ? (
        <span className="hidden xl:block">
          <Grip label={`Arrastrar a @${turn.name}`} drag={drag} />
        </span>
      ) : null}
      <span className={cn("w-4 shrink-0 text-sm font-semibold tabular-nums text-st-subtle", grip && "xl:hidden")}>{at}</span>
      <Avatar url={turn.avatarUrl} name={turn.name} size={28} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Name id={turn.customerId} name={turn.name} onOpen={onPerson} />
        <span className="truncate text-xs text-st-subtle">{[state === "in" ? "en la tanda" : state === "out" ? "vuelve en la siguiente" : "", turnNote(turn)].filter(Boolean).join(" · ")}</span>
      </div>
      {children}
    </li>
  );
}

function EmptySeat({ disabled, onClick }: { disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex min-h-[60px] w-full items-center justify-center gap-1.5 rounded-st-md border border-dashed border-st-border px-3 py-2 text-sm font-medium text-st-subtle transition-colors enabled:hover:border-st-gold enabled:hover:text-st-ink"
    >
      <Plus className="h-4 w-4" /> Agregar a alguien
    </button>
  );
}

function Winner({ table, busy, onPrize }: { table: Table; busy: boolean; onPrize: () => void }) {
  const first = table.seats[0];
  if (!first) return null;
  return (
    <StudioCard className="flex flex-wrap items-center gap-3 border-st-gold/60 px-4 py-3">
      <Trophy className="h-5 w-5 shrink-0 text-st-gold-ink" />
      <Avatar url={first.avatarUrl} name={first.name} size={36} />
      <div className="flex min-w-[160px] flex-1 flex-col">
        <span className="text-sm font-semibold text-st-ink">Ganó @{first.name}</span>
        <span className="text-xs text-st-subtle">{[first.berries ? `+${first.berries} Berries, ya se le dieron` : "", table.prizes.length ? `se lleva ${table.prizes.map((p) => p.name).join(", ")}` : ""].filter(Boolean).join(" · ") || "Última tanda"}</span>
      </div>
      {table.prizes.length ? null : (
        <StudioButton size="sm" disabled={busy} onClick={onPrize}>
          <Gift className="h-3.5 w-3.5" /> Darle un premio
        </StudioButton>
      )}
    </StudioCard>
  );
}

/** La tabla del live: todas las tandas de verdad (la mesa de prueba no cuenta). Primero quien más ganó. */
function Leaderboard({ tables, onPerson }: { tables: Table[]; onPerson: (customerId: number) => void }) {
  const rows = new Map<number, { id: number; name: string; avatarUrl: string | null; wins: number; played: number; berries: number }>();
  for (const seat of tables.flatMap((t) => t.seats)) {
    if (!seat.customerId || !seat.place) continue;
    const row = rows.get(seat.customerId) ?? { id: seat.customerId, name: seat.name, avatarUrl: seat.avatarUrl, wins: 0, played: 0, berries: 0 };
    rows.set(seat.customerId, { ...row, wins: row.wins + Number(seat.place === 1), played: row.played + 1, berries: row.berries + seat.berries });
  }
  if (!rows.size) return null;
  const list = Array.from(rows.values()).sort((a, b) => b.wins - a.wins || b.berries - a.berries || a.played - b.played);
  return (
    <StudioCard>
      <StudioCardHeader title="Tabla del live" description="Las tandas de verdad. Los Berries ya están en su saldo." />
      <ol className="max-h-[420px] divide-y divide-st-border-soft overflow-y-auto">
        {list.map((row, i) => (
          <li key={row.id} className="flex items-center gap-2.5 px-4 py-2.5 text-sm">
            <span className={cn("w-5 shrink-0 font-semibold tabular-nums", i === 0 ? "text-st-gold-ink" : "text-st-subtle")}>{i + 1}</span>
            <Avatar url={row.avatarUrl} name={row.name} size={28} />
            <div className="flex min-w-0 flex-1 flex-col">
              <Name id={row.id} name={row.name} onOpen={onPerson} />
              <span className="text-xs text-st-subtle">{`${row.wins === 1 ? "1 ganada" : `${row.wins} ganadas`} de ${row.played}`}</span>
            </div>
            <span className="shrink-0 font-semibold tabular-nums text-st-ink">+{row.berries} ฿</span>
          </li>
        ))}
      </ol>
    </StudioCard>
  );
}

/** Cada link es del primer teléfono que lo abre; esto lo suelta para que entre otro. */
function FreeSeat({ name, busy, onClick }: { name: string; busy: boolean; onClick: () => void }) {
  return (
    <StudioIconButton label={`Liberar el lugar de ${name} para que entre otro teléfono`} disabled={busy} onClick={onClick}>
      <Smartphone className="h-4 w-4" />
    </StudioIconButton>
  );
}

function Name({ id, name, onOpen }: { id: number | null; name: string; onOpen: (customerId: number) => void }) {
  return id ? (
    <button type="button" onClick={() => onOpen(id)} className="min-w-0 max-w-full self-start truncate text-left text-sm font-medium text-st-ink hover:underline">
      @{name}
    </button>
  ) : (
    <span className="min-w-0 truncate text-sm font-medium text-st-ink">{name}</span>
  );
}

function Prizes({ table, onRemove, busy }: { table: Table; onRemove?: (id: number) => void; busy?: boolean }) {
  if (!table.prizes.length) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {table.prizes.map((prize) => (
        <li key={prize.id} className="flex items-center gap-2 rounded-st-sm border border-st-gold/50 bg-st-gold/[0.07] py-1 pl-1.5 pr-1.5 text-[13px] text-st-ink">
          {prize.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={prize.image} alt="" className="h-8 w-6 rounded-[2px] object-contain" />
          ) : (
            <Gift className="h-4 w-4 text-st-gold-ink" />
          )}
          <span className="max-w-[220px] truncate">{[prize.name, prize.code].filter(Boolean).join(" ")}</span>
          {onRemove ? (
            <button type="button" aria-label={`Quitar ${prize.name}`} disabled={busy} onClick={() => onRemove(prize.id)} className="grid h-6 w-6 place-items-center rounded-st-sm text-st-subtle hover:bg-st-hover hover:text-st-ink">
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function OpenTable({
  table,
  board,
  queue,
  min,
  max,
  busy,
  primary,
  inObs,
  onObs,
  onWatch,
  onPrize,
  onCall,
  onPerson,
  onChoose,
  onSkip,
  onName,
  onNewLink,
  onNext,
  sent,
  run,
}: {
  table: Table;
  board: ChestBoard;
  queue: Turn[];
  min: number;
  max: number;
  busy: boolean;
  primary: boolean;
  inObs: boolean | null;
  onObs: (tableId: number | null) => void;
  onWatch: () => void;
  onPrize: () => void;
  onCall: (target: CallTarget) => void;
  onPerson: (customerId: number) => void;
  /** Mover, cambiar o llenar el lugar de ese color. */
  onChoose: (color: number) => void;
  /** Quitarlo de esta tanda: entra el que sigue. */
  onSkip: (color: number) => void;
  /** Mesa de prueba: quién se ve en ese lugar. */
  onName: (seat: Seat) => void;
  /** Mesa de prueba: link nuevo para ese lugar (queda copiado). */
  onNewLink: (seat: Seat) => void;
  sent: Set<number>;
  onNext?: () => void;
  run: Run;
}) {
  const [ending, setEnding] = useState(false);
  const playing = table.status === "PLAYING";
  const here = table.seats.filter((s) => s.here).length;
  /** Ya habían entrado y se salieron un momento: si empieza, su lugar los espera. Los que nunca entraron se quedan con su turno. */
  const away = table.seats.filter((s) => !s.here && s.taken);
  const missing = table.seats.filter((s) => !s.here && !s.taken);
  const inside = here + away.length;
  const names = (seats: Seat[]) => seats.map((s) => (s.customerId ? `@${s.name}` : s.name)).join(", ");
  const free = (place: number) => run({ op: "table_free", id: table.id, place }, "Listo: el lugar es del primer teléfono que abra ese link.");
  const title = table.test ? "Mesa de prueba" : playing ? (table.paused ? "En pausa" : "Jugando") : "Esperando a que entren";
  /** Con qué código entra quien no tiene cuenta (cualquiera de sus turnos sirve). */
  const targetOf = (seat: Seat): CallTarget | null => {
    const code = queue.find((t) => t.customerId === seat.customerId)?.code ?? board.rows.find((r) => r.customerId === seat.customerId)?.plays.find((p) => p.status === "READY")?.code;
    return code ? { customerId: seat.customerId, name: seat.name, code, palmstreet: board.people.find((p) => p.id === seat.customerId)?.palmstreet ?? null } : null;
  };
  /** Ya tiene cómo entrar solo: su cuenta o el teléfono con el que escribió en el chat. */
  const knows = (seat: Seat) => {
    const person = board.people.find((p) => p.id === seat.customerId);
    return !person || person.hasAccount || person.byChat;
  };

  return (
    <StudioCard>
      <Steps now={playing ? 3 : 2} title={title}>
        <StudioButton size="sm" onClick={onWatch}>
          <Eye className="h-3.5 w-3.5" /> Ver
        </StudioButton>
        {inObs === null ? null : (
          <StudioButton size="sm" variant={inObs ? "gold" : "secondary"} disabled={busy} onClick={() => onObs(inObs ? null : table.id)}>
            <MonitorPlay className="h-3.5 w-3.5" /> {inObs ? "En OBS" : "Poner en OBS"}
          </StudioButton>
        )}
      </Steps>
      <div className="flex flex-col gap-4 px-4 pb-4">
        {table.error ? <StudioBanner tone="danger">{table.error}</StudioBanner> : null}
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-st-text">
          {playing ? (
            <>
              <StudioBadge tone={table.paused ? "warning" : "live"}>{table.paused ? "Pausa" : table.round ? `Ronda ${table.round}` : "Empezando"}</StudioBadge>
              {table.tiebreak ? <StudioBadge tone="gold">{table.tiebreak === 1 ? "Desempate" : `Desempate ${table.tiebreak}`}</StudioBadge> : null}
            </>
          ) : (
            <StudioBadge tone={here === table.seats.length ? "success" : "warning"}>{`${here} de ${table.seats.length} adentro`}</StudioBadge>
          )}
          {table.test ? <span className="text-xs text-st-subtle">No cuenta ni da Berries.</span> : null}
        </div>

        {table.test && !playing ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {table.seats.map((seat) => (
              <li key={seat.color} className="flex flex-col items-center gap-2 rounded-st-md border border-st-border p-3">
                <div className="rounded-st-sm bg-white p-1.5">
                  <QRCode value={`${window.location.origin}${seat.href}`} size={96} />
                </div>
                <span className="flex max-w-full items-center gap-1.5 text-[13px] font-medium text-st-ink">
                  <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: SEAT_COLORS[seat.color] }} />
                  {seat.avatarUrl ? <Avatar url={seat.avatarUrl} name={seat.name} size={20} /> : null}
                  <span className="truncate">{seat.name}</span>
                </span>
                <StudioButton size="sm" disabled={busy} onClick={() => onName(seat)}>
                  <Pencil className="h-3.5 w-3.5" /> {seat.name === testName(seat.color) ? "Elegir quién" : "Cambiar"}
                </StudioButton>
                {seat.here || seat.taken ? (
                  <div className="flex h-8 items-center">
                    <StudioBadge tone={seat.here ? "success" : "warning"}>{seat.here ? "Adentro" : "Se salió"}</StudioBadge>
                  </div>
                ) : (
                  <div className="flex gap-1">
                    <a href={seat.href!} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center rounded-st-sm border border-st-border bg-st-surface px-2.5 text-[13px] font-medium text-st-ink hover:bg-st-hover">
                      Abrir
                    </a>
                    <StudioIconButton label={`Copiar link de ${seat.name}`} onClick={() => void navigator.clipboard.writeText(`${window.location.origin}${seat.href}`)}>
                      <Copy className="h-4 w-4" />
                    </StudioIconButton>
                  </div>
                )}
                <StudioButton size="sm" variant={seat.taken ? "secondary" : "ghost"} disabled={busy} title="El link de antes deja de servir. Los demás lugares no cambian." onClick={() => onNewLink(seat)}>
                  <RefreshCw className="h-3.5 w-3.5" /> Link nuevo
                </StudioButton>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {(playing || table.test ? table.seats.map((s) => s.color) : Array.from({ length: max }, (_, i) => i)).map((color) => {
              const seat = table.seats.find((s) => s.color === color);
              if (!seat)
                return (
                  <SeatRow key={color} group={String(table.id)} color={color} who={null} locked={busy}>
                    <EmptySeat disabled={busy} onClick={() => onChoose(color)} />
                  </SeatRow>
                );
              const target = playing || seat.here || table.test ? null : targetOf(seat);
              const out = playing && seat.lives === 0;
              return (
                <SeatRow key={color} group={String(table.id)} color={color} who={seat} locked={playing || table.test || busy} className={cn(!playing && seat.here && "border-st-ok-line bg-st-ok-soft/40", out && "opacity-55")}>
                  <Avatar url={seat.avatarUrl} name={seat.name} size={32} />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <Name id={seat.customerId} name={seat.name} onOpen={onPerson} />
                    <span className={cn("truncate text-xs", seat.here ? "text-st-ok-ink" : "text-st-warn-ink")}>{out ? "Quedó fuera" : seat.here ? (playing ? "En juego" : "Ya entró") : playing ? "Se salió · puede volver" : seat.taken ? "Se salió · su lugar lo espera" : knows(seat) ? "No ha entrado" : "Sin cuenta"}</span>
                  </div>
                  {playing && seat.lives !== null ? (
                    <span className="flex shrink-0 gap-0.5" role="img" aria-label={seat.lives === 1 ? "Le queda 1 corazón" : `Le quedan ${seat.lives} corazones`}>
                      {Array.from({ length: table.lives }, (_, i) => (
                        <Heart key={i} className={cn("h-4 w-4", i < seat.lives! ? "fill-st-live-dot text-st-live-dot" : "text-st-border")} />
                      ))}
                    </span>
                  ) : null}
                  {playing && seat.taken && !out ? <FreeSeat name={seat.name} busy={busy} onClick={() => free(color)} /> : null}
                  {playing || table.test ? null : (
                    <div className="flex shrink-0 items-center">
                      {target ? (
                        <SendCode name={seat.name} account={knows(seat)} sent={seat.customerId !== null && sent.has(seat.customerId)} busy={busy} onClick={() => onCall(target)} />
                      ) : null}
                      {seat.taken ? <FreeSeat name={seat.name} busy={busy} onClick={() => free(color)} /> : null}
                      <StudioIconButton label={`Mover o cambiar a @${seat.name}`} disabled={busy} onClick={() => onChoose(color)}>
                        <ArrowLeftRight className="h-4 w-4" />
                      </StudioIconButton>
                      <StudioIconButton label={`Quitar a @${seat.name} de esta tanda: entra el que sigue`} disabled={busy} onClick={() => onSkip(color)}>
                        <X className="h-4 w-4" />
                      </StudioIconButton>
                    </div>
                  )}
                  {target ? <CopyInvite game={table.game} name={seat.name} code={target.code} className="w-full" /> : null}
                </SeatRow>
              );
            })}
          </ul>
        )}

        {table.test ? null : <Prizes table={table} busy={busy} onRemove={(prizeId) => run({ op: "table_prize", id: table.id, prizeId, add: false })} />}
        {playing ? null : <Rules board={board} game={table.game} />}

        {ending ? (
          <StudioBanner
            tone="warning"
            action={
              <span className="flex gap-1.5">
                <StudioButton size="sm" onClick={() => setEnding(false)}>
                  No
                </StudioButton>
                <StudioButton
                  size="sm"
                  variant="danger"
                  disabled={busy}
                  onClick={() => {
                    setEnding(false);
                    run({ op: "table_cancel", id: table.id }, table.test ? null : "Listo: nadie ganó y cada quien conserva su turno.");
                  }}
                >
                  {playing ? "Sí, terminar" : "Sí, cancelar"}
                </StudioButton>
              </span>
            }
          >
            {table.test ? "¿Cerrar la mesa de prueba?" : playing ? "¿Terminar ahora? Nadie gana y cada quien conserva su turno." : "¿Cancelar esta tanda? Cada quien conserva su turno y su lugar en la fila."}
          </StudioBanner>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {playing ? (
              <StudioButton variant={primary ? "primary" : "secondary"} className={BIG} disabled={busy} onClick={() => run({ op: "table_pause", id: table.id, stop: !table.paused })}>
                {table.paused ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />} {table.paused ? "Seguir" : "Pausar"}
              </StudioButton>
            ) : (
              <StudioButton variant={primary ? "primary" : "secondary"} className={BIG} disabled={busy || !here || inside < min} onClick={() => run({ op: "table_start", id: table.id })}>
                <Play className="h-5 w-5" /> {inside >= min && missing.length ? `Empezar con ${inside}` : "Empezar"}
              </StudioButton>
            )}
            {!playing && away.length ? <span className="text-xs font-semibold text-st-warn-ink">{away.length > 1 ? `${names(away)} se salieron un momento. Si empiezas, entran tarde.` : `${names(away)} se salió un momento. Si empiezas, entra tarde.`}</span> : null}
            {!playing && missing.length ? <span className="text-xs text-st-subtle">{inside < min ? `Se necesitan ${min} adentro.` : `Sin ${names(missing)}: conserva su turno.`}</span> : null}
            <div className="flex flex-wrap items-center gap-1 sm:ml-auto">
              {table.test ? null : (
                <StudioButton size="sm" variant="ghost" disabled={busy} onClick={onPrize}>
                  <Gift className="h-3.5 w-3.5" /> {table.prizes.length ? "Otro premio" : "Premio al 1.º"}
                </StudioButton>
              )}
              {playing && onNext && !table.test ? (
                <StudioButton size="sm" variant="ghost" onClick={onNext}>
                  <Users className="h-3.5 w-3.5" /> Preparar la siguiente
                </StudioButton>
              ) : null}
              <StudioButton size="sm" variant="danger-ghost" disabled={busy} onClick={() => setEnding(true)}>
                {playing ? "Terminar" : table.test ? "Cerrar" : "Cancelar tanda"}
              </StudioButton>
            </div>
          </div>
        )}
      </div>
    </StudioCard>
  );
}
