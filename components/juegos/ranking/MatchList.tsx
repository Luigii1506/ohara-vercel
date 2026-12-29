"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { Bomb, Crown } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Avatar } from "@/components/juegos/NameEntry";
import { Cover, askRanking, isMe, useWhen, type OpenPlayer } from "@/components/juegos/ranking/parts";
import { Badge, Button, Skeleton } from "@/components/oh";
import { levelText } from "@/lib/chests/ranking";
import type { RankFace, RankMatch, RankMatches } from "@/lib/chests/rankingServer";
import { GAMES, isTableGame, type GameKey } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/** El historial: cada partida con todos los que jugaron, por día, de la más nueva a la más vieja. */
export function MatchList({ game, range, who, me, onOpen }: { game?: GameKey | null; range?: string; /** Solo las de alguien. */ who?: string; me?: string | null; onOpen: OpenPlayer }) {
  const { tx } = useI18n();
  const { group } = useWhen();
  const { data, isPending, isError, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ["juegos-partidas", game ?? null, range ?? null, who ?? null],
    queryFn: ({ pageParam }) => askRanking<RankMatches>({ matches: "1", game, range, who, before: pageParam }),
    initialPageParam: "",
    getNextPageParam: (last) => (last.more ? last.matches.at(-1)?.key : undefined),
    staleTime: 20_000,
    refetchOnMount: true,
  });
  if (isPending)
    return (
      <div className="flex flex-col gap-3" aria-hidden>
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 w-full rounded-[14px]" />
        ))}
      </div>
    );
  const matches = data?.pages.flatMap((page) => page.matches) ?? [];
  if (isError || !matches.length) return <p className="py-2 text-[15px] text-oh-subtle">{isError ? tx("No se pudo cargar. Inténtalo otra vez.", "Couldn’t load. Try again.") : tx("Todavía no hay partidas.", "No matches yet.")}</p>;
  const days: { label: string; matches: RankMatch[] }[] = [];
  for (const match of matches) {
    const label = group(match.at);
    if (days.at(-1)?.label === label) days.at(-1)!.matches.push(match);
    else days.push({ label, matches: [match] });
  }
  return (
    <div className="flex flex-col gap-7">
      {days.map((d) => (
        <section key={d.label} className="flex flex-col gap-3">
          <h3 className="text-[15px] font-semibold text-oh-heading">{d.label}</h3>
          <ul className={cn("grid grid-cols-1 gap-3", !who && "lg:grid-cols-2 lg:gap-4")}>
            {d.matches.map((match) => (
              <li key={match.key} className="min-w-0">
                <MatchCard match={match} me={me} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {hasNextPage ? (
        <Button variant="secondary" className="self-center" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
          {isFetchingNextPage ? tx("Cargando…", "Loading…") : tx("Ver más partidas", "See more matches")}
        </Button>
      ) : null}
    </div>
  );
}

function MatchCard({ match, me, onOpen }: { match: RankMatch; me?: string | null; onOpen: OpenPlayer }) {
  const { tx, lang } = useI18n();
  const { hour } = useWhen();
  const level = levelText(match, lang);
  const table = isTableGame(match.game);
  const score = (n: number) => GAMES[match.game].score(n)[lang];
  const nameOf = (face: RankFace) => (face ? (isMe(face, me) ? tx("Tú", "You") : `@${face.name}`) : tx("Alguien", "Someone"));
  // Arriba quien ganó (o quien jugó, en los de una persona); en los de parejas, los dos.
  const lead = match.players.filter((p) => (table ? p.place === 1 : true));
  const rest = match.players.filter((p) => !lead.includes(p));
  return (
    <article className="flex h-full overflow-hidden rounded-[14px] border border-oh-border bg-oh-surface shadow-oh-card">
      <Cover game={match.game} className="h-auto w-[84px] self-stretch rounded-none sm:w-[132px]" />
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-3.5 sm:p-4">
        <header className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col">
            <h4 className="truncate text-[15px] font-semibold text-oh-heading">{GAMES[match.game].name[lang]}</h4>
            <span className="text-[13px] text-oh-subtle">
              {hour(match.at)}
              {level ? <span className="sm:hidden"> · {level}</span> : null}
            </span>
          </div>
          {level ? <Badge className="hidden sm:inline-flex">{level}</Badge> : null}
        </header>
        <ul className="flex flex-col gap-2">
          {lead.map((p, i) => (
            <li key={i}>
              <button type="button" disabled={!p.face} onClick={() => p.face && onOpen(p.face.name)} className={cn("group/who flex w-full items-center gap-2.5 rounded-oh-control text-left outline-none focus-visible:ring-2 focus-visible:ring-oh-gold", table && "bg-oh-gold-soft p-2")}>
                <Avatar name={p.face?.name ?? "?"} src={p.face?.avatarUrl ?? null} className="h-9 w-9 text-sm" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-semibold leading-tight text-oh-heading group-enabled/who:group-hover/who:underline">{nameOf(p.face)}</span>
                  <span className="text-[13px] tabular-nums text-oh-subtle">{score(p.score)}</span>
                </span>
                {table ? <Crown className="mr-1 h-5 w-5 shrink-0 fill-oh-gold text-oh-gold" role="img" aria-label={tx("Ganó", "Won")} /> : null}
              </button>
            </li>
          ))}
        </ul>
        {rest.length ? (
          <ol className="flex flex-col gap-1.5">
            {rest.map((p, i) => (
              <li key={i} className="flex items-center gap-2 text-[14px]">
                <span className="w-5 shrink-0 text-center text-[13px] font-semibold tabular-nums text-oh-subtle">{p.place ?? "–"}</span>
                <button type="button" disabled={!p.face} onClick={() => p.face && onOpen(p.face.name)} className="flex min-w-0 flex-1 items-center gap-2 rounded-oh-control text-left outline-none focus-visible:ring-2 focus-visible:ring-oh-gold enabled:hover:underline">
                  <Avatar name={p.face?.name ?? "?"} src={p.face?.avatarUrl ?? null} className="h-6 w-6 text-xs" />
                  <span className="truncate text-oh-ink">{nameOf(p.face)}</span>
                </button>
                <span className="shrink-0 text-[13px] tabular-nums text-oh-subtle">{score(p.score)}</span>
              </li>
            ))}
          </ol>
        ) : null}
        {match.sacrifices.length ? (
          <ul className="flex flex-col gap-1 border-t border-oh-border pt-3 text-[13px] text-oh-subtle">
            {match.sacrifices.map((s, i) => (
              <li key={i} className="flex items-start gap-2">
                <Bomb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-oh-gold-ink" aria-hidden />
                <span className="min-w-0 break-words">{tx(`${nameOf(s.killer)} se sacrificó y se llevó a ${nameOf(s.victim)}`, `${nameOf(s.killer)} sacrificed and took out ${nameOf(s.victim)}`)}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </article>
  );
}
