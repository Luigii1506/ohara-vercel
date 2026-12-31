"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, Check, Copy, Crown, Eye, Loader2, Pause, Play, Plus, RotateCcw, Shuffle, SlidersHorizontal, X } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { ObsCamera } from "@/components/juegos/ObsCamera";
import { rulesText } from "@/components/juegos/GameRules";
import { Avatar } from "@/components/juegos/NameEntry";
import { InviteModal } from "@/components/juegos/invita/InviteModal";
import { useGuestRoom } from "@/components/juegos/invita/useGuestRoom";
import { Badge, Button, FilterToggle, IconButton } from "@/components/oh";
import type { GuestRoom } from "@/lib/chests/invita";
import { GAMES, TEAMS, bossName, isTableGame, isTeamGame, seatColor, type GameOptions } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/**
 * «Invita a jugar» (dueño 2026-12-27), solo para un ADMIN y con o sin live: hace su sala, busca a quien quiera y ve quién va llegando. Los
 * invitados entran solos en /juegos; él entra al tocar «Empezar» (su juego se abre primero y arranca en cuanto está adentro).
 */
const card = "flex flex-col gap-5 rounded-oh-card border bg-oh-surface p-5 shadow-oh-card md:p-6";
/** Lo que se espera a que su propio juego cargue. */
const LOAD_MS = 25_000;
type Seat = GuestRoom["seats"][number];

export function GuestRoomCard({ options, openTable, onOpen, onShut, onChange }: { options: GameOptions; /** La mesa del juego abierto en esta página. */ openTable: number | null; onOpen: (href: string, table: number, watching?: boolean) => void; onShut: () => void; /** Hay otra sala: volver a preguntar quién soy y qué me toca. */ onChange: () => void }) {
  const { tx, lang } = useI18n();
  const state = useGuestRoom();
  const { board, busy, error, setError, act, look } = state;
  const [editing, setEditing] = useState(false);
  const [starting, setStarting] = useState(false);
  const opened = useRef(openTable);
  opened.current = openTable;
  const roomId = board?.room?.id ?? null;
  const change = useRef(onChange);
  change.current = onChange;
  useEffect(() => void change.current(), [roomId]);
  if (!board) return null;
  const { room } = board;
  const modal = <InviteModal open={editing} room={room} state={state} options={options} onClose={() => setEditing(false)} />;

  if (!room)
    return (
      <section className={cn(card, "border-oh-border")} aria-labelledby="invita">
        <div className="flex flex-col gap-1">
          <h2 id="invita" className="font-oh-display text-2xl text-oh-heading">
            {tx("Invita a jugar", "Invite to play")}
          </h2>
          <p className="text-[15px] text-oh-subtle">{tx("Haz una sala privada con quien quieras, aunque no haya live. No gasta fichas ni da Berries.", "Set up a private room with anyone, even off air. It uses no tickets and gives no Berries.")}</p>
        </div>
        <Button size="lg" onClick={() => setEditing(true)}>
          <Plus className="h-5 w-5" aria-hidden />
          {tx("Invitar a alguien", "Invite someone")}
        </Button>
        {modal}
      </section>
    );

  /** Un juego de una persona: juega solo el invitado y se le abre al tocar «Empezar». */
  const solo = !isTableGame(room.game);
  const min = GAMES[room.game].table?.min ?? 1;
  const persons = room.seats.filter((s) => s.customerId !== null);
  const people = persons.map((s) => s.customerId);
  const bots = room.seats.length - persons.length;
  const guests = persons.filter((s) => !s.me);
  const here = guests.filter((s) => s.state === "ready").length + (room.plays ? 1 : 0);
  const count = here + bots;
  /** Las computadoras completan, pero sin nadie adentro no hay partida. */
  const enough = here > 0 && count >= min;
  const winners = room.seats.filter((s) => s.place === 1).map((s) => s.name);
  const set = (body: Record<string, unknown>) => act({ op: "set", game: room.game, level: room.level, ...body });

  const start = async () => {
    setStarting(true);
    setError(null);
    try {
      if (room.plays && room.href) {
        onOpen(room.href, room.id);
        const until = Date.now() + LOAD_MS;
        for (;;) {
          await new Promise((done) => window.setTimeout(done, 600));
          // Lo cerró antes de empezar.
          if (opened.current !== room.id) return;
          const now = (await look().catch(() => null))?.room;
          if (now && (now.id !== room.id || now.status !== "WAITING")) return;
          if (now?.seats.some((s) => s.me && s.state === "ready")) break;
          if (Date.now() > until) {
            onShut();
            return setError(tx("Tu juego no terminó de cargar. Intenta otra vez.", "Your game didn’t finish loading. Try again."));
          }
        }
      }
      if (!(await act({ op: "start", id: room.id })) && room.plays) onShut();
    } finally {
      setStarting(false);
    }
  };

  return (
    <section className={cn(card, "border-oh-gold")} aria-labelledby="invita">
      <div className="flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={GAMES[room.game].cover} alt="" width={960} height={540} className="aspect-[16/10] w-24 shrink-0 rounded-oh-control object-cover" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 id="invita" className="font-oh-display text-xl leading-tight text-oh-heading">
            {GAMES[room.game].name[lang]}
          </h2>
          <p className="flex flex-col text-sm text-oh-subtle">
            <span>{tx("Tu sala privada", "Your private room")}</span>
            <span>{rulesText(room.game, options, room, lang)}</span>
          </p>
        </div>
        {room.status === "DONE" ? (
          <IconButton tone="ghost" aria-label={tx("Cerrar la sala", "Close the room")} disabled={busy} onClick={() => void act({ op: "close", id: room.id })}>
            <X className="h-5 w-5" aria-hidden />
          </IconButton>
        ) : room.status === "WAITING" ? (
          <IconButton aria-label={tx("Cambiar juego, gente o reglas", "Change game, people or rules")} disabled={busy || starting} onClick={() => setEditing(true)}>
            <SlidersHorizontal className="h-5 w-5" aria-hidden />
          </IconButton>
        ) : null}
      </div>
      {room.status === "DONE" ? <p className="font-oh-display text-2xl text-oh-heading">{solo ? `${room.seats[0]?.name}: ${GAMES[room.game].score(room.seats[0]?.score ?? 0)[lang]}` : winners.length > 1 ? tx(`Ganaron ${winners.join(" y ")}`, `${winners.join(" and ")} won`) : winners.length ? tx(`Ganó ${winners[0]}`, `${winners[0]} won`) : tx("Nadie ganó", "Nobody won")}</p> : null}
      <ul className="flex flex-col divide-y divide-oh-border border-y border-oh-border">
        {room.seats.map((s) => (
          <SeatRow
            key={s.customerId ?? `compu-${s.color}`}
            seat={s}
            room={room}
            disabled={busy || starting}
            onBoss={() => void act({ op: "boss", id: room.id, place: s.color })}
            onRemove={
              // Siempre queda alguien, y con quién jugar.
              room.seats.length < 3 || (s.customerId !== null && persons.length < 2)
                ? null
                : () => void set({ id: room.id, people: people.filter((id) => id !== s.customerId), bots: s.customerId === null ? bots - 1 : bots })
            }
          />
        ))}
        {room.status === "WAITING" && room.seats.length < room.size ? (
          <li className="flex flex-col py-1">
            <AddRow icon={Plus} disabled={busy || starting} onClick={() => setEditing(true)}>
              {tx("Invitar a alguien más", "Invite someone else")}
            </AddRow>
            <AddRow icon={Bot} disabled={busy || starting} onClick={() => void set({ id: room.id, people, bots: bots + 1 })}>
              {tx("Poner una computadora", "Add a computer")}
            </AddRow>
          </li>
        ) : null}
      </ul>
      {room.status === "WAITING" && isTeamGame(room.game) && room.seats.length > 2 ? (
        <Button variant="secondary" disabled={busy || starting} onClick={() => void act({ op: "teams", id: room.id })}>
          <Shuffle className="h-4 w-4" aria-hidden />
          {tx("Cambiar parejas", "Change teams")}
        </Button>
      ) : null}
      {room.obs ? <ObsToggle key={room.id} room={room} obs={room.obs} onChange={(on) => act({ op: "obs", id: room.id, on })} /> : null}
      {room.obs && room.obs.cam !== null ? <ObsCamera game={room.game} seats={room.seats} cam={room.obs.cam} onChange={(cam) => act({ op: "cam", id: room.id, cam })} /> : null}
      {error || room.error ? (
        <p role="alert" className="text-sm font-medium text-oh-live">
          {error ?? room.error}
        </p>
      ) : null}
      {room.status === "WAITING" ? (
        <div className="flex flex-col gap-2">
          <Button size="lg" disabled={busy || starting || !enough} onClick={() => void start()}>
            {starting ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : !enough ? null : <Play className="h-5 w-5 fill-current" aria-hidden />}
            {room.seats.length < min ? tx(`${min - room.seats.length === 1 ? "Falta" : "Faltan"} ${min - room.seats.length} para jugar`, `${min - room.seats.length} more needed`) : !enough ? (solo ? tx("Esperando a que entre…", "Waiting for them to join…") : tx("Esperando a que entren…", "Waiting for them to join…")) : count < room.seats.length ? tx(`Empezar con ${count}`, `Start with ${count}`) : tx("Empezar", "Start")}
          </Button>
          <SureButton label={tx("Cancelar sala", "Cancel room")} sure={tx("Sí, cancelar", "Yes, cancel")} disabled={busy || starting} onSure={() => void act({ op: "close", id: room.id })} />
        </div>
      ) : room.status === "PLAYING" ? (
        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" className="col-span-2" onClick={() => onOpen(room.href!, room.id, !room.plays)}>
            {room.plays ? <Play className="h-5 w-5 fill-current" aria-hidden /> : <Eye className="h-5 w-5" aria-hidden />}
            {room.plays ? tx("Seguir jugando", "Keep playing") : tx("Ver la partida", "Watch the game")}
          </Button>
          {/* Los de una persona no se pausan. */}
          {solo ? null : (
            <Button variant="secondary" disabled={busy} onClick={() => void act({ op: "pause", id: room.id, stop: !room.paused })}>
              {room.paused ? <Play className="h-4 w-4" aria-hidden /> : <Pause className="h-4 w-4" aria-hidden />}
              {room.paused ? tx("Reanudar", "Resume") : tx("Pausar", "Pause")}
            </Button>
          )}
          <SureButton className={solo ? "col-span-2" : undefined} label={tx("Terminar", "End")} sure={tx("Sí, terminar", "Yes, end it")} disabled={busy} onSure={() => void act({ op: "close", id: room.id })} />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" disabled={busy} onClick={() => void set({ people })}>
            {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <RotateCcw className="h-5 w-5" aria-hidden />}
            {tx("Otra vez", "Play again")}
          </Button>
          <Button size="lg" variant="secondary" disabled={busy} onClick={() => setEditing(true)}>
            {tx("Otro juego", "Another game")}
          </Button>
        </div>
      )}
      {modal}
    </section>
  );
}

function AddRow({ icon: Icon, children, disabled, onClick }: { icon: typeof Plus; children: React.ReactNode; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="flex h-14 w-full items-center gap-3 text-left text-[15px] font-semibold text-oh-heading hover:underline disabled:opacity-45">
      <span className="grid h-10 w-10 place-items-center rounded-full border border-dashed border-oh-border-strong">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      {children}
    </button>
  );
}

function SeatRow({ seat, room, disabled, onBoss, onRemove }: { seat: Seat; room: GuestRoom; disabled: boolean; /** Que sea el jefe, en los de uno contra todos. */ onBoss: () => void; onRemove: (() => void) | null }) {
  const { tx, lang } = useI18n();
  const [copied, setCopied] = useState(false);
  const waiting = room.status === "WAITING";
  const bot = seat.customerId === null;
  const ring = "h-10 w-10 ring-2 ring-offset-2 ring-offset-oh-surface [--tw-ring-color:var(--lugar)]";
  const color = { "--lugar": seatColor(seat) } as React.CSSProperties;
  const copy = async () => {
    const game = GAMES[room.game].name[lang];
    const text = tx(
      `¡Te invito a jugar «${game}»! 🎮\nEntra a https://www.oharatcg.com/jugar y escribe tu usuario: ${seat.name}`,
      `Come play “${game}” with me! 🎮\nGo to https://www.oharatcg.com/jugar and type your username: ${seat.name}`,
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(tx("Copia la invitación", "Copy the invitation"), text);
    }
  };
  const status = seat.me || bot
    ? null
    : seat.state === "ready"
      ? { tone: "ok" as const, text: tx("Listo", "Ready") }
      : seat.state === "inside"
        ? { tone: "warn" as const, text: tx("Entrando", "Joining") }
        : seat.state === "away"
          ? { tone: "warn" as const, text: tx("Se salió", "Stepped out") }
          : { tone: "neutral" as const, text: tx("No ha llegado", "Not here yet") };
  return (
    <li className="flex min-h-[64px] items-center gap-3 py-2">
      {bot ? (
        <span className={cn("grid shrink-0 place-items-center rounded-full bg-oh-muted text-oh-heading", ring)} style={color}>
          <Bot className="h-5 w-5" aria-hidden />
        </span>
      ) : (
        <Avatar name={seat.name} src={seat.avatarUrl} className={ring} style={color} />
      )}
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <span className="max-w-full truncate text-[15px] font-semibold text-oh-heading">
          {seat.name}
          {seat.me ? <span className="font-normal text-oh-subtle"> · {tx("tú", "you")}</span> : null}
        </span>
        {status && room.status !== "DONE" ? <Badge tone={status.tone}>{status.text}</Badge> : null}
        {seat.team == null ? null : <span className="text-[13px] text-oh-subtle">{TEAMS[seat.team].name[lang]}</span>}
      </div>
      {room.status === "DONE" && seat.place ? <span className="font-oh-display text-xl tabular-nums text-oh-heading">{isTeamGame(room.game) ? (seat.place === 1 ? tx("Ganó", "Won") : null) : tx(`${seat.place}.º`, `#${seat.place}`)}</span> : null}
      {waiting && !seat.me && !bot && seat.state === "none" ? (
        <Button variant="secondary" size="sm" className="h-10" onClick={() => void copy()}>
          {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
          {copied ? tx("Copiada", "Copied") : tx("Invitación", "Invite")}
        </Button>
      ) : null}
      {seat.boss ? (
        <Badge tone="warn">
          <Crown className="mr-1 inline h-3.5 w-3.5" aria-hidden />
          {bossName(room.game)}
        </Badge>
      ) : waiting && seat.boss === false ? (
        <IconButton tone="ghost" size="sm" className="h-10 w-10" disabled={disabled} aria-label={tx(`Que ${seat.name} sea ${bossName(room.game)}`, `Make ${seat.name} ${bossName(room.game)}`)} title={tx(`Que sea ${bossName(room.game)}`, `Make them ${bossName(room.game)}`)} onClick={onBoss}>
          <Crown className="h-4 w-4" aria-hidden />
        </IconButton>
      ) : null}
      {waiting && onRemove ? (
        <IconButton tone="ghost" size="sm" className="h-10 w-10" disabled={disabled} aria-label={tx(`Quitar a ${seat.name}`, `Remove ${seat.name}`)} onClick={onRemove}>
          <X className="h-4 w-4" aria-hidden />
        </IconButton>
      ) : null}
    </li>
  );
}

/** Que la partida también se vea en el stream, como las mesas de la Sala: sale al empezar y se quita sola después del podio. */
function ObsToggle({ room, obs, onChange }: { room: GuestRoom; obs: NonNullable<GuestRoom["obs"]>; onChange: (on: boolean) => Promise<boolean> }) {
  const { tx } = useI18n();
  /** Lo que acaba de tocar, mientras contesta. */
  const [asked, setAsked] = useState<boolean | null>(null);
  const on = asked ?? obs.on;
  const hint = !on
    ? tx("Tu stream no ve esta partida.", "Your stream won’t see this game.")
    : !obs.open
      ? tx("OBS no está abierto: ábrelo para que se vea.", "OBS isn’t open: open it so people can see the game.")
      : room.status === "WAITING"
        ? tx("Sale sola al empezar y se quita al terminar.", "Shows up when it starts and goes away when it ends.")
        : obs.showing
          ? tx("Se está viendo en tu stream.", "It’s on your stream right now.")
          : asked !== null
            ? tx("Poniéndola en tu stream…", "Putting it on your stream…")
            : tx("Sale cuando termine el juego que está en pantalla.", "Shows up when the game on screen ends.");
  return (
    <FilterToggle
      checked={on}
      label={tx("Mostrar en OBS", "Show on OBS")}
      hint={hint}
      onChange={(next) => {
        if (asked !== null) return;
        setAsked(next);
        void onChange(next).finally(() => setAsked(null));
      }}
    />
  );
}

/** Pide un segundo toque: hay gente adentro. */
function SureButton({ label, sure, disabled, className, onSure }: { label: string; sure: string; disabled: boolean; className?: string; onSure: () => void }) {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const timer = window.setTimeout(() => setAsking(false), 4000);
    return () => window.clearTimeout(timer);
  }, [asking]);
  return (
    <Button variant="secondary" disabled={disabled} className={cn(className, asking && "border-oh-live text-oh-live")} onClick={() => (asking ? (setAsking(false), onSure()) : setAsking(true))}>
      {asking ? sure : label}
    </Button>
  );
}
