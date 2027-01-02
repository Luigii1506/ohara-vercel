"use client";

import { useEffect, useState } from "react";
import { Check, Gamepad2, ListChecks, MonitorPlay, MonitorX, RotateCcw, Undo2, UserMinus, UserPlus, X } from "lucide-react";
import { HOST_HINT } from "@/components/juegos/studio/parts";
import type { TorneoOpen, TorneosState } from "@/components/juegos/studio/torneo/useTorneos";
import { phoneKey } from "@/components/juegos/useSala";
import { PlatformIcon } from "@/components/live-stream/PlatformIcon";
import { Avatar } from "@/components/live-stream/ui";
import { STUDIO_FOCUS, StudioBanner, StudioButton, StudioCard, StudioChips, StudioEmpty } from "@/components/studio/ui";
import { MAX_PLAYERS, TORNEO_COMMAND, rollOf } from "@/lib/chests/torneo/bracket";
import { cn } from "@/lib/utils";

/**
 * Quién juega (dueño 2027-01-01: «es muy probable que no estén todos, yo manualmente podré sacar gente del torneo»): la lista con quién ya entró a /juegos. Sacar a alguien
 * vuelve a armar la llave al momento con quienes quedan; abajo queda anotado, por si llega.
 *
 * «Pasar lista» (mismo día): en el stream sale «Escribe !torneo», quien lo escribe se pone verde y «Armar con los que están» hace la llave solo con ellos.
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

  const { roll } = config;
  const list = rollOf(open);
  /** Ya con lista, está quien confirmó; antes, quien tiene abierto /juegos. */
  const here = (p: { id: number; host?: true }) => (roll ? list.here.some((x) => x.id === p.id) : Boolean(p.host) || open.inside.includes(p.id));
  const known = open.presence || roll !== null;
  const away = players.filter((p) => !here(p));
  const rows = players.map((p, i) => ({ p, n: i + 1 })).filter(({ p }) => !known || filter === "todos" || here(p) === (filter === "dentro"));
  const shown = all ? rows : rows.slice(0, ROWS);

  /** Si se saca a varias seguidas, «Deshacer» las regresa a todas. */
  const take = (ids: number[]) => {
    const all = [...(undo?.ids ?? []), ...ids];
    setSure(false);
    setUndo({ ids: all, text: all.length === 1 ? `Sacaste a @${players.find((p) => p.id === ids[0])?.name}.` : `Sacaste a ${people(all.length)}.` });
    void drop(ids);
  };
  const keep = () => {
    const ids = away.map((p) => p.id);
    void act("keep").then((ok) => {
      if (!ok || !ids.length) return;
      setFilter("todos");
      setUndo({ ids, text: ids.length === 1 ? "Salió quien no confirmó." : `Salieron ${ids.length} que no confirmaron.` });
    });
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

      {players.length || config.walkIn ? (
        <div className="flex flex-col gap-3 border-b border-st-border-soft px-[18px] py-3.5">
          {roll ? (
            <>
              <div className="flex items-end justify-between gap-3">
                <p className="text-[15px] text-st-text" aria-live="polite">
                  <b className="text-2xl font-semibold tabular-nums text-st-ok-ink">{list.here.length}</b> {away.length ? `de ${players.length} ya están` : config.walkIn ? (players.length === 1 ? "entró" : "entraron") : `de ${players.length} ya están`}
                </p>
                <StudioButton size="sm" variant={roll.open ? "gold" : "secondary"} disabled={busy} title={roll.open ? "Se ve en el stream. Aunque lo quites, quien escriba !torneo sigue contando" : "Que salga en el stream quién ya está y quién falta"} onClick={() => void act("roll", { on: !roll.open })}>
                  {roll.open ? <MonitorX className="h-3.5 w-3.5" /> : <MonitorPlay className="h-3.5 w-3.5" />} {roll.open ? "Quitar del stream" : "Poner en el stream"}
                </StudioButton>
              </div>
              <span className="h-2 overflow-hidden rounded-full bg-st-muted" aria-hidden>
                <span className="block h-full rounded-full bg-st-ok-dot transition-[width] duration-500" style={{ width: `${players.length ? (list.here.length / players.length) * 100 : 0}%` }} />
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {away.length ? (
                  <StudioButton disabled={busy || list.here.length < 2} onClick={keep}>
                    <ListChecks className="h-4 w-4" /> {`Armar con los ${list.here.length} que están`}
                  </StudioButton>
                ) : null}
                <StudioButton variant="ghost" disabled={busy} title="Borra quién confirmó y vuelve a preguntar" onClick={() => void act("roll", { on: true, again: true })}>
                  <RotateCcw className="h-4 w-4" /> Desde cero
                </StudioButton>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-[180px] flex-1 text-[13px] text-st-subtle">
                En el stream sale «Escribe <b className="text-st-ink">{TORNEO_COMMAND}</b>». {config.walkIn ? "Quien lo escriba y tenga ficha entra solo al torneo." : "Quien lo escriba se pone verde, y armas la llave solo con ellos."}
              </p>
              <StudioButton variant="gold" disabled={busy} onClick={() => void act("roll", { on: true })}>
                <ListChecks className="h-4 w-4" /> Pasar lista
              </StudioButton>
            </div>
          )}
        </div>
      ) : null}
      {list.asking.length ? (
        <div className="flex flex-col border-b border-st-border-soft">
          <div className="flex items-center justify-between gap-2 px-[18px] pb-1 pt-3">
            <h3 className="text-[13px] font-semibold text-st-ink">{`Quieren entrar · ${list.asking.length}`}</h3>
            {list.asking.length > 1 ? (
              <StudioButton size="sm" variant="ghost" disabled={busy || players.length + list.asking.length > MAX_PLAYERS} onClick={() => back(list.asking.map((p) => p.id))}>
                Agregar a todos
              </StudioButton>
            ) : null}
          </div>
          <p className="px-[18px] text-xs text-st-subtle">Escribieron {TORNEO_COMMAND} y no están en la lista.{config.walkIn && roll?.open ? " En cuanto compren su ficha, entran solos." : ""}</p>
          <ul className="max-h-[260px] overflow-y-auto pb-2 pt-1">
            {list.asking.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-1.5 pl-[18px] pr-2.5">
                <Avatar url={p.avatarUrl} name={p.name} size={24} />
                <span className="min-w-0 flex-1 truncate text-[13px] text-st-ink">@{p.name}</span>
                {open.withFicha.includes(p.id) ? null : <span className="shrink-0 text-xs text-st-warn-ink">Sin ficha</span>}
                {p.tt ? <PlatformIcon platform="tiktok" className="h-3.5 w-3.5 shrink-0 text-st-subtle" /> : null}
                <StudioButton size="sm" disabled={busy || players.length >= MAX_PLAYERS} aria-label={`Agregar a @${p.name}`} onClick={() => back([p.id])}>
                  <UserPlus className="h-3.5 w-3.5" /> Agregar
                </StudioButton>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {known && players.length ? (
        <div className="flex flex-col gap-3 border-b border-st-border-soft px-[18px] py-3">
          <StudioChips<Filter>
            label="Quién ya llegó"
            value={filter}
            onChange={(next) => (setFilter(next), setSure(false))}
            options={[
              { value: "todos", label: "Todos", count: players.length },
              { value: "dentro", label: roll ? "Ya están" : "Ya entraron", count: players.length - away.length },
              { value: "fuera", label: roll ? "Faltan" : "No han entrado", count: away.length },
            ]}
          />
          {filter === "fuera" && away.length && !roll ? (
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
            <li key={p.id} className={cn("flex items-center gap-3 py-2 pl-[18px] pr-2.5", roll && here(p) && "bg-st-ok-soft")}>
              <span className="w-5 shrink-0 text-right text-[13px] tabular-nums text-st-subtle">{n}</span>
              <span className="relative shrink-0">
                <Avatar url={p.avatarUrl} name={p.name} size={30} />
                {known && here(p) ? (
                  <i role="img" aria-label={roll ? "Ya está" : "Ya entró"} title={roll ? "Ya está" : "Ya entró"} className={cn("absolute -bottom-0.5 -right-0.5 grid place-items-center rounded-full border-2 border-st-surface bg-st-ok-dot text-st-surface", roll ? "h-4 w-4" : "h-3 w-3")}>
                    {roll ? <Check className="h-2.5 w-2.5" strokeWidth={4} /> : null}
                  </i>
                ) : null}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium text-st-ink">@{p.name}</span>
                <span className="truncate text-xs text-st-subtle">{[p.host ? "Eres tú" : null, p.host ? null : p.fichas ? (p.fichas === 1 ? "compró 1 ficha" : `compró ${p.fichas} fichas`) : p.walk ? "entró con !torneo" : "la pusiste tú", p.games ? `${p.games} ${p.games === 1 ? "partida" : "partidas"}` : "nunca ha jugado"].filter(Boolean).join(" · ")}</span>
              </span>
              <StudioButton size="sm" variant="ghost" className="shrink-0" aria-label={`Sacar a @${p.name}`} onClick={() => take([p.id])}>
                <X className="h-3.5 w-3.5" /> Sacar
              </StudioButton>
            </li>
          ))}
        </ul>
      ) : players.length ? (
        <p className="px-[18px] py-4 text-[13px] text-st-subtle">{filter === "dentro" ? (roll ? "Todavía no confirma nadie." : "Todavía no entra nadie a /juegos.") : roll ? "Ya están todos." : "Ya entraron todos."}</p>
      ) : (
        <StudioEmpty icon={UserPlus} title="Todavía no hay nadie" description={config.walkIn ? "Pasa lista: entran solos con !torneo. También puedes agregar a alguien tú." : "Elige un live o agrega a la gente tú."} />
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
