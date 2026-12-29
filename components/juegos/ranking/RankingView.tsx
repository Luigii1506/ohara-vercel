"use client";

import { useEffect, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Crown, Flame, Gamepad2, Trophy } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Avatar } from "@/components/juegos/NameEntry";
import { MatchList } from "@/components/juegos/ranking/MatchList";
import { PlayerSheet } from "@/components/juegos/ranking/PlayerSheet";
import { Cover, Who, askRanking, isMe, useWhen, type OpenPlayer } from "@/components/juegos/ranking/parts";
import { Button, EmptyState, IconButton, Segmented, Skeleton } from "@/components/oh";
import { gamesText, levelText, pct, placeOf, recordTitle, recordValue, winsText } from "@/lib/chests/ranking";
import type { RankBoard, RankMarkRow, RankRange, RankRecord, RankRow } from "@/lib/chests/rankingServer";
import { GAMES, isGameKey, isTableGame, type GameKey } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/**
 * /juegos → Ranking (dueño 2026-12-29): quién gana más, los récords y todas las partidas, de cada juego o de todos juntos. El juego elegido
 * va en la dirección (?ver=ranking&juego=domino) para poder compartirlo.
 */
type Part = "tabla" | "records" | "partidas";
const FIRST = 10;

export function RankingView({ me }: { /** Su usuario, si ya entró. */ me: string | null }) {
  const { tx, lang } = useI18n();
  const { day } = useWhen();
  const [game, setGame] = useState<GameKey | null>(null);
  const [range, setRange] = useState<RankRange>("siempre");
  const [part, setPart] = useState<Part>("tabla");
  const [player, setPlayer] = useState<string | null>(null);

  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get("juego");
    if (isGameKey(asked)) setGame(asked);
  }, []);
  const choose = (next: GameKey | null) => {
    setGame(next);
    window.history.replaceState(null, "", `${window.location.pathname}?ver=ranking${next ? `&juego=${next}` : ""}`);
  };

  const { data, isError, isPlaceholderData, refetch } = useQuery({
    queryKey: ["juegos-ranking", game, range],
    queryFn: () => askRanking<RankBoard>({ game, range }),
    placeholderData: keepPreviousData,
    staleTime: 20_000,
    refetchOnMount: true,
    refetchInterval: 60_000,
  });

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <GamePicker game={game} games={data?.games ?? []} onChange={choose} />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="font-oh-display text-2xl text-oh-heading">{game ? GAMES[game].name[lang] : tx("Todos los juegos", "All games")}</h2>
          <p className="text-[15px] text-oh-subtle">
            {data && !isPlaceholderData ? gamesText(data.total)[lang] : " "}
            {data?.liveAt && range === "live" ? tx(` en el live del ${day(data.liveAt)}`, ` in the live on ${day(data.liveAt)}`) : range === "semana" ? tx(" de lunes a hoy", " since Monday") : ""}
          </p>
        </div>
        <Segmented
          ariaLabel={tx("De cuándo", "When")}
          value={range}
          onChange={setRange}
          className="max-md:flex max-md:w-full [&>button]:max-md:flex-1 [&>button]:max-md:px-2"
          options={[
            { value: "siempre", label: tx("Siempre", "All time") },
            { value: "semana", label: tx("Esta semana", "This week") },
            { value: "live", label: tx("Último live", "Last live") },
          ]}
        />
      </div>
      <Tabs value={part} onChange={setPart} />
      {isError && !data ? (
        <EmptyState
          icon={<Trophy className="h-6 w-6" />}
          title={tx("No se pudo cargar", "Couldn’t load")}
          action={
            <Button variant="secondary" onClick={() => void refetch()}>
              {tx("Intentar otra vez", "Try again")}
            </Button>
          }
        />
      ) : !data ? (
        <Skeleton className="h-96 w-full rounded-oh-card" />
      ) : (
        <div className={cn("transition-opacity", isPlaceholderData && "opacity-50")} aria-busy={isPlaceholderData}>
          {!data.total ? (
            <EmptyState icon={<Gamepad2 className="h-6 w-6" />} title={tx("Todavía no hay partidas", "No matches yet")} description={range === "siempre" ? tx("Juega una y sé el primero en salir aquí.", "Play one and be the first on this list.") : tx("Elige «Siempre» para ver las de antes.", "Choose “All time” to see earlier ones.")} />
          ) : part === "tabla" ? (
            <Table key={`${data.game}-${range}`} board={data} me={me} onOpen={setPlayer} />
          ) : part === "records" ? (
            <Records board={data} me={me} onOpen={setPlayer} onGame={choose} />
          ) : (
            <MatchList game={game} range={range} me={me} onOpen={setPlayer} />
          )}
        </div>
      )}
      <PlayerSheet name={player} me={me} onOpen={setPlayer} onClose={() => setPlayer(null)} />
    </div>
  );
}

function Tabs({ value, onChange }: { value: Part; onChange: (part: Part) => void }) {
  const { tx } = useI18n();
  const options: { value: Part; label: string }[] = [
    { value: "tabla", label: tx("Quién gana más", "Top players") },
    { value: "records", label: tx("Récords", "Records") },
    { value: "partidas", label: tx("Partidas", "Matches") },
  ];
  return (
    <div role="tablist" aria-label={tx("Qué ver", "What to see")} className="oh-scroll-x flex gap-6 border-b border-oh-border">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn("relative h-12 shrink-0 text-[15px] font-semibold outline-none focus-visible:text-oh-heading", o.value === value ? "text-oh-heading" : "text-oh-subtle hover:text-oh-heading")}
        >
          {o.label}
          {o.value === value ? <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] rounded-t-sm bg-oh-gold" /> : null}
        </button>
      ))}
    </div>
  );
}

/** Los juegos con su portada, del más jugado al menos jugado. */
function GamePicker({ game, games, onChange }: { game: GameKey | null; games: RankBoard["games"]; onChange: (game: GameKey | null) => void }) {
  const { tx, lang } = useI18n();
  // El elegido siempre está, aunque en ese rango no se haya jugado.
  const all = game && !games.some((g) => g.game === game) ? [{ game, times: 0 }, ...games] : games;
  const option = (key: GameKey | null, label: string, cover: React.ReactNode) => {
    const active = key === game;
    return (
      <button key={key ?? "todos"} type="button" aria-pressed={active} onClick={() => onChange(key)} className="group/game flex w-[84px] shrink-0 snap-start flex-col items-center gap-2 outline-none">
        <span className={cn("rounded-[14px] border-2 p-0.5 transition-colors group-focus-visible/game:border-oh-gold", active ? "border-oh-gold" : "border-transparent")}>{cover}</span>
        <span className={cn("line-clamp-2 text-center text-[13px] leading-tight", active ? "font-semibold text-oh-heading" : "text-oh-subtle group-hover/game:text-oh-heading")}>{label}</span>
      </button>
    );
  };
  const strip = useRef<HTMLDivElement>(null);
  const chosen = all.length > 0;
  // El elegido, siempre a la vista (también al llegar con un link).
  useEffect(() => {
    const box = strip.current;
    const on = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (box && on) box.scrollTo({ left: on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
  }, [game, chosen]);
  const move = (to: 1 | -1) => strip.current?.scrollBy({ left: to * strip.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <div className="flex min-w-0 items-start gap-2">
      <IconButton aria-label={tx("Juegos anteriores", "Previous games")} className="mt-4 hidden shrink-0 md:inline-flex" onClick={() => move(-1)}>
        <ChevronLeft className="h-5 w-5" aria-hidden />
      </IconButton>
      <div ref={strip} className="oh-scroll-x relative -mx-4 flex min-w-0 flex-1 snap-x scroll-px-4 gap-2 px-4 pb-1 md:mx-0 md:scroll-px-0 md:px-0" role="group" aria-label={tx("Elige un juego", "Choose a game")}>
        {option(
          null,
          tx("Todos", "All"),
          <span className="grid h-[68px] w-[68px] place-items-center rounded-[10px] bg-oh-primary text-oh-on-primary">
            <Trophy className="h-7 w-7" aria-hidden />
          </span>,
        )}
        {all.map((g) => option(g.game, GAMES[g.game].name[lang], <Cover game={g.game} className="h-[68px] w-[68px] rounded-[10px]" />))}
      </div>
      <IconButton aria-label={tx("Más juegos", "More games")} className="mt-4 hidden shrink-0 md:inline-flex" onClick={() => move(1)}>
        <ChevronRight className="h-5 w-5" aria-hidden />
      </IconButton>
    </div>
  );
}

// ─── Quién gana más ───────────────────────────────────────────────────────

function Table({ board, me, onOpen }: { board: RankBoard; me: string | null; onOpen: OpenPlayer }) {
  const { tx } = useI18n();
  const [all, setAll] = useState(false);
  const solo = board.game !== null && !isTableGame(board.game);
  const people = board.people;
  if (!people.length) return <EmptyState icon={<Trophy className="h-6 w-6" />} title={tx("Todavía no hay ganadores", "No winners yet")} />;
  // Arriba, los tres primeros que ya ganaron algo.
  const podium = people.slice(0, 3).filter((p) => (solo ? p.best : p.wins));
  const rest = people.slice(podium.length);
  const shown = all ? rest : rest.slice(0, FIRST);
  const mine = people.find((p) => isMe(p.face, me));
  const hidden = mine && !podium.includes(mine) && !shown.includes(mine) ? mine : null;
  const row = (p: RankRow) => <PersonRow key={p.face?.name} row={p} game={board.game} me={me} onOpen={onOpen} />;
  return (
    <div className="flex flex-col gap-5">
      <Podium rows={podium} game={board.game} me={me} onOpen={onOpen} />
      {rest.length ? (
        <ol className="overflow-hidden rounded-oh-card border border-oh-border bg-oh-surface shadow-oh-card">
          {shown.map(row)}
          {hidden ? <li className="border-t border-oh-border py-1 text-center text-oh-subtle" aria-hidden>···</li> : null}
          {hidden ? row(hidden) : null}
        </ol>
      ) : null}
      {rest.length > FIRST ? (
        <Button variant="secondary" className="self-center" onClick={() => setAll(!all)}>
          {all ? tx("Ver menos", "Show less") : tx(`Ver a todos (${people.length})`, `Show everyone (${people.length})`)}
        </Button>
      ) : null}
      <p className="text-[13px] text-oh-subtle">
        {solo
          ? tx("Se ordena por la mejor marca de cada quien.", "Sorted by each player’s best score.")
          : tx("Se ordena por partidas ganadas; si empatan, va arriba quien necesitó menos. Las salas privadas no cuentan.", "Sorted by wins; ties go to whoever needed fewer matches. Private rooms don’t count.")}
      </p>
    </div>
  );
}

/** Lo grande de cada quien: sus ganadas o, en los de una persona, su mejor marca. */
function useMainFigure(game: GameKey | null) {
  const { lang } = useI18n();
  const solo = game !== null && !isTableGame(game);
  return (row: RankRow) => (solo ? GAMES[game].score(row.best?.score ?? 0)[lang] : winsText(row.wins)[lang]);
}

function Podium({ rows, game, me, onOpen }: { rows: RankRow[]; game: GameKey | null; me: string | null; onOpen: OpenPlayer }) {
  const { tx, lang } = useI18n();
  const figure = useMainFigure(game);
  if (!rows.length) return null;
  const solo = game !== null && !isTableGame(game);
  // En la pantalla: 2.º, 1.º, 3.º; para quien oye la página, en orden.
  const order = ["order-2", "order-1", "order-3"];
  return (
    <ol className="mx-auto flex w-full max-w-2xl items-end justify-center gap-2 pt-7 sm:gap-4">
      {rows.map((row, i) => {
        const first = i === 0;
        const name = row.face?.name ?? "?";
        return (
          <li key={name} className={cn("min-w-0 max-w-[210px] flex-1", order[i])}>
            <button
              type="button"
              onClick={() => onOpen(name)}
              className={cn(
                "oh-lift relative flex w-full flex-col items-center rounded-oh-card border bg-oh-surface px-2 pb-4 shadow-oh-card outline-none focus-visible:ring-2 focus-visible:ring-oh-gold",
                first ? "border-oh-gold pt-12" : "border-oh-border pt-9",
              )}
            >
              <span className={cn("absolute", first ? "-top-9" : "-top-7")}>
                <Avatar name={name} src={row.face?.avatarUrl ?? null} className={cn("ring-4", first ? "h-[76px] w-[76px] text-3xl ring-oh-gold" : "h-14 w-14 text-xl ring-oh-border")} />
                {first ? (
                  <span className="absolute -right-2 -top-2 grid h-8 w-8 place-items-center rounded-full bg-oh-gold text-oh-on-gold ring-2 ring-oh-surface">
                    <Crown className="h-4 w-4" aria-hidden />
                  </span>
                ) : null}
              </span>
              <span className={cn("font-bold tabular-nums text-oh-gold-ink", first ? "text-lg" : "text-[15px]")}>{placeOf(row.place, lang)}</span>
              <span className={cn("w-full truncate text-center font-semibold text-oh-heading", first ? "text-[15px] sm:text-lg" : "text-sm sm:text-[15px]")}>{isMe(row.face, me) ? tx("Tú", "You") : `@${name}`}</span>
              <span className="mt-1 text-center text-sm font-semibold tabular-nums text-oh-ink">{figure(row)}</span>
              <span className="text-center text-[13px] tabular-nums text-oh-subtle">{solo ? <GamesPlayed row={row} /> : tx(`de ${row.games} · ${pct(row.wins, row.games)}`, `of ${row.games} · ${pct(row.wins, row.games)}`)}</span>
              <Streak now={row.now} className="mt-1" />
            </button>
          </li>
        );
      })}
    </ol>
  );
}
function GamesPlayed({ row }: { row: RankRow }) {
  const { lang } = useI18n();
  return <>{gamesText(row.games)[lang]}</>;
}

/** Las que lleva ganadas seguidas. Con una no es racha. */
function Streak({ now, className }: { now: number; className?: string }) {
  const { tx } = useI18n();
  if (now < 2) return null;
  return (
    <span className={cn("inline-flex items-center gap-0.5 whitespace-nowrap text-[13px] font-semibold text-oh-gold-ink", className)}>
      <Flame className="h-3.5 w-3.5" aria-hidden />
      {tx(`${now} seguidas`, `${now} in a row`)}
    </span>
  );
}

function PersonRow({ row, game, me, onOpen }: { row: RankRow; game: GameKey | null; me: string | null; onOpen: OpenPlayer }) {
  const { tx, lang } = useI18n();
  const figure = useMainFigure(game);
  const solo = game !== null && !isTableGame(game);
  const own = isMe(row.face, me);
  const name = row.face?.name ?? "?";
  return (
    <li className={cn("border-t border-oh-border first:border-t-0", own && "bg-oh-gold-soft")}>
      <button type="button" onClick={() => onOpen(name)} className="flex w-full items-center gap-3 px-3 py-3 text-left outline-none hover:bg-oh-muted/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-oh-gold sm:px-4">
        <span className="w-8 shrink-0 text-center text-[15px] font-bold tabular-nums text-oh-subtle">{row.place}</span>
        <Avatar name={name} src={row.face?.avatarUrl ?? null} className="h-10 w-10 text-base" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[15px] font-semibold text-oh-heading">{own ? tx("Tú", "You") : `@${name}`}</span>
          <span className="flex flex-wrap gap-x-2 text-[13px] tabular-nums text-oh-subtle">
            {solo ? [gamesText(row.games)[lang], row.best ? levelText(row.best, lang) : ""].filter(Boolean).join(" · ") : tx(`de ${row.games} · ${pct(row.wins, row.games)}`, `of ${row.games} · ${pct(row.wins, row.games)}`)}
            <Streak now={row.now} />
          </span>
        </span>
        <span className="shrink-0 text-right text-[15px] font-semibold tabular-nums text-oh-ink">{figure(row)}</span>
      </button>
    </li>
  );
}

// ─── Récords ──────────────────────────────────────────────────────────────

function Records({ board, me, onOpen, onGame }: { board: RankBoard; me: string | null; onOpen: OpenPlayer; onGame: (game: GameKey) => void }) {
  const { tx } = useI18n();
  if (!board.records.length && !board.hall.length) return <EmptyState icon={<Trophy className="h-6 w-6" />} title={tx("Todavía no hay récords", "No records yet")} />;
  const title = "font-oh-display text-xl text-oh-heading";
  return (
    <div className="flex flex-col gap-8">
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {board.records.map((r) => (
          <li key={r.kind}>
            <RecordCard record={r} game={board.game} me={me} onOpen={onOpen} />
          </li>
        ))}
      </ul>
      {board.marks.length > 1 ? (
        <section className="flex flex-col gap-3">
          <h3 className={title}>{tx("Las mejores marcas", "Top scores")}</h3>
          <Marks marks={board.marks} game={board.game!} me={me} onOpen={onOpen} />
        </section>
      ) : null}
      {board.hall.length ? (
        <section className="flex flex-col gap-3">
          <h3 className={title}>{tx("El récord de cada juego", "The record in every game")}</h3>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {board.hall.map((h) => (
              <li key={h.game}>
                <HallCard hall={h} me={me} onOpen={onOpen} onGame={onGame} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function useRecordNote() {
  const { tx, lang } = useI18n();
  const { day } = useWhen();
  return (r: RankRecord) =>
    [r.level === undefined ? "" : levelText({ level: r.level, mode: r.mode ?? null }, lang), r.at ? day(r.at) : "", r.tied ? tx(`empate con ${r.tied} más`, `tied with ${r.tied} more`) : ""].filter(Boolean).join(" · ");
}

function RecordCard({ record, game, me, onOpen }: { record: RankRecord; game: GameKey | null; me: string | null; onOpen: OpenPlayer }) {
  const { lang } = useI18n();
  const told = useRecordNote()(record);
  // Solo hay reacciones en un juego: entre los de todos, decir cuál.
  const note = record.kind === "reflex" && !game ? `${GAMES.espadas.name[lang]} · ${told}` : told;
  return (
    <article className="flex h-full flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-4 shadow-oh-card">
      <div className="flex flex-col gap-0.5">
        <span className="text-[13px] text-oh-subtle">{recordTitle(record.kind)[lang]}</span>
        <b className="text-xl font-bold tabular-nums text-oh-heading">{recordValue(record, game)[lang]}</b>
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2 text-[15px]">
        <Who face={record.face} me={me} onOpen={onOpen} size="h-8 w-8 text-sm" className="max-w-full" />
        {record.rival !== undefined ? (
          <>
            <span className="text-[13px] text-oh-subtle">vs</span>
            <Who face={record.rival} me={me} onOpen={onOpen} size="h-8 w-8 text-sm" className="max-w-full" />
          </>
        ) : null}
      </div>
      {note ? <span className="text-[13px] text-oh-subtle">{note}</span> : null}
    </article>
  );
}

function Marks({ marks, game, me, onOpen }: { marks: RankMarkRow[]; game: GameKey; me: string | null; onOpen: OpenPlayer }) {
  const { lang } = useI18n();
  const { day } = useWhen();
  return (
    <ol className="divide-y divide-oh-border overflow-hidden rounded-oh-card border border-oh-border bg-oh-surface shadow-oh-card">
      {marks.map((m, i) => (
        <li key={i} className={cn("flex items-center gap-3 px-3 py-3 sm:px-4", isMe(m.face, me) && "bg-oh-gold-soft")}>
          <span className="w-8 shrink-0 text-center text-[15px] font-bold tabular-nums text-oh-subtle">{m.place}</span>
          <Who face={m.face} me={me} onOpen={onOpen} className="flex-1 text-[15px]" />
          <span className="flex shrink-0 flex-col items-end">
            <span className="text-[15px] font-semibold tabular-nums text-oh-ink">{GAMES[game].score(m.score)[lang]}</span>
            <span className="text-[13px] text-oh-subtle">{[levelText(m, lang), day(m.at)].filter(Boolean).join(" · ")}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function HallCard({ hall, me, onOpen, onGame }: { hall: RankBoard["hall"][number]; me: string | null; onOpen: OpenPlayer; onGame: (game: GameKey) => void }) {
  const { tx, lang } = useI18n();
  const note = useRecordNote();
  const { game, record } = hall;
  return (
    <article className="flex h-full gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-3 shadow-oh-card">
      <button type="button" onClick={() => onGame(game)} aria-label={tx(`Ver el ranking de ${GAMES[game].name.es}`, `See the ${GAMES[game].name.en} ranking`)} className="shrink-0 self-start rounded-oh-control outline-none focus-visible:ring-2 focus-visible:ring-oh-gold">
        <Cover game={game} className="h-[76px] w-[76px]" />
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <button type="button" onClick={() => onGame(game)} className="truncate text-left text-[13px] text-oh-subtle hover:text-oh-heading hover:underline">
          {GAMES[game].name[lang]}
        </button>
        {record ? (
          <>
            <b className="text-base font-bold tabular-nums text-oh-heading">{recordValue(record, game)[lang]}</b>
            <Who face={record.face} me={me} onOpen={onOpen} size="h-6 w-6 text-xs" className="max-w-full self-start text-sm" />
            {note(record) ? <span className="text-[13px] text-oh-subtle">{note(record)}</span> : null}
          </>
        ) : (
          <span className="text-[15px] text-oh-subtle">{tx("Todavía sin récord", "No record yet")}</span>
        )}
      </div>
    </article>
  );
}
