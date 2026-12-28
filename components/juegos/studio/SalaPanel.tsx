"use client";

import { useState } from "react";
import { ArrowUp, Check, ChevronRight, DoorOpen, Eye, Gift, Megaphone, Pause, Play, Plus, SkipForward, Square, Trophy, X, Zap } from "lucide-react";
import { MesaDrawer } from "@/components/juegos/studio/MesaDrawer";
import { PersonDrawer } from "@/components/juegos/studio/PersonDrawer";
import { PrizePicker } from "@/components/juegos/studio/PrizePicker";
import { QuickDrawer } from "@/components/juegos/studio/QuickDrawer";
import { LEVELS, chestApi, errorText, fichasLabel, score } from "@/components/juegos/studio/shared";
import type { SalaState } from "@/components/juegos/studio/useSalaBoard";
import { Avatar } from "@/components/live-stream/ui";
import { STUDIO_FOCUS, StudioAlerts, StudioBadge, StudioBanner, StudioButton, StudioCard, StudioIconButton } from "@/components/studio/ui";
import type { PrizeGroup } from "@/lib/chests/prizes";
import { GAMES, SALA_URL, SEAT_COLORS, isTableGame, levelName } from "@/lib/chests/rules";
import type { MesaView, NextMesa, SalaBoard, Turn } from "@/lib/chests/sala";
import { cn } from "@/lib/utils";

/**
 * La sala de juegos para manejarla en pleno live (dueño 2026-12-27: «que todo sea muy fácil de usar, estaré en stream»): la mesa de ahorita con
 * UN botón que va cambiando, juego rápido, las que siguen y la fila. La misma en En vivo (columna de la derecha) y, `wide`, en Juegos → Sala.
 */
const BIG = "h-14 w-full text-base";
const FIRST = 12;
/** El resultado de la última mesa se queda un rato, para darle su premio. */
const RESULT_MS = 10 * 60_000;

export function SalaPanel({ sala, wide = false }: { sala: SalaState; wide?: boolean }) {
  const { board, error, notice, busy, act, setNotice, setError } = sala;
  const [quick, setQuick] = useState<{ who: number | null } | null>(null);
  const [mesa, setMesa] = useState<NextMesa | "new" | null>(null);
  const [person, setPerson] = useState<number | null>(null);
  const [prize, setPrize] = useState<{ table: MesaView; stock: PrizeGroup[] } | null>(null);
  if (!board) return error ? <StudioBanner tone="danger">{error}</StudioBanner> : <div className="h-48 animate-pulse rounded-st-lg bg-st-muted" />;

  const now = board.playing[0] ?? board.waiting[0] ?? null;
  const waiting = board.waiting.filter((t) => t !== now);
  const last = board.last && Date.now() - Date.parse(board.last.endedAt ?? "") < RESULT_MS ? board.last : null;
  const inside = board.line.filter((t) => t.here === "here").length;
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
      {notice ? (
        <StudioBanner
          tone="success"
          onDismiss={() => setNotice(null)}
          action={
            notice.undo ? (
              <StudioButton size="sm" disabled={busy} onClick={() => void act(notice.undo!)}>
                Deshacer
              </StudioButton>
            ) : undefined
          }
        >
          {notice.text}
        </StudioBanner>
      ) : null}
      {last ? <Result key={last.id} table={last} busy={busy} onPerson={setPerson} onPrize={() => void pickPrize(last)} /> : null}
      {now ? (
        <NowCard key={now.id} table={now} sala={sala} onPerson={setPerson} onPrize={() => void pickPrize(now)} />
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
            <StudioButton variant="primary" className={BIG} onClick={() => setMesa("new")}>
              <Plus className="h-5 w-5" /> Agregar mesa
            </StudioButton>
          )}
        </StudioCard>
      )}
      <StudioButton size="lg" className="h-11 w-full" onClick={() => setQuick({ who: null })}>
        <Zap className="h-4 w-4 text-st-gold-ink" /> Juego rápido
      </StudioButton>

      {waiting.length || board.next.length ? (
        <StudioCard>
          <Heading title="Siguen" />
          <ul className="divide-y divide-st-border-soft">
            {waiting.map((t) => (
              <MesaRow key={t.ref} number={t.number} game={t.game} size={t.size} level={t.level} tag={t.mode === "fila" ? null : "Juego rápido"} people={t.seats} onPerson={setPerson}>
                <StudioIconButton label={`Quitar la Mesa ${t.number}`} disabled={busy} onClick={() => void act({ op: "table_end", id: t.id }, { text: `Se quitó la Mesa ${t.number}. Nadie perdió su ficha.` })}>
                  <X className="h-4 w-4" />
                </StudioIconButton>
              </MesaRow>
            ))}
            {board.next.map((m) => (
              <MesaRow key={m.id} number={m.number} game={m.game} size={m.size} level={m.level} tag={null} people={m.people} onOpen={() => setMesa(m)} onPerson={setPerson}>
                <StudioIconButton label={`Que siga la Mesa ${m.number}`} title="Que siga esta" variant="secondary" disabled={busy} onClick={() => void act({ op: "mesa_first", id: m.id })}>
                  <ArrowUp className="h-4 w-4" />
                </StudioIconButton>
              </MesaRow>
            ))}
          </ul>
          <button type="button" onClick={() => setMesa("new")} className={cn("flex h-11 w-full items-center justify-center gap-1.5 border-t border-st-border-soft text-[13px] font-semibold text-st-ink hover:bg-st-hover", STUDIO_FOCUS)}>
            <Plus className="h-4 w-4" /> Agregar mesa
          </button>
        </StudioCard>
      ) : null}
    </div>
  );

  const side = (
    <div className="flex min-w-0 flex-col gap-3">
      <Line board={board} inside={inside} wide={wide} onPerson={setPerson} />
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
      <div className={cn("grid items-start gap-3", wide && "gap-[18px] lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]")}>
        {main}
        {side}
      </div>
      <QuickDrawer open={quick !== null} who={quick?.who ?? null} sala={sala} onClose={() => setQuick(null)} />
      <MesaDrawer target={mesa} sala={sala} onClose={() => setMesa(null)} />
      <PersonDrawer
        id={person}
        sala={sala}
        onClose={() => setPerson(null)}
        onQuick={(who) => {
          setPerson(null);
          setQuick({ who });
        }}
      />
      <PrizePicker
        title={prize ? `Premio para ${prize.table.status === "DONE" ? "quien ganó" : "el 1.er lugar"} · Mesa ${prize.table.number}` : null}
        stock={prize?.stock ?? []}
        busy={busy}
        onClose={() => setPrize(null)}
        onPick={(prizeId) => {
          const table = prize!.table;
          setPrize(null);
          void act({ op: "table_prize", id: table.id, prizeId, add: true }, { text: table.status === "DONE" ? "Listo: ya está en Pedidos → Empaque a su nombre." : "Premio puesto." });
        }}
      />
    </>
  );
}

const Heading = ({ title, note }: { title: string; note?: string }) => (
  <div className="flex items-baseline justify-between gap-3 border-b border-st-border-soft px-4 py-2.5">
    <h2 className="text-sm font-semibold text-st-ink">{title}</h2>
    {note ? <span className="text-xs text-st-subtle">{note}</span> : null}
  </div>
);

const sizeOf = (size: number) => (size === 1 ? "1 persona" : size === 2 ? "1 vs 1" : `${size} personas`);

/** La mesa de ahorita: quién está listo y el botón grande. */
function NowCard({ table, sala, onPerson, onPrize }: { table: MesaView; sala: SalaState; onPerson: (id: number) => void; onPrize: () => void }) {
  const { busy, act } = sala;
  const [ending, setEnding] = useState(false);
  const game = GAMES[table.game];
  const playing = table.status === "PLAYING";
  const mesa = isTableGame(table.game);
  const min = game.table?.min ?? 1;
  const ready = table.seats.filter((s) => s.ready).length;
  const late = table.seats.filter((s) => !s.ready);
  const free = Array.from({ length: table.size }, (_, i) => i).filter((i) => !table.seats.some((s) => s.color === i));
  const names = (list: typeof late) => new Intl.ListFormat("es").format(list.map((s) => `@${s.name}`));
  const hint = playing
    ? null
    : !table.seats.length
      ? table.mode === "rapidos"
        ? "En el stream y en los teléfonos ya sale «¿Quién juega?»."
        : `En cuanto entre alguien con ficha a ${SALA_URL}, se sienta solo.`
      : ready < min
        ? mesa
          ? `Se ${min - ready === 1 ? "necesita" : "necesitan"} ${min - ready} más adentro.`
          : `${names(late)} se salió: puedes empezar o quitarlo.`
        : late.length
          ? `${names(late)} no ${late.length > 1 ? "están" : "está"}: si empiezas, ${late.length > 1 ? "conservan su ficha" : "conserva su ficha"}.`
          : null;

  return (
    <StudioCard className={cn(playing ? "border-st-live-line" : ready >= min && "border-st-gold")}>
      <div className="flex items-center gap-3 px-4 pt-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={game.cover} alt="" className="h-12 w-12 shrink-0 rounded-st bg-st-muted object-cover" />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-xs text-st-subtle">{[`Mesa ${table.number}`, table.mode === "fila" ? "" : table.free ? "Regalo" : "Juego rápido", table.level === null ? "" : levelName(table.level)].filter(Boolean).join(" · ")}</span>
          <span className="truncate text-lg font-semibold leading-tight text-st-ink">{game.name.es}</span>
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
          {table.seats.map((seat) => (
            <li key={seat.color}>
              <button type="button" disabled={seat.customerId === null} onClick={() => seat.customerId !== null && onPerson(seat.customerId)} className={cn("flex h-12 w-full items-center gap-2.5 rounded-st bg-st-muted/60 px-3 text-left enabled:hover:bg-st-hover", STUDIO_FOCUS)}>
                {mesa ? <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: SEAT_COLORS[seat.color] }} /> : null}
                <Avatar url={seat.avatarUrl} name={seat.name} size={28} />
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-st-ink">@{seat.name}</span>
                {playing ? (
                  <span className={cn("shrink-0 text-xs", seat.ready ? "text-st-subtle" : "text-st-warn-ink")}>{seat.ready ? (mesa ? "En juego" : score(table.game, seat.score)) : "Se salió"}</span>
                ) : (
                  <span className={cn("flex shrink-0 items-center gap-1 text-xs font-medium", seat.ready ? "text-st-ok-ink" : "text-st-warn-ink")}>
                    {seat.ready ? <Check className="h-4 w-4" aria-hidden /> : null}
                    {seat.ready ? "Listo" : seat.away ? "Se salió" : "Entrando…"}
                  </span>
                )}
              </button>
            </li>
          ))}
          {playing ? null : free.map((i) => <li key={`libre-${i}`} className="flex h-12 items-center rounded-st border border-dashed border-st-border px-3 text-[13px] text-st-subtle">Lugar libre</li>)}
        </ul>
        {table.prizes.map((p) => (
          <div key={p.id} className="flex items-center gap-2 text-[13px] text-st-gold-ink">
            <Gift className="h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate font-medium">{[p.name, p.code].filter(Boolean).join(" ")}</span>
            <StudioIconButton label={`Quitar el premio ${p.name}`} disabled={busy} onClick={() => void act({ op: "table_prize", id: table.id, prizeId: p.id, add: false })}>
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
            {mesa ? "Nadie gana y cada quien conserva su ficha." : "Se queda con lo que llevaba."}
          </StudioBanner>
        ) : playing && mesa ? (
          <StudioButton variant="primary" className={BIG} disabled={busy} onClick={() => void act({ op: "table_pause", id: table.id, stop: !table.paused })}>
            {table.paused ? <Play className="h-5 w-5 fill-current" /> : <Pause className="h-5 w-5 fill-current" />} {table.paused ? "Seguir" : "Pausar"}
          </StudioButton>
        ) : playing ? null : (
          <StudioButton variant="primary" className={BIG} disabled={busy || !table.seats.length || (mesa && ready < min)} onClick={() => void act({ op: "table_start", id: table.id })}>
            <Play className="h-5 w-5 fill-current" /> {mesa && ready >= min && ready < table.seats.length ? `Empezar con ${ready}` : "Empezar"}
          </StudioButton>
        )}
        {hint ? <p className="text-center text-xs text-st-subtle">{hint}</p> : null}
        <div className="-mb-1.5 flex items-center justify-center gap-1">
          {table.watch ? (
            <a href={table.watch} target="_blank" rel="noreferrer" className={cn("inline-flex h-8 items-center gap-1.5 rounded-st-sm px-2.5 text-xs font-medium text-st-subtle hover:bg-st-hover hover:text-st-ink", STUDIO_FOCUS)}>
              <Eye className="h-3.5 w-3.5" /> Ver
            </a>
          ) : null}
          {table.prizes.length ? null : (
            <StudioButton size="sm" variant="ghost" disabled={busy} onClick={onPrize}>
              <Gift className="h-3.5 w-3.5" /> {mesa ? "Premio al 1.º" : "Darle un premio"}
            </StudioButton>
          )}
          {playing ? (
            <StudioButton size="sm" variant="ghost" disabled={busy || ending} onClick={() => setEnding(true)}>
              <Square className="h-3.5 w-3.5" /> Terminar
            </StudioButton>
          ) : (
            <StudioButton size="sm" variant="ghost" disabled={busy} onClick={() => void act({ op: "table_end", id: table.id }, { text: table.mode === "fila" ? "Mesa saltada: su gente pasa a la que sigue." : "Juego rápido cancelado. Nadie perdió su ficha." })}>
              {table.mode === "fila" ? <SkipForward className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />} {table.mode === "fila" ? "Saltar mesa" : "Cancelar"}
            </StudioButton>
          )}
        </div>
      </div>
    </StudioCard>
  );
}

/** Cómo quedó la que acaba de terminar. */
function Result({ table, busy, onPerson, onPrize }: { table: MesaView; busy: boolean; onPerson: (id: number) => void; onPrize: () => void }) {
  const [gone, setGone] = useState(false);
  const winner = table.seats[0];
  if (gone || !winner) return null;
  const solo = !isTableGame(table.game);
  const odd = table.seats.filter((s) => s.taps === "maquina" || s.taps === "revisar");
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2.5 rounded-st-md border border-st-gold/50 bg-st-gold-soft px-3 py-2">
        <Trophy className="h-4 w-4 shrink-0 text-st-gold-ink" />
        <button type="button" disabled={winner.customerId === null} onClick={() => winner.customerId !== null && onPerson(winner.customerId)} className={cn("flex min-w-0 flex-1 flex-col text-left", STUDIO_FOCUS)}>
          <span className="truncate text-[13px] font-semibold text-st-ink">{solo ? `@${winner.name}: ${score(table.game, winner.score)}` : `Ganó @${winner.name}`}</span>
          <span className="truncate text-xs text-st-subtle">{[`Mesa ${table.number}`, GAMES[table.game].name.es, winner.berries ? `+${winner.berries} ฿` : ""].filter(Boolean).join(" · ")}</span>
        </button>
        {table.prizes.length ? (
          <StudioBadge tone="gold">{table.prizes[0].code || table.prizes[0].name}</StudioBadge>
        ) : (
          <StudioButton size="sm" disabled={busy} onClick={onPrize}>
            <Gift className="h-3.5 w-3.5" /> Premio
          </StudioButton>
        )}
        <StudioIconButton label="Quitar el resultado" onClick={() => setGone(true)}>
          <X className="h-4 w-4" />
        </StudioIconButton>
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

/** Una de las que siguen: su juego y quién va ahí si todo sigue igual. */
function MesaRow({ number, game, size, level, tag, people, onOpen, onPerson, children }: { number: number; game: NextMesa["game"]; size: number; level: NextMesa["level"]; tag: string | null; people: { customerId: number | null; name: string; avatarUrl: string | null }[]; onOpen?: () => void; onPerson: (id: number) => void; children: React.ReactNode }) {
  const head = (
    <>
      <span className="w-5 shrink-0 text-center text-sm font-semibold tabular-nums text-st-subtle">{number}</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={GAMES[game].cover} alt="" className="h-9 w-9 shrink-0 rounded-st-sm bg-st-muted object-cover" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium text-st-ink">{GAMES[game].name.es}</span>
        <span className="truncate text-xs text-st-subtle">{[tag, sizeOf(size), level === null ? "" : levelName(level)].filter(Boolean).join(" · ")}</span>
      </span>
      {onOpen ? <ChevronRight className="h-4 w-4 shrink-0 text-st-faint" aria-hidden /> : null}
    </>
  );
  const row = "flex min-w-0 flex-1 items-center gap-2.5 rounded-st-sm text-left";
  return (
    <li className="flex flex-col gap-1.5 px-3 py-2.5">
      <div className="flex items-center gap-2">
        {onOpen ? (
          <button type="button" onClick={onOpen} aria-label={`Cambiar la Mesa ${number}`} className={cn(row, STUDIO_FOCUS)}>
            {head}
          </button>
        ) : (
          <div className={row}>{head}</div>
        )}
        {children}
      </div>
      {people.length ? (
        <div className="flex flex-wrap gap-1 pl-[30px]">
          {people.map((p) =>
            p.customerId === null ? null : (
              <button key={p.customerId} type="button" onClick={() => onPerson(p.customerId!)} className={cn("inline-flex h-7 max-w-[150px] items-center gap-1.5 rounded-full border border-st-border bg-st-surface pl-1 pr-2.5 text-xs text-st-text hover:border-st-subtle/40", STUDIO_FOCUS)}>
                <Avatar url={p.avatarUrl} name={p.name} size={20} />
                <span className="truncate">{p.name}</span>
              </button>
            ),
          )}
        </div>
      ) : null}
    </li>
  );
}

/** Quién tiene fichas, en qué orden y quién ya está adentro. */
function Line({ board, inside, wide, onPerson }: { board: SalaBoard; inside: number; wide: boolean; onPerson: (id: number) => void }) {
  const [all, setAll] = useState(false);
  const mesaOf = new Map<number, number>();
  for (const m of board.next.slice().reverse()) for (const p of m.people) mesaOf.set(p.customerId, m.number);
  for (const t of board.waiting.slice().reverse()) for (const s of t.seats) if (s.customerId !== null) mesaOf.set(s.customerId, t.number);
  const playing = new Set(board.playing.flatMap((t) => t.seats.map((s) => s.customerId)));
  const { line } = board;
  const shown = all || wide ? line : line.slice(0, FIRST);
  const state = (t: Turn) => (playing.has(t.customerId) ? ["Jugando", "text-st-live-ink"] : t.here === "here" ? [mesaOf.has(t.customerId) ? `Mesa ${mesaOf.get(t.customerId)}` : "Adentro", "text-st-ok-ink"] : t.here === "away" ? ["Se salió", "text-st-warn-ink"] : ["No ha llegado", "text-st-subtle"]);
  return (
    <StudioCard>
      <Heading title="Fila de juegos" note={line.length ? `${inside} de ${line.length} adentro` : undefined} />
      {line.length ? (
        <ol className="divide-y divide-st-border-soft">
          {shown.map((t, i) => {
            const [text, tone] = state(t);
            return (
              <li key={t.customerId}>
                <button type="button" onClick={() => onPerson(t.customerId)} className={cn("flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-st-hover", STUDIO_FOCUS)}>
                  <span className="w-5 shrink-0 text-center text-xs tabular-nums text-st-subtle">{i + 1}</span>
                  <Avatar url={t.avatarUrl} name={t.name} size={28} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-sm font-medium text-st-ink">@{t.name}</span>
                      {t.level ? <StudioBadge tone="gold">{LEVELS[t.level]}</StudioBadge> : null}
                    </span>
                    <span className="truncate text-xs text-st-subtle">{[fichasLabel(t.fichas), t.played ? (t.played === 1 ? "ya jugó 1 vez" : `ya jugó ${t.played} veces`) : "", t.today ? "" : "de otro live"].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className={cn("shrink-0 text-xs font-medium", tone)}>{text}</span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="px-4 py-6 text-center text-[13px] text-st-subtle">Nadie tiene fichas. Cada sobre que compren da una y salen aquí solos.</p>
      )}
      {shown.length < line.length ? (
        <button type="button" onClick={() => setAll(true)} className={cn("h-10 w-full border-t border-st-border-soft text-[13px] font-semibold text-st-ink hover:bg-st-hover", STUDIO_FOCUS)}>
          Ver los {line.length}
        </button>
      ) : null}
    </StudioCard>
  );
}

/** En Despacho: la mesa de ahorita en un renglón, para empezarla sin cambiar de vista. */
export function SalaStrip({ sala, onOpen }: { sala: SalaState; onOpen: () => void }) {
  const { board, busy, act } = sala;
  const now = board?.playing[0] ?? board?.waiting[0];
  if (!now) return null;
  const ready = now.seats.filter((s) => s.ready).length;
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
        <StudioButton size="sm" disabled={busy} onClick={() => void act({ op: "table_start", id: now.id })}>
          <Play className="h-3.5 w-3.5 fill-current" /> Empezar
        </StudioButton>
      ) : null}
    </div>
  );
}
