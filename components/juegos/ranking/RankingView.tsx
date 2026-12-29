"use client";

import { useEffect, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Gamepad2, Trophy } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { MatchList } from "@/components/juegos/ranking/MatchList";
import { PlayerSheet } from "@/components/juegos/ranking/PlayerSheet";
import { Records } from "@/components/juegos/ranking/Records";
import { Sacrifices } from "@/components/juegos/ranking/Sacrifices";
import { Winners } from "@/components/juegos/ranking/Winners";
import { askRanking, useWhen } from "@/components/juegos/ranking/parts";
import { Button, EmptyState, IconButton, Segmented, Skeleton } from "@/components/oh";
import { gamesText } from "@/lib/chests/ranking";
import type { PublicBoard, RankRange } from "@/lib/chests/rankingServer";
import { GAMES, hasKamikaze, isGameKey, type GameKey } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/**
 * /juegos → Ranking (dueño 2026-12-29): quién gana más, los récords, los sacrificios y todas las partidas, de cada juego o de todos juntos. El
 * juego y la parte van en la dirección (?ver=ranking&juego=puente&parte=sacrificios) para poder compartirlos.
 */
type Part = "ganadores" | "records" | "sacrificios" | "partidas";
const PARTS: Part[] = ["ganadores", "records", "sacrificios", "partidas"];

export function RankingView({ me }: { /** Su usuario, si ya entró. */ me: string | null }) {
  const { tx, lang } = useI18n();
  const { day } = useWhen();
  const [game, setGame] = useState<GameKey | null>(null);
  const [range, setRange] = useState<RankRange>("siempre");
  const [part, setPart] = useState<Part>("ganadores");
  const [player, setPlayer] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const [asked, where] = [q.get("juego"), q.get("parte") as Part];
    if (isGameKey(asked)) setGame(asked);
    if (PARTS.includes(where)) setPart(where);
  }, []);
  const go = (next: { game?: GameKey | null; part?: Part }) => {
    const [g, p] = [next.game === undefined ? game : next.game, next.part ?? part];
    setGame(g);
    setPart(p);
    window.history.replaceState(null, "", `${window.location.pathname}?ver=ranking${g ? `&juego=${g}` : ""}${p === "ganadores" ? "" : `&parte=${p}`}`);
  };

  const { data, isError, isPlaceholderData, refetch } = useQuery({
    queryKey: ["juegos-ranking", game, range],
    queryFn: () => askRanking<PublicBoard>({ game, range }),
    placeholderData: keepPreviousData,
    staleTime: 20_000,
    refetchOnMount: true,
    refetchInterval: 60_000,
  });

  // Los de uno contra uno (y algún otro) no tienen sacrificio: ahí esa pestaña no sale.
  const booms = !game || hasKamikaze(game);
  const shown = part === "sacrificios" && !booms ? "ganadores" : part;
  const when = !data ? "" : range === "live" && data.liveAt ? tx(`en el live del ${day(data.liveAt)}`, `in the live on ${day(data.liveAt)}`) : range === "semana" ? tx("de lunes a hoy", "since Monday") : "";
  const labels: Record<Part, string> = { ganadores: tx("Ganadores", "Winners"), records: tx("Récords", "Records"), sacrificios: tx("Sacrificios", "Sacrifices"), partidas: tx("Partidas", "Matches") };

  return (
    <div className="flex min-w-0 flex-col gap-5 md:gap-6">
      <GamePicker game={game} games={data?.games ?? []} onChange={(next) => go({ game: next })} />
      <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-8 lg:border-b lg:border-oh-border">
        <div role="tablist" aria-label={tx("Qué ver", "What to see")} className="oh-scroll-x -mx-4 flex gap-5 border-b border-oh-border px-4 sm:gap-7 md:mx-0 md:px-0 lg:border-0">
          {PARTS.filter((p) => p !== "sacrificios" || booms).map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={p === shown}
              onClick={() => go({ part: p })}
              className={cn(
                "relative h-11 shrink-0 text-[15px] font-semibold outline-none transition-colors focus-visible:text-oh-heading lg:h-12",
                p === shown ? "text-oh-heading" : "text-oh-subtle hover:text-oh-heading",
              )}
            >
              {labels[p]}
              <span aria-hidden className={cn("absolute inset-x-0 bottom-0 h-[3px] rounded-t-sm bg-oh-gold transition-opacity", p === shown ? "opacity-100" : "opacity-0")} />
            </button>
          ))}
        </div>
        <Segmented
          size="sm"
          ariaLabel={tx("De cuándo", "When")}
          value={range}
          onChange={setRange}
          className="max-lg:flex max-lg:w-full max-lg:[&>button]:h-9 max-lg:[&>button]:flex-1 lg:mb-2"
          options={[
            { value: "siempre", label: tx("Siempre", "All time") },
            { value: "semana", label: tx("Esta semana", "This week") },
            { value: "live", label: tx("Último live", "Last live") },
          ]}
        />
      </div>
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
        <Loading />
      ) : (
        <div className={cn("min-w-0 transition-opacity duration-200", isPlaceholderData && "opacity-50")} aria-busy={isPlaceholderData}>
          {!data.total ? (
            <EmptyState
              icon={<Gamepad2 className="h-6 w-6" />}
              title={tx("Todavía no hay partidas", "No matches yet")}
              description={range === "siempre" ? tx("Juega una y sé el primero en salir aquí.", "Play one and be the first on this list.") : undefined}
              action={
                range === "siempre" ? undefined : (
                  <Button variant="secondary" onClick={() => setRange("siempre")}>
                    {tx("Ver las de siempre", "See all time")}
                  </Button>
                )
              }
            />
          ) : shown === "ganadores" ? (
            <Winners key={`${data.game}-${range}`} board={data} when={when} me={me} onOpen={setPlayer} />
          ) : shown === "records" ? (
            <Records board={data} me={me} onOpen={setPlayer} onGame={(g) => go({ game: g })} />
          ) : shown === "sacrificios" ? (
            <Sacrifices key={`${data.game}-${range}`} board={data} when={when} me={me} onOpen={setPlayer} onAll={range === "siempre" ? null : () => setRange("siempre")} />
          ) : (
            <section className="flex flex-col gap-4" aria-label={labels.partidas}>
              <p className="text-[15px] tabular-nums text-oh-subtle">{[gamesText(data.total)[lang], when].filter(Boolean).join(" ")}</p>
              <MatchList game={game} range={range} me={me} onOpen={setPlayer} />
            </section>
          )}
        </div>
      )}
      <PlayerSheet name={player} me={me} onOpen={setPlayer} onClose={() => setPlayer(null)} />
    </div>
  );
}

function Loading() {
  return (
    <div className="flex flex-col gap-5" aria-hidden>
      <Skeleton className="h-[430px] w-full rounded-[16px]" />
      <div className="flex flex-col gap-2">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-oh-card" />
        ))}
      </div>
    </div>
  );
}

/** Los juegos con su portada, del más jugado al menos jugado. */
function GamePicker({ game, games, onChange }: { game: GameKey | null; games: PublicBoard["games"]; onChange: (game: GameKey | null) => void }) {
  const { tx, lang } = useI18n();
  // El elegido siempre está, aunque en ese rango no se haya jugado.
  const all = game && !games.some((g) => g.game === game) ? [{ game, times: 0 }, ...games] : games;
  const strip = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  const look = () => {
    const box = strip.current;
    if (box) setMore({ left: box.scrollLeft > 8, right: box.scrollLeft + box.clientWidth < box.scrollWidth - 8 });
  };
  const ready = all.length > 0;
  // El elegido, siempre a la vista (también al llegar con un link).
  useEffect(() => {
    const box = strip.current;
    const on = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (box && on) box.scrollTo({ left: on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
    look();
  }, [game, ready, all.length]);
  useEffect(() => {
    window.addEventListener("resize", look);
    return () => window.removeEventListener("resize", look);
  }, []);
  const move = (to: 1 | -1) => strip.current?.scrollBy({ left: to * strip.current.clientWidth * 0.8, behavior: "smooth" });
  const tile = (key: GameKey | null) => {
    const active = key === game;
    return (
      <button
        key={key ?? "todos"}
        type="button"
        aria-pressed={active}
        onClick={() => onChange(key)}
        className={cn(
          "group/game oh-press relative isolate h-[78px] w-[118px] shrink-0 snap-start overflow-hidden rounded-oh-card bg-oh-bar text-left outline-none ring-offset-2 ring-offset-oh-bg focus-visible:ring-[3px] focus-visible:ring-oh-gold md:h-[92px] md:w-[140px]",
          active && "ring-[3px] ring-oh-gold",
        )}
      >
        {key ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={GAMES[key].cover} alt="" loading="lazy" className="absolute inset-0 -z-10 h-full w-full object-cover object-[center_35%] transition-[scale] duration-500 group-hover/game:scale-105" />
            <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-oh-navy via-oh-navy/55 to-transparent to-75%" />
          </>
        ) : (
          <Trophy className="absolute right-3 top-3 h-6 w-6 text-oh-gold md:h-7 md:w-7" aria-hidden />
        )}
        <span className="absolute inset-x-2.5 bottom-2 line-clamp-2 text-[13px] font-semibold leading-[1.15] text-white">{key ? GAMES[key].name[lang] : tx("Todos los juegos", "All games")}</span>
      </button>
    );
  };
  return (
    <div className="relative min-w-0">
      <div ref={strip} onScroll={look} role="group" aria-label={tx("Elige un juego", "Choose a game")} className="oh-scroll-x -mx-4 -my-1.5 flex snap-x scroll-px-4 gap-3 px-4 py-1.5 md:-mx-1.5 md:scroll-px-1.5 md:px-1.5">
        {tile(null)}
        {ready ? all.map((g) => tile(g.game)) : Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-[78px] w-[118px] shrink-0 rounded-oh-card md:h-[92px] md:w-[140px]" />)}
      </div>
      {more.left ? (
        <IconButton aria-label={tx("Juegos anteriores", "Previous games")} className="absolute -left-3 top-1/2 hidden -translate-y-1/2 shadow-oh-card md:inline-flex" onClick={() => move(-1)}>
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </IconButton>
      ) : null}
      {more.right ? (
        <IconButton aria-label={tx("Más juegos", "More games")} className="absolute -right-3 top-1/2 hidden -translate-y-1/2 shadow-oh-card md:inline-flex" onClick={() => move(1)}>
          <ChevronRight className="h-5 w-5" aria-hidden />
        </IconButton>
      ) : null}
    </div>
  );
}
