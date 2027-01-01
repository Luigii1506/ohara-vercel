"use client";

import { useEffect, useState } from "react";
import { LinksView } from "@/components/juegos/studio/LinksView";
import { PrizesView } from "@/components/juegos/studio/PrizesView";
import { ResultsView } from "@/components/juegos/studio/ResultsView";
import { RulesView } from "@/components/juegos/studio/RulesView";
import { StageView } from "@/components/juegos/studio/StageView";
import { PullsView } from "@/components/juegos/studio/PullsView";
import { ReactionsView, TapsView } from "@/components/juegos/studio/TapsView";
import { TestMesa } from "@/components/juegos/studio/TestMesa";
import { STUDIO_FOCUS, StudioPage, StudioSegmented } from "@/components/studio/ui";
import { GAMES, GAME_KEYS, isGameKey, isTableGame, type GameKey } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

const VIEWS = { reglas: "Reglas", resultados: "Resultados", trampas: "Trampas", premios: "Premios", stream: "En el stream", prueba: "Probar con teléfonos", links: "Links" } as const;
type View = keyof typeof VIEWS;
/** Los links son de los juegos de una persona; la mesa de prueba, de los demás. El Dominó, las espadas y la cuerda se ganan tocando rápido: ahí se revisan trampas. */
const viewsOf = (game: GameKey) => (Object.keys(VIEWS) as View[]).filter((v) => (v === "links" ? !isTableGame(game) : v === "prueba" ? isTableGame(game) : v === "trampas" ? game === "domino" || game === "espadas" || game === "jala" : true));

/**
 * Studio → Juegos → Juegos (dueño 2026-12-27: «cada juego tendrá toda su configuración dentro»): eliges el juego y ahí están sus reglas,
 * cómo quedó cada live, los premios, cómo sale en el stream y cómo probarlo. Lo del live (mesas y fila) va en Sala.
 */
export default function GamesClient({ initial }: { initial: { game?: string; view?: string } }) {
  const [game, setGame] = useState<GameKey>(isGameKey(initial.game) ? initial.game : "dice");
  const [wanted, setView] = useState<View>(initial.view && initial.view in VIEWS ? (initial.view as View) : "reglas");
  const views = viewsOf(game);
  const view = views.includes(wanted) ? wanted : "reglas";
  useEffect(() => {
    window.history.replaceState(null, "", `?${new URLSearchParams({ juego: game, ver: view })}`);
  }, [game, view]);

  return (
    <StudioPage>
      <div role="radiogroup" aria-label="Juego" className="-mx-4 flex gap-2.5 overflow-x-auto px-4 py-1 sm:-mx-7 sm:px-7 lg:mx-0 lg:grid lg:grid-cols-7 lg:px-0">
        {GAME_KEYS.map((key) => {
          const on = key === game;
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setGame(key)}
              className={cn("flex w-[132px] shrink-0 flex-col overflow-hidden rounded-st-md border bg-st-surface text-left transition-colors lg:w-auto", STUDIO_FOCUS, on ? "border-st-gold ring-[3px] ring-st-gold/20" : "border-st-border hover:border-st-subtle/40")}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={GAMES[key].cover} alt="" className="aspect-[4/3] w-full bg-st-muted object-cover" />
              <span className={cn("px-2.5 py-2 text-[13px] font-semibold leading-tight", on ? "text-st-ink" : "text-st-text")}>{GAMES[key].name.es}</span>
            </button>
          );
        })}
      </div>
      <StudioSegmented className="max-w-full self-start overflow-x-auto" value={view} onChange={setView} options={views.map((value) => ({ value, label: VIEWS[value] }))} />
      {/* `key`: lo que se escribió para un juego no se queda en el otro. */}
      {view === "reglas" ? <RulesView key={game} game={game} /> : view === "resultados" ? <ResultsView key={game} game={game} /> : view === "trampas" ? game === "espadas" ? <ReactionsView /> : game === "jala" ? <PullsView /> : <TapsView /> : view === "premios" ? <PrizesView game={game} /> : view === "stream" ? <StageView key={game} game={game} /> : view === "prueba" ? <TestMesa key={game} game={game} /> : <LinksView key={game} game={game} />}
    </StudioPage>
  );
}
