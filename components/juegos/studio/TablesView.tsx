"use client";

import Link from "next/link";
import { useState } from "react";
import QRCode from "react-qr-code";
import { Copy, Eye, FlaskConical, Gift, MonitorPlay, Play, Send, UserX, Users, X } from "lucide-react";
import { PrizePicker } from "@/components/juegos/studio/PrizePicker";
import { chestApi, score, sinceLabel } from "@/components/juegos/studio/shared";
import { Avatar } from "@/components/live-stream/ui";
import { StudioBadge, StudioBanner, StudioButton, StudioCard, StudioCardHeader, StudioEmpty, StudioIconButton } from "@/components/studio/ui";
import type { ChestBoard } from "@/lib/chests";
import { GAMES, SEAT_COLORS } from "@/lib/chests/rules";
import type { TablesBoard, Turn } from "@/lib/chests/tables";
import { customerHref } from "@/lib/customers/links";
import { cn } from "@/lib/utils";

/**
 * Las mesas de un juego de varios (dueño 2026-12-25): la fila (la misma de las compras), «Llamar mesa», quién ya entró, cambiar a quien no
 * llegó, el premio del primer lugar y las mesas que ya se jugaron en este live.
 */

type Table = TablesBoard["tables"][number];
type Act = (run: () => Promise<string | null>) => Promise<void>;
/** A quién avisarle que le toca. */
export type CallTarget = { name: string; code: string; palmstreet: Turn["palmstreet"] };

const LEVEL = ["", "VIP", "Yonko", "Rey"];

export function TablesView({
  board,
  tables,
  busy,
  act,
  onAirTable,
  onObs,
  onWatch,
  onCall,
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
}) {
  const [prizeFor, setPrizeFor] = useState<Table | null>(null);
  const game = board.game;
  const max = GAMES[game].table?.max ?? 4;
  const min = GAMES[game].table?.min ?? 2;
  const waiting = tables.tables.find((t) => t.status === "WAITING" && !t.test);
  const open = tables.tables.filter((t) => t.status !== "DONE").sort((a, b) => a.id - b.id);
  const done = tables.tables.filter((t) => t.status === "DONE" && !t.test);
  const run = (body: Record<string, unknown>, text: string | null = null) => void act(async () => (await chestApi("", body), text));
  const { queue } = tables;
  const canCall = tables.ready && tables.online && !waiting && queue.length >= min;
  const why = !tables.online ? "Se juega solo durante el live." : waiting ? "Ya hay una mesa esperando a sus jugadores." : queue.length < min ? `Faltan personas con ficha: se necesitan ${min}.` : null;

  if (!tables.ready)
    return <StudioBanner tone="warning">Falta conectar las mesas: hay que desplegar el servicio «ohara-juegos» y poner JUEGOS_URL en Vercel.</StudioBanner>;

  return (
    <div className="grid items-start gap-[18px] xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-[18px]">
        <StudioCard>
          <StudioCardHeader
            title="Mesa"
            actions={
              <>
                <StudioButton disabled={busy} onClick={() => run({ op: "table_test", game }, "Mesa de prueba lista: abre un link en cada teléfono.")}>
                  <FlaskConical className="h-4 w-4" /> <span><span className="max-sm:hidden">Mesa de prueba</span><span className="sm:hidden">Prueba</span></span>
                </StudioButton>
                <StudioButton variant="primary" disabled={busy || !canCall} title={why ?? undefined} onClick={() => run({ op: "table_call", game })}>
                  <Users className="h-4 w-4" /> Llamar mesa
                </StudioButton>
              </>
            }
          />
          {open.length ? (
            <div className="divide-y divide-st-border-soft">
              {open.map((table) => (
                <OpenTable
                  key={table.id}
                  table={table}
                  board={board}
                  min={min}
                  max={max}
                  busy={busy}
                  inObs={onAirTable === undefined || table.test ? null : onAirTable === table.id}
                  onObs={onObs}
                  onWatch={() => onWatch(table.test ? "Mesa de prueba" : "Mesa en vivo", table.watch)}
                  onPrize={() => setPrizeFor(table)}
                  onCall={onCall}
                  run={run}
                />
              ))}
            </div>
          ) : (
            <StudioEmpty icon={Users} title="No hay mesa abierta" description={why ?? `«Llamar mesa» sienta a los primeros ${max} de la fila y les sale «¡Te toca!» en oharatcg.com/juegos.`} />
          )}
        </StudioCard>

        {done.length ? (
          <StudioCard>
            <StudioCardHeader title="Mesas jugadas" />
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

      <StudioCard>
        <StudioCardHeader title={`Fila · ${queue.length}`} description={queue.length ? "La de las compras; quien ya jugó va detrás." : undefined} />
        {queue.length ? (
          <ol className="max-h-[560px] divide-y divide-st-border-soft overflow-y-auto">
            {queue.map((turn, i) => (
              <li key={turn.customerId} className={cn("flex items-center gap-2.5 px-4 py-2.5", i < max && !waiting && "bg-st-gold/[0.07]")}>
                <span className="w-5 shrink-0 text-sm font-semibold tabular-nums text-st-subtle">{i + 1}</span>
                <Avatar url={turn.avatarUrl} name={turn.name} size={28} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <Name id={turn.customerId} name={turn.name} />
                  <span className="truncate text-xs text-st-subtle">
                    {[LEVEL[turn.level], turn.fichas === 1 ? "1 ficha" : `${turn.fichas} fichas`, turn.seated ? "está en la mesa" : "", turn.played ? `ya jugó ${turn.played === 1 ? "1 vez" : `${turn.played} veces`}` : "", turn.hasAccount ? "" : "sin cuenta"].filter(Boolean).join(" · ")}
                  </span>
                </div>
                {turn.hasAccount ? null : (
                  <StudioIconButton label={`Mandarle su código a @${turn.name}`} disabled={busy} onClick={() => onCall(turn)}>
                    <Send className="h-4 w-4" />
                  </StudioIconButton>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <StudioEmpty icon={Users} title="Nadie en la fila" description="Cada sobre que compren da 1 ficha y los forma aquí." />
        )}
      </StudioCard>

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
  min,
  max,
  busy,
  inObs,
  onObs,
  onWatch,
  onPrize,
  onCall,
  run,
}: {
  table: Table;
  board: ChestBoard;
  min: number;
  max: number;
  busy: boolean;
  inObs: boolean | null;
  onObs: (tableId: number | null) => void;
  onWatch: () => void;
  onPrize: () => void;
  onCall: (target: CallTarget) => void;
  run: (body: Record<string, unknown>, text?: string | null) => void;
}) {
  const playing = table.status === "PLAYING";
  const here = table.seats.filter((s) => s.here).length;
  /** Con qué código entra quien no tiene cuenta (cualquiera de sus fichas sirve). */
  const targetOf = (seat: Table["seats"][number]): CallTarget | null => {
    const code = board.rows.find((r) => r.customerId === seat.customerId)?.plays.find((p) => p.status === "READY")?.code;
    return code ? { name: seat.name, code, palmstreet: board.people.find((p) => p.id === seat.customerId)?.palmstreet ?? null } : null;
  };
  return (
    <div className="flex flex-col gap-3 px-4 py-3.5">
      <div className="flex flex-wrap items-center gap-2">
        {playing ? <StudioBadge tone="live">Jugando</StudioBadge> : <StudioBadge tone={here === table.seats.length ? "success" : "warning"}>{`${here} de ${table.seats.length} adentro`}</StudioBadge>}
        {table.test ? <StudioBadge tone="neutral">Prueba: no gasta fichas ni da nada</StudioBadge> : null}
        <div className="ml-auto flex items-center gap-1.5">
          <StudioButton size="sm" onClick={onWatch}>
            <Eye className="h-3.5 w-3.5" /> Ver
          </StudioButton>
          {inObs === null ? null : (
            <StudioButton size="sm" variant={inObs ? "gold" : "secondary"} disabled={busy} onClick={() => onObs(inObs ? null : table.id)}>
              <MonitorPlay className="h-3.5 w-3.5" /> {inObs ? "En OBS" : "Poner en OBS"}
            </StudioButton>
          )}
        </div>
      </div>
      {table.error ? <StudioBanner tone="danger">{table.error}</StudioBanner> : null}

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
        <ul className="grid gap-2 sm:grid-cols-2">
          {table.seats.map((seat) => {
            const target = playing || seat.here || table.test ? null : targetOf(seat);
            return (
              <li key={seat.color} className="flex items-center gap-2.5 rounded-st-md border border-st-border px-3 py-2">
                <i className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: SEAT_COLORS[seat.color] }} />
                <Avatar url={seat.avatarUrl} name={seat.name} size={28} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <Name id={seat.customerId} name={seat.name} />
                  <span className={cn("text-xs", seat.here ? "text-st-ok-ink" : "text-st-warn-ink")}>{seat.here ? "Adentro" : playing ? "Se desconectó" : "No ha entrado"}</span>
                </div>
                {target ? (
                  <StudioIconButton label={`Avisarle a @${seat.name}`} disabled={busy} onClick={() => onCall(target)}>
                    <Send className="h-4 w-4" />
                  </StudioIconButton>
                ) : null}
                {!playing && !seat.here && seat.customerId ? (
                  <StudioIconButton label={`Que pase el siguiente en lugar de @${seat.name}`} disabled={busy} onClick={() => run({ op: "table_skip", id: table.id, customerId: seat.customerId })}>
                    <UserX className="h-4 w-4" />
                  </StudioIconButton>
                ) : null}
              </li>
            );
          })}
          {!playing && !table.test && table.seats.length < max ? <li className="flex items-center rounded-st-md border border-dashed border-st-border px-3 py-2 text-xs text-st-subtle">Lugar libre: entra solo el siguiente que compre.</li> : null}
        </ul>
      )}

      {table.test ? null : <Prizes table={table} busy={busy} onRemove={(prizeId) => run({ op: "table_prize", id: table.id, prizeId, add: false })} />}
      {playing ? null : (
        <div className="flex flex-wrap items-center gap-1.5">
          {table.test ? null : (
            <StudioButton size="sm" disabled={busy} onClick={onPrize}>
              <Gift className="h-3.5 w-3.5" /> {table.prizes.length ? "Agregar otro premio" : "Poner premio al 1.º"}
            </StudioButton>
          )}
          {here >= min ? (
            <StudioButton size="sm" disabled={busy} onClick={() => run({ op: "table_start", id: table.id })}>
              <Play className="h-3.5 w-3.5" /> {here < table.seats.length ? `Empezar con ${here}` : "Empezar ya"}
            </StudioButton>
          ) : null}
          <StudioButton size="sm" variant="danger-ghost" className="ml-auto" disabled={busy} onClick={() => run({ op: "table_cancel", id: table.id }, table.test ? null : "Mesa cancelada: cada quien conserva su ficha.")}>
            Cancelar mesa
          </StudioButton>
        </div>
      )}
    </div>
  );
}
