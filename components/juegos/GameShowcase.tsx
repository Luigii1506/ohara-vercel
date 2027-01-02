"use client";

import { useRef, useState } from "react";
import { Bot, MonitorPlay, Play, SlidersHorizontal, User, Users } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { GameRules, Pick, type Rules } from "@/components/juegos/GameRules";
import { ObsPreview } from "@/components/juegos/ObsPreview";
import { Badge, Button, ResponsiveModal, Segmented } from "@/components/oh";
import { btnGhost, btnInk } from "@/components/shop/kit";
import {
  GAME_KEYS,
  GAMES,
  againstNow,
  againstOf,
  FOR_TWO,
  bossName,
  bossesIn,
  demoHref,
  isBossGame,
  isTableGame,
  levelName,
  levelOf,
  levelsOf,
  optionsOfMesa,
  tableDemoHref,
  type ChestModel,
  type DemoRole,
  type GameKey,
  type GameOptions,
  type PrizeLevel,
  type StagePreview,
  coverSet,
} from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/**
 * «Todos los juegos» de /juegos (dueño 2026-12-26: «que la sección de juegos sea hermosa, ahí mostrar todos nuestros juegos»), con su portada.
 * La ficha sirve para cualquiera; cuál se juega lo decide Ohara en el live. Un ADMIN los juega todos cuando quiera, sin ficha ni live y con la
 * dificultad que elija: son las pruebas (no guardan nada ni cuentan en la tabla) y los de mesa van contra la computadora.
 */

export type AdminDemo = { model: ChestModel; prizeLevel: PrizeLevel; options: GameOptions; stage: StagePreview | null };

export function GameShowcase({ now, admin }: { /** El que se está jugando ahorita. */ now: GameKey | null; admin: AdminDemo | null }) {
  const { tx } = useI18n();
  return (
    <section className="flex flex-col gap-4" aria-labelledby="todos">
      <div className="flex flex-col gap-1">
        <h2 id="todos" className="font-oh-display text-2xl text-oh-heading">
          {tx("Los juegos", "The games")}
        </h2>
        <p className="text-[15px] text-oh-subtle">
          {admin
            ? tx("Como admin juegas cualquiera, cuando quieras. Son pruebas: no se guardan ni cuentan en la tabla.", "As an admin you can play any of them, anytime. They’re test runs: nothing is saved or counted.")
            : tx("Tu ficha sirve para cualquiera. Ohara elige cuál sigue en el live.", "Your ticket works for any of them. Ohara picks what’s next during the live.")}
        </p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 md:gap-5">
        {GAME_KEYS.map((key, i) => (
          <li key={key} className="oh-rise flex" style={{ "--i": i } as React.CSSProperties}>
            <GameCard game={key} now={key === now} admin={admin} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function GameCard({ game, now, admin }: { game: GameKey; now: boolean; admin: AdminDemo | null }) {
  const { tx, lang } = useI18n();
  const info = GAMES[game];
  const table = isTableGame(game);
  return (
    <article className={cn("oh-lift group flex w-full flex-col overflow-hidden rounded-oh-card border bg-oh-surface shadow-oh-card", now ? "border-oh-gold shadow-oh-glow" : "border-oh-border")}>
      <div className="oh-sheen relative aspect-[16/9] overflow-hidden bg-oh-muted">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img {...coverSet(info.cover)} alt="" width={960} height={540} loading="lazy" className="h-full w-full object-cover transition-[scale] duration-500 group-hover:scale-[1.03]" />
        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <div>
            {now ? (
              <Badge tone="live" className="bg-oh-surface/95 shadow-oh-xs">
                <span className="oh-live-dot h-1.5 w-1.5 rounded-full bg-oh-live" aria-hidden />
                {tx("Se está jugando", "Being played now")}
              </Badge>
            ) : null}
          </div>
          <Badge className="bg-oh-surface/95 shadow-oh-xs">
            {table ? <Users className="h-3.5 w-3.5" aria-hidden /> : <User className="h-3.5 w-3.5" aria-hidden />}
            {info.table?.max === 2 ? tx("1 contra 1", "1 vs 1") : info.table?.teams ? (info.table.max > 4 ? tx("Equipos · de 2 a 8", "Teams · 2 to 8") : tx("2 contra 2", "2 vs 2")) : info.table?.boss ? tx(`1 contra ${info.table.min - 1} a ${info.table.max - 1}`, `1 vs ${info.table.min - 1} to ${info.table.max - 1}`) : table ? tx(`${info.table!.min} a ${info.table!.max} jugadores`, `${info.table!.min} to ${info.table!.max} players`) : tx("1 jugador", "1 player")}
          </Badge>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-5">
        <div className="flex flex-col gap-1.5">
          <h3 className="font-oh-display text-xl text-oh-heading">{info.name[lang]}</h3>
          <p className="text-[15px] leading-relaxed text-oh-subtle">{info.hint[lang]}</p>
        </div>
        {admin ? (
          <div className="mt-auto">
            <AdminPlay game={game} admin={admin} />
          </div>
        ) : null}
      </div>
    </article>
  );
}

/** Admin: elige las reglas y juega. Son las pruebas (no guardan nada); los de mesa, contra los demás que juegan solos. */
function AdminPlay({ game, admin }: { game: GameKey; admin: AdminDemo }) {
  const { tx, lang } = useI18n();
  const [rules, setRules] = useState<Rules>({ level: null, own: {} });
  const [more, setMore] = useState(false);
  const [onStage, setOnStage] = useState(false);
  /** Uno contra todos: de qué lado juega y cuántos van contra el jefe. */
  const [role, setRole] = useState<DemoRole>({ boss: true, against: 5 });
  const boss = isBossGame(game) ? bossName(game) : null;
  const play = useRef<HTMLAnchorElement>(null);
  const options = optionsOfMesa(game, admin.options, rules.level, rules.own);
  const two = bossesIn(game, options, FOR_TWO) > 1;
  const level = levelOf(game, options);
  const table = isTableGame(game);
  const href = table ? tableDemoHref(game, options, false, role) : demoHref(game, admin.model, admin.prizeLevel, options);
  const label = table ? tx("Jugar contra la computadora", "Play against the computer") : tx("Jugar", "Play");
  const icon = table ? <Bot className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4 fill-current" aria-hidden />;
  return (
    <div className="flex flex-col gap-3">
      {game === "tren" ? (
        <Segmented
          full
          ariaLabel={tx("Cómo se maneja", "How it drives")}
          value={options.tren.mode}
          onChange={(mode) => setRules({ ...rules, own: { ...rules.own, mode } })}
          options={[
            { value: "clasico", label: tx("Clásico", "Classic") },
            { value: "libre", label: tx("Libre", "Free") },
          ]}
        />
      ) : null}
      {boss ? (
        <Segmented
          full
          ariaLabel={tx("¿Quién eres?", "Who are you?")}
          value={role.boss ? "jefe" : "contra"}
          onChange={(side) => setRole({ ...role, boss: side === "jefe" })}
          options={[
            { value: "jefe", label: tx(`Soy ${boss}`, `I’m ${boss}`) },
            { value: "contra", label: tx(`Contra ${boss}`, `Against ${boss}`) },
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
              onClick={() => setRules({ ...rules, level: option.value })}
              className={cn(
                "oh-press h-8 rounded-oh-control border px-2.5 text-[13px] font-semibold transition-colors",
                on ? "border-oh-primary bg-oh-primary text-oh-on-primary" : "border-oh-border-strong bg-oh-surface text-oh-ink hover:border-oh-heading",
              )}
            >
              {levelName(option.value, lang)}
            </button>
          );
        })}
      </div>
      <button type="button" onClick={() => setMore(true)} className="oh-press inline-flex h-9 items-center gap-1.5 self-start text-sm font-semibold text-oh-heading underline underline-offset-4">
        <SlidersHorizontal className="h-4 w-4" aria-hidden />
        {tx("Todas las reglas", "All the rules")}
      </button>
      <a ref={play} href={href} className={cn(btnInk, "h-12 w-full")}>
        {icon}
        {label}
      </a>
      <button type="button" onClick={() => setOnStage(true)} className={cn(btnGhost, "h-11 w-full")}>
        <MonitorPlay className="h-4 w-4" aria-hidden />
        {tx("Ver en OBS", "See it in OBS")}
      </button>
      {onStage ? <ObsPreview game={game} options={options} stage={admin.stage} onClose={() => setOnStage(false)} /> : null}
      <ResponsiveModal
        open={more}
        onOpenChange={setMore}
        title={GAMES[game].name[lang]}
        fullOnMobile
        footer={
          <Button
            size="lg"
            block
            onClick={() => {
              setMore(false);
              play.current?.click(); // el link de la tarjeta: ese abre el juego aquí adentro
            }}
          >
            {icon}
            {label}
          </Button>
        }
      >
        <div className="flex flex-col gap-7 pt-1">
          {boss ? (
            <Pick
              title={tx(`¿Cuántos contra ${boss}?`, `How many against ${boss}?`)}
              value={againstNow(game, options, role)}
              options={againstOf(game, options).map((n) => ({ value: n, label: String(n) }))}
              hint={two ? (role.boss ? tx("Tú eres uno de los Kizarus; el otro y los demás juegan solos.", "You’re one of the Kizarus; the other one and the rest play on their own.") : tx("Contándote a ti. Los dos Kizarus y los demás juegan solos.", "Including you. Both Kizarus and the rest play on their own.")) : role.boss ? tx(`Tú eres ${boss} y ellos juegan solos.`, `You’re ${boss} and they play on their own.`) : tx(`Contándote a ti. ${boss} y los demás juegan solos.`, `Including you. ${boss} and the rest play on their own.`)}
              onChange={(against) => setRole({ ...role, against })}
            />
          ) : null}
          <GameRules game={game} base={admin.options} value={rules} onChange={setRules} />
        </div>
      </ResponsiveModal>
    </div>
  );
}
