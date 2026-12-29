"use client";

import { useState } from "react";
import { Bomb, ChevronRight, Skull } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Avatar } from "@/components/juegos/NameEntry";
import { At, Bar, Figure, Place, Stage, Who, isMe, useWhen, type OpenPlayer } from "@/components/juegos/ranking/parts";
import { Button, DisplayTitle } from "@/components/oh";
import type { PublicBoard, RankTimes } from "@/lib/chests/rankingServer";
import { GAMES } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/**
 * Los sacrificios (dueño 2026-12-29: «quién más ha sacrificado, a quién han sacrificado y quién a quién»): el más kamikaze, a quien más se llevan
 * y cada pareja con sus veces. Se guardan desde el 28 dic 2026 (lib/chests/sacrifices.ts).
 */
const FIRST = 5;
const FIRST_PAIRS = 9;
const ART = "/juegos/motor/sacrificio.webp";

export function Sacrifices({ board, when, me, onOpen, onAll }: { board: PublicBoard; when: string; me: string | null; onOpen: OpenPlayer; /** Ver los de siempre (si está viendo solo unos). */ onAll: (() => void) | null }) {
  const { tx, lang } = useI18n();
  const { game, sacrifices } = board;
  const { total, killers, victims, pairs } = sacrifices;
  const where = game ? GAMES[game].name[lang] : tx("Todos los juegos", "All games");
  // eslint-disable-next-line @next/next/no-img-element
  const art = <img src={ART} alt="" className="h-full w-full object-cover object-[center_4%] md:object-center" />;
  if (!total)
    return (
      <Stage tall art={art} title={tx("Todavía no hay sacrificios", "No sacrifices yet")} note={[where, when].filter(Boolean).join(" · ")} className="md:min-h-[340px]">
        <div className="flex flex-col items-center gap-5 px-1 pb-9 pt-5 text-center md:items-start md:px-0 md:pb-10 md:text-left">
          <p className="max-w-md text-base leading-relaxed text-oh-bar-subtle">
            {tx("Cuando alguien se sacrifique en una mesa, aquí sale quién fue y a quién se llevó.", "When someone sacrifices themselves in a match, you’ll see here who it was and who they took out.")}
          </p>
          {onAll ? (
            <Button variant="onBar" onClick={onAll}>
              {tx("Ver los de siempre", "See all time")}
            </Button>
          ) : null}
        </div>
      </Stage>
    );
  const times = total === 1 ? tx("1 sacrificio", "1 sacrifice") : tx(`${total} sacrificios`, `${total} sacrifices`);
  return (
    <div className="flex flex-col gap-10">
      <Stage tall art={art} title={tx("Sacrificios", "Sacrifices")} note={[where, [times, when].filter(Boolean).join(" ")].join(" · ")}>
        <div className="mt-auto grid grid-cols-2 gap-2 pb-5 pt-6 md:gap-5 md:pb-8 md:pt-8">
          <Top rows={killers} title={tx("El más kamikaze", "Most kamikazes")} Icon={Bomb} me={me} onOpen={onOpen} />
          <Top rows={victims} title={tx("A quien más se llevan", "Taken out the most")} Icon={Skull} me={me} onOpen={onOpen} />
        </div>
      </Stage>
      <div className="grid gap-10 md:grid-cols-2 md:gap-6">
        <Ranking title={tx("Quién se ha sacrificado más", "Who sacrifices the most")} rows={killers} me={me} onOpen={onOpen} />
        <Ranking title={tx("A quién han sacrificado más", "Who gets taken out the most")} rows={victims} me={me} onOpen={onOpen} />
      </div>
      {pairs.length ? <Pairs pairs={pairs} one={game !== null} me={me} onOpen={onOpen} /> : null}
    </div>
  );
}

function useTimes() {
  const { tx } = useI18n();
  return (n: number) => (n === 1 ? tx("1 vez", "1 time") : tx(`${n} veces`, `${n} times`));
}

function Top({ rows, title, Icon, me, onOpen }: { rows: RankTimes[]; title: string; Icon: typeof Bomb; me: string | null; onOpen: OpenPlayer }) {
  const { tx } = useI18n();
  const told = useTimes();
  const first = rows[0];
  const name = first?.face?.name ?? "?";
  const tied = rows.filter((r) => r.place === 1).length - 1;
  return (
    <div className="flex min-w-0 flex-col items-center gap-4 rounded-[12px] bg-white/[0.08] px-2 pb-4 pt-4 text-center md:px-5 md:pb-6 md:pt-5">
      <span className="flex items-center gap-1.5 text-[13px] font-semibold leading-tight text-oh-gold lg:text-[15px]">
        <Icon className="hidden h-4 w-4 shrink-0 lg:block" aria-hidden />
        {title}
      </span>
      {first ? (
        <button type="button" onClick={() => onOpen(name)} className="group/top flex w-full min-w-0 flex-col items-center gap-3 outline-none">
          <Avatar name={name} src={first.face?.avatarUrl ?? null} className="h-[76px] w-[76px] text-3xl ring-[3px] ring-oh-gold ring-offset-[3px] ring-offset-oh-bar md:h-24 md:w-24" />
          <span className="line-clamp-2 w-full text-[15px] font-semibold leading-tight group-hover/top:underline group-focus-visible/top:underline md:text-lg">{isMe(first.face, me) ? tx("Tú", "You") : <At name={name} />}</span>
          <Figure text={told(first.times)} className="text-[30px] text-oh-on-bar md:text-[34px]" unit="text-[14px] font-medium text-oh-bar-subtle" />
          {tied ? <span className="-mt-1.5 text-[13px] text-oh-bar-subtle">{tx(`empate con ${tied} más`, `tied with ${tied} more`)}</span> : null}
        </button>
      ) : (
        <span className="py-6 text-[15px] text-oh-bar-subtle">{tx("Nadie todavía", "No one yet")}</span>
      )}
    </div>
  );
}

/** Quién a quién: las veces que uno se llevó al otro. */
function Pairs({ pairs, one, me, onOpen }: { pairs: PublicBoard["sacrifices"]["pairs"]; /** Todos son del mismo juego. */ one: boolean; me: string | null; onOpen: OpenPlayer }) {
  const { tx, lang } = useI18n();
  const { day } = useWhen();
  const [all, setAll] = useState(false);
  const side = (face: PublicBoard["sacrifices"]["pairs"][number]["killer"], role: string, gone?: boolean) => {
    const name = face?.name ?? "?";
    return (
      <button type="button" onClick={() => onOpen(name)} className="group/who flex min-w-0 flex-1 flex-col items-center gap-2 rounded-oh-control text-center outline-none focus-visible:ring-2 focus-visible:ring-oh-gold">
        <Avatar name={name} src={face?.avatarUrl ?? null} className={cn("h-14 w-14 text-xl", gone && "grayscale")} />
        <span className="flex w-full flex-col gap-0.5">
          <span className="line-clamp-2 text-[14px] font-semibold leading-tight text-oh-heading group-hover/who:underline">{isMe(face, me) ? tx("Tú", "You") : <At name={name} />}</span>
          <span className="text-[13px] text-oh-subtle">{role}</span>
        </span>
      </button>
    );
  };
  return (
    <section className="flex flex-col gap-4">
      <DisplayTitle as="h3" className="text-[22px]">
        {tx("Quién a quién", "Who took out whom")}
      </DisplayTitle>
      <ul className="grid gap-3 sm:grid-cols-2 md:gap-4 lg:grid-cols-3">
        {(all ? pairs : pairs.slice(0, FIRST_PAIRS)).map((p, i) => (
          <li key={`${p.killer?.name}-${p.victim?.name}`} className="oh-rise flex flex-col gap-3 rounded-[14px] border border-oh-border bg-oh-surface p-4 shadow-oh-card" style={{ "--i": i } as React.CSSProperties}>
            <div className="flex items-start gap-1">
              {side(p.killer, tx("se sacrificó", "sacrificed"))}
              <span className="flex h-14 shrink-0 items-center gap-1 text-oh-gold-ink">
                <span className="inline-flex h-9 items-center gap-1 rounded-oh-control bg-oh-gold-soft px-2.5 text-[15px] font-bold tabular-nums">
                  <Bomb className="h-4 w-4" aria-hidden />
                  {p.times > 1 ? `×${p.times}` : null}
                </span>
                <ChevronRight className="h-4 w-4" aria-hidden />
              </span>
              {side(p.victim, tx("voló también", "went down too"), true)}
            </div>
            <span className="mt-auto block border-t border-oh-border pt-3 text-center text-[13px] text-oh-subtle">{[p.times > 1 ? tx("La última:", "Last one:") : "", [one ? "" : GAMES[p.game].name[lang], day(p.at)].filter(Boolean).join(" · ")].filter(Boolean).join(" ")}</span>
          </li>
        ))}
      </ul>
      {pairs.length > FIRST_PAIRS ? (
        <Button variant="secondary" className="self-center" onClick={() => setAll(!all)}>
          {all ? tx("Ver menos", "Show less") : tx(`Ver los ${pairs.length}`, `Show all ${pairs.length}`)}
        </Button>
      ) : null}
    </section>
  );
}

function Ranking({ title, rows, me, onOpen }: { title: string; rows: RankTimes[]; me: string | null; onOpen: OpenPlayer }) {
  const { tx } = useI18n();
  const told = useTimes();
  const [all, setAll] = useState(false);
  if (!rows.length) return null;
  return (
    <section className="flex min-w-0 flex-col gap-4">
      <DisplayTitle as="h3" className="text-[22px]">
        {title}
      </DisplayTitle>
      <ol className="divide-y divide-oh-border overflow-hidden rounded-oh-card border border-oh-border bg-oh-surface shadow-oh-card">
        {(all ? rows : rows.slice(0, FIRST)).map((r, i) => (
          <li key={r.face?.name ?? i} className={cn("flex items-center gap-3 px-3 py-3 md:px-4", isMe(r.face, me) && "bg-oh-gold-soft")}>
            <Place place={r.place} />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Who face={r.face} me={me} onOpen={onOpen} className="max-w-full self-start text-[15px]" />
              <Bar value={r.times / rows[0].times} delay={i} />
            </div>
            <span className="w-10 shrink-0 text-right">
              <Figure stack text={told(r.times)} className="text-xl text-oh-heading" unit="text-[12px] font-medium text-oh-subtle" />
            </span>
          </li>
        ))}
      </ol>
      {rows.length > FIRST ? (
        <Button variant="secondary" size="sm" className="self-start" onClick={() => setAll(!all)}>
          {all ? tx("Ver menos", "Show less") : tx(`Ver a los ${rows.length}`, `Show all ${rows.length}`)}
        </Button>
      ) : null}
    </section>
  );
}
