"use client";

import { useQuery } from "@tanstack/react-query";
import { Bomb, Flame, Skull, Swords } from "lucide-react";
import type { ReactNode } from "react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Avatar } from "@/components/juegos/NameEntry";
import { MatchList } from "@/components/juegos/ranking/MatchList";
import { Cover, MEDAL, Who, askRanking, type OpenPlayer } from "@/components/juegos/ranking/parts";
import { DisplayTitle, ResponsiveModal, Skeleton } from "@/components/oh";
import { gamesText, levelText, pct, placeOf, winsText } from "@/lib/chests/ranking";
import type { RankPlayer, RankTimes } from "@/lib/chests/rankingServer";
import { GAMES, isTableGame } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/** Cómo le ha ido a alguien en los juegos: sus números, con quién tiene pique, sus sacrificios, juego por juego y sus partidas. */
export function PlayerSheet({ name, me, onOpen, onClose }: { name: string | null; me: string | null; onOpen: OpenPlayer; onClose: () => void }) {
  const { tx, lang } = useI18n();
  const { data, isError } = useQuery({ queryKey: ["juegos-jugador", name], queryFn: () => askRanking<RankPlayer>({ player: name }), enabled: name !== null, staleTime: 20_000, refetchOnMount: true, retry: 1 });
  const all = data?.all;
  const box = "flex flex-col gap-3 rounded-[12px] border border-oh-border bg-oh-surface p-4";
  const label = "flex items-center gap-2 text-[14px] font-medium text-oh-subtle";
  return (
    <ResponsiveModal
      open={name !== null}
      onOpenChange={(open) => !open && onClose()}
      size="lg"
      fullOnMobile
      title={
        <span className="flex min-w-0 items-center gap-3">
          <Avatar name={name ?? "?"} src={data?.face.avatarUrl ?? null} className={cn("h-12 w-12 text-lg", all && MEDAL[all.place] && cn("ring-2 ring-offset-2 ring-offset-oh-surface", MEDAL[all.place].ring))} />
          <span className="min-w-0 truncate py-1">@{data?.face.name ?? name}</span>
        </span>
      }
    >
      {isError ? (
        <p className="py-6 text-[15px] text-oh-subtle">{tx("Todavía no hay partidas de esta persona.", "This person has no matches yet.")}</p>
      ) : !data || !name ? (
        <div className="flex flex-col gap-4 pt-1" aria-hidden>
          <Skeleton className="h-24 w-full rounded-[12px]" />
          <Skeleton className="h-64 w-full rounded-[12px]" />
        </div>
      ) : (
        <div className="flex flex-col gap-8 pb-2 pt-1">
          <div className="flex flex-col gap-3">
            {all ? (
              <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[12px] bg-white/10 text-oh-on-bar sm:grid-cols-4">
                <Stat label={tx("Lugar", "Place")} value={<span className="text-oh-gold">{placeOf(all.place, lang)}</span>} sub={tx("de todos", "overall")} />
                <Stat label={tx("Ganadas", "Wins")} value={all.wins} sub={tx(`de ${all.games} · ${pct(all.wins, all.games)}`, `of ${all.games} · ${pct(all.wins, all.games)}`)} />
                <Stat label={tx("Mejor racha", "Best streak")} value={all.streak} sub={tx("seguidas", "in a row")} />
                <Stat label={tx("Ahorita lleva", "Right now")} value={all.now} sub={tx("seguidas", "in a row")} />
              </dl>
            ) : null}
            {data.prey || data.nemesis ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { rival: data.prey, title: tx("A quien más le gana", "Beats the most"), Icon: Swords },
                  { rival: data.nemesis, title: tx("Quien más le gana", "Loses the most to"), Icon: Skull },
                ].flatMap(({ rival, title, Icon }) =>
                  rival
                    ? [
                        <div key={title} className={box}>
                          <span className={label}>
                            <Icon className="h-4 w-4 text-oh-gold-ink" aria-hidden />
                            {title}
                          </span>
                          <div className="flex items-center justify-between gap-3">
                            <Who face={rival.face} me={me} onOpen={onOpen} />
                            <span className="shrink-0 text-2xl font-bold tabular-nums leading-none text-oh-heading">
                              {rival.won} – {rival.lost}
                            </span>
                          </div>
                          <span aria-hidden className="flex h-1.5 gap-0.5 overflow-hidden rounded-full">
                            {rival.won ? <span className="bg-oh-gold" style={{ flexGrow: rival.won }} /> : null}
                            {rival.lost ? <span className="bg-oh-border-strong" style={{ flexGrow: rival.lost }} /> : null}
                          </span>
                        </div>,
                      ]
                    : [],
                )}
              </div>
            ) : null}
            {data.sacrifices ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Booms title={tx("Se ha sacrificado", "Sacrificed")} times={data.sacrifices.kills} told={tx("y se llevó a", "and took out")} rows={data.sacrifices.killed} Icon={Bomb} className={box} label={label} onOpen={onOpen} me={me} />
                <Booms title={tx("Fue la víctima", "Was the victim")} times={data.sacrifices.deaths} told={tx("de", "of")} rows={data.sacrifices.killedBy} Icon={Skull} className={box} label={label} onOpen={onOpen} me={me} />
              </div>
            ) : null}
          </div>
          <section className="flex flex-col gap-3">
            <DisplayTitle as="h3" className="text-xl">
              {tx("Juego por juego", "Game by game")}
            </DisplayTitle>
            <ul className="divide-y divide-oh-border overflow-hidden rounded-[12px] border border-oh-border bg-oh-surface">
              {data.games.map((g) => (
                <li key={g.game} className="flex items-center gap-3 p-3">
                  <Cover game={g.game} className="h-14 w-14" />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-[15px] font-semibold text-oh-heading">{GAMES[g.game].name[lang]}</span>
                    <span className="flex flex-wrap items-center gap-x-2 text-[13px] text-oh-subtle">
                      {isTableGame(g.game) ? tx(`${winsText(g.wins).es} de ${g.games}`, `${winsText(g.wins).en} of ${g.games}`) : gamesText(g.games)[lang]}
                      {g.now > 1 ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-oh-gold-ink">
                          <Flame className="h-3.5 w-3.5 fill-current" aria-hidden />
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
                  <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[15px] font-bold tabular-nums", MEDAL[g.place]?.fill ?? "text-oh-heading")}>{placeOf(g.place, lang)}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="flex flex-col gap-3">
            <DisplayTitle as="h3" className="text-xl">
              {tx("Sus partidas", "Matches")}
            </DisplayTitle>
            <MatchList who={name} me={me} onOpen={onOpen} />
          </section>
        </div>
      )}
    </ResponsiveModal>
  );
}

function Stat({ label, value, sub }: { label: string; value: ReactNode; sub: string }) {
  return (
    <div className="flex flex-col gap-1.5 bg-oh-bar px-4 py-3.5">
      <dt className="text-[13px] text-oh-bar-subtle">{label}</dt>
      <dd className="text-[28px] font-bold leading-none tabular-nums">{value}</dd>
      <dd className="text-[13px] tabular-nums text-oh-bar-subtle">{sub}</dd>
    </div>
  );
}

/** Sus sacrificios, de un lado o del otro: cuántos y con quién. */
function Booms({ title, times, told, rows, Icon, className, label, me, onOpen }: { title: string; times: number; told: string; rows: RankTimes[]; Icon: typeof Bomb; className: string; label: string; me: string | null; onOpen: OpenPlayer }) {
  const { tx } = useI18n();
  return (
    <div className={className}>
      <span className={label}>
        <Icon className="h-4 w-4 text-oh-gold-ink" aria-hidden />
        {title}
      </span>
      <span className="text-2xl font-bold leading-none tabular-nums text-oh-heading">{times === 1 ? tx("1 vez", "1 time") : tx(`${times} veces`, `${times} times`)}</span>
      {times ? (
        <div className="flex flex-col gap-2">
          <span className="text-[13px] text-oh-subtle">{told}</span>
          {rows.slice(0, 4).map((r, i) => (
            <span key={r.face?.name ?? i} className="flex items-center justify-between gap-3">
              <Who face={r.face} me={me} onOpen={onOpen} size="h-7 w-7 text-xs" className="text-[14px]" />
              {r.times > 1 ? <b className="shrink-0 text-[14px] font-semibold tabular-nums text-oh-heading">×{r.times}</b> : null}
            </span>
          ))}
          {rows.length > 4 ? <span className="text-[13px] text-oh-subtle">{tx(`y ${rows.length - 4} más`, `and ${rows.length - 4} more`)}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
