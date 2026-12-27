"use client";

import { useState } from "react";
import { Bot, Lock, Play, Radio, User, Users } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Badge, Segmented } from "@/components/oh";
import { btnGhost, btnInk } from "@/components/shop/kit";
import type { MyChestPlay, OpenGame } from "@/lib/chests";
import {
  GAME_KEYS,
  GAMES,
  demoHref,
  isTableGame,
  levelOf,
  levelsOf,
  playHref,
  playsAnytime,
  tableDemoHref,
  withLevel,
  type ChestModel,
  type GameKey,
  type GameOptions,
  type PrizeLevel,
} from "@/lib/chests/rules";
import type { MyTurn } from "@/lib/chests/tables";
import { cn } from "@/lib/utils";

/**
 * «Todos los juegos» de /juegos (dueño 2026-12-26: «que la sección de juegos sea hermosa, ahí mostrar todos nuestros juegos»).
 * Cada juego con su portada y lo que esta persona puede hacer con él:
 *   · Sin ficha → candado «Necesitas una ficha».
 *   · Con ficha → «Jugar» si se puede ahorita (live prendido, o regalada / link, que se juegan a cualquier hora); si no, candado «Se juega
 *     durante el live». De mesa: su lugar en la fila arriba.
 *   · ADMIN → juega TODOS cuando quiera, sin ficha ni live y con la dificultad que elija: son las pruebas de siempre (no guardan nada ni
 *     cuentan en la tabla) y los de mesa los juega contra la computadora. Lo decide el servidor (`admin` de GET /api/juegos).
 */

export type AdminDemo = { model: ChestModel; prizeLevel: PrizeLevel; options: GameOptions };

const LEVEL_EN = ["Classic", "Easy", "Normal", "Hard", "Extreme"] as const;
const LEVEL_ES = ["Clásico", "Fácil", "Normal", "Difícil", "Extremo"] as const;

export function GameShowcase({
  open,
  plays,
  turn,
  admin,
}: {
  open: OpenGame;
  plays: MyChestPlay[];
  turn: MyTurn | null;
  admin: AdminDemo | null;
}) {
  const { tx } = useI18n();
  // El del live primero; los demás en su orden de siempre.
  const games = [open.game, ...GAME_KEYS.filter((key) => key !== open.game)];
  return (
    <section className="flex flex-col gap-4" aria-labelledby="todos">
      <div className="flex flex-col gap-1">
        <h2 id="todos" className="font-oh-display text-2xl text-oh-heading">
          {tx("Todos los juegos", "All games")}
        </h2>
        <p className="text-[15px] text-oh-subtle">
          {admin
            ? tx("Como admin juegas cualquiera, cuando quieras.", "As an admin you can play any of them, anytime.")
            : tx("En cada live se abre uno. Con tu ficha lo juegas mientras dura el live.", "One opens in each live. With your token you play it while the live is on.")}
        </p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 md:gap-5">
        {games.map((key, i) => (
          <li key={key} className="oh-rise flex" style={{ "--i": i } as React.CSSProperties}>
            <GameCard game={key} open={open} plays={plays} turn={key === open.game ? turn : null} admin={admin} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function GameCard({ game, open, plays, turn, admin }: { game: GameKey; open: OpenGame; plays: MyChestPlay[]; turn: MyTurn | null; admin: AdminDemo | null }) {
  const { tx, lang } = useI18n();
  const info = GAMES[game];
  const table = isTableGame(game);
  const today = game === open.game && open.active;
  const onAir = today && open.online;
  // Sus fichas de este juego (las de compra siempre son del abierto; regaladas y links se quedan en el suyo).
  const mine = plays.filter((play) => play.game === game && play.status !== "DONE");
  const fichas = table && turn ? Math.max(turn.fichas, mine.length) : mine.length;
  return (
    <article
      className={cn(
        "oh-lift group flex w-full flex-col overflow-hidden rounded-oh-card border bg-oh-surface shadow-oh-card",
        today ? "border-oh-gold shadow-oh-glow" : "border-oh-border",
      )}
    >
      <div className="oh-sheen relative aspect-[16/9] overflow-hidden bg-oh-muted">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={info.cover} alt="" width={960} height={540} loading="lazy" className="h-full w-full object-cover transition-[scale] duration-500 group-hover:scale-[1.03]" />
        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {onAir ? (
              <Badge tone="live" className="bg-oh-surface/95 shadow-oh-xs">
                <span className="oh-live-dot h-1.5 w-1.5 rounded-full bg-oh-live" aria-hidden />
                {tx("En vivo ahora", "Live now")}
              </Badge>
            ) : today ? (
              <Badge tone="gold" className="shadow-oh-xs">
                {tx("Juego del live", "This live’s game")}
              </Badge>
            ) : null}
            {fichas ? (
              <Badge tone="ok" className="bg-oh-surface/95 shadow-oh-xs">
                {fichas === 1 ? tx("1 ficha", "1 token") : tx(`${fichas} fichas`, `${fichas} tokens`)}
              </Badge>
            ) : null}
          </div>
          <Badge className="bg-oh-surface/95 shadow-oh-xs">
            {table ? <Users className="h-3.5 w-3.5" aria-hidden /> : <User className="h-3.5 w-3.5" aria-hidden />}
            {table ? tx(`${info.table!.max} jugadores`, `${info.table!.max} players`) : tx("1 jugador", "1 player")}
          </Badge>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-5">
        <div className="flex flex-col gap-1.5">
          <h3 className="font-oh-display text-xl text-oh-heading">{info.name[lang]}</h3>
          <p className="text-[15px] leading-relaxed text-oh-subtle">{info.hint[lang]}</p>
        </div>
        <div className="mt-auto">
          {admin ? <AdminPlay game={game} admin={admin} /> : <PlayerAction game={game} open={open} mine={mine} turn={turn} today={today} />}
        </div>
      </div>
    </article>
  );
}

/** Lo que puede hacer quien no es admin: jugar con su ficha o por qué no. */
function PlayerAction({ game, open, mine, turn, today }: { game: GameKey; open: OpenGame; mine: MyChestPlay[]; turn: MyTurn | null; today: boolean }) {
  const { tx } = useI18n();
  if (isTableGame(game)) {
    if (turn?.table)
      return (
        <a href={turn.table.href} className={cn(btnInk, "h-12 w-full")}>
          <Play className="h-4 w-4 fill-current" aria-hidden />
          {turn.table.playing ? tx("Seguir jugando", "Keep playing") : tx("Entrar a la mesa", "Join the table")}
        </a>
      );
    if (turn && turn.ahead !== null && open.online)
      return (
        <a href="#tu-ficha" className={cn(btnGhost, "h-12 w-full")}>
          <Radio className="h-4 w-4" aria-hidden />
          {tx(`Estás en la fila · #${turn.ahead + 1}`, `You’re in line · #${turn.ahead + 1}`)}
        </a>
      );
    if (turn || mine.length) return <Locked text={tx("Se juega durante el live", "Played during the live")} />;
    return <Locked text={tx("Necesitas una ficha", "You need a token")} sub={today && open.online ? tx("Compra en el live para entrar a la fila.", "Buy in the live to get in line.") : null} />;
  }
  // De una persona: la que va a la mitad primero, luego la que se puede jugar ya.
  const ready = mine.find((play) => play.status === "PLAYING") ?? mine.find((play) => playsAnytime(play.source)) ?? (open.online ? mine[0] : undefined);
  if (ready)
    return (
      <a href={playHref(ready)} className={cn(btnInk, "h-12 w-full")}>
        <Play className="h-4 w-4 fill-current" aria-hidden />
        {ready.status === "PLAYING" ? tx("Seguir jugando", "Keep playing") : tx("Jugar", "Play")}
      </a>
    );
  if (mine.length) return <Locked text={tx("Se juega durante el live", "Played during the live")} sub={tx("Tu ficha no se pierde: sirve para el próximo.", "Your token won’t expire: use it in the next one.")} />;
  return <Locked text={tx("Necesitas una ficha", "You need a token")} sub={today && open.online ? tx("Cada sobre del live te da una.", "Every pack in the live gives you one.") : null} />;
}

function Locked({ text, sub }: { text: string; sub?: string | null }) {
  return (
    <div className="flex items-center gap-3 rounded-oh-control border border-dashed border-oh-border-strong px-3 py-2.5">
      <Lock className="h-4 w-4 shrink-0 text-oh-subtle" aria-hidden />
      <div className="flex min-w-0 flex-col">
        <span className="text-sm font-semibold text-oh-ink">{text}</span>
        {sub ? <span className="text-[13px] text-oh-subtle">{sub}</span> : null}
      </div>
    </div>
  );
}

/** Admin: elige la dificultad y juega. Son las pruebas (no guardan nada); los de mesa, contra tres que juegan solos. */
function AdminPlay({ game, admin }: { game: GameKey; admin: AdminDemo }) {
  const { tx, lang } = useI18n();
  const [options, setOptions] = useState<GameOptions>(admin.options);
  const level = levelOf(game, options);
  const table = isTableGame(game);
  const href = table ? tableDemoHref(game, options) : demoHref(game, admin.model, admin.prizeLevel, options);
  return (
    <div className="flex flex-col gap-3">
      {game === "tren" ? (
        <Segmented
          full
          ariaLabel={tx("Cómo se maneja", "How it drives")}
          value={options.tren.mode}
          onChange={(mode) => setOptions({ ...options, tren: { ...options.tren, mode } })}
          options={[
            { value: "clasico", label: tx("Clásico", "Classic") },
            { value: "libre", label: tx("Libre", "Free") },
          ]}
        />
      ) : null}
      <div role="radiogroup" aria-label={tx("Dificultad", "Difficulty")} className="flex flex-wrap gap-1.5">
        {levelsOf(game, options).map((option) => {
          const on = option.value === level;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={on}
              title={lang === "es" ? option.hint : undefined}
              onClick={() => setOptions(withLevel(game, options, option.value))}
              className={cn(
                "oh-press h-8 rounded-oh-control border px-2.5 text-[13px] font-semibold transition-colors",
                on ? "border-oh-primary bg-oh-primary text-oh-on-primary" : "border-oh-border-strong bg-oh-surface text-oh-ink hover:border-oh-heading",
              )}
            >
              {(lang === "es" ? LEVEL_ES : LEVEL_EN)[option.value]}
            </button>
          );
        })}
      </div>
      <a href={href} className={cn(btnInk, "h-12 w-full")}>
        {table ? <Bot className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4 fill-current" aria-hidden />}
        {table ? tx("Jugar contra la computadora", "Play against the computer") : tx("Jugar", "Play")}
      </a>
    </div>
  );
}
