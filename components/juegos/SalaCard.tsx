"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Coins, Hourglass, Loader2, LogIn, Play, Volume2, Zap } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { TurnAlert } from "@/components/juegos/TurnAlert";
import { useSonidoListo } from "@/components/juegos/envivo/sonido";
import { Button } from "@/components/oh";
import { btnInk } from "@/components/shop/kit";
import { ask } from "@/components/juegos/useSala";
import type { MySala } from "@/lib/chests/sala";
import { GAMES, coverSet, isTableGame } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

const box = "flex flex-col gap-4 rounded-oh-card border p-5 shadow-oh-card md:p-6";

/**
 * «¡Estás en una mesa!», hasta arriba de /juegos (dueño 2027-01-01: «un botón muy llamativo al inicio»): el juego ya no se abre al llegar. Entra y sale las veces que
 * quiera mientras espera; cuando empieza, se le abre solo.
 */
export function TableCard({ table, className }: { table: NonNullable<MySala["table"]>; className?: string }) {
  const { tx, lang } = useI18n();
  const { playing, invited } = table;
  const game = GAMES[table.game];
  return (
    <section className={cn("oh-claim-glow flex flex-col overflow-hidden rounded-oh-card border-2 border-oh-gold bg-oh-gold-soft shadow-oh-card md:flex-row", className)} aria-live="polite">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...coverSet(game.cover)} alt="" width={960} height={540} className="aspect-[2/1] w-full shrink-0 object-cover md:aspect-auto md:h-48 md:w-72" />
      <div className="flex min-w-0 flex-1 flex-col gap-4 p-5 md:flex-row md:items-center md:gap-8 md:p-7">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="font-oh-display text-3xl leading-tight text-oh-heading">{playing ? tx("Tu juego ya empezó", "Your game has started") : invited ? tx("Ohara te invitó a jugar", "Ohara invited you to play") : tx("¡Estás en una mesa!", "You’re at a table!")}</h2>
          <p className="text-lg font-semibold text-oh-ink">{game.name[lang]}</p>
          <p className="text-[15px] text-oh-subtle">
            {playing ? tx("Te están esperando.", "They’re waiting for you.") : tx("Tu lugar está apartado. Entra ya o sigue viendo esta página: al empezar, tu juego se abre solo.", "Your spot is saved. Go in now or keep looking around this page: when it starts, your game opens by itself.")}
            {invited ? tx(" Gratis, no usa fichas.", " Free, no tickets needed.") : ""}
          </p>
        </div>
        {/* <a>, no <Link>: el juego es una página aparte (public/juegos/). */}
        <a href={table.href} className="oh-press flex h-16 shrink-0 items-center justify-center gap-3 rounded-oh-control bg-oh-gold px-8 text-xl font-bold text-oh-on-gold hover:brightness-105">
          {playing ? <Play className="h-6 w-6 fill-current" aria-hidden /> : <LogIn className="h-6 w-6" aria-hidden />}
          {playing ? tx("Seguir jugando", "Keep playing") : tx("Entrar a la mesa", "Join the table")}
        </a>
      </div>
    </section>
  );
}

/** Lo suyo en la sala, en una frase: la entrada que tiene que aceptar, qué mesa le toca, su lugar en la fila o qué hacer. Ya en una mesa, lo dice `TableCard`. */
export function SalaCard({ sala, onChange }: { sala: MySala; /** Aceptó algo: volver a preguntar. */ onChange: () => Promise<unknown> }) {
  const { tx } = useI18n();
  const { bet, soon, soonInvited, next, ahead, fichas } = sala;
  if (bet) return <BetCard key={`${bet.id}-${bet.amount}`} bet={bet} onChange={onChange} />;
  const [title, text] = soon
    ? [
        soonInvited ? tx("Ohara te invitó a jugar", "Ohara invited you to play") : tx("¡Te toca!", "Your turn!"),
        tx(`«${GAMES[soon].name.es}» se abre aquí solo en cuanto Ohara lo empiece.`, `“${GAMES[soon].name.en}” opens right here as soon as Ohara starts it.`) + (soonInvited ? tx(" Gratis, no usa fichas.", " Free, no tickets needed.") : ""),
      ]
    : next
      ? [tx(`Te toca en la Mesa ${next.number}`, `You’re at Table ${next.number}`), tx(`«${GAMES[next.game].name.es}». ${isTableGame(next.game) ? "Si ganas, conservas tu ficha. " : ""}Quédate en esta página: aquí te avisamos.`, `“${GAMES[next.game].name.en}”. ${isTableGame(next.game) ? "Win and you keep your ticket. " : ""}Stay on this page: we’ll let you know here.`)]
      : ahead !== null && sala.open
        ? [tx(`Vas en el lugar ${ahead + 1}`, `You’re number ${ahead + 1}`), tx("Quédate en esta página: aquí te avisamos cuando te toque.", "Stay on this page: we’ll let you know here when it’s your turn.")]
        : sala.rest && sala.open
          ? [tx("Por ahora no estás en la fila", "You’re out of the line for now"), tx("Tus fichas siguen aquí. Ohara te regresa a la fila cuando quieras jugar.", "Your tickets are still here. Ohara can put you back in line when you want to play.")]
          : fichas
          ? [tx("La sala abre en el live", "The room opens during the live"), tx("Aquí mismo entras a jugar cuando Ohara la abra.", "You’ll play right here when Ohara opens it.")]
          : [tx("Ya estás adentro", "You’re in"), tx("Te falta una ficha: cada sobre que compras en el live te da una y sale aquí sola.", "You need a ticket: every pack you buy in the live gives you one, and it shows up here.")];
  const waiting = Boolean(soon || next || (ahead !== null && sala.open));
  return (
    <section className={cn(box, waiting ? "border-oh-gold/45 bg-oh-gold-soft" : "border-oh-border bg-oh-surface")} aria-live="polite">
      <div className="flex items-center gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-oh-surface text-oh-gold-ink shadow-oh-xs">
          <Hourglass className="h-6 w-6" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="font-oh-display text-2xl text-oh-heading">{title}</h2>
          <p className="text-[15px] text-oh-subtle">{text}</p>
        </div>
      </div>
      {waiting ? <SoundAsk /> : null}
      {waiting ? <TurnAlert /> : null}
    </section>
  );
}

/** Le toca una mesa que se juega con Berries: dice con cuántos entra y qué pasa con ellos, y no entra hasta que acepta. Se cobran al empezar, no aquí. */
function BetCard({ bet, onChange }: { bet: NonNullable<MySala["bet"]>; onChange: () => Promise<unknown> }) {
  const { tx, lang, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const money = (n: number) => `${n.toLocaleString(locale)} ฿`;
  const accept = async () => {
    setBusy(true);
    setError(null);
    try {
      await ask({ op: "bet", id: bet.id, amount: bet.amount });
    } catch (e) {
      setError(e instanceof Error ? e.message : "");
    }
    await onChange();
    setBusy(false);
  };
  return (
    <section className={cn(box, "border-oh-gold bg-oh-gold-soft")} aria-live="polite">
      <div className="flex flex-col gap-1">
        <h2 className="font-oh-display text-3xl text-oh-heading">{tx("¡Te toca!", "Your turn!")}</h2>
        <p className="text-[15px] text-oh-subtle">
          «{GAMES[bet.game].name[lang]}» · {tx(`se entra con ${money(bet.amount)}`, `${money(bet.amount)} to enter`)}
        </p>
      </div>
      {bet.why === "cuenta" ? (
        <>
          <p className="text-[15px] text-oh-ink">{tx("Esta mesa se juega con Berries, así que hay que entrar con tu cuenta de Ohara y tu Palmstreet vinculado. Si no, dile a Ohara y te guarda tu ficha para otro juego.", "This table is played with Berries, so you need your Ohara account with your Palmstreet linked. If not, tell Ohara and your ticket is saved for another game.")}</p>
          <Link href="/perfil#vincular" className={cn(btnInk, "h-14 text-lg")}>
            {tx("Ir a mi cuenta", "Go to my account")}
          </Link>
        </>
      ) : bet.why === "saldo" ? (
        <p className="text-[15px] text-oh-ink">
          {tx(`Tienes ${money(bet.balance)} disponibles y te faltan ${money(bet.amount - bet.balance)}. Dile a Ohara: tu ficha se queda guardada para otro juego.`, `You have ${money(bet.balance)} available and need ${money(bet.amount - bet.balance)} more. Tell Ohara: your ticket is saved for another game.`)}
        </p>
      ) : (
        <>
          <ul className="flex flex-col gap-1.5 text-[15px] text-oh-ink">
            <li>{tx(`Entras con ${money(bet.amount)} tuyos. Tienes ${money(bet.balance)}.`, `You enter with ${money(bet.amount)} of your own. You have ${money(bet.balance)}.`)}</li>
            <li>{tx("Al final te llevas lo que tengas enfrente: puede ser más, menos o nada.", "At the end you keep whatever’s in front of you: it can be more, less or nothing.")}</li>
            <li>{tx("Si la partida se cancela, se te regresan completos.", "If the game is cancelled, you get them all back.")}</li>
          </ul>
          <Button variant="gold" className="h-14 text-base" disabled={busy} onClick={() => void accept()}>
            {busy ? <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden /> : <Coins className="mr-2 h-5 w-5 shrink-0" aria-hidden />}
            {tx(`Soy mayor de 18 y entro con ${money(bet.amount)}`, `I’m over 18 and I’m in with ${money(bet.amount)}`)}
          </Button>
        </>
      )}
      {error ? <p className="text-sm font-medium text-oh-live">{error}</p> : null}
    </section>
  );
}

/**
 * Espera sin haber tocado nada: el teléfono no dejaría sonar su juego cuando se abra solo. Cualquier toque de la página lo prende (./envivo/sonido.ts);
 * esto solo lo pide. Ya prendido se queda en su lugar, para que nada brinque bajo el dedo.
 */
export function SoundAsk() {
  const { tx } = useI18n();
  const ready = useSonidoListo();
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    // Un momento: al llegar, el teléfono tarda un poquito en decir que ya puede sonar.
    const timer = window.setTimeout(() => setAsked((was) => was || !ready), 900);
    return () => window.clearTimeout(timer);
  }, [ready]);
  if (!asked) return null;
  return ready ? (
    <p className="flex h-12 items-center justify-center gap-2 text-[15px] font-semibold text-oh-ink">
      <Check className="h-5 w-5" aria-hidden />
      {tx("Sonido listo", "Sound is on")}
    </p>
  ) : (
    <Button className="h-12 text-[15px]">
      <Volume2 className="mr-2 h-5 w-5" aria-hidden />
      {tx("Activar el sonido del juego", "Turn on game sound")}
    </Button>
  );
}

/** «¿Quién juega?»: los más rápidos entran. */
export function QuickCard({ quick, fichas, onJoin }: { quick: NonNullable<MySala["quick"]>; fichas: number; onJoin: () => Promise<void> }) {
  const { tx, lang } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const can = quick.free || fichas > 0;
  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      await onJoin();
    } catch (e) {
      setError(e instanceof Error ? e.message : "");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={cn(box, "oh-claim-glow border-oh-gold bg-oh-surface")} aria-live="polite">
      <div className="flex flex-col gap-1">
        <h2 className="font-oh-display text-3xl text-oh-heading">{tx("¿Quién juega?", "Who’s in?")}</h2>
        <p className="text-[15px] text-oh-subtle">
          «{GAMES[quick.game].name[lang]}» · {quick.left === 1 ? tx("queda 1 lugar", "1 spot left") : tx(`quedan ${quick.left} lugares`, `${quick.left} spots left`)}
        </p>
      </div>
      {can ? (
        <Button variant="gold" className="h-14 text-lg" disabled={busy} onClick={() => void join()}>
          {busy ? <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden /> : <Zap className="mr-2 h-5 w-5 fill-current" aria-hidden />}
          {quick.free ? tx("Yo juego · Gratis", "I’m in · Free") : tx("Yo juego · Usa 1 ficha", "I’m in · Uses 1 ticket")}
        </Button>
      ) : (
        <p className="text-[15px] font-medium text-oh-ink">{tx("Necesitas una ficha: cada sobre que compras en el live te da una.", "You need a ticket: every pack you buy in the live gives you one.")}</p>
      )}
      {error ? <p className="text-sm font-medium text-oh-live">{error}</p> : null}
    </section>
  );
}
