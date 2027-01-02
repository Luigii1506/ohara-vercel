"use client";

import { useEffect, useState } from "react";
import { Gamepad2, Undo2, UserMinus, UserPlus, X } from "lucide-react";
import { HOST_HINT } from "@/components/juegos/studio/parts";
import type { TorneoOpen, TorneosState } from "@/components/juegos/studio/torneo/useTorneos";
import { phoneKey } from "@/components/juegos/useSala";
import { Avatar } from "@/components/live-stream/ui";
import { STUDIO_FOCUS, StudioBanner, StudioButton, StudioCard, StudioChips, StudioEmpty } from "@/components/studio/ui";
import { MAX_PLAYERS } from "@/lib/chests/torneo/bracket";
import { cn } from "@/lib/utils";

/**
 * Quién juega (dueño 2027-01-01: «es muy probable que no estén todos, yo manualmente podré sacar gente del torneo»): la lista con quién ya entró a /juegos. Sacar a alguien
 * vuelve a armar la llave al momento con quienes quedan; abajo queda anotado, por si llega.
 */
const ROWS = 10;
const UNDO_MS = 10_000;
type Filter = "todos" | "dentro" | "fuera";
const people = (n: number) => (n === 1 ? "1 persona" : `${n} personas`);

export function Roster({ torneos, open, onAdd }: { torneos: TorneosState; open: TorneoOpen; onAdd: () => void }) {
  const { busy, act, drop } = torneos;
  const { players, config } = open;
  const [filter, setFilter] = useState<Filter>("todos");
  const [all, setAll] = useState(false);
  const [sure, setSure] = useState(false);
  const [undo, setUndo] = useState<{ ids: number[]; text: string } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [undo]);

  const here = (p: { id: number; host?: true }) => Boolean(p.host) || open.inside.includes(p.id);
  const away = players.filter((p) => !here(p));
  const rows = players.map((p, i) => ({ p, n: i + 1 })).filter(({ p }) => !open.presence || filter === "todos" || here(p) === (filter === "dentro"));
  const shown = all ? rows : rows.slice(0, ROWS);

  /** Si se saca a varias seguidas, «Deshacer» las regresa a todas. */
  const take = (ids: number[]) => {
    const all = [...(undo?.ids ?? []), ...ids];
    setSure(false);
    setUndo({ ids: all, text: all.length === 1 ? `Sacaste a @${players.find((p) => p.id === ids[0])?.name}.` : `Sacaste a ${people(all.length)}.` });
    void drop(ids);
  };
  const back = (ids: number[]) => {
    setUndo(null);
    void act("add", { customerIds: ids });
  };

  return (
    <StudioCard>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-st-border-soft px-[18px] py-3">
        <h2 className="text-[15px] font-semibold text-st-ink">{people(players.length)}</h2>
        <div className="flex items-center gap-1.5">
          {players.some((p) => p.host) ? null : (
            <StudioButton size="sm" title={HOST_HINT} disabled={busy} onClick={() => void act("me", { key: phoneKey() })}>
              <Gamepad2 className="h-3.5 w-3.5" /> Yo también juego
            </StudioButton>
          )}
          <StudioButton size="sm" disabled={players.length >= MAX_PLAYERS} onClick={onAdd}>
            <UserPlus className="h-3.5 w-3.5" /> Agregar
          </StudioButton>
        </div>
      </div>

      {open.presence && players.length ? (
        <div className="flex flex-col gap-3 border-b border-st-border-soft px-[18px] py-3">
          <StudioChips<Filter>
            label="Quién ya llegó"
            value={filter}
            onChange={(next) => (setFilter(next), setSure(false))}
            options={[
              { value: "todos", label: "Todos", count: players.length },
              { value: "dentro", label: "Ya entraron", count: players.length - away.length },
              { value: "fuera", label: "No han entrado", count: away.length },
            ]}
          />
          {filter === "fuera" && away.length ? (
            <div className="flex flex-col gap-2">
              <p className="text-xs text-st-subtle">No tienen abierto /juegos ahorita. Pueden estar viendo el live: avísales antes de sacarlos.</p>
              <StudioButton className="self-start" variant={sure ? "danger" : "secondary"} onBlur={() => setSure(false)} onClick={() => (sure ? take(away.map((p) => p.id)) : setSure(true))}>
                <UserMinus className="h-4 w-4" /> {sure ? `Sí, sacar a ${people(away.length)}` : away.length === 1 ? "Sacar a quien falta" : `Sacar a los ${away.length} que faltan`}
              </StudioButton>
            </div>
          ) : null}
        </div>
      ) : null}
      {shown.length ? (
        <ul className="divide-y divide-st-border-soft">
          {shown.map(({ p, n }) => (
            <li key={p.id} className="flex items-center gap-3 py-2 pl-[18px] pr-2.5">
              <span className="w-5 shrink-0 text-right text-[13px] tabular-nums text-st-subtle">{n}</span>
              <span className="relative shrink-0">
                <Avatar url={p.avatarUrl} name={p.name} size={30} />
                {open.presence && here(p) ? <i role="img" aria-label="Ya entró" title="Ya entró" className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-st-surface bg-st-ok-dot" /> : null}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium text-st-ink">@{p.name}</span>
                <span className="truncate text-xs text-st-subtle">{[p.host ? "Eres tú" : null, p.host ? null : p.fichas ? (p.fichas === 1 ? "compró 1 ficha" : `compró ${p.fichas} fichas`) : "la pusiste tú", p.games ? `${p.games} ${p.games === 1 ? "partida" : "partidas"}` : "nunca ha jugado"].filter(Boolean).join(" · ")}</span>
              </span>
              <StudioButton size="sm" variant="ghost" className="shrink-0" aria-label={`Sacar a @${p.name}`} onClick={() => take([p.id])}>
                <X className="h-3.5 w-3.5" /> Sacar
              </StudioButton>
            </li>
          ))}
        </ul>
      ) : players.length ? (
        <p className="px-[18px] py-4 text-[13px] text-st-subtle">{filter === "dentro" ? "Todavía no entra nadie a /juegos." : "Ya entraron todos."}</p>
      ) : (
        <StudioEmpty icon={UserPlus} title="Todavía no hay nadie" description="Elige un live o agrega a la gente tú." />
      )}
      {rows.length > ROWS ? (
        <button type="button" onClick={() => setAll(!all)} className={cn("h-11 w-full border-t border-st-border-soft text-[13px] font-semibold text-st-ink hover:bg-st-hover", STUDIO_FOCUS)}>
          {all ? "Ver menos" : `Ver a las ${rows.length}`}
        </button>
      ) : null}

      {config.out.length ? (
        <div className="flex flex-col border-t border-st-border-soft">
          <div className="flex items-center justify-between gap-2 px-[18px] pb-1 pt-3">
            <h3 className="text-[13px] font-semibold text-st-ink">{`Sacaste a ${people(config.out.length)}`}</h3>
            {config.out.length > 1 ? (
              <StudioButton size="sm" variant="ghost" disabled={busy} onClick={() => back(config.out.map((p) => p.id))}>
                Regresar a todos
              </StudioButton>
            ) : null}
          </div>
          <ul className="max-h-[260px] overflow-y-auto pb-2">
            {config.out.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-1.5 pl-[18px] pr-2.5">
                <Avatar url={p.avatarUrl} name={p.name} size={24} />
                <span className="min-w-0 flex-1 truncate text-[13px] text-st-subtle">@{p.name}</span>
                <StudioButton size="sm" variant="ghost" disabled={busy} aria-label={`Regresar a @${p.name}`} onClick={() => back([p.id])}>
                  <Undo2 className="h-3.5 w-3.5" /> Regresar
                </StudioButton>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {/* Flota: si empujara la lista, el siguiente toque caería en otra persona. */}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-20 z-30 flex justify-center md:bottom-6">
        {undo ? (
          <div className="pointer-events-auto w-full max-w-xl rounded-st shadow-st-pop">
            <StudioBanner
              tone="success"
              onDismiss={() => setUndo(null)}
              action={
                <StudioButton size="sm" onClick={() => back(undo.ids)}>
                  Deshacer
                </StudioButton>
              }
            >
              {`${undo.text}${players.length > 1 ? ` La llave ya es de ${players.length}.` : ""}`}
            </StudioBanner>
          </div>
        ) : null}
      </div>
    </StudioCard>
  );
}
