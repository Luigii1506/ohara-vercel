"use client";

import { useState } from "react";
import { ChevronRight, Crown, Flame, Trophy } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Avatar } from "@/components/juegos/NameEntry";
import { At, Bar, Figure, MEDAL, Place, Stage, StageArt, isMe, type OpenPlayer } from "@/components/juegos/ranking/parts";
import { Button, EmptyState } from "@/components/oh";
import { gamesText, levelText, pct, placeOf, winsText } from "@/lib/chests/ranking";
import type { RankBoard, RankRow } from "@/lib/chests/rankingServer";
import { GAMES, isTableGame, type GameKey } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/** Quién gana más: los tres primeros en su podio y todos los demás en la tabla. Los de una persona van por su mejor marca. */
const FIRST = 10;
const isSolo = (game: GameKey | null) => game !== null && !isTableGame(game);

export function Winners({ board, when, me, onOpen }: { board: RankBoard; when: string; me: string | null; onOpen: OpenPlayer }) {
  const { tx, lang } = useI18n();
  const [all, setAll] = useState(false);
  const { game, people } = board;
  const solo = isSolo(game);
  if (!people.length) return <EmptyState icon={<Trophy className="h-6 w-6" />} title={tx("Todavía no hay ganadores", "No winners yet")} />;
  // En el podio, los tres primeros que ya ganaron algo.
  const podium = people.slice(0, 3).filter((p) => (solo ? p.best : p.wins));
  const rest = people.slice(podium.length);
  const shown = all ? rest : rest.slice(0, FIRST);
  const mine = people.find((p) => isMe(p.face, me));
  const hidden = mine && !podium.includes(mine) && !shown.includes(mine) ? mine : null;
  const best = solo ? (people[0].best?.score ?? 0) : 0;
  const row = (p: RankRow, i: number) => <PersonRow key={p.face?.name} row={p} game={game} best={best} me={me} delay={i} onOpen={onOpen} />;
  const players = people.length === 1 ? tx("1 jugador", "1 player") : tx(`${people.length} jugadores`, `${people.length} players`);
  return (
    <div className="flex flex-col gap-5">
      <Stage
        art={<StageArt game={game} games={board.games.map((g) => g.game)} />}
        title={game ? GAMES[game].name[lang] : tx("Todos los juegos", "All games")}
        note={[[gamesText(board.total)[lang], when].filter(Boolean).join(" "), players].join(" · ")}
      >
        <Podium rows={podium} game={game} me={me} onOpen={onOpen} />
      </Stage>
      {mine && !podium.includes(mine) ? <MyPlace mine={mine} people={people} game={game} /> : null}
      {rest.length ? (
        <div className="overflow-hidden rounded-oh-card border border-oh-border bg-oh-surface shadow-oh-card">
          <div aria-hidden className={cn(GRID, "hidden border-b border-oh-border bg-oh-muted/50 px-5 py-2.5 text-[13px] font-medium text-oh-subtle md:grid")}>
            <span />
            <span>{tx("Jugador", "Player")}</span>
            <span>{solo ? tx("Contra el récord", "Against the record") : tx("De las que juega, gana", "Win rate")}</span>
            <span>{solo ? tx("Dificultad", "Difficulty") : tx("Racha", "Streak")}</span>
            <span className="text-right">{solo ? tx("Mejor marca", "Best score") : tx("Ganadas", "Wins")}</span>
          </div>
          <ol className="divide-y divide-oh-border">
            {shown.map(row)}
            {hidden ? (
              <li className="py-0.5 text-center text-oh-subtle" aria-hidden>
                ···
              </li>
            ) : null}
            {hidden ? row(hidden, 0) : null}
          </ol>
        </div>
      ) : null}
      {rest.length > FIRST ? (
        <Button variant="secondary" className="self-center" onClick={() => setAll(!all)}>
          {all ? tx("Ver menos", "Show less") : tx(`Ver a los ${people.length}`, `Show all ${people.length}`)}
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
  return (row: RankRow) => (isSolo(game) ? GAMES[game!].score(row.best?.score ?? 0)[lang] : winsText(row.wins)[lang]);
}

// ─── El podio ─────────────────────────────────────────────────────────────

/** Qué tan alto es el escalón de cada lugar. Empatados = la misma altura. */
const STEP: Record<number, string> = { 1: "min-h-[164px] bg-white/[0.13] md:min-h-[194px]", 2: "min-h-[134px] bg-white/[0.08] md:min-h-[156px]", 3: "min-h-[116px] bg-white/[0.08] md:min-h-[128px]" };

function Podium({ rows, game, me, onOpen }: { rows: RankRow[]; game: GameKey | null; me: string | null; onOpen: OpenPlayer }) {
  const { tx, lang } = useI18n();
  const figure = useMainFigure(game);
  if (!rows.length)
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
        <Crown className="h-10 w-10 text-oh-gold" aria-hidden />
        <p className="text-lg font-semibold">{tx("El primer lugar está libre", "First place is up for grabs")}</p>
      </div>
    );
  const solo = isSolo(game);
  // En la pantalla: 2.º, 1.º, 3.º; para quien oye la página, en orden.
  const order = rows.length > 1 ? ["order-2", "order-1", "order-3"] : ["order-1"];
  return (
    <ol className="mx-auto mt-auto flex w-full max-w-[640px] items-end justify-center gap-2 pt-6 md:gap-4 md:pt-8">
      {rows.map((row, i) => {
        const name = row.face?.name ?? "?";
        const first = row.place === 1;
        const medal = MEDAL[row.place] ?? MEDAL[3];
        const enter = { "--i": rows.length - i } as React.CSSProperties;
        return (
          <li key={name} className={cn("min-w-0 max-w-[200px] flex-1", order[i])}>
            <button type="button" onClick={() => onOpen(name)} className="group/step flex w-full flex-col items-center outline-none">
              <span className="oh-rise flex w-full flex-col items-center" style={{ "--i": 4 + (rows.length - i) * 3 } as React.CSSProperties}>
                {first ? <Crown className="mb-1.5 h-7 w-7 fill-current text-oh-gold md:h-8 md:w-8" aria-hidden /> : null}
                <span className="relative">
                  <Avatar
                    name={name}
                    src={row.face?.avatarUrl ?? null}
                    className={cn(
                      "ring-[3px] ring-offset-[3px] ring-offset-oh-bar transition-[scale] duration-300 group-hover/step:scale-[1.04]",
                      medal.ring,
                      first ? "h-[84px] w-[84px] text-4xl md:h-28 md:w-28" : "h-16 w-16 text-2xl md:h-20 md:w-20",
                    )}
                  />
                  <span className={cn("absolute -bottom-2 left-1/2 grid h-7 min-w-7 -translate-x-1/2 place-items-center rounded-full px-1.5 text-[13px] font-bold tabular-nums ring-[3px] ring-oh-bar", medal.fill)}>{placeOf(row.place, lang)}</span>
                </span>
                <span className={cn("mb-2 mt-4 grid h-[2.6em] w-full place-items-center text-center font-semibold leading-tight text-oh-on-bar group-hover/step:underline group-focus-visible/step:underline", first ? "text-[15px] md:text-lg" : "text-[13px] md:text-[15px]")}>
                  <span className="line-clamp-2 w-full">{isMe(row.face, me) ? tx("Tú", "You") : <At name={name} />}</span>
                </span>
              </span>
              <span className="w-full overflow-hidden rounded-t-[10px]">
                <span className={cn("oh-step-up flex w-full flex-col items-center border-t-[3px] px-1 pb-4 pt-3 text-center md:pt-5", STEP[row.place] ?? STEP[3], medal.line)} style={enter}>
                  <Figure stack text={figure(row)} className={cn(first ? "text-[34px] text-oh-gold md:text-[42px]" : "text-[26px] md:text-[32px]")} unit="text-[13px] font-medium text-oh-bar-subtle" />
                  <span className="mt-1 text-[12px] tabular-nums text-oh-bar-subtle md:text-[13px]">{solo ? gamesText(row.games)[lang] : tx(`${pct(row.wins, row.games)} de ${row.games}`, `${pct(row.wins, row.games)} of ${row.games}`)}</span>
                  {first ? <Streak now={row.now} className="mt-2 text-oh-gold max-[359px]:text-[12px] max-[359px]:[&>svg]:hidden" /> : null}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** Las que lleva ganadas seguidas. Con una no es racha. */
function Streak({ now, className }: { now: number; className?: string }) {
  const { tx } = useI18n();
  if (now < 2) return null;
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-semibold", className)}>
      <Flame className="h-3.5 w-3.5 fill-current" aria-hidden />
      {tx(`${now} seguidas`, `${now} in a row`)}
    </span>
  );
}

// ─── La tabla ─────────────────────────────────────────────────────────────

/** Cuánto le falta para alcanzar a quien va arriba. */
function MyPlace({ mine, people, game }: { mine: RankRow; people: RankRow[]; game: GameKey | null }) {
  const { tx, lang } = useI18n();
  const solo = isSolo(game);
  const of = (p: RankRow) => (solo ? (p.best?.score ?? 0) : p.wins);
  const next = people.filter((p) => of(p) > of(mine)).at(-1);
  const left = next ? of(next) - of(mine) : 0;
  const name = `@${next?.face?.name}`;
  return (
    <div className="flex items-center gap-3 rounded-oh-card border border-oh-gold bg-oh-gold-soft px-4 py-3 text-[15px] text-oh-ink">
      <b className="shrink-0 text-xl font-bold tabular-nums text-oh-heading">{placeOf(mine.place, lang)}</b>
      <span className="min-w-0 break-words">
        {tx("Vas en este lugar.", "You’re in this place.")}{" "}
        {next && next.face
          ? solo
            ? tx(`Supera ${GAMES[game!].score(of(next)).es} para pasar a ${name}.`, `Beat ${GAMES[game!].score(of(next)).en} to pass ${name}.`)
            : left === 1
              ? tx(`Te falta 1 ganada para alcanzar a ${name}.`, `1 more win to catch ${name}.`)
              : tx(`Te faltan ${left} ganadas para alcanzar a ${name}.`, `${left} more wins to catch ${name}.`)
          : null}
      </span>
    </div>
  );
}

const GRID = "grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-x-3 md:grid-cols-[36px_minmax(0,1.3fr)_minmax(140px,1fr)_150px_110px] md:gap-x-6";

function PersonRow({ row, game, best, me, delay, onOpen }: { row: RankRow; game: GameKey | null; /** La marca más alta (juegos de una persona). */ best: number; me: string | null; delay: number; onOpen: OpenPlayer }) {
  const { tx, lang } = useI18n();
  const figure = useMainFigure(game);
  const solo = isSolo(game);
  const own = isMe(row.face, me);
  const name = row.face?.name ?? "?";
  const share = solo ? (best ? (row.best?.score ?? 0) / best : 0) : row.wins / Math.max(1, row.games);
  const level = row.best ? levelText(row.best, lang) : "";
  const told = solo ? gamesText(row.games)[lang] : tx(`${pct(row.wins, row.games)} de ${row.games}`, `${pct(row.wins, row.games)} of ${row.games}`);
  return (
    <li className={cn(own && "bg-oh-gold-soft")}>
      <button type="button" onClick={() => onOpen(name)} className={cn("group/row grid w-full px-3 py-3 text-left outline-none transition-colors hover:bg-oh-muted/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-oh-gold md:px-5", GRID)}>
        <Place place={row.place} className="justify-self-center" />
        <span className="flex min-w-0 items-center gap-3">
          <Avatar name={name} src={row.face?.avatarUrl ?? null} className="h-11 w-11 text-lg" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[15px] font-semibold text-oh-heading group-hover/row:underline">{own ? tx("Tú", "You") : `@${name}`}</span>
            <span className="flex flex-wrap items-center gap-x-2 text-[13px] tabular-nums text-oh-subtle md:hidden">
              {[told, solo ? level : ""].filter(Boolean).join(" · ")}
              <Streak now={row.now} className="text-oh-gold-ink" />
            </span>
            {solo ? <span className="hidden text-[13px] text-oh-subtle md:block">{told}</span> : null}
          </span>
        </span>
        <span className="hidden items-center gap-3 md:flex">
          <Bar value={share} delay={delay} className="w-full max-w-[180px]" />
          <span className="w-[86px] shrink-0 whitespace-nowrap text-[13px] tabular-nums text-oh-subtle">{solo ? `${Math.round(share * 100)}\u00a0%` : told}</span>
        </span>
        <span className="hidden text-[13px] text-oh-subtle md:block">
          {solo ? level || "—" : row.now > 1 ? <Streak now={row.now} className="text-oh-gold-ink" /> : row.streak > 1 ? tx(`Mejor: ${row.streak} seguidas`, `Best: ${row.streak} in a row`) : "—"}
        </span>
        <span className="flex items-center justify-end gap-1 text-right">
          <span className="[&>span]:items-end">
            <Figure stack text={figure(row)} className="text-xl text-oh-heading" unit={cn("text-xs text-oh-subtle", !solo && "md:hidden")} />
          </span>
          <ChevronRight className="hidden h-4 w-4 text-oh-faint md:block" aria-hidden />
        </span>
      </button>
    </li>
  );
}
