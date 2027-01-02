"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Plus, Shuffle, Undo2, X } from "lucide-react";
import { DrawerFrame } from "@/components/juegos/studio/DrawerFrame";
import { GamePick, Group } from "@/components/juegos/studio/parts";
import { GameRow } from "@/components/juegos/studio/torneo/Builder";
import { PeopleDrawer } from "@/components/juegos/studio/torneo/PeopleDrawer";
import type { TorneoOpen, TorneosState } from "@/components/juegos/studio/torneo/useTorneos";
import { Bracket } from "@/components/juegos/torneo/Bracket";
import { Avatar } from "@/components/live-stream/ui";
import { StudioBanner, StudioButton, StudioCard, StudioCardHeader, StudioChips, StudioIconButton, StudioSegmented } from "@/components/studio/ui";
import { GAME_KEYS, type GameKey } from "@/lib/chests/rules";
import { MAX_PLAYERS, MIN_PLAYERS, TEAM_SIZES, aliveOf, drawable, everyoneOf, fits, gameNow, gamesFor, markOf, nextMatch, readConfig, realMatches, remake, roundNow, roundsFor, seriesOf, teamText, teamsText, type TorneoConfig, type TorneoMatch, type TorneoPlayer } from "@/lib/chests/torneo/bracket";
import { viewOf } from "@/lib/chests/torneo/vista";

/**
 * Cambiar la llave a medio torneo: quiénes siguen (sacar, agregar, que regrese quien ya perdió), de cuántos pelean y a qué. A la derecha se ve cómo queda; nada cambia hasta
 * tocar «Usar esta llave» y mientras tanto el torneo sigue.
 */
type Shape = number | "todos";
/** Uno donde quepan varios a la vez, cada quien por su cuenta. */
const GROUP_GAMES = GAME_KEYS.filter((g) => fits(g, 3) || fits(g, 4) || fits(g, 5));
const random = (n: number) => Math.floor(Math.random() * n);
const count = (n: number) => (n === 1 ? "1 persona" : `${n} personas`);

export function Reshape({ torneos, open, onDone }: { torneos: TorneosState; open: TorneoOpen; onDone: () => void }) {
  const { busy, act } = torneos;
  const mark = markOf(open.matches);
  const everyone = everyoneOf(open);
  const alive = aliveOf(open.players, open.matches);
  const [config, setConfig] = useState<TorneoConfig>(() => firstConfig(open));
  const [out, setOut] = useState<number[]>([]);
  const [back, setBack] = useState<number[]>([]);
  const [added, setAdded] = useState<TorneoPlayer[]>([]);
  /** El orden que puso el dueño (o el sorteo); null = por nivel. */
  const [order, setOrder] = useState<number[] | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [asking, setAsking] = useState<"people" | "game" | null>(null);
  const [seen] = useState(mark);
  /** Acabó una partida mientras tanto: lo que ya se había cambiado se queda, y quien perdió sale solo. */
  const moved = seen !== mark;

  const staying = alive.filter((p) => !out.includes(p.id));
  const lost = everyone.filter((p) => !alive.some((x) => x.id === p.id));
  const players = [...staying, ...lost.filter((p) => back.includes(p.id)), ...added.filter((p) => !everyone.some((x) => x.id === p.id))];
  // Solo se vuelve a armar si algo cambió: el tablero se lee cada 2 segundos y con «Al azar» saldrían otros juegos.
  const key = JSON.stringify([config, players.map((p) => p.id), order]);
  const made = useMemo(() => {
    const sorted = order ? [...players].sort((a, b) => place(order, a.id) - place(order, b.id)) : players;
    const bare = sorted.map(({ team: _team, place: _place, ...p }) => p as TorneoPlayer);
    return remake({ config: { ...config, seeding: order ? ("mano" as const) : ("nivel" as const) }, players: bare, matches: [] as TorneoMatch[] }, random);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const view = useMemo(() => viewOf({ id: open.id, name: open.name, status: "DRAFT", at: open.at, config: { size: made.config.size, team: made.config.team }, players: made.players, matches: made.matches }), [made, open.id, open.name, open.at]);
  useEffect(() => setPicked(null), [key]);

  const shape: Shape = config.team || (config.fair || config.size > 2 ? "todos" : 1);
  const real = realMatches(made.matches);
  const sizes = Array.from(new Set(real.map((m) => m.slots.length)));
  const good = config.team ? gamesFor([2], config.team) : shape === 1 ? gamesFor([2]) : GROUP_GAMES.filter((g) => players.length < 2 || roundsFor(players.length, { ...config, pick: "uno", game: g }) !== null);
  const few = players.length < MIN_PLAYERS;
  const problem = few ? "Faltan personas: se necesitan al menos 2." : !real.length || real.some((m) => m.games.some((g) => g === null)) ? "Elige un juego que sirva con esta gente." : null;
  // A media ronda: unos ya ganaron y otros ni han jugado.
  const now = roundNow(open.matches);
  const half = realMatches(open.matches).filter((m) => m.round === now);
  const won = half.filter((m) => m.rank).length;

  const shapeTo = (next: Shape) => {
    const base = next === "todos" ? { fair: true, team: 0 } : next === 1 ? { fair: false, team: 0, size: 2 } : { fair: false, size: 2, team: next };
    const made = readConfig(base, config);
    const ok = (g: GameKey) => (next === "todos" ? GROUP_GAMES.includes(g) : fits(g, 2, made.team));
    const list = next === "todos" ? GROUP_GAMES.filter((g) => players.length < 2 || roundsFor(players.length, { ...made, pick: "uno", game: g }) !== null) : gamesFor([2], made.team);
    const pool = made.pick === "azar" && !drawable([next === "todos" ? 4 : 2], made.pool, made.team).length ? [] : made.pool;
    setConfig({ ...made, pool, game: made.game && ok(made.game) ? made.game : (list[0] ?? null) });
    setOrder(null);
  };
  const tap = (who: number) => {
    if (picked === null || picked === who) return setPicked(picked === who ? null : who);
    const ids = made.players.map((p) => p.id);
    [ids[picked], ids[who]] = [ids[who], ids[picked]];
    setOrder(ids);
  };
  const shuffle = () => setOrder(made.players.map((p) => ({ id: p.id, r: Math.random() })).sort((a, b) => a.r - b.r).map((p) => p.id));
  const save = async () => {
    const { team, size, fair, pass, series, finalSeries, third, pick, game, pool, sameRound } = made.config;
    const ok = await act("reshape", { mark, order: made.players.map((p) => p.id), config: { team, size, fair, pass, series, finalSeries, third, pick, game, pool, sameRound }, games: Object.fromEntries(made.matches.map((m) => [m.id, m.games])) });
    if (ok) onDone();
  };
  const playing = open.playing.length > 0;

  return (
    <div className="grid min-w-0 items-start gap-[18px] xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)] xl:grid-rows-[auto_minmax(0,1fr)]">
      <StudioCard className="z-10 flex flex-col gap-3 p-[18px] max-xl:sticky max-xl:bottom-2 max-xl:order-last max-xl:shadow-lg xl:col-start-2 xl:row-start-1">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-[15px] font-semibold text-st-ink">{few ? "La llave nueva" : config.team ? teamsText(players.length, config.team) : count(players.length)}</span>
            <span className="text-[13px] text-st-subtle">{problem ?? `${real.length} ${real.length === 1 ? "partida" : "partidas"}${!config.team && sizes.length ? `, ${sizes.every((n) => n === 2) ? "1 contra 1" : `de ${sizes.sort((a, b) => b - a).join(" y ")} personas`}` : ""}. Lo que ya se jugó se guarda.`}</span>
          </div>
          <div className="flex items-center gap-2">
            <StudioButton size="lg" onClick={onDone}>
              No cambiar
            </StudioButton>
            <StudioButton size="lg" variant="primary" className="max-sm:flex-1" disabled={busy || playing || problem !== null} onClick={() => void save()}>
              <Check className="h-4 w-4" /> Usar esta llave
            </StudioButton>
          </div>
        </div>
        {playing ? (
          <StudioBanner tone="warning">Se está jugando una partida. Ve acomodando la llave: la puedes usar en cuanto acabe.</StudioBanner>
        ) : won && won < half.length ? (
          <StudioBanner tone="warning">{`${moved ? "Acabó una partida y ya está incluida. " : ""}Van ${won} de ${half.length} partidas de esta ronda. Si cambias ahorita, quien ya ganó y quien no ha jugado empiezan igual.`}</StudioBanner>
        ) : null}
      </StudioCard>

      <div className="flex min-w-0 flex-col gap-[18px] xl:col-start-1 xl:row-span-2 xl:row-start-1">
        <StudioCard>
          <StudioCardHeader title="Cómo pelean de aquí en adelante" />
          <div className="flex flex-col gap-5 p-[18px]">
            <StudioChips<Shape>
              label="Cómo pelean"
              value={shape}
              onChange={shapeTo}
              options={[{ value: 1, label: "1 contra 1" }, ...TEAM_SIZES.map((n) => ({ value: n as Shape, label: teamText(n).es, disabled: players.length < n * 2 - 1 })), { value: "todos", label: "Todos contra todos" }]}
            />
            <Group label="Juego">
              {config.pick === "azar" ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-st-ink">Al azar</span>
                  <StudioButton size="sm" onClick={() => setAsking("game")}>
                    Elegir uno
                  </StudioButton>
                </div>
              ) : (
                <GameRow game={made.config.game} onPick={() => setAsking("game")} />
              )}
            </Group>
            <Group label="A cuántas partidas">
              <StudioSegmented fullWidth value={made.config.series} onChange={(series) => setConfig({ ...config, series })} options={seriesOf(made.config.size).map((n) => ({ value: n, label: n === 1 ? "1" : made.config.size === 2 ? `Mejor de ${n}` : `${n}, se suman` }))} />
            </Group>
            <Group label="La final">
              <StudioSegmented fullWidth value={made.config.finalSeries} onChange={(finalSeries) => setConfig({ ...config, finalSeries })} options={seriesOf(made.config.size).map((n) => ({ value: n, label: n === 1 ? "1" : made.config.size === 2 ? `Mejor de ${n}` : `${n}, se suman` }))} />
            </Group>
          </div>
        </StudioCard>

        <StudioCard>
          <StudioCardHeader
            title={`Juegan ${count(players.length)}`}
            actions={
              <StudioButton size="sm" disabled={players.length >= MAX_PLAYERS} onClick={() => setAsking("people")}>
                <Plus className="h-4 w-4" /> Agregar
              </StudioButton>
            }
          />
          <ul className="flex flex-col p-2">
            {players.map((p) => {
              const fresh = added.some((x) => x.id === p.id);
              const again = back.includes(p.id);
              return (
                <Row key={p.id} person={p} hint={fresh ? "Nuevo" : again ? "Regresa" : p.host ? "Eres tú" : open.inside.includes(p.id) ? "Adentro" : ""} ok={!fresh && !again}>
                  <StudioIconButton label={`Sacar a @${p.name}`} onClick={() => (fresh ? setAdded(added.filter((x) => x.id !== p.id)) : again ? setBack(back.filter((x) => x !== p.id)) : setOut([...out, p.id]))}>
                    <X className="h-4 w-4" />
                  </StudioIconButton>
                </Row>
              );
            })}
          </ul>
          <Others title="Los sacaste" people={alive.filter((p) => out.includes(p.id))} onBack={(id) => setOut(out.filter((x) => x !== id))} />
          <Others title="Ya perdieron" people={lost.filter((p) => !back.includes(p.id))} onBack={(id) => setBack([...back, id])} />
        </StudioCard>
      </div>

      <div className="min-w-0 xl:col-start-2 xl:row-start-2">
        {made.matches.length ? (
          <StudioCard className="flex min-w-0 flex-col gap-4 p-[18px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 flex-1 basis-60 text-[13px] text-st-subtle">{picked === null ? `Toca a dos personas para cambiarlas de ${config.team ? "equipo" : "lugar"}.` : `¿Con quién cambia de ${config.team ? "equipo" : "lugar"} @${made.players[picked]?.name}?`}</p>
              <StudioButton size="sm" onClick={shuffle}>
                <Shuffle className="h-4 w-4" /> Sortear
              </StudioButton>
            </div>
            <Bracket view={view} skin="st" askGame onPerson={tap} picked={picked} />
          </StudioCard>
        ) : null}
      </div>

      <PeopleDrawer
        open={asking === "people"}
        title="Agregar personas"
        taken={players.map((p) => p.id)}
        room={MAX_PLAYERS - players.length}
        onClose={() => setAsking(null)}
        onPick={async (ids, people) => {
          // Quien ya estuvo en el torneo regresa: no paga otra vez.
          const was = (id: number) => everyone.some((p) => p.id === id);
          setOut(out.filter((id) => !ids.includes(id)));
          setBack([...back, ...ids.filter((id) => was(id) && !alive.some((p) => p.id === id) && !back.includes(id))]);
          setAdded([...added, ...people.filter((p) => !was(p.id)).map((p): TorneoPlayer => ({ ...p, fichas: 0, extra: true, level: 1000, games: 0 }))]);
          setAsking(null);
        }}
      />
      <DrawerFrame open={asking === "game"} title="Juego" width="max-w-2xl" onClose={() => setAsking(null)}>
        <GamePick
          value={made.config.game}
          only={good}
          onChange={(game) => {
            setConfig({ ...config, pick: "uno", game });
            setAsking(null);
          }}
        />
      </DrawerFrame>
    </div>
  );
}

/** Empieza como va el torneo. Si cada partida traía su juego, con el de la que sigue. */
function firstConfig(open: TorneoOpen): TorneoConfig {
  const { config, matches } = open;
  if (config.pick !== "elige") return config;
  const next = nextMatch(matches) ?? matches.find((m) => m.slots.length > 1 && m.rank === null);
  return { ...config, pick: "uno", game: (next && gameNow(next)) ?? config.game };
}
/** Quien es nuevo va al final. */
const place = (order: number[], id: number) => (order.includes(id) ? order.indexOf(id) : order.length);

function Row({ person, hint, ok, children }: { person: TorneoPlayer; hint: string; ok?: boolean; children: React.ReactNode }) {
  return (
    <li className="flex min-h-11 items-center gap-2.5 rounded-st pl-2.5 pr-1">
      <Avatar url={person.avatarUrl} name={person.name} size={26} />
      <span className="min-w-0 flex-1 truncate text-sm font-medium text-st-ink">@{person.name}</span>
      {hint ? <span className={ok ? "shrink-0 text-xs text-st-ok-ink" : "shrink-0 text-xs font-medium text-st-gold-ink"}>{hint}</span> : null}
      {children}
    </li>
  );
}

function Others({ title, people, onBack }: { title: string; people: TorneoPlayer[]; onBack: (id: number) => void }) {
  if (!people.length) return null;
  return (
    <div className="border-t border-st-border-soft px-2 py-3">
      <p className="px-2.5 pb-1 text-[13px] font-semibold text-st-ink">{`${title} · ${people.length}`}</p>
      <ul className="flex flex-col">
        {people.map((p) => (
          <Row key={p.id} person={p} hint="">
            <StudioButton size="sm" variant="ghost" onClick={() => onBack(p.id)}>
              <Undo2 className="h-4 w-4" /> Que regrese
            </StudioButton>
          </Row>
        ))}
      </ul>
    </div>
  );
}
