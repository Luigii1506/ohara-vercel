"use client";

import { useQuery } from "@tanstack/react-query";
import { Flame, Skull, Swords } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Avatar } from "@/components/juegos/NameEntry";
import { MatchList } from "@/components/juegos/ranking/MatchList";
import { Cover, Who, askRanking, type OpenPlayer } from "@/components/juegos/ranking/parts";
import { ResponsiveModal, Skeleton, StatCard } from "@/components/oh";
import { gamesText, levelText, pct, placeOf, winsText } from "@/lib/chests/ranking";
import type { RankPlayer } from "@/lib/chests/rankingServer";
import { GAMES, isTableGame } from "@/lib/chests/rules";

/** Cómo le ha ido a alguien en los juegos: sus números, juego por juego, con quién tiene pique y sus partidas. */
export function PlayerSheet({ name, me, onOpen, onClose }: { name: string | null; me: string | null; onOpen: OpenPlayer; onClose: () => void }) {
  const { tx, lang } = useI18n();
  const { data, isError } = useQuery({ queryKey: ["juegos-jugador", name], queryFn: () => askRanking<RankPlayer>({ player: name }), enabled: name !== null, staleTime: 20_000, refetchOnMount: true, retry: 1 });
  const all = data?.all;
  return (
    <ResponsiveModal
      open={name !== null}
      onOpenChange={(open) => !open && onClose()}
      size="lg"
      fullOnMobile
      title={
        <span className="flex min-w-0 items-center gap-3">
          <Avatar name={name ?? "?"} src={data?.face.avatarUrl ?? null} className="h-11 w-11 text-lg" />
          <span className="min-w-0 truncate">@{data?.face.name ?? name}</span>
        </span>
      }
    >
      {isError ? (
        <p className="py-6 text-[15px] text-oh-subtle">{tx("Todavía no hay partidas de esta persona.", "This person has no matches yet.")}</p>
      ) : !data || !name ? (
        <Skeleton className="h-64 w-full rounded-oh-card" />
      ) : (
        <div className="flex flex-col gap-7 pb-2">
          {all ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatCard label={tx("Lugar global", "Global place")} value={placeOf(all.place, lang)} tone="gold" />
              <StatCard label={tx("Ganadas", "Wins")} value={all.wins} sub={tx(`de ${all.games} · ${pct(all.wins, all.games)}`, `of ${all.games} · ${pct(all.wins, all.games)}`)} />
              <StatCard label={tx("Mejor racha", "Best streak")} value={all.streak} sub={tx("seguidas", "in a row")} />
              <StatCard label={tx("Ahorita lleva", "Right now")} value={all.now} sub={tx("seguidas", "in a row")} />
            </div>
          ) : null}
          {data.prey || data.nemesis ? (
            <section className="grid gap-3 sm:grid-cols-2">
              {[
                { rival: data.prey, title: tx("A quien más le gana", "Beats the most"), Icon: Swords },
                { rival: data.nemesis, title: tx("Quien más le gana", "Loses the most to"), Icon: Skull },
              ].flatMap(({ rival, title, Icon }) =>
                rival
                  ? [
                      <div key={title} className="flex flex-col gap-2.5 rounded-oh-card border border-oh-border bg-oh-surface p-4">
                        <span className="flex items-center gap-2 text-[13px] text-oh-subtle">
                          <Icon className="h-4 w-4" aria-hidden />
                          {title}
                        </span>
                        <div className="flex items-center justify-between gap-3">
                          <Who face={rival.face} me={me} onOpen={onOpen} />
                          <span className="shrink-0 text-lg font-bold tabular-nums text-oh-heading">
                            {rival.won} – {rival.lost}
                          </span>
                        </div>
                      </div>,
                    ]
                  : [],
              )}
            </section>
          ) : null}
          <section className="flex flex-col gap-3">
            <h3 className="font-oh-display text-lg text-oh-heading">{tx("Juego por juego", "Game by game")}</h3>
            <ul className="divide-y divide-oh-border overflow-hidden rounded-oh-card border border-oh-border bg-oh-surface">
              {data.games.map((g) => (
                <li key={g.game} className="flex items-center gap-3 p-3">
                  <Cover game={g.game} className="h-11 w-11" />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-[15px] font-semibold text-oh-heading">{GAMES[g.game].name[lang]}</span>
                    <span className="flex flex-wrap items-center gap-x-2 text-[13px] text-oh-subtle">
                      {isTableGame(g.game) ? tx(`${winsText(g.wins).es} de ${g.games}`, `${winsText(g.wins).en} of ${g.games}`) : gamesText(g.games)[lang]}
                      {g.now > 1 ? (
                        <span className="inline-flex items-center gap-0.5 font-semibold text-oh-gold-ink">
                          <Flame className="h-3.5 w-3.5" aria-hidden />
                          {tx(`${g.now} seguidas`, `${g.now} in a row`)}
                        </span>
                      ) : null}
                    </span>
                    {g.best ? (
                      <span className="text-[13px] text-oh-subtle">
                        {tx("Mejor marca: ", "Best: ")}
                        <b className="font-semibold text-oh-ink">{GAMES[g.game].score(g.best.score)[lang]}</b>
                        {levelText(g.best, lang) ? ` · ${levelText(g.best, lang)}` : ""}
                      </span>
                    ) : null}
                  </div>
                  <span className="shrink-0 text-lg font-bold tabular-nums text-oh-heading">{placeOf(g.place, lang)}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="flex flex-col gap-3">
            <h3 className="font-oh-display text-lg text-oh-heading">{tx("Sus partidas", "Matches")}</h3>
            <MatchList who={name} me={me} onOpen={onOpen} />
          </section>
        </div>
      )}
    </ResponsiveModal>
  );
}
