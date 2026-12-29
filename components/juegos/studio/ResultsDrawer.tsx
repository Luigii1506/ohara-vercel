"use client";

import { useEffect, useState } from "react";
import { MonitorPlay, MonitorX, Trophy } from "lucide-react";
import { DrawerFrame } from "@/components/juegos/studio/DrawerFrame";
import { NoticeBar } from "@/components/juegos/studio/NoticeBar";
import { chestApi, errorText, score, sinceLabel } from "@/components/juegos/studio/shared";
import type { SalaState } from "@/components/juegos/studio/useSalaBoard";
import { StudioBanner, StudioButton, StudioEmpty } from "@/components/studio/ui";
import { GAMES, isTableGame, type TableResult } from "@/lib/chests/rules";

/** Pone en el stream una mesa (su id), todas ("all") o lo quita (null). */
export const showResults = ({ act, board }: Pick<SalaState, "act" | "board">, show: number | "all" | null) =>
  act({ op: "results_show", show }, show === null ? null : { text: board?.playing.length ? "Listo: sale en el stream en cuanto termine esta partida." : "Ya está en el stream. Se quita solo al empezar otra mesa." });

type Day = { title: string; tables: TableResult[] };
const and = new Intl.ListFormat("es");

/**
 * Los resultados de las mesas de hoy (dueño 2026-12-29: «una forma de poner rápido los resultados de la mesa de ese día»): verlos aquí y ponerlos en el
 * stream con un toque, todos juntos o los de una sola mesa.
 */
export function ResultsDrawer({ open, sala, onClose }: { open: boolean; sala: SalaState; onClose: () => void }) {
  const { board, busy, error } = sala;
  const [day, setDay] = useState<Day | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const { count = 0, show = null } = board?.results ?? {};
  // Otra vez al abrirlo y cuando termina otra mesa.
  useEffect(() => {
    if (!open) return;
    let alive = true;
    chestApi<Day>("?results=1")
      .then((res) => alive && (setDay(res), setFailed(null)))
      .catch((e) => alive && setFailed(errorText(e)));
    return () => {
      alive = false;
    };
  }, [open, count]);

  const all = show === "all";
  const problem = failed ?? error;
  return (
    <DrawerFrame
      open={open}
      title={day?.title ?? "Resultados de hoy"}
      onClose={onClose}
      width="max-w-xl"
      footer={
        <>
          {problem ? <StudioBanner tone="danger">{problem}</StudioBanner> : <NoticeBar sala={sala} />}
          <StudioButton size="lg" variant={all ? "gold" : "primary"} className="h-12 w-full text-base" disabled={busy || !day?.tables.length} onClick={() => void showResults(sala, all ? null : "all")}>
            {all ? <MonitorX className="h-5 w-5" /> : <MonitorPlay className="h-5 w-5" />} {all ? "Quitar del stream" : "Poner todos en el stream"}
          </StudioButton>
        </>
      }
    >
      {!day ? (
        failed ? null : <div className="h-40 animate-pulse rounded-st-md bg-st-muted" />
      ) : day.tables.length ? (
        <ul className="-mt-1 divide-y divide-st-border-soft">
          {day.tables
            .slice()
            .reverse()
            .map((table) => (
              <Row key={table.id} table={table} shown={show === table.id} busy={busy} onShow={(on) => void showResults(sala, on ? table.id : null)} />
            ))}
        </ul>
      ) : (
        <StudioEmpty icon={Trophy} title="Todavía no termina ninguna mesa" />
      )}
    </DrawerFrame>
  );
}

function Row({ table, shown, busy, onShow }: { table: TableResult; shown: boolean; busy: boolean; onShow: (on: boolean) => void }) {
  const names = (list: TableResult["people"]) => and.format(list.map((p) => `@${p.name}`));
  const places = Array.from(new Set(table.people.map((p) => p.place)));
  const [first] = table.people;
  return (
    <li className="flex items-start gap-3 py-3">
      <span className="w-5 shrink-0 pt-2 text-center text-sm font-semibold tabular-nums text-st-subtle">{table.number}</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={GAMES[table.game].cover} alt="" className="h-9 w-9 shrink-0 rounded-st-sm bg-st-muted object-cover" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-start gap-1.5 text-sm font-semibold text-st-ink">
          <Trophy className="mt-[3px] h-3.5 w-3.5 shrink-0 text-st-gold-ink" aria-label="Ganó" />
          <span className="min-w-0 break-words">{names(table.people.filter((p) => p.place === 1))}</span>
        </span>
        <span className="text-xs text-st-subtle">{[GAMES[table.game].name.es, isTableGame(table.game) ? "" : score(table.game, first.score), sinceLabel(table.at).replace(/^(las|el) /, "")].filter(Boolean).join(" · ")}</span>
        {places.length > 1 ? (
          <span className="text-xs text-st-text">
            {places
              .filter((place) => place > 1)
              .map((place) => `${place}.º\u00a0${names(table.people.filter((p) => p.place === place))}`)
              .join(" · ")}
          </span>
        ) : null}
      </div>
      <StudioButton size="sm" variant={shown ? "gold" : "secondary"} className="shrink-0" title={shown ? "Quitar del stream" : "Poner esta mesa en el stream"} disabled={busy} onClick={() => onShow(!shown)}>
        {shown ? "Quitar" : "Mostrar"}
      </StudioButton>
    </li>
  );
}
