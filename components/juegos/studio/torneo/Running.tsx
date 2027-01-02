"use client";

import { useEffect, useMemo, useState } from "react";
import { BellRing, Check, MonitorPlay, MonitorX, RotateCcw, Shuffle, Square, UserRoundPen } from "lucide-react";
import { DrawerFrame, useLast } from "@/components/juegos/studio/DrawerFrame";
import { PrizeThumb } from "@/components/juegos/studio/PrizePicker";
import { Switch } from "@/components/juegos/studio/parts";
import { MyGame, NowCard } from "@/components/juegos/studio/SalaPanel";
import { PersonDrawer } from "@/components/juegos/studio/PersonDrawer";
import { MatchGame } from "@/components/juegos/studio/torneo/Builder";
import { PeopleDrawer } from "@/components/juegos/studio/torneo/PeopleDrawer";
import type { TorneoOpen, TorneosState } from "@/components/juegos/studio/torneo/useTorneos";
import { useSalaBoard } from "@/components/juegos/studio/useSalaBoard";
import { Bracket } from "@/components/juegos/torneo/Bracket";
import { Avatar } from "@/components/live-stream/ui";
import { STUDIO_FOCUS, StudioBanner, StudioButton, StudioCard, StudioCardHeader, StudioIconButton } from "@/components/studio/ui";
import { GAMES } from "@/lib/chests/rules";
import { aliveOf, canRedo, fits, formatText, gameNow, hasPlayed, inOrder, isReady, matchName, membersOf, realMatches, slotText, tally, teamName, unitOf, type TorneoMatch, type TorneoPlayer } from "@/lib/chests/torneo/bracket";
import { viewOf } from "@/lib/chests/torneo/vista";
import { cn } from "@/lib/utils";

/**
 * Un torneo que se está jugando (o ya terminó): la partida de ahorita con UN botón grande y la llave. Tocar una partida abre todo lo que se le puede hacer: llamarla, decir
 * quién pasa, repetirla, cambiar su juego o a alguien.
 */
export function Running({ torneos, open }: { torneos: TorneosState; open: TorneoOpen }) {
  const { board, busy, act, set } = torneos;
  const { matches, players } = open;
  const [match, setMatch] = useState<string | null>(null);
  const [asking, setAsking] = useState<"end" | "remake" | null>(null);
  const alive = aliveOf(players, matches).length;
  // Si su juego es de equipos y caben, de una vez en 4 contra 4: antes de empezar se puede cambiar.
  const team = open.config.team || (open.config.game && fits(open.config.game, 2, 4) && alive >= 4 ? 4 : 0);
  const active = open.status === "ACTIVE";
  const view = useMemo(() => viewOf(open, open.playing), [open]);
  const shown = board!.shown === open.id;
  const real = realMatches(matches);
  const done = real.filter((m) => m.rank).length;
  return (
    <div className="grid min-w-0 items-start gap-[18px] xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-[18px]">
        {active ? <Now torneos={torneos} open={open} onMatch={setMatch} /> : <Podium open={open} />}
        {active ? (
          <StudioCard className="flex flex-col gap-5 p-[18px]">
            <Switch label="Enseñar en el stream a quién le toca" hint="Salen quiénes van a pelear y quién no ha entrado a la sala. Se quita al empezar la partida." checked={open.config.stream} onChange={(stream) => void set({ stream })} />
            <Switch label="Llamar sola a la que sigue" hint="Al acabar una partida, a los siguientes les sale «¡Te toca!»." checked={open.config.auto} onChange={(auto) => void set({ auto })} />
          </StudioCard>
        ) : null}
      </div>

      <StudioCard className="min-w-0">
        <div className="flex flex-col gap-3 border-b border-st-border-soft px-[18px] py-3.5 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[15px] font-semibold text-st-ink">{open.name}</span>
            <span className="text-[13px] text-st-subtle">{`${formatText(open.config.size, open.config.team).es} · ${players.length} personas · ${done} de ${real.length} listas`}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StudioButton variant={shown ? "gold" : "secondary"} disabled={busy} title={shown ? "La llave se ve en el stream" : "Se esconde sola mientras se ve una partida y regresa al terminar"} onClick={() => void act("show", { on: !shown })}>
              {shown ? <MonitorX className="h-4 w-4" /> : <MonitorPlay className="h-4 w-4" />} {shown ? "Quitar del stream" : "Poner en el stream"}
            </StudioButton>
            {active && !asking && alive > 2 && done ? (
              <StudioButton disabled={busy || open.playing.length > 0} title={open.playing.length ? "Espera a que termine la partida que se está jugando" : "Una llave nueva, solo con quienes no han perdido"} onClick={() => setAsking("remake")}>
                <Shuffle className="h-4 w-4" /> Rehacer con los {alive} que siguen
              </StudioButton>
            ) : null}
            {active && !asking ? (
              <StudioButton variant="danger-ghost" disabled={busy} onClick={() => setAsking("end")}>
                <Square className="h-4 w-4" /> Cancelar torneo
              </StudioButton>
            ) : null}
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-4 p-[18px]">
          {asking === "remake" ? (
            <StudioBanner
              tone="warning"
              action={
                <span className="flex gap-1.5">
                  <StudioButton size="sm" onClick={() => setAsking(null)}>
                    No
                  </StudioButton>
                  <StudioButton size="sm" variant="primary" disabled={busy || open.playing.length > 0} onClick={() => void act("remake", { team })}>
                    Sí, rehacerla
                  </StudioButton>
                </span>
              }
            >
              {`Juegan los ${alive} que no han perdido${team ? `, de ${team} contra ${team}` : ""}. Nadie vuelve a gastar ficha. La revisas antes de empezar.`}
            </StudioBanner>
          ) : null}
          {asking === "end" ? (
            <StudioBanner
              tone="warning"
              action={
                <span className="flex gap-1.5">
                  <StudioButton size="sm" onClick={() => setAsking(null)}>
                    No
                  </StudioButton>
                  <StudioButton size="sm" variant="danger" disabled={busy} onClick={() => void act("cancel")}>
                    Sí, cancelar
                  </StudioButton>
                </span>
              }
            >
              Nadie gana y cada quien recupera su ficha.
            </StudioBanner>
          ) : null}
          <Bracket view={view} skin="st" askGame={active} onMatch={active ? setMatch : undefined} />
        </div>
      </StudioCard>

      <MatchDrawer id={match} torneos={torneos} open={open} onClose={() => setMatch(null)} />
    </div>
  );
}

// ─── La de ahorita ────────────────────────────────────────────────────────

function Now({ torneos, open, onMatch }: { torneos: TorneosState; open: TorneoOpen; onMatch: (id: string) => void }) {
  const sala = useSalaBoard();
  const [person, setPerson] = useState<number | null>(null);
  const { matches } = open;
  const called = matches.find((m) => m.table !== null) ?? null;
  const table = called && [...(sala.board?.playing ?? []), ...(sala.board?.waiting ?? [])].find((t) => t.id === called.table);
  // La que se puede llamar: también la que el dueño había dejado en espera o a la que le falta su juego.
  const next = called ? null : (inOrder(matches).find((m) => isReady(m) && !m.held) ?? inOrder(matches).find(isReady) ?? null);
  return (
    <>
      {sala.error ? <StudioBanner tone="danger">{sala.error}</StudioBanner> : null}
      {called && table && sala.board ? (
        <NowCard key={table.id} table={table} spot={null} rules={sala.board.rules} sala={sala} torneo={matchName(matches, called).es} onPerson={setPerson} onOpen={() => onMatch(called.id)} onPrize={() => undefined} />
      ) : called ? (
        <div className="h-64 animate-pulse rounded-st-lg bg-st-muted" />
      ) : next ? (
        <NextCard match={next} torneos={torneos} open={open} onMatch={onMatch} />
      ) : (
        <StudioCard className="p-[18px] text-[13px] text-st-subtle">Preparando la que sigue…</StudioCard>
      )}
      {called ? (
        <NoShow key={called.id} match={called} torneos={torneos} open={open} waiting={table?.status === "WAITING"} onMore={() => onMatch(called.id)} />
      ) : null}
      <MyGame sala={sala} />
      <PersonDrawer id={person} sala={sala} onClose={() => setPerson(null)} onQuick={() => setPerson(null)} />

    </>
  );
}

/** Cuánto llevan esperando, «2:05». */
function useWaited(since: number | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  if (!since) return null;
  const s = Math.max(0, Math.floor((now - since) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** «Si no llega la otra persona, yo elijo al ganador» (dueño 2027-01-01): en 1 contra 1, a dos toques; en grupo, desde la partida. */
function NoShow({ match, torneos, open, waiting, onMore }: { match: TorneoMatch; torneos: TorneosState; open: TorneoOpen; waiting: boolean; onMore: () => void }) {
  const { busy, act } = torneos;
  const [sure, setSure] = useState<number | null>(null);
  const waited = useWaited(match.since);
  if (!waiting) return null;
  const units = match.slots.map((s) => ({ id: s.id!, people: membersOf(open.players, s.id) }));
  const duel = units.length === 2;
  const team = Boolean(open.config.team);
  return (
    <StudioCard className="flex flex-col gap-3 p-4">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-semibold text-st-ink">{team ? "¿No llega un equipo? Elige cuál gana" : duel ? "¿No llega alguien? Elige quién gana" : "¿No llega alguien?"}</span>
        {waited ? <span className="shrink-0 text-xs tabular-nums text-st-subtle">{`Esperando ${waited}`}</span> : null}
      </div>
      {duel ? (
        <div className="grid grid-cols-2 gap-2">
          {units.map(({ id, people }) => {
            const [p] = people;
            const came = people.filter((x) => x.host || open.inside.includes(x.id)).length;
            const inside = came === people.length;
            const name = team ? teamName(id).es : `@${p.name}`;
            return (
              <button
                key={id}
                type="button"
                disabled={busy}
                aria-pressed={sure === id}
                onBlur={() => setSure(null)}
                onClick={() => (sure === id ? void act("decide", { match: match.id, ids: [id] }) : setSure(id))}
                className={cn("flex min-h-[56px] min-w-0 items-center gap-2.5 rounded-st border bg-st-surface px-3 text-left hover:bg-st-hover disabled:opacity-50", sure === id ? "border-st-gold bg-st-gold-soft" : "border-st-border", STUDIO_FOCUS)}
              >
                {team ? null : <Avatar url={p.avatarUrl} name={p.name} size={28} />}
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-medium text-st-ink">{sure === id ? "Sí, que gane" : name}</span>
                  <span className={cn("truncate text-xs", inside ? "text-st-ok-ink" : "text-st-subtle")}>{sure === id ? name : team ? `${came} de ${people.length} ya entraron` : inside ? "Ya entró" : "No ha entrado"}</span>
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
      <StudioButton variant={duel ? "ghost" : "secondary"} size={duel ? "sm" : "md"} className={duel ? "self-center" : "self-start"} onClick={onMore}>
        <UserRoundPen className="h-4 w-4" /> {duel ? "Que entre otra persona o cambiar el juego" : "Decidir quién pasa o que entre otra persona"}
      </StudioButton>
    </StudioCard>
  );
}

function NextCard({ match, torneos, open, onMatch }: { match: TorneoMatch; torneos: TorneosState; open: TorneoOpen; onMatch: (id: string) => void }) {
  const { busy, act } = torneos;
  const game = gameNow(match);
  const units = match.slots.map((s) => ({ id: s.id!, people: membersOf(open.players, s.id) }));
  return (
    <StudioCard className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-3">
        {game ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={GAMES[game].cover} alt="" className="h-12 w-12 shrink-0 rounded-st bg-st-muted object-cover" />
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-xs text-st-subtle">Sigue {matchName(open.matches, match).es}</span>
          <span className="truncate text-lg font-semibold leading-tight text-st-ink">{game ? GAMES[game].name.es : "Falta su juego"}</span>
        </div>
      </div>
      {units.map(({ id, people }) => (
      <div key={id} className="flex flex-col gap-1">
      {open.config.team ? <span className="text-[13px] font-semibold text-st-ink">{teamName(id).es}</span> : null}
      <ul className="flex flex-col gap-1">
        {people.map((p) => (
          <li key={p.id} className="flex h-11 items-center gap-2.5 rounded-st bg-st-muted/60 px-3">
            <Avatar url={p.avatarUrl} name={p.name} size={26} />
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-st-ink">@{p.name}</span>
            <span className={cn("shrink-0 text-xs", open.inside.includes(p.id) ? "font-medium text-st-ok-ink" : "text-st-subtle")}>{p.host ? "Eres tú" : open.inside.includes(p.id) ? "Adentro" : "No ha llegado"}</span>
          </li>
        ))}
      </ul>
      </div>
      ))}
      {game ? (
        <StudioButton variant="primary" className="h-14 w-full text-base" disabled={busy || Boolean(match.calling && Date.now() - match.calling < 15_000)} onClick={() => void act("call", { match: match.id })}>
          <BellRing className="h-5 w-5" /> Llamar a la mesa
        </StudioButton>
      ) : (
        <StudioButton variant="primary" className="h-14 w-full text-base" onClick={() => onMatch(match.id)}>
          Elegir su juego
        </StudioButton>
      )}
      {match.plays.length && match.plays.length >= match.games.length ? <p className="text-center text-xs text-st-warn-ink">Van empatados: se juega otra, o decide tú quién pasa.</p> : null}
      <StudioButton variant="ghost" size="sm" className="self-center" onClick={() => onMatch(match.id)}>
        Más opciones
      </StudioButton>
    </StudioCard>
  );
}

// ─── Todo lo que se le hace a una partida ─────────────────────────────────

type Doing = "menu" | "decide" | "game";
function MatchDrawer({ id, torneos, open, onClose }: { id: string | null; torneos: TorneosState; open: TorneoOpen; onClose: () => void }) {
  const { busy, act, error } = torneos;
  const [doing, setDoing] = useState<Doing>("menu");
  const [order, setOrder] = useState<number[]>([]);
  const [index, setIndex] = useState(0);
  const [out, setOut] = useState<TorneoPlayer | null>(null);
  const last = useLast(id);
  const m = open.matches.find((x) => x.id === last) ?? null;
  const close = () => {
    onClose();
    setDoing("menu");
    setOrder([]);
    setIndex(0);
  };
  const go = (op: string, body: Record<string, unknown>) => void act(op, body).then((ok) => ok && close());
  if (!m) return null;
  const playing = m.table !== null && open.playing.includes(m.table);
  const ready = isReady(m);
  const sum = tally(m);
  const busyElsewhere = open.playing.length > 0 && !playing;
  const duel = m.slots.length === 2;
  const pick = (who: number) => {
    const next = order.includes(who) ? order.filter((x) => x !== who) : [...order, who];
    if (m.pass === 1) return go("decide", { match: m.id, ids: [who] });
    setOrder(next.slice(0, m.pass));
  };
  return (
    <>
      <DrawerFrame open={id !== null && !out} title={doing === "game" ? `Juego de ${matchName(open.matches, m).es}` : matchName(open.matches, m).es} width={doing === "game" ? "max-w-2xl" : undefined} step={doing} onClose={close}>
        {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
        {doing === "game" ? (
          <MatchGame match={m} team={open.config.team} index={index} onIndex={setIndex} onPick={(i, game) => void act("game", { match: m.id, index: i, game }).then((ok) => ok && i === m.games.length - 1 && setDoing("menu"))} />
        ) : (
          <>
            {doing === "decide" ? <p className="text-[13px] text-st-subtle">{open.config.team ? "Toca al equipo que pasa." : m.pass === 1 ? "Toca a quien pasa." : `Toca a ${m.pass} personas, de la mejor a la que sigue.`}</p> : null}
            <ul className="flex flex-col gap-1.5">
              {(m.rank ?? m.slots.map((s) => s.id)).map((who, i) => {
                const p = open.players.find((x) => x.id === who);
                const team = open.config.team && who !== null ? membersOf(open.players, who) : null;
                const points = who !== null ? sum.get(who)?.points : 0;
                const through = m.rank !== null && i < m.pass;
                const at = who === null ? -1 : order.indexOf(who);
                const row = (
                  <>
                    {team ? null : p ? <Avatar url={p.avatarUrl} name={p.name} size={30} /> : <span className="h-[30px] w-[30px] shrink-0 rounded-full border-2 border-dashed border-st-border" />}
                    <span className="flex min-w-0 flex-1 flex-col text-left">
                      <span className="truncate text-sm font-medium text-st-ink">{team ? teamName(who!).es : p ? `@${p.name}` : slotText(open.matches, m.slots[i]).es}</span>
                      {m.plays.length && (p || team) ? <span className="text-xs text-st-subtle">{duel ? `${points} ${points === 1 ? "ganada" : "ganadas"}` : `${points} puntos`}</span> : p && open.inside.includes(p.id) ? <span className="text-xs text-st-ok-ink">Adentro</span> : null}
                    </span>
                    {through ? <Check className="h-4 w-4 shrink-0 text-st-gold-ink" aria-label="Pasa" /> : null}
                    {at >= 0 ? <b className="shrink-0 text-sm tabular-nums text-st-gold-ink">{at + 1}.º</b> : null}
                  </>
                );
                return (
                  <li key={who ?? `f${i}`} className={cn("flex flex-wrap items-center rounded-st bg-st-muted/60 pr-1.5", at >= 0 && "bg-st-gold-soft")}>
                    {doing === "decide" && who !== null ? (
                      <button type="button" disabled={busy} aria-pressed={at >= 0} onClick={() => pick(who)} className={cn("flex min-h-[52px] min-w-0 flex-1 items-center gap-3 rounded-st px-3 hover:bg-st-hover", STUDIO_FOCUS)}>
                        {row}
                      </button>
                    ) : (
                      <span className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 px-3">{row}</span>
                    )}
                    {doing === "menu" && p && !p.host && !hasPlayed(open.matches, unitOf(p)) ? (
                      <StudioIconButton label={`Que entre alguien en lugar de @${p.name}`} disabled={busy} onClick={() => setOut(p)}>
                        <UserRoundPen className="h-4 w-4" />
                      </StudioIconButton>
                    ) : null}
                    {team ? (
                      <ul className="flex w-full flex-col pb-1.5 pl-3">
                        {team.map((x) => (
                          <li key={x.id} className="flex min-h-9 items-center gap-2.5">
                            <Avatar url={x.avatarUrl} name={x.name} size={24} />
                            <span className="min-w-0 flex-1 truncate text-[13px] text-st-text">@{x.name}</span>
                            {m.rank === null && (x.host || open.inside.includes(x.id)) ? <span className="shrink-0 text-xs text-st-ok-ink">Adentro</span> : null}
                            {doing === "menu" && m.rank === null && !playing && !x.host ? (
                              <StudioIconButton label={`Que entre alguien en lugar de @${x.name}`} disabled={busy} onClick={() => setOut(x)}>
                                <UserRoundPen className="h-4 w-4" />
                              </StudioIconButton>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            {m.plays.length ? (
              <ol className="flex flex-col gap-1 text-[13px] text-st-text">
                {m.plays.map((play, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span className="truncate">{`${i + 1}. ${GAMES[play.game].name.es}`}</span>
                    <span className="shrink-0 font-medium text-st-ink">{play.places.filter((x) => x.place === 1).map((x) => (open.config.team ? teamName(x.id).es : `@${open.players.find((p) => p.id === x.id)?.name}`)).join(" y ") || "Nadie ganó"}</span>
                  </li>
                ))}
              </ol>
            ) : null}

            {doing === "decide" ? (
              <div className="flex gap-2">
                <StudioButton size="lg" className="flex-1" onClick={() => (setDoing("menu"), setOrder([]))}>
                  Regresar
                </StudioButton>
                {m.pass > 1 ? (
                  <StudioButton size="lg" variant="primary" className="flex-1" disabled={busy || order.length !== m.pass} onClick={() => go("decide", { match: m.id, ids: order })}>
                    Listo
                  </StudioButton>
                ) : null}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {ready && m.table === null ? (
                  <StudioButton size="lg" variant="primary" className="h-12" disabled={busy || busyElsewhere || !gameNow(m)} onClick={() => go("call", { match: m.id })}>
                    <BellRing className="h-5 w-5" /> Llamar a la mesa
                  </StudioButton>
                ) : null}
                {ready && busyElsewhere && m.table === null ? <p className="text-center text-xs text-st-subtle">Espera a que termine la que se está jugando.</p> : null}
                {m.rank === null && !playing ? (
                  <StudioButton size="lg" onClick={() => setDoing("game")}>
                    {gameNow(m) ? "Cambiar su juego" : "Elegir su juego"}
                  </StudioButton>
                ) : null}
                {ready && !playing ? (
                  <StudioButton size="lg" onClick={() => setDoing("decide")}>
                    <Check className="h-4 w-4" /> {open.config.team ? "Decidir qué equipo pasa sin jugarla" : "Decidir quién pasa sin jugarla"}
                  </StudioButton>
                ) : null}
                {(m.plays.length || m.by === "mano") && !playing && canRedo(open.matches.map((x) => (open.playing.includes(x.table ?? 0) ? x : { ...x, table: null })), m.id) ? (
                  <StudioButton size="lg" disabled={busy} onClick={() => go("redo", { match: m.id })}>
                    <RotateCcw className="h-4 w-4" /> {m.by === "mano" ? "Quitar mi decisión" : "Repetir la última partida"}
                  </StudioButton>
                ) : null}
                {playing ? <p className="text-center text-[13px] text-st-subtle">Se está jugando.</p> : null}
              </div>
            )}
          </>
        )}
      </DrawerFrame>
      <PeopleDrawer
        open={id !== null && out !== null}
        one
        title={`En lugar de @${out?.name}`}
        taken={open.players.map((p) => p.id)}
        room={1}
        onClose={() => setOut(null)}
        onPick={async ([into]) => {
          if (out && (await act("replace", { customerId: out.id, into }))) setOut(null);
        }}
      />
    </>
  );
}

// ─── Ya terminó ───────────────────────────────────────────────────────────

function Podium({ open }: { open: TorneoOpen }) {
  const top = open.players.filter((p) => p.place && p.place <= (open.config.team ? 4 : 8)).sort((a, b) => a.place! - b.place!);
  return (
    <StudioCard>
      <StudioCardHeader title="Cómo quedaron" />
      <ul className="divide-y divide-st-border-soft">
        {top.map((p) => {
          const berries = p.host ? 0 : (open.config.berries[p.place! - 1] ?? 0);
          // En equipos, la primera carta es de la primera persona de ese lugar; la segunda, de la que sigue (como en `pay`).
          const mates = top.filter((x) => x.place === p.place && !x.host);
          const there = open.prizes.filter((x) => x.place === p.place);
          const prizes = open.config.team ? there.filter((_, i) => mates[i < mates.length ? i : 0] === p) : there;
          return (
            <li key={p.id} className="flex items-center gap-3 px-[18px] py-2.5">
              <span className={cn("w-7 shrink-0 text-center text-[15px] font-bold tabular-nums", p.place === 1 ? "text-st-gold-ink" : "text-st-subtle")}>{p.place}.º</span>
              <Avatar url={p.avatarUrl} name={p.name} size={34} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold text-st-ink">@{p.name}</span>
                {berries || prizes.length ? <span className="truncate text-xs text-st-gold-ink">{[berries ? `+${berries} ฿` : "", ...prizes.map((x) => x.name)].filter(Boolean).join(" · ")}</span> : null}
              </span>
              {prizes[0] ? <PrizeThumb src={prizes[0].image} /> : null}
            </li>
          );
        })}
      </ul>
    </StudioCard>
  );
}
