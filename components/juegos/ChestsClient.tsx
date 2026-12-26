"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Play } from "lucide-react";
import { ChestPlays, LinkHint } from "@/components/juegos/ChestPlays";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Button, PageBand, Skeleton } from "@/components/oh";
import { PENDING_REWARDS_KEY } from "@/components/oh/shell/PendingRewards";
import { ShopShell, btnInk, fieldCls } from "@/components/shop/kit";
import type { MyChestPlay } from "@/lib/chests";
import { GAMES, formatCode, normalizeCode, playHref, type GameKey } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/**
 * /juegos — entrar a jugar los juegos de Ohara chan (dueño 2026-12-25; siempre está en «Más»). Con partida: «Jugar» en grande, sin
 * pedir código. Sin partida: cómo se consigue. Sin cuenta: entrar o escribir el código. El link que manda el dueño es /juegos#ABCD-EFGH: ya trae el código puesto
 * (va después del # para que no quede en ningún registro).
 */
export default function ChestsClient({ active, game }: { active: boolean; game: GameKey }) {
  const { tx, lang } = useI18n();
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
      return fetch("/api/juegos", { cache: "no-store" })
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
      const res = await fetch("/api/juegos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || tx("Algo falló", "Something went wrong"));
      window.location.href = playHref({ game: json.game, code });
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
  /** El que se enseña: el de su partida o, sin partida, el que dan las compras. */
  const shown = GAMES[pending[0]?.game ?? game];
  const loading = status === "loading" || (signedIn && !mine);
  return (
    <ShopShell>
      <PageBand
        title={tx("Juegos", "Games")}
        description={tx("Juega con Ohara chan.", "Play with Ohara chan.")}
      />
      <main className="mx-auto grid w-full max-w-7xl gap-6 px-4 pb-16 pt-2 md:grid-cols-[minmax(0,440px)_minmax(0,560px)] md:gap-10 md:px-8 md:pt-4">
        <div className="flex flex-col gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shown.cover} alt="" width={960} height={960} className="aspect-[16/9] w-full rounded-oh-card object-cover md:aspect-square" />
          <div className="flex flex-col gap-1">
            <h2 className="font-oh-display text-2xl text-oh-heading">{shown.name[lang]}</h2>
            <p className="text-[15px] leading-relaxed text-oh-subtle">{shown.hint[lang]}</p>
          </div>
        </div>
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
                  <Link href="/login?callbackUrl=%2Fjuegos" className={cn(btnInk, "h-12")}>
                    {tx("Entrar", "Sign in")}
                  </Link>
                </section>
              ) : null}
              {fromLink || pending.length ? null : codeForm}
              {pending.length ? null : <HowToGet active={active} game={game} />}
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
  const { tx, lang } = useI18n();
  const halfway = play.status === "PLAYING";
  const score = GAMES[play.game].score(play.keys)[lang];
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
            ? play.game === "tren"
              ? tx(`Llevas ${score}. Sigue antes de 15 minutos; al regresar se apaga un farol.`, `${score} so far. Resume within 15 minutes; coming back puts out one lantern.`)
              : tx(`Llevas ${score}. Sigue donde te quedaste.`, `${score} so far. Pick up where you left off.`)
            : play.game === "tren"
              ? tx("Tienes 3 faroles: cada choque apaga uno. Juégala de corrido.", "You have 3 lanterns and each crash puts one out. Play it in one go.")
              : tx("Si sale un cofre vacío, se acaba.", "Open an empty chest and it’s over.")}
        </p>
      </div>
      {/* <a>, no <Link>: el juego es una página aparte (public/juegos/). */}
      <a href={playHref(play)} className={cn(btnInk, "h-14 text-lg")}>
        <Play className="h-5 w-5 fill-current" aria-hidden />
        {halfway ? tx("Seguir jugando", "Keep playing") : tx("Jugar", "Play")}
      </a>
    </section>
  );
}

/** Sin partidas por jugar: cómo se consigue una. Con el juego apagado las compras no dan partida, y se dice. */
function HowToGet({ active, game }: { active: boolean; game: GameKey }) {
  const { tx, lang } = useI18n();
  if (!active)
    return (
      <p className="text-[15px] leading-relaxed text-oh-subtle">
        {tx(
          "Las partidas se dan en algunos lives de Palmstreet. Ahorita no hay ninguno con juego prendido.",
          "Games are given out in some of our Palmstreet lives. There isn’t one with a game on right now.",
        )}
      </p>
    );
  const steps = [
    tx("Compra en nuestro live de Palmstreet. Cada sobre participante te da una partida.", "Buy in our Palmstreet live. Each participating pack gives you one game."),
    tx("Tu partida sale aquí si vinculaste tu Palmstreet. Si no, juega con tu código.", "Your game shows up here if you linked your Palmstreet. If not, play with your code."),
    GAMES[game].goal[lang],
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
