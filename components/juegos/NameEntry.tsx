"use client";

import Link from "next/link";
import { useEffect, useId, useState, type CSSProperties, type FormEvent } from "react";
import { Check, Copy, Loader2 } from "lucide-react";
import { useUser } from "@/app/context/UserContext";
import { useI18n } from "@/components/i18n/I18nProvider";
import { ask, enterAs } from "@/components/juegos/useSala";
import { Button } from "@/components/oh";
import { fieldCls } from "@/components/shop/kit";
import { DOOR_COMMAND } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/**
 * Entrar a los juegos con su usuario de Palmstreet y nada más (dueño 2026-12-27): lo escribe (o lo toca en las opciones), ve su foto y
 * «Sí, soy yo». El teléfono lo recuerda para siempre. Solo si alguien ya entró con ese nombre se comprueba en el chat (lib/chests/door.ts).
 */
type Found = { name: string; /** El que escribió, si ya se lo cambió. */ was: string | null; avatarUrl: string | null };

export function Avatar({ name, src, className, style }: { name: string; src: string | null; className?: string; style?: CSSProperties }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={cn("shrink-0 rounded-full object-cover", className)} style={style} />
  ) : (
    <span className={cn("grid shrink-0 place-items-center rounded-full bg-oh-gold font-oh-display uppercase text-oh-on-gold", className)} style={style} aria-hidden>
      {name.slice(0, 1)}
    </span>
  );
}

export function NameEntry({ onEnter }: { /** Ya entró: volver a preguntar por la sala. */ onEnter: () => Promise<unknown> }) {
  const { tx } = useI18n();
  const { userId } = useUser();
  const id = useId();
  const [text, setText] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [number, setNumber] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const people = useSuggestions(text, !found);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : tx("Algo falló. Intenta otra vez.", "Something went wrong. Try again."));
    } finally {
      setBusy(false);
    }
  };
  const find = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const { found: who } = await ask<{ found: Found | null }>({ op: "find", name: text });
      if (!who) throw new Error(people.length ? tx("No hay nadie con ese nombre. ¿Eres alguno de estos?", "Nobody has that name. Are you one of these?") : tx("No encontramos ese usuario. Si es tu primera vez, escribe algo en el chat del live y vuelve a intentar.", "We couldn’t find that username. If it’s your first time, say something in the live chat and try again."));
      setFound(who);
    });
  };
  const confirm = () =>
    run(async () => {
      const entry = await enterAs(found!.name);
      if (entry.in) await onEnter();
      else setNumber(entry.number);
    });

  return (
    <section className="flex flex-col gap-5 rounded-oh-card border border-oh-gold bg-oh-surface p-5 shadow-oh-card md:p-6" aria-labelledby={`${id}-title`}>
      {number ? (
        <ChatCheck number={number} name={found!.name} onEnter={onEnter} renew={() => enterAs(found!.name).then((entry) => (entry.in ? void onEnter() : setNumber(entry.number)))} back={() => (setNumber(null), setFound(null))} />
      ) : found ? (
        <>
          <div className="flex items-center gap-4">
            <Avatar name={found.name} src={found.avatarUrl} className="h-16 w-16 text-2xl" />
            <div className="flex min-w-0 flex-col gap-0.5">
              <h2 id={`${id}-title`} className="text-[15px] text-oh-subtle">
                {tx("¿Eres tú?", "Is this you?")}
              </h2>
              <span className="truncate font-oh-display text-2xl text-oh-heading">@{found.name}</span>
              {found.was ? <span className="truncate text-[15px] text-oh-subtle">{tx(`Antes @${found.was}`, `Formerly @${found.was}`)}</span> : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button className="h-12 flex-1 px-6 sm:flex-none" disabled={busy} onClick={() => void confirm()}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : <Check className="mr-2 h-4 w-4" aria-hidden />}
              {tx("Sí, soy yo", "Yes, that’s me")}
            </Button>
            <Button variant="secondary" className="h-12" disabled={busy} onClick={() => setFound(null)}>
              {tx("No soy yo", "Not me")}
            </Button>
          </div>
        </>
      ) : (
        <form onSubmit={find} className="flex flex-col gap-4">
          <label htmlFor={id} className="flex flex-col gap-1">
            <span id={`${id}-title`} className="font-oh-display text-2xl text-oh-heading">
              {tx("¿Cuál es tu usuario de Palmstreet?", "What’s your Palmstreet username?")}
            </span>
            <span className="text-[15px] text-oh-subtle">{tx("Con eso entras a jugar. Solo te lo pedimos una vez.", "That’s all you need to play. We only ask once.")}</span>
          </label>
          <div className="flex gap-2">
            <input
              id={id}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError(null);
              }}
              maxLength={60}
              placeholder="@"
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${id}-error` : undefined}
              className={cn(fieldCls, "h-12 min-w-0 flex-1 text-lg font-semibold")}
            />
            <Button type="submit" className="h-12 shrink-0 px-6" disabled={busy || text.trim().replace(/^@+/, "").length < 2}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : null}
              {tx("Entrar", "Get in")}
            </Button>
          </div>
        </form>
      )}
      {found || !people.length ? null : (
        <ul className="-mt-2 flex flex-col divide-y divide-oh-border overflow-hidden rounded-oh-control border border-oh-border" aria-label={tx("Usuarios parecidos", "Matching usernames")}>
          {people.map((person) => (
            <li key={person.name}>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setError(null);
                  setFound(person);
                }}
                className="flex min-h-[52px] w-full items-center gap-3 px-3 py-2 text-left text-oh-ink outline-none hover:bg-oh-gold-soft focus-visible:bg-oh-gold-soft"
              >
                <Avatar name={person.name} src={person.avatarUrl} className="h-9 w-9 text-base" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[17px] font-semibold">@{person.name}</span>
                  {person.was ? <span className="truncate text-[13px] text-oh-subtle">{tx(`Antes @${person.was}`, `Formerly @${person.was}`)}</span> : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm font-medium text-oh-live">
          {error}
        </p>
      ) : null}
      {userId || found ? null : (
        <p className="text-[13px] text-oh-subtle">
          {tx("¿Tienes cuenta en Ohara con tu Palmstreet vinculado? ", "Have an Ohara account with your Palmstreet linked? ")}
          <Link href="/login?callbackUrl=%2Fjuegos" className="font-semibold text-oh-heading underline underline-offset-4">
            {tx("Inicia sesión", "Sign in")}
          </Link>
        </p>
      )}
    </section>
  );
}

/** A quién se parece lo que va escribiendo. Mientras llega lo de la letra nueva se queda lo de antes, para que la lista no parpadee. */
function useSuggestions(text: string, on: boolean) {
  const q = text.trim().replace(/^@+/, "");
  const [people, setPeople] = useState<Found[]>([]);
  useEffect(() => {
    if (!on) return;
    if (q.length < 3) return setPeople([]);
    let old = false;
    const timer = window.setTimeout(() => {
      ask<{ people: Found[] }>({ op: "suggest", name: q })
        .then((res) => !old && setPeople(res.people))
        .catch(() => !old && setPeople([]));
    }, 180);
    return () => {
      old = true;
      window.clearTimeout(timer);
    };
  }, [q, on]);
  return people;
}

const RENEW_MS = 8 * 60_000;
/** Alguien ya está adentro con ese nombre: se comprueba escribiendo un número en el chat. Esta página entra sola. */
function ChatCheck({ number, name, onEnter, renew, back }: { number: string; name: string; onEnter: () => Promise<unknown>; renew: () => Promise<unknown>; back: () => void }) {
  const { tx } = useI18n();
  const [copied, setCopied] = useState(false);
  const line = `${DOOR_COMMAND} ${number}`;
  useEffect(() => {
    const look = window.setInterval(() => document.visibilityState === "visible" && void onEnter(), 2500);
    const fresh = window.setInterval(() => void renew().catch(() => null), RENEW_MS);
    return () => {
      window.clearInterval(look);
      window.clearInterval(fresh);
    };
  }, [onEnter, renew]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(line);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Sin permiso para copiar: el número está a la vista.
    }
  };
  return (
    <>
      <div className="flex flex-col gap-1">
        <h2 className="font-oh-display text-xl text-oh-heading">{tx(`@${name} ya está adentro en otro teléfono`, `@${name} is already in on another phone`)}</h2>
        <p className="text-[15px] text-oh-subtle">{tx("Si eres tú, escribe esto en el chat de Palmstreet y deja esta página abierta: entra sola.", "If that’s you, type this in the Palmstreet chat and keep this page open: you’ll get in on your own.")}</p>
      </div>
      <div className="flex items-center gap-2 rounded-oh-card border border-oh-gold/45 bg-oh-gold-soft p-2 pl-4">
        <span className="min-w-0 flex-1 select-all whitespace-nowrap font-oh-display text-[26px] tabular-nums leading-tight text-oh-heading">{line}</span>
        <Button variant="secondary" className="h-12 shrink-0" onClick={() => void copy()}>
          {copied ? <Check className="mr-1.5 h-4 w-4" aria-hidden /> : <Copy className="mr-1.5 h-4 w-4" aria-hidden />}
          {copied ? tx("Copiado", "Copied") : tx("Copiar", "Copy")}
        </Button>
      </div>
      <Button variant="secondary" className="h-11 self-start" onClick={back}>
        {tx("Usar otro nombre", "Use another name")}
      </Button>
    </>
  );
}
