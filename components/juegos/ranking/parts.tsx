"use client";

import { Fragment, type ReactNode } from "react";
import { Trophy } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Avatar } from "@/components/juegos/NameEntry";
import { DisplayTitle } from "@/components/oh";
import type { RankFace } from "@/lib/chests/rankingServer";
import { GAMES, type GameKey } from "@/lib/chests/rules";
import { browserTimeZone } from "@/lib/time/localZone";
import { cn } from "@/lib/utils";

/** Piezas del ranking de los juegos (/juegos → Ranking). */

/** «28 dic», «10:32 p.m.» y «Hoy / Ayer / lunes 28 dic», en la hora de cada quien. */
export function useWhen() {
  const { locale, tx } = useI18n();
  const format = (options: Intl.DateTimeFormatOptions) => (iso: string | Date) => new Intl.DateTimeFormat(locale, { ...options, timeZone: browserTimeZone() }).format(new Date(iso));
  const long = format({ weekday: "long", day: "numeric", month: "short" });
  const group = (iso: string) => {
    const label = long(iso);
    if (label === long(new Date())) return tx("Hoy", "Today");
    if (label === long(new Date(Date.now() - 86_400_000))) return tx("Ayer", "Yesterday");
    return label.charAt(0).toUpperCase() + label.slice(1);
  };
  return { day: format({ day: "numeric", month: "short" }), hour: format({ hour: "numeric", minute: "2-digit" }), group };
}

export function Cover({ game, className }: { game: GameKey; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={GAMES[game].cover} alt="" loading="lazy" width={96} height={96} className={cn("shrink-0 rounded-oh-control bg-oh-muted object-cover", className)} />;
}

export type OpenPlayer = (name: string) => void;
export const isMe = (face: RankFace, me?: string | null) => Boolean(face && me && face.name.toLowerCase() === me.toLowerCase());

/** El @ completo: si no cabe se parte en «_», «.» o «-», nunca a media palabra. */
export function At({ name }: { name: string }) {
  return (
    <>
      @
      {(name.match(/[^_.-]+[_.-]*|[_.-]+/g) ?? [name]).map((part, i) => (
        <Fragment key={i}>
          {i ? <wbr /> : null}
          {part}
        </Fragment>
      ))}
    </>
  );
}

/** Alguien, con su foto; tocarlo abre cómo le ha ido. Quien no quiere salir dice «Alguien». */
export function Who({ face, onOpen, me, size = "h-9 w-9 text-sm", className }: { face: RankFace; onOpen: OpenPlayer; me?: string | null; size?: string; className?: string }) {
  const { tx } = useI18n();
  if (!face)
    return (
      <span className={cn("flex min-w-0 items-center gap-2.5 text-oh-subtle", className)}>
        <Avatar name="?" src={null} className={cn(size, "bg-oh-muted text-oh-subtle")} />
        <span className="truncate">{tx("Alguien", "Someone")}</span>
      </span>
    );
  return (
    <button type="button" onClick={() => onOpen(face.name)} className={cn("group/who flex min-w-0 items-center gap-2.5 rounded-oh-control text-left outline-none focus-visible:ring-2 focus-visible:ring-oh-gold", className)}>
      <Avatar name={face.name} src={face.avatarUrl} className={size} />
      <span className="truncate font-semibold text-oh-heading group-hover/who:underline">{isMe(face, me) ? tx("Tú", "You") : `@${face.name}`}</span>
    </button>
  );
}

/** «149 carteles» → 149 en grande y «carteles» chico. Lo que no empieza con un número va completo. */
export function Figure({ text, className, unit = "text-[13px] font-medium text-oh-subtle", stack }: { text: string; className?: string; unit?: string; /** La palabra, abajo. */ stack?: boolean }) {
  const [, number, word] = text.match(/^([\d.,]+%?)\s+([^\d\s–].*)$/) ?? [null, text, ""];
  return (
    <span className={cn(stack ? "flex flex-col" : "flex flex-wrap items-baseline gap-x-1.5")}>
      <b className={cn("font-bold leading-none tabular-nums", className)}>{number}</b>
      {word ? <span className={cn("leading-tight", stack && "mt-1", unit)}>{word}</span> : null}
    </span>
  );
}

/** Oro, plata y bronce, para los tres primeros. */
export const MEDAL: Record<number, { ring: string; fill: string; line: string }> = {
  1: { ring: "ring-oh-gold", fill: "bg-oh-gold text-oh-navy", line: "border-oh-gold" },
  2: { ring: "ring-[#c5cedb]", fill: "bg-[#c5cedb] text-oh-navy", line: "border-[#c5cedb]" },
  3: { ring: "ring-[#d29a6c]", fill: "bg-[#d29a6c] text-oh-navy", line: "border-[#d29a6c]" },
};

/** Su lugar: los tres primeros con su medalla. */
export function Place({ place, className }: { place: number; className?: string }) {
  return <span className={cn("grid h-7 min-w-7 shrink-0 place-items-center rounded-full px-1 text-[13px] font-bold tabular-nums", MEDAL[place]?.fill ?? "text-oh-subtle", className)}>{place}</span>;
}

/** Una barra: cuánto es de cuánto. */
export function Bar({ value, className, delay = 0 }: { /** De 0 a 1. */ value: number; className?: string; delay?: number }) {
  return (
    <span aria-hidden className={cn("block h-1.5 overflow-hidden rounded-full bg-oh-muted", className)}>
      <span className="oh-fill block h-full rounded-full bg-oh-gold" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, "--i": delay } as React.CSSProperties} />
    </span>
  );
}

/** Lo principal de cada sección, en azul marino: la imagen del juego a un lado (arriba, en celular) y lo demás encima. */
export function Stage({ art, tall, title, note, children, className }: { art: ReactNode; /** Más alta en celular: si no, a la imagen se le cortan las caras. */ tall?: boolean; title: ReactNode; note?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("relative isolate overflow-hidden rounded-[16px] bg-oh-bar text-oh-on-bar shadow-oh-card md:grid md:grid-cols-[minmax(0,300px)_minmax(0,1fr)] lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]", className)}>
      <Compass />
      <div aria-hidden className={cn("relative md:h-auto md:min-h-full", tall ? "h-52" : "h-36")}>
        <div className="absolute inset-0 [mask-image:linear-gradient(to_bottom,#000_45%,transparent)] md:[mask-image:linear-gradient(to_right,#000_62%,transparent)]">{art}</div>
      </div>
      <div className="relative -mt-4 flex min-w-0 flex-col px-3 md:mt-0 md:px-8 md:pt-7">
        <header className="flex flex-col gap-0.5 px-1 text-center md:px-0 md:text-left">
          <DisplayTitle as="h2" className="truncate pb-1 text-[22px] text-oh-on-bar md:text-[28px]">
            {title}
          </DisplayTitle>
          {note ? <p className="text-[14px] tabular-nums text-oh-bar-subtle md:text-[15px]">{note}</p> : null}
        </header>
        {children}
      </div>
    </section>
  );
}

/** La portada del juego o, en «Todos», las de los más jugados. */
export function StageArt({ game, games }: { game: GameKey | null; games: GameKey[] }) {
  if (game)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={GAMES[game].cover} alt="" className="h-full w-full object-cover object-[center_30%] md:object-center" />;
  const nine = games.slice(0, 9);
  if (nine.length < 4)
    return (
      <span className="grid h-full w-full place-items-center text-oh-gold">
        <Trophy className="h-16 w-16" />
      </span>
    );
  return (
    <div className={cn("grid h-full w-full grid-cols-4 gap-0.5 md:auto-rows-fr", nine.length === 9 ? "md:grid-cols-3" : "md:grid-cols-2")}>
      {nine.slice(0, nine.length === 9 ? 9 : nine.length - (nine.length % 2)).map((g, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={g} src={GAMES[g].cover} alt="" className={cn("h-full min-h-0 w-full object-cover", i > 3 && "hidden md:block")} />
      ))}
    </div>
  );
}

/** Una brújula apenas dibujada, de fondo. */
function Compass() {
  const spokes = Array.from({ length: 32 }, (_, i) => i * 11.25);
  return (
    <svg aria-hidden viewBox="-200 -200 400 400" className="pointer-events-none absolute left-1/2 top-24 -z-10 h-[560px] w-[560px] -translate-x-1/2 text-white opacity-[0.07] md:-top-6 md:left-auto md:right-[2%] md:translate-x-0 lg:right-[8%]" fill="none" stroke="currentColor">
      <circle r="190" />
      <circle r="176" strokeDasharray="2 7" strokeWidth="6" />
      <circle r="120" />
      <circle r="64" />
      {spokes.map((a, i) => (
        <line key={a} x1="0" y1={i % 4 ? -150 : -64} x2="0" y2="-176" transform={`rotate(${a})`} />
      ))}
      {[0, 90, 180, 270].map((a) => (
        <path key={a} d="M0-168 L14-20 L0 0 L-14-20Z" transform={`rotate(${a})`} />
      ))}
      {[45, 135, 225, 315].map((a) => (
        <path key={a} d="M0-112 L10-16 L0 0 L-10-16Z" transform={`rotate(${a})`} />
      ))}
    </svg>
  );
}

export async function askRanking<T>(params: Record<string, string | null | undefined>): Promise<T> {
  const query = new URLSearchParams(Object.entries(params).flatMap(([key, value]) => (value ? [[key, value]] : [])));
  const res = await fetch(`/api/juegos/ranking?${query}`);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || String(res.status));
  return json as T;
}
