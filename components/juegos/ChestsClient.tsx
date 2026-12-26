"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Play, Radio, Users } from "lucide-react";
import { ChestPlays, LinkHint } from "@/components/juegos/ChestPlays";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Button, PageBand, Skeleton } from "@/components/oh";
import { PENDING_REWARDS_KEY } from "@/components/oh/shell/PendingRewards";
import { ShopShell, btnInk, fieldCls } from "@/components/shop/kit";
import type { MyChestPlay, OpenGame } from "@/lib/chests";
import { GAMES, formatCode, isTableGame, normalizeCode, playHref } from "@/lib/chests/rules";
import type { MyTurn } from "@/lib/chests/tables";
import { cn } from "@/lib/utils";

/**
 * /juegos — jugar los juegos de Ohara chan (dueño 2026-12-25; siempre está en «Más»). Solo se juega el que el dueño abrió y solo durante
 * el live; la ficha que no se usó sirve para otro. Con cuenta sale solo; sin cuenta, con el código. El link que manda el dueño es
 * /juegos#ABCD-EFGH: ya trae el código (va después del # para que no quede en ningún registro).
 *   · De una persona: «Jugar» en grande.
 *   · De mesa: su lugar en la fila y, cuando el dueño lo llama, «¡Te toca!» (la página se entera sola).
 */
type Mine = { plays: MyChestPlay[]; linked: boolean; turn: MyTurn | null };
const POLL_MS = 12_000;

export default function ChestsClient({ initial }: { initial: OpenGame }) {
  const { tx, lang } = useI18n();
  const { status } = useSession();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(initial);
  const [mine, setMine] = useState<Mine | null>(null);
  /** Entró con código a un juego de mesa: se sigue su turno sin cuenta. */
  const [guest, setGuest] = useState<{ code: string; turn: MyTurn | null } | null>(null);
  const [text, setText] = useState("");
  const [fromLink, setFromLink] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signedIn = status === "authenticated";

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

  const askCode = useCallback(
    async (code: string) => {
      const res = await fetch("/api/juegos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || tx("Algo falló", "Something went wrong"));
      return json as { open: OpenGame; game: MyChestPlay["game"]; status: MyChestPlay["status"]; turn: MyTurn | null };
    },
    [tx],
  );

  const guestCode = guest?.code ?? null;
  const load = useCallback(async () => {
    try {
      if (guestCode) {
        const next = await askCode(guestCode);
        setOpen(next.open);
        setGuest({ code: guestCode, turn: next.turn });
      }
      const res = await fetch("/api/juegos", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const next = (await res.json()) as { open: OpenGame; mine: Mine | null };
      setOpen(next.open);
      setMine((prev) => next.mine ?? prev);
    } catch {
      // Sin internet un momento: se queda lo que ya se veía.
      setMine((prev) => prev ?? { plays: [], linked: true, turn: null });
    }
  }, [askCode, guestCode]);

  useEffect(() => {
    if (status === "loading") return;
    void load();
    // El aviso del menú se pone al día con lo que acaba de jugar.
    if (signedIn) void queryClient.invalidateQueries({ queryKey: PENDING_REWARDS_KEY });
    // Regresar del juego con «atrás» trae esta página guardada: la partida ya cambió.
    const back = (event: PageTransitionEvent) => event.persisted && void load();
    window.addEventListener("pageshow", back);
    return () => window.removeEventListener("pageshow", back);
  }, [status, signedIn, load, queryClient]);

  const turn = guest?.turn ?? mine?.turn ?? null;
  useLobby(Boolean(turn?.table || turn?.ahead != null || (guest && isTableGame(open.game))), load);

  // «¡Te toca!»: vibra y cambia el título de la pestaña, por si está en otra cosa.
  const called = Boolean(turn?.table);
  useEffect(() => {
    if (!called) return;
    navigator.vibrate?.([200, 100, 200]);
    const title = document.title;
    document.title = tx("¡Te toca! · Ohara TCG", "Your turn! · Ohara TCG");
    return () => {
      document.title = title;
    };
  }, [called, tx]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const code = normalizeCode(text);
    if (!code) return setError(tx("El código tiene 8 letras y números, como ABCD-2345.", "The code has 8 letters and numbers, like ABCD-2345."));
    setBusy(true);
    setError(null);
    try {
      const next = await askCode(code);
      setOpen(next.open);
      if (isTableGame(next.game)) {
        if (next.status === "DONE") throw new Error(tx("Esa ficha ya se usó.", "That token was already used."));
        setGuest({ code, turn: next.turn });
        setFromLink(false);
        setBusy(false);
        return;
      }
      if (next.status === "READY" && !next.open.online) throw new Error(tx("Se juega durante el live. Tu ficha queda guardada para el próximo.", "Games run during the live. Your token is saved for the next one."));
      window.location.href = playHref({ game: next.game, code });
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

  const plays = mine?.plays ?? [];
  const { game } = open;
  // Lo que puede jugar solo: su ficha del juego abierto o un desempate.
  const pending = plays.filter((play) => play.status !== "DONE" && !isTableGame(play.game));
  const rest = plays.filter((play) => play !== pending[0] && !(isTableGame(play.game) && play.status === "READY"));
  const shown = GAMES[pending[0]?.game ?? game];
  const loading = status === "loading" || (signedIn && !mine);
  const waiting = turn && (turn.table || turn.ahead !== null) ? turn : null;
  const has = Boolean(waiting || pending.length);
  return (
    <ShopShell>
      <PageBand title={tx("Juegos", "Games")} description={tx("Gana una ficha en el live y juega con Ohara chan.", "Get a token in the live and play with Ohara chan.")} />
      <main className="mx-auto grid w-full max-w-7xl gap-6 px-4 pb-16 pt-2 md:grid-cols-[minmax(0,440px)_minmax(0,560px)] md:gap-10 md:px-8 md:pt-4">
        {/* En celular, lo que ya puedes jugar va antes que el dibujo. */}
        <div className={cn("flex flex-col gap-3", has && !loading && "max-md:order-2")}>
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
              {waiting ? <TurnCard turn={waiting} online={open.online} /> : null}
              {pending.length ? <NextPlay play={pending[0]} count={pending.length} online={open.online} /> : null}
              {status === "unauthenticated" && !fromLink && !guest ? (
                <section className="flex flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-4 shadow-oh-card md:p-5">
                  <div className="flex flex-col gap-1">
                    <h2 className="text-lg font-semibold text-oh-heading">{tx("¿Ya tienes una ficha?", "Already have a token?")}</h2>
                    <p className="text-[15px] text-oh-subtle">{tx("Entra con tu cuenta y te sale aquí, sin código.", "Sign in and it shows up here, no code needed.")}</p>
                  </div>
                  <Link href="/login?callbackUrl=%2Fjuegos" className={cn(btnInk, "h-12")}>
                    {tx("Entrar", "Sign in")}
                  </Link>
                </section>
              ) : null}
              {fromLink || has ? null : codeForm}
              {has ? null : <HowToGet open={open} />}
              {mine && !mine.linked ? <LinkHint /> : null}
              {rest.length ? (
                <section className="flex flex-col gap-3" aria-labelledby="mias">
                  <h2 id="mias" className="font-oh-display text-xl text-oh-heading">
                    {pending.length ? tx("Tus otras partidas", "Your other games") : tx("Tus partidas", "Your games")}
                  </h2>
                  <ChestPlays plays={rest} limit={6} locked={!open.online} />
                </section>
              ) : null}
              {!fromLink && has && !guest ? codeForm : null}
            </>
          )}
        </div>
      </main>
    </ShopShell>
  );
}

/** Se entera al instante de que lo llamaron (aviso de la sala) y, por si acaso, vuelve a preguntar cada rato. */
function useLobby(on: boolean, refresh: () => Promise<void>) {
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    if (!on) return;
    let ws: WebSocket | null = null;
    let closed = false;
    let retry = 0;
    let soon = 0;
    const ask = () => document.visibilityState === "visible" && void latest.current();
    const connect = async () => {
      try {
        const { url } = (await (await fetch("/api/juegos/sala")).json()) as { url: string | null };
        if (!url || closed) return;
        ws = new WebSocket(`${url}/lobby/ws`);
        // Todos se enteran a la vez: cada quien pregunta en un momento distinto para no llegar de golpe.
        ws.onmessage = () => {
          window.clearTimeout(soon);
          soon = window.setTimeout(ask, Math.random() * 900);
        };
        ws.onclose = () => {
          if (!closed) retry = window.setTimeout(connect, 5000);
        };
      } catch {
        if (!closed) retry = window.setTimeout(connect, 10_000);
      }
    };
    void connect();
    const timer = window.setInterval(ask, POLL_MS);
    document.addEventListener("visibilitychange", ask);
    return () => {
      closed = true;
      ws?.close();
      window.clearTimeout(retry);
      window.clearTimeout(soon);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", ask);
    };
  }, [on]);
}

/** Juego de mesa: «¡Te toca!» o su lugar en la fila. */
function TurnCard({ turn, online }: { turn: MyTurn; online: boolean }) {
  const { tx } = useI18n();
  const box = "flex flex-col gap-4 rounded-oh-card border p-4 shadow-oh-card md:p-5";
  if (turn.table)
    return (
      <section className={cn(box, "border-oh-gold bg-oh-gold-soft")} aria-live="polite">
        <div className="flex flex-col gap-1">
          <h2 className="font-oh-display text-3xl text-oh-heading">{turn.table.playing ? tx("Tu mesa está jugando", "Your table is playing") : tx("¡Te toca!", "Your turn!")}</h2>
          <p className="text-[15px] text-oh-subtle">
            {turn.table.playing ? tx("Vuelve a entrar para seguir.", "Go back in to keep playing.") : tx("Tu mesa te espera. Entra ya: empieza cuando estén todos.", "Your table is waiting. Jump in: it starts when everyone is there.")}
          </p>
        </div>
        {/* <a>, no <Link>: el juego es una página aparte (public/juegos/). */}
        <a href={turn.table.href} className={cn(btnInk, "h-14 text-lg")}>
          <Play className="h-5 w-5 fill-current" aria-hidden />
          {turn.table.playing ? tx("Seguir jugando", "Keep playing") : tx("Entrar a la mesa", "Join the table")}
        </a>
      </section>
    );
  const place = (turn.ahead ?? 0) + 1;
  return (
    <section className={cn(box, "border-oh-gold/45 bg-oh-gold-soft")} aria-live="polite">
      <div className="flex items-center gap-4">
        <span className="grid h-16 min-w-16 place-items-center rounded-oh-card bg-oh-surface px-3 font-oh-display text-3xl text-oh-heading">{online ? `#${place}` : <Radio className="h-7 w-7" aria-hidden />}</span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="font-oh-display text-xl text-oh-heading">
            {online ? tx("Estás en la fila", "You’re in line") : turn.fichas === 1 ? tx("Tienes 1 ficha guardada", "You have 1 token saved") : tx(`Tienes ${turn.fichas} fichas guardadas`, `You have ${turn.fichas} tokens saved`)}
          </h2>
          <p className="text-[15px] text-oh-subtle">
            {online ? tx("Deja esta página abierta: aquí te sale cuando te toque.", "Keep this page open: it tells you when it’s your turn.") : tx("Se juega durante el live. No se pierde: sirve para el próximo.", "Games run during the live. It won’t expire: use it in the next one.")}
          </p>
        </div>
      </div>
      {online ? (
        <p className="flex items-center gap-2 text-[13px] font-medium text-oh-subtle">
          <Users className="h-4 w-4" aria-hidden />
          {tx("Juegan de 4 en 4", "Four people play at a time")}
          {turn.fichas > 1 ? tx(` · tienes ${turn.fichas} fichas`, ` · you have ${turn.fichas} tokens`) : ""}
        </p>
      ) : null}
    </section>
  );
}

/** Lo primero que ve quien tiene partida: un solo botón grande. */
function NextPlay({ play, count, online }: { play: MyChestPlay; count: number; online: boolean }) {
  const { tx, lang } = useI18n();
  const halfway = play.status === "PLAYING";
  const score = GAMES[play.game].score(play.keys)[lang];
  const locked = !online && !halfway;
  return (
    <section className="flex flex-col gap-4 rounded-oh-card border border-oh-gold/45 bg-oh-gold-soft p-4 shadow-oh-card md:p-5">
      <div className="flex flex-col gap-1">
        <h2 className="font-oh-display text-2xl text-oh-heading">
          {halfway
            ? tx("Tu partida sigue abierta", "Your game is still open")
            : count === 1
              ? tx("Tienes 1 ficha lista", "You have 1 token ready")
              : tx(`Tienes ${count} fichas por usar`, `You have ${count} tokens to use`)}
        </h2>
        <p className="text-[15px] text-oh-subtle">
          {locked
            ? tx("Se juega durante el live. No se pierde: sirve para el próximo.", "Games run during the live. It won’t expire: use it in the next one.")
            : halfway
            ? play.game === "tren"
              ? tx(`Llevas ${score}. Sigue antes de 15 minutos; al regresar se apaga un farol.`, `${score} so far. Resume within 15 minutes; coming back puts out one lantern.`)
              : tx(`Llevas ${score}. Sigue donde te quedaste.`, `${score} so far. Pick up where you left off.`)
            : play.game === "tren"
              ? tx("Tienes 3 faroles: cada choque apaga uno. Juégala de corrido.", "You have 3 lanterns and each crash puts one out. Play it in one go.")
              : tx("Si sale un cofre vacío, se acaba.", "Open an empty chest and it’s over.")}
        </p>
      </div>
      {/* <a>, no <Link>: el juego es una página aparte (public/juegos/). */}
      {locked ? null : (
      <a href={playHref(play)} className={cn(btnInk, "h-14 text-lg")}>
        <Play className="h-5 w-5 fill-current" aria-hidden />
        {halfway ? tx("Seguir jugando", "Keep playing") : tx("Jugar", "Play")}
      </a>
      )}
    </section>
  );
}

/** Sin partidas por jugar: cómo se consigue una. Con el juego apagado las compras no dan ficha, y se dice. */
function HowToGet({ open }: { open: OpenGame }) {
  const { tx, lang } = useI18n();
  if (!open.active)
    return (
      <p className="text-[15px] leading-relaxed text-oh-subtle">
        {tx(
          "Las fichas se dan en algunos lives de Palmstreet. Ahorita no hay ninguno con juego abierto.",
          "Tokens are given out in some of our Palmstreet lives. There isn’t one with a game on right now.",
        )}
      </p>
    );
  const steps = [
    tx("Compra en nuestro live de Palmstreet. Cada sobre participante te da 1 ficha.", "Buy in our Palmstreet live. Each participating pack gives you 1 token."),
    tx("Tu ficha sale aquí si vinculaste tu Palmstreet. Si no, juega con tu código.", "Your token shows up here if you linked your Palmstreet. If not, play with your code."),
    GAMES[open.game].goal[lang],
  ];
  return (
    <section className="flex flex-col gap-3" aria-labelledby="como">
      <h2 id="como" className="font-oh-display text-xl text-oh-heading">
        {tx("Cómo consigo una ficha", "How to get a token")}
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
