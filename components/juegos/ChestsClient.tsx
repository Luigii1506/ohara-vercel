"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Play, Radio, Settings2, ShieldCheck, Users } from "lucide-react";
import { ChestPlays, LinkHint } from "@/components/juegos/ChestPlays";
import { ChatDoor, forgetDoor } from "@/components/juegos/ChatDoor";
import { CodeForm } from "@/components/juegos/CodeForm";
import { GameShowcase, type AdminDemo } from "@/components/juegos/GameShowcase";
import { forgetCode, rememberCode, savedCode } from "@/components/juegos/code";
import { TurnAlert, followTurnHere } from "@/components/juegos/TurnAlert";
import { useLobby } from "@/components/juegos/useLobby";
import { GameFrame } from "@/components/juegos/envivo/GameFrame";
import { LivePanel } from "@/components/juegos/envivo/LivePanel";
import { live as ohara, useLiveChannel } from "@/components/juegos/envivo/vivo";
import { useI18n } from "@/components/i18n/I18nProvider";
import { PageBand, Skeleton } from "@/components/oh";
import { PENDING_REWARDS_KEY } from "@/components/oh/shell/PendingRewards";
import { ShopShell, btnGhost, btnInk } from "@/components/shop/kit";
import type { MyChestPlay, OpenGame } from "@/lib/chests";
import { GAMES, isTableGame, normalizeCode, playHref, playsAnytime } from "@/lib/chests/rules";
import type { MyTurn } from "@/lib/chests/tables";
import { cn } from "@/lib/utils";

/**
 * /juegos — jugar los juegos de Ohara chan (dueño 2026-12-25; siempre está en «Más»). Solo se juega el que el dueño abrió y solo durante
 * el live; la ficha que no se usó sirve para otro. Con cuenta sale solo; sin cuenta, escribiendo «!jugar 4821» en el chat del live (`ChatDoor`) o con un código. El link que manda el dueño es
 * /juegos#ABCD-EFGH: ya trae el código (va después del # para que no quede en ningún registro) y, si es de mesa, entra solo. El navegador
 * lo recuerda (`code.ts`): si cierra la página, aquí y en el ícono de arriba (`GameButton`) sigue su turno.
 *   · De una persona: «Jugar» en grande.
 *   · De mesa: su lugar en la fila y, cuando el dueño lo llama, entra SOLO a la sala de espera (dueño 2026-12-26: «no tendrán que escoger
 *     nada»): al poner su código, con el link, o si ya estaba en esta página. Si se sale de la sala, aquí queda «Entrar a la mesa».
 * Abajo (a la izquierda en computadora) TODOS los juegos con su portada (`GameShowcase`, dueño 2026-12-26). Un ADMIN los juega todos cuando
 * quiera, sin ficha ni live (las pruebas; los de mesa contra la computadora).
 *
 * Durante el live nadie se queda incomunicado (dueño 2026-12-26): aquí se lee el chat y se oye a Ohara (`envivo/`), y los juegos se abren
 * DENTRO de esta página (`GameFrame`) para que la voz no se corte. Sin live, cada juego es su propia página, como siempre. `#vivo` = probar la
 * voz sin live · `#ir=<juego>` = viene del control de arriba, directo a ese juego.
 */
type Mine = { plays: MyChestPlay[]; linked: boolean; turn: MyTurn | null };

export default function ChestsClient({ initial }: { initial: OpenGame }) {
  const { tx } = useI18n();
  const { status } = useSession();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(initial);
  const [mine, setMine] = useState<Mine | null>(null);
  /** Solo si el servidor dice que es ADMIN. */
  const [admin, setAdmin] = useState<AdminDemo | null>(null);
  /** Entró con código a un juego de mesa: se sigue su turno sin cuenta. */
  const [guest, setGuest] = useState<{ code: string; name: string; turn: MyTurn | null } | null>(null);
  /** El código que traía el link, si no se pudo entrar solo con él. */
  const [linkCode, setLinkCode] = useState<string | null>(null);
  /** Ya se preguntó por el código que recuerda este navegador. */
  const [asked, setAsked] = useState(false);
  /** ¿Ya lo habían llamado? null = todavía no se sabe (al llegar). */
  const calledBefore = useRef<boolean | null>(null);
  const signedIn = status === "authenticated";
  /** El juego abierto aquí adentro. */
  const [playing, setPlaying] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  /** Se recargó a media partida o lo mandó la sala: también regresa solo a una mesa que ya juega. */
  const wants = useRef(false);
  const onAir = open.online || testing;
  useLiveChannel(onAir);

  /** Al juego: con live, aquí adentro (y se prende la voz, si no la había callado). */
  const go = useCallback((href: string, live: boolean) => {
    if (!live && !testing) return void (window.location.href = href);
    ohara.oir();
    setPlaying(href);
  }, [testing]);

  const askCode = useCallback(
    async (code: string) => {
      const res = await fetch("/api/juegos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
      const json = await res.json().catch(() => ({}));
      if (res.status === 404) {
        forgetCode(code);
        // Entró desde otro teléfono o se la quitaron: aquí ya no es nadie.
        setGuest((now) => (now?.code === code ? null : now));
      }
      if (!res.ok) throw new Error(json.error || tx("Algo falló", "Something went wrong"));
      return json as { open: OpenGame; game: MyChestPlay["game"]; name: string; status: MyChestPlay["status"]; turn: MyTurn | null; /** Regalada o link: se juega sin live. */ anytime?: boolean };
    },
    [tx],
  );

  /** Entrar con un código. De mesa: sigue su turno aquí; de una persona: se va al juego. */
  const enter = useCallback(
    async (code: string) => {
      const next = await askCode(code);
      setOpen(next.open);
      if (isTableGame(next.game)) {
        if (next.status === "DONE" && !next.turn?.table && next.turn?.ahead == null) throw new Error(tx("Esa ficha ya se usó.", "That token was already used."));
        rememberCode(code);
        setGuest({ code, name: next.name, turn: next.turn });
        setLinkCode(null);
        if (next.turn?.table) go(next.turn.table.href, next.open.online);
        return;
      }
      if (next.status === "READY" && !next.open.online && !next.anytime) throw new Error(tx("Se juega durante el live. Tu ficha queda guardada para el próximo.", "Games run during the live. Your token is saved for the next one."));
      rememberCode(code);
      go(playHref({ game: next.game, code }), next.open.online);
    },
    [askCode, go, tx],
  );

  useEffect(() => {
    const read = () => {
      const fromLink = normalizeCode(window.location.hash);
      const code = fromLink ?? savedCode();
      if (!code) return setAsked(true);
      if (fromLink) setLinkCode(fromLink);
      void askCode(code)
        .then((next) => {
          if (!isTableGame(next.game) || (next.status === "DONE" && !next.turn?.table && next.turn?.ahead == null)) return;
          rememberCode(code);
          setGuest({ code, name: next.name, turn: next.turn });
          setLinkCode(null);
          if (!fromLink) return;
          // Sin el código en la dirección, regresar de la sala no lo vuelve a meter.
          window.history.replaceState(null, "", window.location.pathname);
          if (next.turn?.table) go(next.turn.table.href, next.open.online);
        })
        .catch(() => null) // con el link, el formulario ya trae el código y ahí se ve qué pasó
        .finally(() => setAsked(true));
    };
    const { hash, pathname } = window.location;
    if (hash === "#entra" || hash === "#jugando") {
      // Lo mandó la sala (cambió su lugar o cancelaron la tanda) o recargó a media partida: si tiene mesa, entra solo.
      calledBefore.current = false;
      wants.current = true;
      window.history.replaceState(null, "", pathname);
    }
    if (hash === "#vivo") setTesting(true);
    if (hash.startsWith("#ir=")) {
      const href = decodeURIComponent(hash.slice(4));
      window.history.replaceState(null, "", pathname);
      if (/^\/juegos\/[a-z]+\/index\.html#/.test(href)) go(href, initial.online);
    }
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al llegar o si cambia el link, no al cambiar de idioma
  }, []);

  const guestCode = guest?.code ?? null;
  const load = useCallback(async () => {
    try {
      if (guestCode) {
        const next = await askCode(guestCode);
        setOpen(next.open);
        setGuest({ code: guestCode, name: next.name, turn: next.turn });
      }
      const res = await fetch("/api/juegos", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const next = (await res.json()) as { open: OpenGame; mine: Mine | null; admin?: AdminDemo | null };
      setOpen(next.open);
      setMine((prev) => next.mine ?? prev);
      setAdmin(next.admin ?? null);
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

  const live = (turn: MyTurn | null | undefined) => (turn && (turn.table || turn.ahead !== null) ? turn : null);
  const turn = live(guest?.turn) ?? live(mine?.turn);
  // Con el juego de mesa abierto también se entera quien todavía no tiene ficha: el dueño se la puede dar y meterlo de una vez.
  useLobby(Boolean(turn || (isTableGame(open.game) && (guest || (open.online && signedIn && mine?.linked)))), load);

  // Lo llamaron con esta página abierta: entra solo. Si ya lo habían llamado cuando llegó (o se salió de la sala), queda el botón.
  const ready = asked && Boolean(signedIn ? mine : guest);
  const room = turn?.table && !turn.table.playing ? turn.table.href : null;
  useEffect(() => {
    if (!ready) return;
    // A media partida de uno solo no se le saca: al cerrarla se revisa otra vez.
    if (playing && !playing.includes("#m=")) return;
    const now = room !== null;
    if (now && calledBefore.current === false && document.visibilityState === "visible") go(room, open.online);
    else if (wants.current && turn?.table) go(turn.table.href, open.online);
    wants.current = false;
    calledBefore.current = now;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- la llave del link cambia en cada pregunta; lo que importa es si ya lo llamaron
  }, [ready, room !== null, playing]);

  /** Cerró el juego. `entra` = lo mandó la sala: si ya tiene otra mesa, entra solo. */
  const leaveGame = async (entra: boolean) => {
    if (entra) {
      await load();
      calledBefore.current = false;
    }
    setPlaying(null);
    if (!entra) void load();
    if (signedIn) void queryClient.invalidateQueries({ queryKey: PENDING_REWARDS_KEY });
  };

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

  /** «¿No eres tú?»: este teléfono deja de seguir a esa persona. */
  const leave = () => {
    if (!guest) return;
    forgetCode(guest.code);
    forgetDoor();
    setGuest(null);
    void followTurnHere(null).catch(() => null);
  };

  const fromLink = linkCode !== null;

  const plays = mine?.plays ?? [];
  // Lo que puede jugar solo: su ficha del juego abierto o un desempate.
  const pending = plays.filter((play) => play.status !== "DONE" && !isTableGame(play.game));
  // Sin live, primero la que sí se puede jugar (regalada o link).
  const playable = (play: MyChestPlay) => play.status === "PLAYING" || playsAnytime(play.source);
  if (!open.online) pending.sort((a, b) => Number(!playable(a)) - Number(!playable(b)));
  const rest = plays.filter((play) => play !== pending[0] && !(isTableGame(play.game) && play.status === "READY"));
  const loading = status === "loading" || (signedIn && !mine);
  const has = Boolean(turn || pending.length);
  // Todavía no sabemos quién es en Palmstreet: entra escribiendo en el chat.
  const door = open.online && !fromLink && !has && !guest && !mine?.linked && !admin;
  // En celular, lo que hay que hacer va antes que los juegos; si no hay nada, primero los juegos.
  const urgent = !loading && (has || door || fromLink || Boolean(guest));
  return (
    <div
      className="contents"
      onClickCapture={(event) => {
        if (!onAir) return;
        ohara.prepara();
        // Los juegos son páginas aparte (public/juegos/): con live se abren aquí adentro.
        const link = (event.target as Element).closest?.('a[href^="/juegos/"]');
        if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        event.stopPropagation();
        go(link.getAttribute("href")!, true);
      }}
    >
    {playing ? <GameFrame key={playing} href={playing} onClose={leaveGame} /> : null}
    <ShopShell>
      <PageBand
        title={tx("Juegos", "Games")}
        meta={
          open.online ? (
            <>
              <span className="oh-live-dot h-2 w-2 rounded-full bg-oh-live" aria-hidden />
              {tx("En vivo", "Live")}
            </>
          ) : (
            tx("Fuera del live", "Off air")
          )
        }
        description={tx("Juegos de Ohara chan para la gente del live. Consigue una ficha comprando en el live y juega.", "Ohara chan’s games for everyone in the live. Get a token by buying in the live, then play.")}
      />
      <main className="mx-auto grid w-full max-w-7xl gap-10 px-4 pb-16 pt-2 md:px-8 md:pt-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)] lg:items-start lg:gap-10">
        {/* Siempre hasta arriba (dueño 2026-12-26: «para que la gente que entre rápido pueda escribir su código»). Ya adentro no hace falta. */}
        {guest || turn?.table ? null : (
          <div className="rounded-oh-card border border-oh-gold bg-oh-surface p-4 shadow-oh-card md:px-6 md:py-5 lg:col-span-2">
            <CodeForm key={linkCode ?? ""} code={linkCode} wide onEnter={enter} />
          </div>
        )}
        <div id="tu-ficha" className={cn("flex min-w-0 scroll-mt-24 flex-col gap-6 lg:sticky lg:top-24 lg:order-2", !urgent && "max-lg:order-2")}>
          {admin ? <AdminNote /> : null}
          {loading ? (
            <Skeleton className="h-36 w-full rounded-oh-card" />
          ) : (
            <>
              {turn ? <TurnCard turn={turn} online={open.online} code={live(guest?.turn) ? guest!.code : null} /> : null}
              {guest ? (
                <p className="text-[15px] text-oh-subtle">
                  {tx("Entraste como ", "You’re in as ")}
                  <b className="font-semibold text-oh-ink">@{guest.name.replace(/^@+/, "")}</b>
                  {" · "}
                  <button type="button" onClick={leave} className="font-semibold text-oh-heading underline underline-offset-4">
                    {tx("¿No eres tú?", "Not you?")}
                  </button>
                </p>
              ) : null}
              {pending.length ? <NextPlay play={pending[0]} count={pending.length} online={open.online} /> : null}
              {onAir ? <LivePanel /> : null}
              {door ? (
                <div className="rounded-oh-card border border-oh-border bg-oh-surface p-4 shadow-oh-card md:p-5">
                  <ChatDoor onEnter={enter} />
                </div>
              ) : null}
              {status === "unauthenticated" && !fromLink && !guest ? (
                <section className="flex flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-4 shadow-oh-card md:p-5">
                  <div className="flex flex-col gap-1">
                    <h2 className="text-lg font-semibold text-oh-heading">{tx("¿Tienes cuenta en Ohara?", "Have an Ohara account?")}</h2>
                    <p className="text-[15px] text-oh-subtle">{tx("Con tu Palmstreet vinculado, tus fichas salen aquí solas.", "With your Palmstreet linked, your tokens show up here on their own.")}</p>
                  </div>
                  <Link href="/login?callbackUrl=%2Fjuegos" className={cn(door ? btnGhost : btnInk, "h-12")}>
                    {tx("Entrar", "Sign in")}
                  </Link>
                </section>
              ) : null}
              {has || admin ? null : <HowToGet open={open} />}
              {mine && !mine.linked && !admin ? <LinkHint /> : null}
              {rest.length ? (
                <section className="flex flex-col gap-3" aria-labelledby="mias">
                  <h2 id="mias" className="font-oh-display text-xl text-oh-heading">
                    {pending.length ? tx("Tus otras partidas", "Your other games") : tx("Tus partidas", "Your games")}
                  </h2>
                  <ChestPlays plays={rest} limit={6} locked={!open.online} />
                </section>
              ) : null}
            </>
          )}
        </div>
        <div className="min-w-0 lg:order-1">
          <GameShowcase open={open} plays={plays} turn={turn} admin={admin} />
        </div>
      </main>
    </ShopShell>
    </div>
  );
}

/** Solo un ADMIN: juega todo, cuando quiera. */
function AdminNote() {
  const { tx } = useI18n();
  return (
    <section className="flex flex-col gap-3 rounded-oh-card border border-oh-gold/45 bg-oh-gold-soft p-4 shadow-oh-card md:p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-oh-control bg-oh-surface text-oh-heading">
          <ShieldCheck className="h-5 w-5" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="font-oh-display text-lg text-oh-heading">{tx("Modo admin", "Admin mode")}</h2>
          <p className="text-[15px] leading-relaxed text-oh-subtle">
            {tx(
              "Juegas todos los juegos las veces que quieras, sin ficha y sin live. Los de 4 jugadores, contra la computadora. Son pruebas: no se guardan ni cuentan en la tabla.",
              "Play every game as often as you like, no token and no live needed. Four-player games are against the computer. They’re test runs: nothing is saved or counted on the leaderboard.",
            )}
          </p>
        </div>
      </div>
      <Link href="/studio/juegos" className={cn(btnGhost, "h-10 self-start")}>
        <Settings2 className="h-4 w-4" aria-hidden />
        {tx("Configurar en Studio", "Set up in Studio")}
      </Link>
    </section>
  );
}

/** Juego de mesa: «¡Te toca!» o su lugar en la fila. */
function TurnCard({ turn, online, code }: { turn: MyTurn; online: boolean; /** Sin cuenta: con qué código entró. */ code: string | null }) {
  const { tx } = useI18n();
  const box = "flex flex-col gap-4 rounded-oh-card border p-4 shadow-oh-card md:p-5";
  if (turn.table)
    return (
      <section className={cn(box, "border-oh-gold bg-oh-gold-soft")} aria-live="polite">
        <div className="flex flex-col gap-1">
          <h2 className="font-oh-display text-3xl text-oh-heading">{turn.table.playing ? tx("Tu mesa está jugando", "Your table is playing") : tx("¡Te toca!", "Your turn!")}</h2>
          <p className="text-[15px] text-oh-subtle">
            {turn.table.playing ? tx("Vuelve a entrar para seguir.", "Go back in to keep playing.") : tx("Tu mesa te espera. Entra ya: Ohara la empieza en un momento.", "Your table is waiting. Jump in: Ohara starts it in a moment.")}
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
            {online ? tx("Deja esta página abierta y entras solo a la sala cuando te toque. Si sigues viendo Ohara, el control de arriba te avisa.", "Keep this page open and you’ll go straight into the room when it’s your turn. If you browse Ohara, the controller up top lets you know.") : tx("Se juega durante el live. No se pierde: sirve para el próximo.", "Games run during the live. It won’t expire: use it in the next one.")}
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
      {online ? <TurnAlert code={code} /> : null}
    </section>
  );
}

/** Lo primero que ve quien tiene partida: un solo botón grande. */
function NextPlay({ play, count, online }: { play: MyChestPlay; count: number; online: boolean }) {
  const { tx, lang } = useI18n();
  const halfway = play.status === "PLAYING";
  const score = GAMES[play.game].score(play.keys)[lang];
  // Las regaladas y los links se juegan a cualquier hora; las de compra, solo en el live (dueño 2026-12-26).
  const locked = !online && !halfway && !playsAnytime(play.source);
  return (
    <section className="flex flex-col gap-4 rounded-oh-card border border-oh-gold/45 bg-oh-gold-soft p-4 shadow-oh-card md:p-5">
      <div className="flex flex-col gap-1">
        <span className="text-[13px] font-semibold text-oh-gold-ink">{GAMES[play.game].name[lang]}</span>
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
    tx("Tu ficha sale aquí si vinculaste tu Palmstreet. Si no, entra escribiendo tu número en el chat.", "Your token shows up here if you linked your Palmstreet. If not, get in by typing your number in the chat."),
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
