"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Play } from "lucide-react";
import { ChestPlays, LinkHint } from "@/components/cofres/ChestPlays";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Button, PageBand, Skeleton } from "@/components/oh";
import { PENDING_REWARDS_KEY } from "@/components/oh/shell/PendingRewards";
import { ShopShell, btnInk, fieldCls } from "@/components/shop/kit";
import type { MyChestPlay } from "@/lib/chests";
import { formatCode, normalizeCode, playHref } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/**
 * /cofres — entrar a jugar «Los dos cofres» (dueño 2026-12-25; siempre está en «Más»). Con partida: «Jugar» en grande, sin
 * pedir código. Sin partida: cómo se consigue. Sin cuenta: entrar o escribir el código. El link que manda el dueño es /cofres#ABCD-EFGH: ya trae el código puesto
 * (va después del # para que no quede en ningún registro).
 */
export default function ChestsClient({ active }: { active: boolean }) {
  const { tx } = useI18n();
  const { status } = useSession();
  const queryClient = useQueryClient();
  const [mine, setMine] = useState<{ plays: MyChestPlay[]; linked: boolean } | null>(null);
  const [text, setText] = useState("");
  const [fromLink, setFromLink] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const read = () => {
      const code = normalizeCode(window.location.hash);
      if (!code) return;
      setText(formatCode(code));
      setFromLink(true);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  useEffect(() => {
    if (status !== "authenticated") return;
    const load = () => {
      // El aviso del menú se pone al día con lo que acaba de jugar.
      void queryClient.invalidateQueries({ queryKey: PENDING_REWARDS_KEY });
      return fetch("/api/cofres", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
        .then(setMine)
        .catch(() => setMine((prev) => prev ?? { plays: [], linked: true }));
    };
    void load();
    // Regresar del juego con «atrás» trae esta página guardada: la partida ya cambió.
    const back = (event: PageTransitionEvent) => event.persisted && void load();
    window.addEventListener("pageshow", back);
    return () => window.removeEventListener("pageshow", back);
  }, [status, queryClient]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const code = normalizeCode(text);
    if (!code) return setError(tx("El código tiene 8 letras y números, como ABCD-2345.", "The code has 8 letters and numbers, like ABCD-2345."));
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/cofres", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "open", code }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || tx("Algo falló", "Something went wrong"));
      window.location.href = playHref(code);
    } catch (e) {
      setError(e instanceof Error ? e.message : tx("Algo falló", "Something went wrong"));
      setBusy(false);
    }
  };

  const codeForm = (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-4 shadow-oh-card md:p-5">
      <label htmlFor="codigo" className="text-[15px] font-semibold text-oh-heading">
        {fromLink ? tx("Tu código ya está puesto", "Your code is ready") : tx("¿Te mandaron un código?", "Did you get a code?")}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="codigo"
          value={text}
          onChange={(e) => {
            setText(e.target.value.toUpperCase().slice(0, 12));
            setError(null);
          }}
          placeholder="ABCD-2345"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "codigo-error" : undefined}
          className={cn(fieldCls, "h-12 min-w-0 shrink-0 text-center sm:shrink sm:flex-1 text-lg font-semibold tracking-[0.12em] sm:text-left")}
        />
        <Button type="submit" className="h-12 px-6" disabled={busy || !text.trim()}>
          {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : <Play className="mr-2 h-4 w-4 fill-current" aria-hidden />}
          {tx("Jugar", "Play")}
        </Button>
      </div>
      {error ? (
        <p id="codigo-error" role="alert" className="text-sm font-medium text-oh-live">
          {error}
        </p>
      ) : null}
    </form>
  );

  const signedIn = status === "authenticated";
  const plays = mine?.plays ?? [];
  const pending = plays.filter((play) => play.status !== "DONE");
  const rest = plays.filter((play) => play !== pending[0]);
  const loading = status === "loading" || (signedIn && !mine);
  return (
    <ShopShell>
      <PageBand
        title={tx("Los dos cofres", "Two Chests")}
        description={tx("Uno trae la llave. ¿Cuántos abres seguidos?", "One has the key. How many can you open in a row?")}
      />
      <main className="mx-auto grid w-full max-w-7xl gap-6 px-4 pb-16 pt-2 md:grid-cols-[minmax(0,440px)_minmax(0,560px)] md:gap-10 md:px-8 md:pt-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/juegos/cofres/portada.webp"
          alt={tx("Ohara chan detrás del mostrador con dos cofres", "Ohara chan behind the counter with two chests")}
          width={960}
          height={960}
          className="aspect-[16/9] w-full rounded-oh-card object-cover md:aspect-square"
        />
        <div className="flex min-w-0 flex-col gap-6">
          {fromLink ? codeForm : null}
          {loading ? (
            <Skeleton className="h-36 w-full rounded-oh-card" />
          ) : (
            <>
              {pending.length ? <NextPlay play={pending[0]} count={pending.length} /> : null}
              {status === "unauthenticated" && !fromLink ? (
                <section className="flex flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-4 shadow-oh-card md:p-5">
                  <div className="flex flex-col gap-1">
                    <h2 className="text-lg font-semibold text-oh-heading">{tx("¿Ya tienes una partida?", "Already have a game?")}</h2>
                    <p className="text-[15px] text-oh-subtle">{tx("Entra con tu cuenta y te sale aquí, sin código.", "Sign in and it shows up here, no code needed.")}</p>
                  </div>
                  <Link href="/login?callbackUrl=%2Fcofres" className={cn(btnInk, "h-12")}>
                    {tx("Entrar", "Sign in")}
                  </Link>
                </section>
              ) : null}
              {fromLink || pending.length ? null : codeForm}
              {pending.length ? null : <HowToGet active={active} />}
              {mine && !mine.linked ? <LinkHint /> : null}
              {rest.length ? (
                <section className="flex flex-col gap-3" aria-labelledby="mias">
                  <h2 id="mias" className="font-oh-display text-xl text-oh-heading">
                    {pending.length ? tx("Tus otras partidas", "Your other games") : tx("Tus partidas", "Your games")}
                  </h2>
                  <ChestPlays plays={rest} limit={6} />
                </section>
              ) : null}
              {!fromLink && pending.length ? codeForm : null}
            </>
          )}
        </div>
      </main>
    </ShopShell>
  );
}

/** Lo primero que ve quien tiene partida: un solo botón grande. */
function NextPlay({ play, count }: { play: MyChestPlay; count: number }) {
  const { tx } = useI18n();
  const halfway = play.status === "PLAYING";
  return (
    <section className="flex flex-col gap-4 rounded-oh-card border border-oh-gold/45 bg-oh-gold-soft p-4 shadow-oh-card md:p-5">
      <div className="flex flex-col gap-1">
        <h2 className="font-oh-display text-2xl text-oh-heading">
          {halfway
            ? tx("Tu partida sigue abierta", "Your game is still open")
            : count === 1
              ? tx("Tienes 1 partida lista", "You have 1 game ready")
              : tx(`Tienes ${count} partidas por jugar`, `You have ${count} games to play`)}
        </h2>
        <p className="text-[15px] text-oh-subtle">
          {halfway
            ? play.keys === 1
              ? tx("Llevas 1 cofre. Sigue donde te quedaste.", "1 chest so far. Pick up where you left off.")
              : tx(`Llevas ${play.keys} cofres. Sigue donde te quedaste.`, `${play.keys} chests so far. Pick up where you left off.`)
            : tx("Si sale un cofre vacío, se acaba.", "Open an empty chest and it’s over.")}
        </p>
      </div>
      {/* <a>, no <Link>: el juego es una página aparte (public/juegos/cofres). */}
      <a href={playHref(play.code)} className={cn(btnInk, "h-14 text-lg")}>
        <Play className="h-5 w-5 fill-current" aria-hidden />
        {halfway ? tx("Seguir jugando", "Keep playing") : tx("Jugar", "Play")}
      </a>
    </section>
  );
}

/** Sin partidas por jugar: cómo se consigue una. Con el juego apagado las compras no dan partida, y se dice. */
function HowToGet({ active }: { active: boolean }) {
  const { tx } = useI18n();
  if (!active)
    return (
      <p className="text-[15px] leading-relaxed text-oh-subtle">
        {tx(
          "Las partidas se dan en algunos lives de Palmstreet. Ahorita no hay ninguno con el juego prendido.",
          "Games are given out in some of our Palmstreet lives. The game isn’t on right now.",
        )}
      </p>
    );
  const steps = [
    tx("Compra en nuestro live de Palmstreet. Cada sobre participante te da una partida.", "Buy in our Palmstreet live. Each participating pack gives you one game."),
    tx("Tu partida sale aquí si vinculaste tu Palmstreet. Si no, juega con tu código.", "Your game shows up here if you linked your Palmstreet. If not, play with your code."),
    tx("Gana quien abra más cofres en ese live.", "Whoever opens the most chests in that live wins."),
  ];
  return (
    <section className="flex flex-col gap-3" aria-labelledby="como">
      <h2 id="como" className="font-oh-display text-xl text-oh-heading">
        {tx("Cómo consigo una partida", "How to get a game")}
      </h2>
      <ol className="flex list-decimal flex-col gap-2 pl-5 text-[15px] leading-relaxed text-oh-ink marker:font-semibold marker:text-oh-gold-ink">
        {steps.map((step) => (
          <li key={step} className="pl-1">
            {step}
          </li>
        ))}
      </ol>
    </section>
  );
}
