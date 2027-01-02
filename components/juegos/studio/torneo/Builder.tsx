"use client";

import { useMemo, useState } from "react";
import { Dices, Gamepad2, Gift, Play, Shuffle, Trash2, X } from "lucide-react";
import { PrizeView } from "@/components/juegos/studio/MesaRules";
import { DrawerFrame } from "@/components/juegos/studio/DrawerFrame";
import { PrizeThumb } from "@/components/juegos/studio/PrizePicker";
import { GamePick, Group, Switch, useTyping } from "@/components/juegos/studio/parts";
import { Roster } from "@/components/juegos/studio/torneo/Roster";
import { PeopleDrawer } from "@/components/juegos/studio/torneo/PeopleDrawer";
import type { TorneoOpen, TorneosState } from "@/components/juegos/studio/torneo/useTorneos";
import { Bracket } from "@/components/juegos/torneo/Bracket";
import { StudioButton, StudioCard, StudioCardHeader, StudioChips, StudioField, StudioIconButton, StudioInput, StudioSegmented, StudioSelect } from "@/components/studio/ui";
import { GAMES, GAME_KEYS, MAX_BERRIES, type GameKey } from "@/lib/chests/rules";
import type { TorneoLive } from "@/lib/chests/torneo";
import { TORNEO_COMMAND, MAX_PLAYERS, SIZES, TEAM_SIZES, drawable, fairTeams, fairText, finalOf, fits, formatText, gamesFor, matchName, realMatches, roundName, roundsFor, seriesOf, teamText, teamsText, type GamePick as Picks, type Round, type Seeding, type TorneoConfig, type TorneoMatch } from "@/lib/chests/torneo/bracket";
import { viewOf } from "@/lib/chests/torneo/vista";
import { SHOP_TZ } from "@/lib/time/shopZone";
import { cn } from "@/lib/utils";

/**
 * Armar un torneo: a la izquierda quién juega y cómo; a la derecha la llave, que se vuelve a armar con cada cambio. Ahí mismo se toca a dos personas para cambiarlas de
 * lugar, o una partida para escoger su juego.
 */
type Shape = "justa" | "duelo" | "grupo" | "equipos";
type Asking = { kind: "people" } | { kind: "one" } | { kind: "pool" } | { kind: "match"; id: string; index: number } | { kind: "round"; round: number } | { kind: "prize"; place: number };
const PICKS: { value: Picks; label: string; hint: string }[] = [
  { value: "uno", label: "Uno solo", hint: "Todo el torneo es del mismo juego." },
  { value: "azar", label: "Al azar", hint: "Se sortean aquí, antes de empezar: todos saben qué les toca. No se repite uno hasta que salieron todos." },
  { value: "elige", label: "Yo los elijo", hint: "Ronda por ronda, o toca una partida en la llave para darle el suyo." },
];
const SEEDS: { value: Seeding; label: string; hint: string }[] = [
  { value: "nivel", label: "Por nivel", hint: "Con lo que ha ganado cada quien en los juegos. Los mejores quedan separados y se encuentran hasta el final." },
  { value: "azar", label: "Al azar", hint: "Sorteo: cualquiera puede tocarle a cualquiera." },
  { value: "mano", label: "A mi modo", hint: "Toca a dos personas en la llave y cambian de lugar." },
];
/** Lo mismo, cuando van en equipos. */
const TEAM_SEEDS: Record<Seeding, string> = {
  nivel: "Con lo que ha ganado cada quien en los juegos. Los mejores se reparten en equipos distintos, para que queden parejos.",
  azar: "Sorteo: a cualquiera le puede tocar con cualquiera.",
  mano: "Toca a dos personas en la llave y cambian de equipo.",
};
const liveName = (live: TorneoLive) => `${new Intl.DateTimeFormat("es-MX", { weekday: "short", day: "numeric", month: "short", timeZone: SHOP_TZ }).format(new Date(live.at)).replace(/\./g, "")}${live.online ? " · al aire" : ""} · ${live.people} ${live.people === 1 ? "persona" : "personas"}, ${live.fichas} ${live.fichas === 1 ? "ficha" : "fichas"}`;
const people = (n: number) => (n === 1 ? "1 persona" : `${n} personas`);
/** «8 grupos de 5 · pasan 2», «1 de 4 y 2 de 3 · pasan 2», «10 partidas de 1 contra 1». */
function roundText({ sizes, pass }: Round, last: boolean, team = 0) {
  const real = sizes.filter((n) => n > 1);
  if (team) return last ? teamText(team).es : `${real.length} ${real.length === 1 ? "partida" : "partidas"} de ${teamText(team).es}${real.length < sizes.length ? " · 1 equipo pasa directo" : ""}`;
  if (last) return real[0] === 2 ? "1 contra 1" : `${real[0]} personas`;
  const bye = real.length < sizes.length ? " · 1 pasa directo" : "";
  const duels = (n: number) => `${n} ${n === 1 ? "partida" : "partidas"} de 1 contra 1`;
  const kinds = Array.from(new Set(real)).map((size) => ({ size, count: real.filter((n) => n === size).length }));
  if (kinds.length === 1 && kinds[0].size === 2) return `${duels(kinds[0].count)}${bye}`;
  const text = kinds.length === 1 ? `${kinds[0].count} grupos de ${kinds[0].size}` : kinds.map((k) => (k.size === 2 ? duels(k.count) : `${k.count} de ${k.size}`)).join(" y ");
  return `${text} · ${pass === 1 ? "pasa 1" : `pasan ${pass}`}`;
}

/** Cómo va a ser con la gente que hay ahorita, ronda por ronda. */
function Plan({ n, team, rounds, matches }: { n: number; /** De cuántos es cada equipo; 0 = sin equipos. */ team: number; rounds: Round[]; matches: TorneoMatch[] }) {
  if (!rounds.length) return null;
  return (
    <div className="flex flex-col gap-2 rounded-st bg-st-muted px-3.5 py-3">
      <p className="text-[13px] font-semibold text-st-ink">Con {people(n)}{team ? ` · ${teamsText(n, team)}` : ""}</p>
      <ol className="flex flex-col gap-1">
        {rounds.map((r, i) => (
          <li key={i} className="grid grid-cols-[104px_minmax(0,1fr)] gap-2 text-[13px] leading-snug">
            <span className="text-st-subtle">{roundName(matches, i + 1).es}</span>
            <span className="text-st-ink">{roundText(r, i === rounds.length - 1, team)}</span>
          </li>
        ))}
      </ol>
      <p className="text-xs leading-snug text-st-subtle">{team ? fairTeams(n, team) : fairText(rounds)}</p>
    </div>
  );
}

export function Builder({ torneos, open }: { torneos: TorneosState; open: TorneoOpen }) {
  const { board, busy, act, set } = torneos;
  const { config, players, matches } = open;
  const [asking, setAsking] = useState<Asking | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [erase, setErase] = useState(false);
  const name = useTyping(open.name, (next) => void act("set", { name: next }), (next) => Boolean(next.trim()));
  const view = useMemo(() => viewOf(open), [open]);
  const real = realMatches(matches);
  const sizes = real.map((m) => m.slots.length);
  const rounds = useMemo(() => roundsFor(players.length, config, matches) ?? [], [players.length, config, matches]);
  // Con «Más justa» la llave se acomoda al juego: sirven todos los que alcancen para esta gente.
  const good = useMemo(() => (config.fair ? GAME_KEYS.filter((g) => SIZES.some((n) => fits(g, n))).filter((g) => players.length < 2 || roundsFor(players.length, { ...config, pick: "uno", game: g }) !== null) : gamesFor(sizes.length ? sizes : [config.size], config.team)), [config, players.length, matches]); // eslint-disable-line react-hooks/exhaustive-deps
  const duels = sizes.every((n) => n === 2);
  const end = finalOf(matches);
  const missing = real.filter((m) => m.games.some((g) => g === null)).length;
  const plays = real.reduce((sum, m) => sum + m.games.length, 0);
  const live = board!.lives.find((l) => l.ids.some((id) => config.liveIds.includes(id)));
  /** Sin live: empieza vacío y se llena con «!torneo». */
  const open4all = config.walkIn && !config.liveIds.length;
  const seed = SEEDS.find((s) => s.value === config.seeding)!;
  const pick = PICKS.find((p) => p.value === config.pick)!;
  const halves = Math.max(1, Math.floor(config.size / 2));
  const late = open.presence ? players.filter((p) => !p.host && !open.inside.includes(p.id)).length : 0;
  const close = () => setAsking(null);

  const tapPerson = (who: number) => {
    if (picked === null || picked === who) return setPicked(picked === who ? null : who);
    void act("swap", { a: players[picked]?.id, b: players[who].id });
    setPicked(null);
  };
  const byRound = Array.from({ length: view.rounds.length }, (_, i) => ({ round: i + 1, matches: real.filter((m) => m.round === i + 1) })).filter((r) => r.matches.length);

  return (
    <div className="grid min-w-0 items-start gap-[18px] xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-[18px]">
        <StudioCard className="flex flex-col gap-4 p-[18px]">
          <StudioField label="Nombre del torneo">
            <StudioInput value={name.shown} maxLength={60} onChange={(e) => name.type(e.target.value)} onBlur={name.flush} />
          </StudioField>
          <StudioField label="Quiénes juegan">
            <StudioSegmented<"live" | "abierto"> fullWidth value={open4all ? "abierto" : "live"} onChange={(next) => next !== (open4all ? "abierto" : "live") && void (next === "abierto" ? act("live", { liveIds: [], open: true }) : act("live", { liveIds: board!.lives[0]?.ids ?? [], open: false }))} options={[{ value: "live", label: "Gente de un live" }, { value: "abierto", label: `Abierto con ${TORNEO_COMMAND}` }]} />
          </StudioField>
          {open4all ? (
            <p className="text-[13px] text-st-subtle">
              Empieza vacío. Toca «Pasar lista»: quien escriba <b className="text-st-ink">{TORNEO_COMMAND}</b> en el chat y tenga ficha entra solo.
            </p>
          ) : null}
          {open4all ? null : (
          <StudioField label="La gente que compró fichas en">
            <StudioSelect
              className="w-full"
              value={live?.ids[0] ?? ""}
              disabled={busy}
              onChange={(e) => {
                const next = board!.lives.find((l) => l.ids[0] === e.target.value);
                void act("live", { liveIds: next?.ids ?? [] });
              }}
            >
              <option value="">Ningún live: los pongo yo</option>
              {board!.lives.map((l) => (
                <option key={l.ids[0]} value={l.ids[0]}>
                  {liveName(l)}
                </option>
              ))}
            </StudioSelect>
          </StudioField>
          )}
          {open4all ? null : <Switch label={`También entra quien escriba ${TORNEO_COMMAND} y tenga ficha`} hint="Mientras pasas lista, aunque no haya comprado en ese live. Apagado, tú decides si lo agregas." checked={config.walkIn} onChange={(walkIn) => void set({ walkIn })} />}
        </StudioCard>

        <Roster torneos={torneos} open={open} onAdd={() => setAsking({ kind: "people" })} />

        <StudioCard>
          <StudioCardHeader title="Cómo es" />
          <div className="flex flex-col gap-5 p-[18px]">
            <Group label="Cada partida">
              <StudioSegmented<Shape> fullWidth value={config.team ? "equipos" : config.fair ? "justa" : config.size === 2 ? "duelo" : "grupo"} onChange={(next) => void set(next === "equipos" ? { fair: false, size: 2, team: config.team || 4 } : next === "justa" ? { fair: true, team: 0 } : { fair: false, team: 0, size: next === "duelo" ? 2 : Math.max(4, config.size) })} options={[{ value: "justa", label: "Más justa" }, { value: "duelo", label: "1 contra 1" }, { value: "grupo", label: "En grupo" }, { value: "equipos", label: "Equipos" }]} />
              {config.team ? <StudioChips label="De cuántos es cada equipo" className="pt-1" value={config.team} onChange={(team) => void set({ team })} options={TEAM_SIZES.map((n) => ({ value: n as number, label: teamText(n).es }))} /> : null}
              {config.team ? <p className="text-xs text-st-subtle">Los equipos son fijos: el que gana pasa completo.</p> : null}
              {config.fair ? <p className="text-xs text-st-subtle">De cuántos es cada partida sale solo, según la gente y el juego. Si sacas o agregas a alguien, se vuelve a armar.</p> : null}
              {!config.fair && config.size > 2 ? <StudioChips label="De cuántas personas" className="pt-1" value={config.size} onChange={(size) => void set({ size })} options={SIZES.slice(1).map((n) => ({ value: n as number, label: `De ${n}` }))} /> : null}
              <Plan n={players.length} team={config.team} rounds={rounds} matches={matches} />
            </Group>
            {!config.fair && config.size > 2 ? (
              <Group label="Cuántos pasan de cada grupo">
                <StudioChips label="Cuántos pasan" value={config.pass ?? halves} onChange={(pass) => void set({ pass: pass === halves ? null : pass })} options={Array.from({ length: config.size - 1 }, (_, i) => ({ value: i + 1, label: String(i + 1) }))} />
              </Group>
            ) : null}
            <Group label={duels ? "A cuántas partidas" : "Partidas por grupo"}>
              <StudioSegmented fullWidth value={config.series} onChange={(series) => void set({ series })} options={seriesOf(config.size).map((n) => ({ value: n, label: n === 1 ? "1" : duels ? `Al mejor de ${n}` : `${n}, se suman` }))} />
            </Group>
            <Group label="La final">
              <StudioSegmented fullWidth value={config.finalSeries} onChange={(finalSeries) => void set({ finalSeries })} options={seriesOf(config.size).map((n) => ({ value: n, label: n === 1 ? "1" : end?.slots.length === 2 ? `Al mejor de ${n}` : `${n}, se suman` }))} />
            </Group>
            {end?.slots.length === 2 && end.slots.every((s) => s.from && matches.find((m) => m.id === s.from!.match)!.slots.length > 1) ? <Switch label="Partida por el tercer lugar" checked={config.third} onChange={(third) => void set({ third })} /> : null}
          </div>
        </StudioCard>

        <StudioCard>
          <StudioCardHeader title="Juegos" />
          <div className="flex flex-col gap-4 p-[18px]">
            <StudioSegmented fullWidth value={config.pick} onChange={(next) => void set({ pick: next })} options={PICKS.map(({ value, label }) => ({ value, label }))} />
            <p className="text-xs text-st-subtle">{pick.hint}</p>
            {config.pick === "uno" ? <GameRow game={config.game} onPick={() => setAsking({ kind: "one" })} /> : null}
            {config.pick === "azar" ? (
              <>
                <div className="flex flex-wrap gap-2">
                  <StudioButton onClick={() => setAsking({ kind: "pool" })}>
                    <Gamepad2 className="h-4 w-4" /> {config.pool.length ? `De ${config.pool.length} que elegí` : `De los ${drawable(sizes.length ? sizes : [config.size], [], config.team).length} que sirven`}
                  </StudioButton>
                  <StudioButton disabled={busy} onClick={() => void act("draw", { what: "juegos" })}>
                    <Dices className="h-4 w-4" /> Sortear otra vez
                  </StudioButton>
                </div>
                <Switch label="El mismo juego para toda la ronda" hint="Así todos pasan con lo mismo. Apagado, cada partida trae el suyo." checked={config.sameRound} onChange={(sameRound) => void set({ sameRound })} />
              </>
            ) : null}
            {config.pick === "elige"
              ? byRound.map(({ round, matches: mine }) => {
                  const games = Array.from(new Set(mine.flatMap((m) => m.games)));
                  return <GameRow key={round} title={roundName(matches, round).es} game={games.length === 1 ? games[0] : null} several={games.length > 1} missing={games.length > 1 && games.includes(null)} onPick={() => setAsking({ kind: "round", round })} />;
                })
              : null}
          </div>
        </StudioCard>

        <StudioCard>
          <StudioCardHeader title={config.team ? "Cómo se arman los equipos" : "Quién contra quién"} />
          <div className="flex flex-col gap-4 p-[18px]">
            <StudioSegmented fullWidth value={config.seeding} onChange={(seeding) => void set({ seeding })} options={SEEDS.map(({ value, label }) => ({ value, label }))} />
            <p className="text-xs text-st-subtle">{config.team ? TEAM_SEEDS[seed.value] : seed.hint}</p>
            {config.seeding === "mano" ? null : (
              <StudioButton className="self-start" disabled={busy || players.length < 2} title={config.seeding === "nivel" ? "Solo cambian de lugar quienes tienen el mismo nivel" : undefined} onClick={() => void act("draw", { what: "gente" })}>
                <Shuffle className="h-4 w-4" /> Sortear otra vez
              </StudioButton>
            )}
          </div>
        </StudioCard>

        <StudioCard>
          <StudioCardHeader title="Qué se gana" />
          <div className="flex flex-col gap-4 p-[18px]">
            <BerriesField label={config.team ? "Berries por lugar, a cada quien del equipo" : "Berries por lugar"} value={config.berries} onSave={(berries) => void set({ berries })} />
            {open.prizes.map((p) => (
              <div key={p.id} className="flex items-center gap-3">
                <PrizeThumb src={p.image} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium text-st-ink">{[p.name, p.code].filter(Boolean).join(" ")}</span>
                  <span className="text-xs text-st-subtle">{p.place}.º lugar</span>
                </span>
                <StudioIconButton label={`Quitar el premio ${p.name}`} disabled={busy} onClick={() => void act("prize", { prizeId: p.id, add: false })}>
                  <X className="h-4 w-4" />
                </StudioIconButton>
              </div>
            ))}
            {config.team ? <p className="text-xs text-st-subtle">Cada carta es para una persona: si quieres que gane todo el equipo, pon {config.team} del mismo lugar.</p> : null}
            <StudioButton className="self-start" disabled={busy} onClick={() => setAsking({ kind: "prize", place: 1 })}>
              <Gift className="h-4 w-4" /> {open.prizes.length ? "Poner otro premio" : "Poner una carta de premio"}
            </StudioButton>
          </div>
        </StudioCard>

        <StudioCard className="flex flex-col gap-5 p-[18px]">
          <Switch label="Entrar cuesta una ficha" hint="Una sola para todo el torneo; se usan primero las de ese live. Quien ya no tenga, entra igual." checked={config.spend} onChange={(spend) => void set({ spend })} />
          <Switch label="Sin Kamikaze ni Maldad" hint="Gana quien juega mejor: nadie queda fuera porque lo escogió el destino." checked={config.clean} onChange={(clean) => void set({ clean })} />
          <Switch label="Llamar sola a la que sigue" hint="Al acabar una partida, a los siguientes les sale «¡Te toca!». Tú solo tocas «Empezar»." checked={config.auto} onChange={(auto) => void set({ auto })} />
        </StudioCard>
      </div>

      <div className="flex min-w-0 flex-col gap-[18px] xl:sticky xl:top-4">
        <StudioCard className="flex flex-col gap-3 p-[18px] sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-[15px] font-semibold text-st-ink">{people(players.length)}</span>
            <span className="text-[13px] text-st-subtle">{open.problems[0] ?? [formatText(config.size, config.team).es, config.series > 1 || config.finalSeries > 1 ? `hasta ${plays} partidas` : `${plays} partidas`, missing ? `${missing === 1 ? "falta" : "faltan"} ${missing} por darle juego` : "", late ? `${late} no ${late === 1 ? "ha" : "han"} entrado` : ""].filter(Boolean).join(" · ")}</span>
          </div>
          <div className="flex items-center gap-2">
            <StudioButton size="lg" variant={erase ? "danger" : "danger-ghost"} disabled={busy} onBlur={() => setErase(false)} onClick={() => (erase ? void act("cancel") : setErase(true))}>
              <Trash2 className="h-4 w-4" /> {erase ? "Sí, borrarlo" : "Borrar"}
            </StudioButton>
            <StudioButton size="lg" variant="primary" className="max-sm:flex-1" disabled={busy || open.problems.length > 0} onClick={() => void act("start")}>
              <Play className="h-4 w-4 fill-current" /> Empezar torneo
            </StudioButton>
          </div>
        </StudioCard>
        {matches.length ? (
          <StudioCard className="flex min-w-0 flex-col gap-4 p-[18px]">
            <p className="text-[13px] text-st-subtle">{picked === null ? `Toca a dos personas para cambiarlas de ${config.team ? "equipo" : "lugar"}, o una partida para escoger su juego.` : `¿Con quién cambia de ${config.team ? "equipo" : "lugar"} @${players[picked]?.name}?`}</p>
            <Bracket view={view} skin="st" askGame onMatch={(id) => setAsking({ kind: "match", id, index: 0 })} onPerson={tapPerson} picked={picked} />
          </StudioCard>
        ) : null}
      </div>

      <PeopleDrawer
        open={asking?.kind === "people"}
        title="Agregar personas"
        taken={players.map((p) => p.id)}
        room={MAX_PLAYERS - players.length}
        onClose={close}
        onPick={async (customerIds) => {
          if (await act("add", { customerIds })) close();
        }}
      />
      <GameDrawers asking={asking} open={open} good={good} act={act} set={set} setAsking={setAsking} />
      <DrawerFrame open={asking?.kind === "prize"} title="Poner un premio" onClose={close}>
        {asking?.kind === "prize" ? (
          <>
            <Group label="Para el">
              <StudioChips label="Para qué lugar" value={asking.place} onChange={(place) => setAsking({ kind: "prize", place })} options={[1, 2, 3, 4].map((n) => ({ value: n, label: `${n}.º lugar` }))} />
            </Group>
            <PrizeView
              busy={busy}
              onPick={(prize) => {
                void act("prize", { prizeId: prize.id, place: asking.place, add: true });
                close();
              }}
            />
          </>
        ) : null}
      </DrawerFrame>
    </div>
  );
}

export function GameRow({ game, title, several, missing, onPick }: { game: GameKey | null; /** La ronda. */ title?: string; /** Cada partida trae el suyo. */ several?: boolean; /** A alguna le falta. */ missing?: boolean; onPick: () => void }) {
  return (
    <div className="flex items-center gap-3">
      {game ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={GAMES[game].cover} alt="" className="h-12 w-12 shrink-0 rounded-st bg-st-muted object-cover" />
      ) : (
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-st bg-st-muted text-st-subtle">
          <Gamepad2 className="h-5 w-5" aria-hidden />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        {title ? <span className="truncate text-xs text-st-subtle">{title}</span> : null}
        <span className={cn("truncate text-sm font-semibold", (game || several) && !missing ? "text-st-ink" : "text-st-warn-ink")}>{game ? GAMES[game].name.es : missing ? "Faltan algunos" : several ? "Varios juegos" : "Falta elegirlo"}</span>
      </span>
      <StudioButton size="sm" onClick={onPick}>
        {game || several ? "Cambiar" : "Elegir"}
      </StudioButton>
    </div>
  );
}

function BerriesField({ label, value, onSave }: { label: string; value: number[]; onSave: (next: number[]) => void }) {
  const field = useTyping(value, onSave);
  return (
    <Group label={label}>
      <div className="grid grid-cols-4 gap-2">
        {field.shown.map((n, i) => (
          <label key={i} className="flex flex-col gap-1">
            <span className="text-xs text-st-subtle">{i + 1}.º</span>
            <StudioInput inputMode="numeric" aria-label={`Berries del ${i + 1}.º lugar`} value={n} onBlur={field.flush} onChange={(e) => field.type(field.shown.map((x, k) => (k === i ? Math.min(MAX_BERRIES, Number(e.target.value.replace(/\D/g, "")) || 0) : x)))} />
          </label>
        ))}
      </div>
    </Group>
  );
}

/** Escoger el juego: del torneo, de una ronda, de una partida, o de cuáles se sortea. */
function GameDrawers({ asking, open, good, act, set, setAsking }: { asking: Asking | null; open: TorneoOpen; good: GameKey[]; act: TorneosState["act"]; set: TorneosState["set"]; setAsking: (next: Asking | null) => void }) {
  const { config, matches } = open;
  const close = () => setAsking(null);
  const match = asking?.kind === "match" ? matches.find((m) => m.id === asking.id) : undefined;
  const round = asking?.kind === "round" ? matches.filter((m) => m.round === asking.round && m.slots.length > 1) : [];
  return (
    <>
      <DrawerFrame open={asking?.kind === "one"} title="Un solo juego" width="max-w-2xl" onClose={close}>
        <GamePick
          value={config.game}
          only={good}
          onChange={(game) => {
            void set({ game });
            close();
          }}
        />
      </DrawerFrame>
      <DrawerFrame
        open={asking?.kind === "pool"}
        title="De cuáles se sortea"
        width="max-w-2xl"
        onClose={close}
        footer={
          <div className="flex items-center justify-between gap-3">
            <span className="text-[13px] text-st-subtle">{config.pool.length ? `${config.pool.length} elegidos` : "Sin marcar ninguno, salen todos."}</span>
            <StudioButton disabled={!config.pool.length} onClick={() => void set({ pool: [] })}>
              Que salgan todos
            </StudioButton>
          </div>
        }
      >
        <GamePick value={config.pool} only={good} onChange={(game) => void set({ pool: config.pool.includes(game) ? config.pool.filter((g) => g !== game) : [...config.pool, game] })} />
      </DrawerFrame>
      <DrawerFrame open={asking?.kind === "round"} title={asking?.kind === "round" ? `Juego de ${roundName(matches, asking.round).es}` : ""} width="max-w-2xl" onClose={close}>
        {asking?.kind === "round" ? (
          <GamePick
            value={null}
            only={gamesFor(round.map((m) => m.slots.length), config.team)}
            onChange={(game) => {
              void act("game", { round: asking.round, game });
              close();
            }}
          />
        ) : null}
      </DrawerFrame>
      <DrawerFrame open={Boolean(match)} title={match ? `Juego de ${matchName(matches, match).es}` : ""} width="max-w-2xl" onClose={close}>
        {match && asking?.kind === "match" ? <MatchGame match={match} team={config.team} index={asking.index} onIndex={(index) => setAsking({ ...asking, index })} onPick={(index, game) => void act("game", { match: match.id, index, game }).then((ok) => ok && index === match.games.length - 1 && close())} /> : null}
      </DrawerFrame>
    </>
  );
}

/** El juego de una partida; si es a varias, uno para cada una. */
export function MatchGame({ match, team, index, onIndex, onPick }: { match: TorneoMatch; /** De cuántos es cada equipo; 0 = sin equipos. */ team: number; index: number; onIndex: (index: number) => void; onPick: (index: number, game: GameKey) => void }) {
  const at = Math.max(index, match.plays.length);
  return (
    <>
      {match.games.length > 1 ? (
        <StudioChips label="Cuál de la serie" value={at} onChange={onIndex} options={match.games.map((g, i) => ({ value: i, label: `${i + 1}. ${g ? GAMES[g].name.es : "Falta"}`, disabled: i < match.plays.length }))} />
      ) : null}
      <GamePick
        value={match.games[at] ?? null}
        only={(Object.keys(GAMES) as GameKey[]).filter((g) => fits(g, match.slots.length, team))}
        onChange={(game) => {
          onPick(at, game);
          if (at < match.games.length - 1) onIndex(at + 1);
        }}
      />
    </>
  );
}
