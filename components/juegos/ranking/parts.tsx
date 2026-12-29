"use client";

import { useI18n } from "@/components/i18n/I18nProvider";
import { Avatar } from "@/components/juegos/NameEntry";
import type { RankFace } from "@/lib/chests/rankingServer";
import { GAMES, type GameKey } from "@/lib/chests/rules";
import { browserTimeZone } from "@/lib/time/localZone";
import { cn } from "@/lib/utils";

/** Piezas del ranking de los juegos (RankingView, MatchList y PlayerSheet). */

/** «28 dic» y «28 dic, 10:32 p.m.», en la hora de cada quien. */
export function useWhen() {
  const { locale } = useI18n();
  const format = (options: Intl.DateTimeFormatOptions) => (iso: string) => new Intl.DateTimeFormat(locale, { ...options, timeZone: browserTimeZone() }).format(new Date(iso));
  return { day: format({ day: "numeric", month: "short" }), time: format({ day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) };
}

export function Cover({ game, className }: { game: GameKey; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={GAMES[game].cover} alt="" loading="lazy" width={96} height={96} className={cn("shrink-0 rounded-oh-control bg-oh-muted object-cover", className)} />;
}

export type OpenPlayer = (name: string) => void;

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
export const isMe = (face: RankFace, me?: string | null) => Boolean(face && me && face.name.toLowerCase() === me.toLowerCase());

export async function askRanking<T>(params: Record<string, string | null | undefined>): Promise<T> {
  const query = new URLSearchParams(Object.entries(params).flatMap(([key, value]) => (value ? [[key, value]] : [])));
  const res = await fetch(`/api/juegos/ranking?${query}`);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || String(res.status));
  return json as T;
}
