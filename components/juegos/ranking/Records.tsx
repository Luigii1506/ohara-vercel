"use client";

import { Flame, Gamepad2, Repeat2, Swords, Target, Timer, Trophy, Zap, type LucideIcon } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Avatar } from "@/components/juegos/NameEntry";
import { At, Bar, Figure, Place, Who, isMe, useWhen, type OpenPlayer } from "@/components/juegos/ranking/parts";
import { DisplayTitle, EmptyState } from "@/components/oh";
import { levelText, recordTitle, recordValue, type RecordKind } from "@/lib/chests/ranking";
import type { RankBoard, RankMarkRow, RankRecord } from "@/lib/chests/rankingServer";
import { GAMES, type GameKey } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/** Los récords: lo más que ha hecho alguien, las mejores marcas del juego y, en «Todos», el récord de cada juego. */
const ICON: Partial<Record<RecordKind, LucideIcon>> = { mark: Target, wins: Trophy, streak: Flame, allround: Gamepad2, played: Repeat2, duel: Swords, reflex: Zap, playa: Timer, bosque: Timer, tormenta: Timer };

/** Que siempre se llenen los renglones (de 6 columnas): 5 = dos grandes y tres; 4 = dos y dos… */
const span = (n: number, i: number) => (n === 1 ? "lg:col-span-6" : n === 2 || n === 4 || (n === 5 && i < 2) ? "lg:col-span-3" : "lg:col-span-2");

export function Records({ board, me, onOpen, onGame }: { board: RankBoard; me: string | null; onOpen: OpenPlayer; onGame: (game: GameKey) => void }) {
  const { tx } = useI18n();
  // Los de sacrificios tienen su propia pestaña.
  const records = board.records.filter((r) => r.kind !== "kamikaze" && r.kind !== "victim");
  if (!records.length && !board.hall.length) return <EmptyState icon={<Trophy className="h-6 w-6" />} title={tx("Todavía no hay récords", "No records yet")} description={tx("Gana dos partidas y el primero es tuyo.", "Win two matches and the first one is yours.")} />;
  return (
    <div className="flex flex-col gap-10">
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-4 lg:grid-cols-6">
        {records.map((r, i) => (
          <li key={r.kind} className={cn("oh-rise", span(records.length, i), records.length % 2 === 1 && i === 0 && "sm:max-lg:col-span-2")} style={{ "--i": i } as React.CSSProperties}>
            <RecordCard record={r} game={board.game} top={i === 0} me={me} onOpen={onOpen} />
          </li>
        ))}
      </ul>
      {board.marks.length > 1 ? (
        <section className="flex flex-col gap-4">
          <DisplayTitle as="h3" className="text-[22px]">
            {tx("Las mejores marcas", "Top scores")}
          </DisplayTitle>
          <Marks marks={board.marks} game={board.game!} me={me} onOpen={onOpen} />
        </section>
      ) : null}
      {board.hall.length ? (
        <section className="flex flex-col gap-4">
          <DisplayTitle as="h3" className="text-[22px]">
            {tx("El récord de cada juego", "The record in every game")}
          </DisplayTitle>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
            {/* Primero los que ya tienen dueño. */}
            {[...board.hall].sort((a, b) => Number(!a.record) - Number(!b.record)).map((h) => (
              <li key={h.game} className="min-w-0">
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

function RecordCard({ record, game, top, me, onOpen }: { record: RankRecord; game: GameKey | null; /** El primero, en azul marino. */ top: boolean; me: string | null; onOpen: OpenPlayer }) {
  const { tx, lang } = useI18n();
  const told = useRecordNote()(record);
  // Solo hay reacciones en un juego: entre los de todos, decir cuál.
  const note = record.kind === "reflex" && !game ? [GAMES.espadas.name[lang], told].filter(Boolean).join(" · ") : told;
  const Icon = ICON[record.kind] ?? Trophy;
  const { face, rival } = record;
  const soft = top ? "text-oh-bar-subtle" : "text-oh-subtle";
  const person = (who: typeof face, end?: boolean) => {
    const name = who?.name ?? "?";
    return (
      <button type="button" disabled={!who} onClick={() => onOpen(name)} className={cn("group/who flex min-w-0 flex-1 items-center gap-2.5 rounded-oh-control text-left outline-none focus-visible:ring-2 focus-visible:ring-oh-gold", end && "flex-row-reverse text-right")}>
        <Avatar name={name} src={who?.avatarUrl ?? null} className="h-10 w-10 text-base" />
        <span className={cn("line-clamp-2 min-w-0 text-[15px] font-semibold leading-tight group-enabled/who:group-hover/who:underline", top ? "text-oh-on-bar" : "text-oh-heading")}>{isMe(who, me) ? tx("Tú", "You") : who ? <At name={name} /> : tx("Alguien", "Someone")}</span>
      </button>
    );
  };
  return (
    <article className={cn("flex h-full flex-col gap-5 rounded-[14px] border p-5 shadow-oh-card", top ? "border-oh-bar bg-oh-bar text-oh-on-bar noche:border-oh-border-strong" : "border-oh-border bg-oh-surface")}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-2.5">
          <h3 className={cn("text-[15px] font-medium", soft)}>{recordTitle(record.kind)[lang]}</h3>
          <Figure text={recordValue(record, game)[lang]} className={cn("text-[38px] tracking-[-0.02em]", top ? "text-oh-gold" : "text-oh-heading")} unit={cn("text-base font-semibold", top ? "text-oh-on-bar" : "text-oh-heading")} />
        </div>
        <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-oh-card", top ? "bg-oh-gold text-oh-navy" : "bg-oh-gold-soft text-oh-gold-ink")}>
          <Icon className="h-5 w-5" aria-hidden />
        </span>
      </div>
      <div className={cn("mt-auto flex flex-col gap-2.5 border-t pt-4", top ? "border-white/10" : "border-oh-border")}>
        <div className="flex items-center gap-3">
          {person(face)}
          {rival === undefined ? null : (
            <>
              <span className={cn("shrink-0 text-[13px] font-semibold", soft)}>vs</span>
              {person(rival, true)}
            </>
          )}
        </div>
        {note ? <span className={cn("text-[13px]", soft)}>{note}</span> : null}
      </div>
    </article>
  );
}

function Marks({ marks, game, me, onOpen }: { marks: RankMarkRow[]; game: GameKey; me: string | null; onOpen: OpenPlayer }) {
  const { lang } = useI18n();
  const { day } = useWhen();
  const best = marks[0].score || 1;
  return (
    <ol className="divide-y divide-oh-border overflow-hidden rounded-oh-card border border-oh-border bg-oh-surface shadow-oh-card">
      {marks.map((m, i) => (
        <li key={i} className={cn("grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-x-3 px-3 py-3 md:grid-cols-[36px_minmax(0,1fr)_minmax(140px,1.2fr)_190px] md:gap-x-6 md:px-5", isMe(m.face, me) && "bg-oh-gold-soft")}>
          <Place place={m.place} className="justify-self-center" />
          <Who face={m.face} me={me} onOpen={onOpen} size="h-10 w-10 text-base" className="text-[15px]" />
          <Bar value={m.score / best} delay={i} className="hidden md:block" />
          <span className="flex flex-col items-end">
            <Figure text={GAMES[game].score(m.score)[lang]} className="text-lg text-oh-heading" />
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
    <article className="oh-lift group flex h-full flex-col overflow-hidden rounded-[14px] border border-oh-border bg-oh-surface shadow-oh-card">
      <button type="button" onClick={() => onGame(game)} title={GAMES[game].name[lang]} aria-label={tx(`Ver el ranking de ${GAMES[game].name.es}`, `See the ${GAMES[game].name.en} ranking`)} className="relative block aspect-[16/10] w-full overflow-hidden bg-oh-bar outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-oh-gold">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={GAMES[game].cover} alt="" loading="lazy" className="h-full w-full object-cover object-[center_35%] transition-[scale] duration-500 group-hover:scale-[1.04]" />
        <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-oh-navy via-oh-navy/35 to-transparent to-70%" />
        <span className="absolute inset-x-3 bottom-2.5 line-clamp-2 text-left text-[14px] font-semibold leading-tight text-white md:text-[15px]">{GAMES[game].name[lang]}</span>
      </button>
      <div className="flex flex-1 flex-col gap-2.5 p-3 md:p-4">
        {record ? (
          <>
            <Figure text={recordValue(record, game)[lang]} className="text-[26px] tracking-[-0.01em] text-oh-heading" unit="text-[14px] font-semibold text-oh-heading" />
            <Who face={record.face} me={me} onOpen={onOpen} size="h-7 w-7 text-xs" className="max-w-full self-start text-[14px]" />
            {note(record) ? <span className="mt-auto text-[13px] text-oh-subtle">{note(record)}</span> : null}
          </>
        ) : (
          <span className="text-[14px] leading-snug text-oh-subtle">{tx("Libre: gana 2 partidas y es tuyo.", "Open: win 2 matches and it’s yours.")}</span>
        )}
      </div>
    </article>
  );
}
