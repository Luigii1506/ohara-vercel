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

/** El historial: cada partida con todos los que jugaron, de la más nueva a la más vieja. */
export function MatchList({ game, range, who, me, onOpen }: { game?: GameKey | null; range?: string; /** Solo las de alguien. */ who?: string; me?: string | null; onOpen: OpenPlayer }) {
  const { tx } = useI18n();
  const { data, isPending, isError, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ["juegos-partidas", game ?? null, range ?? null, who ?? null],
    queryFn: ({ pageParam }) => askRanking<RankMatches>({ matches: "1", game, range, who, before: pageParam }),
    initialPageParam: "",
    getNextPageParam: (last) => (last.more ? last.matches.at(-1)?.key : undefined),
    staleTime: 20_000,
    refetchOnMount: true,
  });
  if (isPending) return <Skeleton className="h-64 w-full rounded-oh-card" />;
  const matches = data?.pages.flatMap((page) => page.matches) ?? [];
  if (isError || !matches.length) return <p className="py-2 text-[15px] text-oh-subtle">{isError ? tx("No se pudo cargar. Inténtalo otra vez.", "Couldn’t load. Try again.") : tx("Todavía no hay partidas.", "No matches yet.")}</p>;
  return (
    <div className="flex flex-col gap-4">
      <ul className={cn("grid grid-cols-1 items-start gap-3", !who && "md:grid-cols-2 xl:grid-cols-3")}>
        {matches.map((match) => (
          <li key={match.key}>
            <MatchCard match={match} me={me} onOpen={onOpen} />
          </li>
        ))}
      </ul>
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
  const { time } = useWhen();
  const level = levelText(match, lang);
  const table = isTableGame(match.game);
  const nameOf = (face: RankFace) => (face ? (isMe(face, me) ? tx("Tú", "You") : `@${face.name}`) : tx("Alguien", "Someone"));
  return (
    <article className="flex flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-4 shadow-oh-card">
      <header className="flex items-center gap-3">
        <Cover game={match.game} className="h-12 w-12" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="truncate text-[15px] font-semibold text-oh-heading">{GAMES[match.game].name[lang]}</h3>
          <span className="text-[13px] text-oh-subtle">{time(match.at)}</span>
        </div>
        {level ? <Badge className="self-start">{level}</Badge> : null}
      </header>
      <ol className="flex flex-col gap-1.5">
        {match.players.map((p, i) => {
          const won = table && p.place === 1;
          return (
            <li key={i} className="flex items-center gap-2.5 text-sm">
              <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums", won ? "bg-oh-gold text-oh-on-gold" : "bg-oh-muted text-oh-subtle")}>
                {won ? <Crown className="h-3.5 w-3.5" role="img" aria-label={tx("Ganó", "Won")} /> : table ? (p.place ?? "–") : ""}
              </span>
              <button type="button" disabled={!p.face} onClick={() => p.face && onOpen(p.face.name)} className="flex min-w-0 flex-1 items-center gap-2 text-left enabled:hover:underline">
                <Avatar name={p.face?.name ?? "?"} src={p.face?.avatarUrl ?? null} className="h-6 w-6 text-xs" />
                <span className={cn("truncate", won ? "font-semibold text-oh-heading" : "text-oh-ink")}>{nameOf(p.face)}</span>
              </button>
              <span className="shrink-0 text-[13px] tabular-nums text-oh-subtle">{GAMES[match.game].score(p.score)[lang]}</span>
            </li>
          );
        })}
      </ol>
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
    </article>
  );
}
