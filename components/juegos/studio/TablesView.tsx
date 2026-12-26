"use client";

import Link from "next/link";
import { useState } from "react";
import QRCode from "react-qr-code";
import { ArrowLeftRight, Copy, Eye, FlaskConical, Gift, Heart, KeyRound, MonitorPlay, Pause, Play, Plus, Send, SkipForward, Trophy, Users, X } from "lucide-react";
import { PrizePicker } from "@/components/juegos/studio/PrizePicker";
import { chestApi, score, sinceLabel } from "@/components/juegos/studio/shared";
import { Avatar } from "@/components/live-stream/ui";
import { StudioBadge, StudioBanner, StudioButton, StudioCard, StudioCardHeader, StudioEmpty, StudioIconButton } from "@/components/studio/ui";
import BaseDrawer from "@/components/ui/BaseDrawer";
import type { ChestBoard } from "@/lib/chests";
import { DICE_MODES, GAMES, SEAT_COLORS } from "@/lib/chests/rules";
import type { TablesBoard, Turn } from "@/lib/chests/tables";
import { customerHref } from "@/lib/customers/links";
import { cn } from "@/lib/utils";

/**
 * Las tandas de un juego de varios (dueño 2026-12-25: «separa todo súper bien, que sea muy fácil a la hora del stream»). Un paso a la vez y
 * un solo botón grande en cada uno:
 *   1 Elegir       los primeros de la fila ya vienen puestos; se cambia a quien sea → «Darles acceso»
 *   2 Que entren   quién ya está adentro, código para quien no tiene cuenta, cambiar lugares → «Empezar»
 *   3 Jugar        ronda y corazones → «Pausar» / «Seguir», terminar sin ganador. Aquí ya nadie cambia de lugar.
 */

type Table = TablesBoard["tables"][number];
type Seat = Table["seats"][number];
type Act = (run: () => Promise<string | null>) => Promise<void>;
type Run = (body: Record<string, unknown>, text?: string | null) => void;
/** A quién avisarle que le toca. */
export type CallTarget = { name: string; code: string; palmstreet: Turn["palmstreet"] };

const LEVEL = ["", "VIP", "Yonko", "Rey"];
const BIG = "h-12 px-6 text-base max-sm:w-full";
const turnNote = (turn: Turn) =>
  [LEVEL[turn.level], turn.fichas === 1 ? "1 ficha" : `${turn.fichas} fichas`, turn.seated ? "está jugando" : "", turn.played ? `ya jugó ${turn.played === 1 ? "1 vez" : `${turn.played} veces`}` : "", turn.hasAccount ? "" : "sin cuenta"].filter(Boolean).join(" · ");

export function TablesView({
  board,
  tables,
  on,
  busy,
  act,
  onAirTable,
  onObs,
  onWatch,
  onCall,
}: {
  board: ChestBoard;
  tables: TablesBoard;
  /** Las compras están dando ficha de este juego: el botón grande es el de la tanda, no el de prender. */
  on: boolean;
  busy: boolean;
  act: Act;
  /** La mesa que está en OBS; undefined = no hay overlay configurado. */
  onAirTable: number | null | undefined;
  onObs: (tableId: number | null) => void;
  onWatch: (title: string, src: string) => void;
  onCall: (target: CallTarget) => void;
}) {
  const [prizeFor, setPrizeFor] = useState<Table | null>(null);
  /** Lugares elegidos a mano (null = los primeros de la fila). */
  const [picked, setPicked] = useState<(number | null)[] | null>(null);
  const [preparing, setPreparing] = useState(false);
  /** Qué lugar se está llenando: uno de la tanda que se arma, o uno de una mesa que espera. */
  const [choosing, setChoosing] = useState<{ slot: number; table?: Table; out?: Seat } | null>(null);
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

  const slots = Array.from({ length: max }, (_, i) => queue.find((t) => t.customerId === (picked ? picked[i] : queue[i]?.customerId)) ?? null);
  const setSlot = (i: number, id: number | null) => setPicked(slots.map((t, k) => (k === i ? id : (t?.customerId ?? null))));
  const taken = choosing?.table ? choosing.table.seats.map((s) => s.customerId) : slots.map((t) => t?.customerId ?? null);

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
      primary={on && !table.test}
      inObs={onAirTable === undefined ? null : onAirTable === table.id}
      onObs={onObs}
      onWatch={() => onWatch(table.test ? "Mesa de prueba" : "Tanda en vivo", table.watch)}
      onPrize={() => setPrizeFor(table)}
      onCall={onCall}
      onChoose={(out) => setChoosing({ slot: 0, table, out })}
      onNext={waiting || preparing ? undefined : () => setPreparing(true)}
      run={run}
    />
  );

  return (
    <div className="grid items-start gap-[18px] xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-[18px]">
        {done[0] && !real.length ? <Winner table={done[0]} busy={busy} onPrize={() => setPrizeFor(done[0])} /> : null}
        {real.map(card)}
        {picking ? (
          <StudioCard>
            <Steps now={1} title="Siguiente tanda" />
            <div className="flex flex-col gap-4 px-4 pb-4">
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {slots.map((turn, i) =>
                  turn ? (
                    <li key={i} className="flex min-h-[60px] items-center gap-2.5 rounded-st-md border border-st-border px-3 py-2">
                      <i className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: SEAT_COLORS[i] }} />
                      <Avatar url={turn.avatarUrl} name={turn.name} size={32} />
                      <div className="flex min-w-0 flex-1 flex-col">
                        <Name id={turn.customerId} name={turn.name} />
                        <span className="truncate text-xs text-st-subtle">{turnNote(turn)}</span>
                      </div>
                      <StudioIconButton label={`Cambiar a @${turn.name}`} onClick={() => setChoosing({ slot: i })}>
                        <ArrowLeftRight className="h-4 w-4" />
                      </StudioIconButton>
                      <StudioIconButton label={`Quitar a @${turn.name}`} onClick={() => setSlot(i, null)}>
                        <X className="h-4 w-4" />
                      </StudioIconButton>
                    </li>
                  ) : (
                    <li key={i}>
                      <EmptySeat disabled={queue.length <= slots.filter(Boolean).length} onClick={() => setChoosing({ slot: i })} />
                    </li>
                  ),
                )}
              </ul>
              <Rules board={board} />
              <div className="flex flex-wrap items-center gap-2">
                <StudioButton
                  variant={on ? "primary" : "secondary"}
                  className={BIG}
                  disabled={busy || !tables.online || slots.filter(Boolean).length < min}
                  onClick={() => {
                    run({ op: "table_call", game, customerIds: slots.flatMap((t) => (t ? [t.customerId] : [])) });
                    setPicked(null);
                    setPreparing(false);
                  }}
                >
                  <KeyRound className="h-5 w-5" /> Darles acceso
                </StudioButton>
                {picked ? (
                  <StudioButton variant="ghost" onClick={() => setPicked(null)}>
                    Volver al orden de la fila
                  </StudioButton>
                ) : null}
                <p className="min-w-[200px] flex-1 text-xs text-st-subtle">
                  {!tables.online ? (
                    <b className="text-st-warn-ink">Se juega solo durante el live. Para practicar usa «Probar».</b>
                  ) : queue.length < min ? (
                    <b className="text-st-warn-ink">Faltan personas con ficha: se necesitan {min}.</b>
                  ) : (
                    "Con cuenta les sale «¡Te toca!» y entran directo. A quien no tiene cuenta le mandas su código en el siguiente paso."
                  )}
                </p>
              </div>
            </div>
          </StudioCard>
        ) : null}

        {test ? card(test) : null}

        {done.length ? (
          <StudioCard>
            <StudioCardHeader title={`Tandas jugadas · ${done.length}`} />
            <div className="divide-y divide-st-border-soft">
              {done.map((table) => (
                <div key={table.id} className="flex flex-col gap-2 px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="whitespace-nowrap text-xs text-st-subtle">Empezó a {sinceLabel(table.at).replace(/^el /, "")}</span>
                    <StudioButton size="sm" variant="ghost" onClick={() => setPrizeFor(table)}>
                      <Gift className="h-3.5 w-3.5" /> Dar premio a @{table.seats[0]?.name}
                    </StudioButton>
                  </div>
                  <ol className="grid gap-x-5 gap-y-1.5 sm:grid-cols-2">
                    {table.seats.map((seat) => (
                      <li key={seat.color} className="flex items-center gap-2 text-sm">
                        <span className={cn("w-4 shrink-0 font-semibold tabular-nums", seat.place === 1 ? "text-st-gold-ink" : "text-st-subtle")}>{seat.place}</span>
                        <Avatar url={seat.avatarUrl} name={seat.name} size={24} />
                        <Name id={seat.customerId} name={seat.name} />
                        <span className="ml-auto shrink-0 text-xs tabular-nums text-st-subtle">
                          {score(game, seat.score)}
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
          <StudioCardHeader title={`Fila · ${queue.length}`} description={queue.length ? "La de las compras; quien ya jugó va detrás." : undefined} />
          {queue.length ? (
            <ol className="max-h-[560px] divide-y divide-st-border-soft overflow-y-auto">
              {queue.map((turn, i) => (
                <QueueRow key={turn.customerId} turn={turn} at={i + 1} marked={picking && slots.some((t) => t?.customerId === turn.customerId)}>
                  {turn.hasAccount ? null : (
                    <StudioIconButton label={`Mandarle su código a @${turn.name}`} disabled={busy} onClick={() => onCall(turn)}>
                      <Send className="h-4 w-4" />
                    </StudioIconButton>
                  )}
                </QueueRow>
              ))}
            </ol>
          ) : (
            <StudioEmpty icon={Users} title="Nadie en la fila" description="Cada sobre que compren da 1 ficha y los forma aquí." />
          )}
        </StudioCard>
        {test ? null : (
          <StudioButton disabled={busy} onClick={() => run({ op: "table_test", game }, "Lista la mesa de prueba: abre un código en cada teléfono.")}>
            <FlaskConical className="h-4 w-4" /> Probar sin gastar fichas
          </StudioButton>
        )}
      </div>

      <Choose
        open={choosing !== null}
        title={choosing?.out ? `¿Quién entra por @${choosing.out.name}?` : "¿Quién entra?"}
        queue={queue.filter((t) => !taken.includes(t.customerId))}
        busy={busy}
        onClose={() => setChoosing(null)}
        onPick={(turn) => {
          if (choosing?.table) run({ op: "table_seat", id: choosing.table.id, customerId: turn.customerId, outId: choosing.out?.customerId ?? null });
          else if (choosing) setSlot(choosing.slot, turn.customerId);
          setChoosing(null);
        }}
      />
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
function Rules({ board }: { board: ChestBoard }) {
  if (board.game !== "dice") return null;
  const { mode, lives, auto } = board.settings.options.dice;
  return (
    <p className="text-[13px] text-st-text">
      <b className="font-semibold text-st-ink">{DICE_MODES.find((m) => m.value === mode)?.label}</b> · {lives === 1 ? "1 corazón" : `${lives} corazones`} · {auto ? "empieza sola al estar todos" : "la empiezas tú"} ·{" "}
      <Link href="/studio/juegos/reglas" className="font-semibold text-st-ink underline underline-offset-2">
        Cambiar reglas
      </Link>
    </p>
  );
}

function QueueRow({ turn, at, marked, children }: { turn: Turn; at: number; marked?: boolean; children?: React.ReactNode }) {
  return (
    <li className={cn("flex items-center gap-2.5 px-4 py-2.5", marked && "bg-st-gold/[0.07]")}>
      <span className="w-5 shrink-0 text-sm font-semibold tabular-nums text-st-subtle">{at}</span>
      <Avatar url={turn.avatarUrl} name={turn.name} size={28} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Name id={turn.customerId} name={turn.name} />
        <span className="truncate text-xs text-st-subtle">{turnNote(turn)}</span>
      </div>
      {children}
    </li>
  );
}

function Choose({ open, title, queue, busy, onPick, onClose }: { open: boolean; title: string; queue: Turn[]; busy: boolean; onPick: (turn: Turn) => void; onClose: () => void }) {
  return (
    <BaseDrawer isOpen={open} onClose={onClose} desktopModal desktopMaxWidth="max-w-md">
      <div className="flex max-h-[80vh] flex-col gap-2 overflow-y-auto py-5">
        <div className="flex items-start justify-between gap-3 px-5">
          <h2 className="text-lg font-semibold text-st-ink">{title}</h2>
          <StudioIconButton label="Cerrar" onClick={onClose}>
            <X className="h-4 w-4" />
          </StudioIconButton>
        </div>
        {queue.length ? (
          <ol className="divide-y divide-st-border-soft">
            {queue.map((turn, i) => (
              <QueueRow key={turn.customerId} turn={turn} at={i + 1}>
                <StudioButton size="sm" disabled={busy} onClick={() => onPick(turn)}>
                  Elegir
                </StudioButton>
              </QueueRow>
            ))}
          </ol>
        ) : (
          <StudioEmpty icon={Users} title="No hay nadie más con ficha" description="Aquí salen todos los de la fila que no están en esta tanda." />
        )}
      </div>
    </BaseDrawer>
  );
}

function EmptySeat({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex min-h-[60px] w-full items-center justify-center gap-1.5 rounded-st-md border border-dashed border-st-border px-3 py-2 text-sm font-medium text-st-subtle transition-colors enabled:hover:border-st-gold enabled:hover:text-st-ink"
    >
      {disabled ? "Lugar libre" : <><Plus className="h-4 w-4" /> Agregar a alguien</>}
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

function Name({ id, name }: { id: number | null; name: string }) {
  return id ? (
    <Link href={customerHref(id)} className="min-w-0 truncate text-sm font-medium text-st-ink hover:underline">
      @{name}
    </Link>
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
  onChoose,
  onNext,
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
  onChoose: (out?: Seat) => void;
  onNext?: () => void;
  run: Run;
}) {
  const [ending, setEnding] = useState(false);
  const playing = table.status === "PLAYING";
  const here = table.seats.filter((s) => s.here).length;
  const missing = table.seats.filter((s) => !s.here);
  const title = table.test ? "Mesa de prueba" : playing ? (table.paused ? "En pausa" : "Jugando") : "Esperando a que entren";
  /** Con qué código entra quien no tiene cuenta (cualquiera de sus fichas sirve). */
  const targetOf = (seat: Seat): CallTarget | null => {
    const code = board.rows.find((r) => r.customerId === seat.customerId)?.plays.find((p) => p.status === "READY")?.code;
    return code ? { name: seat.name, code, palmstreet: board.people.find((p) => p.id === seat.customerId)?.palmstreet ?? null } : null;
  };
  const hasAccount = (seat: Seat) => board.people.find((p) => p.id === seat.customerId)?.hasAccount !== false;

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
          {table.test ? <span className="text-xs text-st-subtle">No gasta fichas ni da Berries.</span> : null}
        </div>

        {table.test && !playing ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {table.seats.map((seat) => (
              <li key={seat.color} className="flex flex-col items-center gap-2 rounded-st-md border border-st-border p-3">
                <div className="rounded-st-sm bg-white p-1.5">
                  <QRCode value={`${window.location.origin}${seat.href}`} size={96} />
                </div>
                <span className="flex items-center gap-1.5 text-[13px] font-medium text-st-ink">
                  <i className="h-2.5 w-2.5 rounded-full" style={{ background: SEAT_COLORS[seat.color] }} /> {seat.name}
                </span>
                {seat.here ? (
                  <StudioBadge tone="success">Adentro</StudioBadge>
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
              </li>
            ))}
          </ul>
        ) : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {table.seats.map((seat) => {
              const target = playing || seat.here || table.test ? null : targetOf(seat);
              const out = playing && seat.lives === 0;
              return (
                <li key={seat.color} className={cn("flex min-h-[60px] flex-wrap items-center gap-2.5 rounded-st-md border px-3 py-2", !playing && seat.here ? "border-st-ok-line bg-st-ok-soft/40" : "border-st-border", out && "opacity-55")}>
                  <i className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: SEAT_COLORS[seat.color] }} />
                  <Avatar url={seat.avatarUrl} name={seat.name} size={32} />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <Name id={seat.customerId} name={seat.name} />
                    <span className={cn("text-xs", seat.here ? "text-st-ok-ink" : "text-st-warn-ink")}>{out ? "Quedó fuera" : seat.here ? (playing ? "En juego" : "Ya entró") : playing ? "Se desconectó" : hasAccount(seat) ? "No ha entrado" : "Sin cuenta"}</span>
                  </div>
                  {playing && seat.lives !== null ? (
                    <span className="flex shrink-0 gap-0.5" role="img" aria-label={seat.lives === 1 ? "Le queda 1 corazón" : `Le quedan ${seat.lives} corazones`}>
                      {Array.from({ length: table.lives }, (_, i) => (
                        <Heart key={i} className={cn("h-4 w-4", i < seat.lives! ? "fill-st-live-dot text-st-live-dot" : "text-st-border")} />
                      ))}
                    </span>
                  ) : null}
                  {playing || table.test ? null : (
                    <div className="flex shrink-0 items-center">
                      {target ? (
                        <StudioButton size="sm" variant={hasAccount(seat) ? "ghost" : "gold"} title={hasAccount(seat) ? "Le escribe por su chat de Palmstreet" : "Con su código entra directo a su lugar"} disabled={busy} onClick={() => onCall(target)}>
                          <Send className="h-3.5 w-3.5" /> {hasAccount(seat) ? "Avisarle" : "Mandar código"}
                        </StudioButton>
                      ) : null}
                      {queue.length && !seat.here ? (
                        <StudioIconButton label={`Que pase el siguiente en lugar de @${seat.name}`} disabled={busy} onClick={() => run({ op: "table_skip", id: table.id, customerId: seat.customerId })}>
                          <SkipForward className="h-4 w-4" />
                        </StudioIconButton>
                      ) : null}
                      <StudioIconButton label={`Cambiar a @${seat.name}`} disabled={busy} onClick={() => onChoose(seat)}>
                        <ArrowLeftRight className="h-4 w-4" />
                      </StudioIconButton>
                    </div>
                  )}
                </li>
              );
            })}
            {!playing && !table.test && table.seats.length < max ? (
              <li>
                <EmptySeat disabled={busy || !queue.length} onClick={() => onChoose()} />
              </li>
            ) : null}
          </ul>
        )}

        {table.test ? null : <Prizes table={table} busy={busy} onRemove={(prizeId) => run({ op: "table_prize", id: table.id, prizeId, add: false })} />}
        {playing ? null : <Rules board={board} />}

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
                    run({ op: "table_cancel", id: table.id }, table.test ? null : "Listo: nadie ganó y cada quien conserva su ficha.");
                  }}
                >
                  {playing ? "Sí, terminar" : "Sí, cancelar"}
                </StudioButton>
              </span>
            }
          >
            {table.test ? "¿Cerrar la mesa de prueba?" : playing ? "¿Terminar ahora? Nadie gana y cada quien conserva su ficha." : "¿Cancelar esta tanda? Cada quien conserva su ficha y su lugar en la fila."}
          </StudioBanner>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {playing ? (
              <StudioButton variant={primary ? "primary" : "secondary"} className={BIG} disabled={busy} onClick={() => run({ op: "table_pause", id: table.id, stop: !table.paused })}>
                {table.paused ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />} {table.paused ? "Seguir" : "Pausar"}
              </StudioButton>
            ) : (
              <StudioButton variant={primary ? "primary" : "secondary"} className={BIG} disabled={busy || here < min} onClick={() => run({ op: "table_start", id: table.id })}>
                <Play className="h-5 w-5" /> {here >= min && missing.length ? `Empezar con ${here}` : "Empezar"}
              </StudioButton>
            )}
            {!playing && missing.length ? (
              <span className="text-xs text-st-subtle">{here < min ? `Se necesitan ${min} adentro.` : `Sin ${missing.map((s) => (s.customerId ? `@${s.name}` : s.name)).join(", ")}: conserva su ficha.`}</span>
            ) : null}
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
