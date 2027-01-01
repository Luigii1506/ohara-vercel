"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Hourglass, Loader2 } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Avatar } from "@/components/juegos/NameEntry";
import { SoundAsk } from "@/components/juegos/SalaCard";
import { ask, joinRoom, usePhoneKey, type Me } from "@/components/juegos/useSala";
import { Button } from "@/components/oh";
import { btnGhost, fieldCls } from "@/components/shop/kit";
import type { LinkRoom } from "@/lib/chests/link";
import { GAMES, coverSet } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/** Mientras espera lugar o la que sigue, se pregunta seguido: entra sola en cuanto se puede. */
const POLL_MS = 3000;
const IDLE_MS = 15_000;
/** Ya dijo que sí en este link: si recarga la página no se le vuelve a preguntar. */
const memory = (link: string) => `ohara-sala-${link}`;
const wanted = (link: string) => {
  try {
    return sessionStorage.getItem(memory(link)) === "1";
  } catch {
    return false;
  }
};

/** La sala privada de un link (lib/chests/link.ts). `room` undefined = todavía no se sabe; null = ya no sirve. */
export function useLinkRoom(link: string | null) {
  const key = usePhoneKey();
  const queryClient = useQueryClient();
  const { data, error } = useQuery({
    queryKey: ["juego-link", link, key ?? null],
    queryFn: () => ask<{ room: LinkRoom | null }>({ op: "room", link }),
    enabled: link !== null && key !== undefined,
    placeholderData: (old: { room: LinkRoom | null } | undefined) => old,
    staleTime: 0,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchInterval: (query) => (query.state.data?.room && !query.state.data.room.in ? POLL_MS : IDLE_MS),
    retry: 2,
  });
  const look = useCallback(() => queryClient.invalidateQueries({ queryKey: ["juego-link"] }), [queryClient]);
  return { room: link === null ? null : data?.room, failed: Boolean(error) && !data, look };
}

/** Lo que ve quien abre el link: qué se juega, quién está y un cuadro para su nombre. Ya adentro, solo espera: su juego se abre solo. */
export function LinkRoomCard({ link, room, who, onChange, onForget, onWatch }: { link: string; room: LinkRoom; who: Me["who"]; onChange: () => Promise<unknown>; /** «No soy yo». */ onForget: () => Promise<unknown>; onWatch: (href: string) => void }) {
  const { tx, lang } = useI18n();
  const id = useId();
  const [name, setName] = useState("");
  const [asked, setAsked] = useState(() => wanted(link));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  const want = (on: boolean) => {
    setAsked(on);
    try {
      if (on) sessionStorage.setItem(memory(link), "1");
      else sessionStorage.removeItem(memory(link));
    } catch {
      // Navegación privada: al recargar se le vuelve a preguntar.
    }
  };
  const join = async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await joinRoom(link, name);
      want(true);
      await onChange();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : tx("Algo falló. Intenta otra vez.", "Something went wrong. Try again."));
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  // Esperaba lugar (o la que sigue) y ya hay.
  const turn = asked && who !== null && room.state === "open" && !room.in && !room.out;
  const latest = useRef(join);
  latest.current = join;
  useEffect(() => {
    if (!turn) return;
    void latest.current();
    const again = window.setInterval(() => void latest.current(), POLL_MS);
    return () => window.clearInterval(again);
  }, [turn]);

  const game = GAMES[room.game];
  const waits = asked && who !== null;
  const [title, text] = room.out
    ? [tx("Ya no estás en esta sala", "You’re no longer in this room"), tx("Quien te invitó te quitó. Pídele que te vuelva a meter.", "The host removed you. Ask them to let you back in.")]
    : room.in
      ? [tx("Ya estás adentro", "You’re in"), tx("Quédate en esta página: el juego se abre solo.", "Stay on this page: the game opens by itself.")]
      : !waits
        ? [tx("Te invitaron a jugar", "You’re invited to play"), null]
        : room.state === "playing"
          ? [tx("Ya empezaron", "They already started"), tx("Entras en la que sigue. Deja esta página abierta.", "You’ll join the next one. Keep this page open.")]
          : room.state === "full"
            ? [tx("Está llena", "It’s full"), tx("Si se desocupa un lugar, entras tú. Deja esta página abierta.", "If a spot opens up, it’s yours. Keep this page open.")]
            : room.state === "between"
              ? [tx("Esperando el siguiente juego", "Waiting for the next game"), tx("En cuanto lo armen, entras. Deja esta página abierta.", "You’ll go in as soon as it’s ready. Keep this page open.")]
              : [tx("Entrando…", "Joining…"), null];

  return (
    <section className="flex flex-col gap-5 overflow-hidden rounded-oh-card border border-oh-gold bg-oh-surface p-5 shadow-oh-card md:p-6" aria-labelledby={`${id}-title`} aria-live="polite">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...coverSet(game.cover)} alt="" width={960} height={540} className="-mx-5 -mt-5 aspect-[16/9] w-[calc(100%+2.5rem)] max-w-none object-cover md:-mx-6 md:-mt-6 md:w-[calc(100%+3rem)]" />
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-title`} className="font-oh-display text-2xl text-oh-heading">
          {title}
        </h2>
        <p className="text-[15px] font-semibold text-oh-ink">{game.name[lang]}</p>
        {text ? (
          <p className="flex items-center gap-2 text-[15px] text-oh-subtle">
            {room.out || room.in ? null : <Hourglass className="h-4 w-4 shrink-0" aria-hidden />}
            {text}
          </p>
        ) : null}
      </div>
      {room.people.length ? (
        <ul className="flex flex-wrap gap-x-4 gap-y-2" aria-label={tx("Quién está", "Who’s in")}>
          {room.people.map((p) => (
            <li key={p.color} className="flex max-w-full items-center gap-2 text-sm font-semibold text-oh-heading">
              <Avatar name={p.name} src={p.avatarUrl} className="h-8 w-8 text-sm" />
              <span className="truncate">{p.name}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {room.out || room.in || waits ? null : who ? (
        <div className="flex flex-col gap-1">
          <Button size="lg" block disabled={busy} onClick={() => void join()}>
            {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : null}
            <span className="truncate">{tx(`Entrar como ${who.name}`, `Join as ${who.name}`)}</span>
          </Button>
          {who.own ? null : (
            <button type="button" disabled={busy} onClick={() => void onForget()} className="h-11 self-center text-sm font-semibold text-oh-subtle underline underline-offset-4 hover:text-oh-heading">
              {tx("Usar otro nombre", "Use another name")}
            </button>
          )}
        </div>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void join();
          }}
        >
          <label htmlFor={id} className="text-[15px] font-semibold text-oh-heading">
            {tx("¿Cómo te llamas?", "What’s your name?")}
          </label>
          <input
            id={id}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            maxLength={20}
            placeholder={tx("Tu nombre", "Your name")}
            autoComplete="nickname"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            aria-invalid={Boolean(error)}
            className={cn(fieldCls, "h-12 w-full text-lg font-semibold")}
          />
          <Button type="submit" size="lg" block disabled={busy || !name.trim()}>
            {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : null}
            {tx("Entrar a jugar", "Join the game")}
          </Button>
        </form>
      )}
      {error ? (
        <p role="alert" className="text-sm font-medium text-oh-live">
          {error}
        </p>
      ) : null}
      {waits && !room.out ? <SoundAsk /> : null}
      {waits && room.watch ? (
        <button type="button" onClick={() => onWatch(room.watch!)} className={cn(btnGhost, "h-12")}>
          <Eye className="h-5 w-5" aria-hidden />
          {tx("Ver la partida", "Watch the game")}
        </button>
      ) : null}
    </section>
  );
}

/** El link ya no sirve, o no se pudo preguntar. */
export function LinkClosed({ failed }: { failed: boolean }) {
  const { tx } = useI18n();
  return (
    <section className="flex flex-col gap-1 rounded-oh-card border border-oh-border bg-oh-surface p-5 shadow-oh-card md:p-6" role="status">
      <h2 className="font-oh-display text-2xl text-oh-heading">{failed ? tx("No pudimos abrir la sala", "We couldn’t open the room") : tx("Esta sala ya se cerró", "This room is closed")}</h2>
      <p className="text-[15px] text-oh-subtle">{failed ? tx("Revisa tu internet. Seguimos intentando.", "Check your connection. We’ll keep trying.") : tx("Pide un link nuevo a quien te invitó.", "Ask whoever invited you for a new link.")}</p>
    </section>
  );
}
