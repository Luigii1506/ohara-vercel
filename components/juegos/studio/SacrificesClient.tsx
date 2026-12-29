"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bomb, ChevronRight } from "lucide-react";
import { PersonDrawer } from "@/components/juegos/studio/PersonDrawer";
import { chestApi, errorText, liveLabel, sinceLabel, timesLabel, whoLabel } from "@/components/juegos/studio/shared";
import { Avatar } from "@/components/live-stream/ui";
import { useIsDesktopNow } from "@/components/oh/useMedia";
import { STUDIO_FOCUS, STUDIO_TD, STUDIO_TH, STUDIO_TR, StudioBanner, StudioCard, StudioEmpty, StudioPage, StudioSearchInput, StudioSegmented, StudioSelect, StudioStatStrip, StudioTable, StudioToolbar } from "@/components/studio/ui";
import type { SacrificeBoard, SacrificeFace } from "@/lib/chests/sacrifices";
import { GAMES } from "@/lib/chests/rules";
import { foldName } from "@/lib/customers/names";
import { cn } from "@/lib/utils";

/**
 * Studio → Juegos → Sacrificios (dueño 2026-12-28: «quién se ha sacrificado, a quién mató; necesito llevar récord»): por persona o uno por uno,
 * de todos los lives o de uno. Tocar a alguien abre su historia.
 */
const POLL_MS = 10_000;
type View = "people" | "rows";

export default function SacrificesClient() {
  const [board, setBoard] = useState<SacrificeBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>("people");
  const [query, setQuery] = useState("");
  const [person, setPerson] = useState<number | null>(null);
  const wanted = useRef("all");
  const desktop = useIsDesktopNow();

  const load = useCallback(async () => {
    const live = wanted.current;
    try {
      const next = await chestApi<SacrificeBoard>(`?${new URLSearchParams({ sacrifices: "1", live })}`);
      if (live !== wanted.current) return;
      setBoard(next);
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => document.visibilityState === "visible" && void load(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  if (!board) return <StudioPage>{error ? <StudioBanner tone="danger">{error}</StudioBanner> : <div className="h-40 animate-pulse rounded-st-lg bg-st-muted" />}</StudioPage>;

  const q = foldName(query.replace(/^@+/, "").trim());
  const is = (p: SacrificeFace) => !q || foldName(p.name).includes(q);
  const people = board.people.filter(is);
  const rows = board.rows.filter((r) => is(r.killer) || is(r.victim));
  const top = (of: "kills" | "deaths") => {
    const times = Math.max(0, ...board.people.map((p) => p[of]));
    const first = board.people.filter((p) => times && p[of] === times);
    return first.length ? { value: `@${first[0].name}`, sub: [timesLabel(times), first.length > 1 ? `empate con ${first.length - 1} más` : ""].filter(Boolean).join(" · ") } : { value: "—" };
  };
  const face = (p: SacrificeFace) => (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar url={p.avatarUrl} name={p.name} size={30} />
      <span className="truncate font-medium text-st-ink">@{p.name}</span>
    </span>
  );
  const name = (p: SacrificeFace) => (
    <button type="button" onClick={() => setPerson(p.id)} className={cn("max-w-full truncate rounded-st-sm font-semibold text-st-ink hover:underline", STUDIO_FOCUS)}>
      @{p.name}
    </button>
  );

  return (
    <StudioPage>
      {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
      <StudioStatStrip
        items={[
          { label: "Sacrificios", value: board.total, sub: board.tables === 1 ? "en 1 partida" : `en ${board.tables} partidas` },
          { label: "Quien más se sacrifica", tone: "gold", ...top("kills") },
          { label: "Quien más ha muerto", ...top("deaths") },
        ]}
      />
      <StudioToolbar
        className="max-sm:flex-col max-sm:flex-nowrap max-sm:items-stretch"
        left={<StudioSearchInput value={query} onChange={setQuery} placeholder="Buscar @usuario" className="w-full sm:w-56" containerClassName="max-sm:w-full" />}
        right={
          <>
            <StudioSelect
              aria-label="Live"
              value={board.live}
              onChange={(e) => {
                wanted.current = e.target.value;
                void load();
              }}
              className="w-full sm:w-52"
            >
              <option value="all">Todos los lives</option>
              {board.lives.map((l) => (
                <option key={l.id} value={l.id}>
                  {liveLabel(l)} ({l.plays})
                </option>
              ))}
              {board.guests || board.live === "guest" ? <option value="guest">Salas privadas ({board.guests})</option> : null}
            </StudioSelect>
            <StudioSegmented
              value={view}
              onChange={setView}
              options={[
                { value: "people", label: "Por persona" },
                { value: "rows", label: "Uno por uno" },
              ]}
            />
          </>
        }
      />

      {!(view === "people" ? people : rows).length ? (
        <StudioCard>
          <StudioEmpty icon={Bomb} title={board.total ? "Nadie con ese nombre" : "Todavía no hay sacrificios"} description={board.total ? undefined : "Salen aquí al terminar cada partida. Los de la mesa de prueba no se guardan."} />
        </StudioCard>
      ) : view === "rows" ? (
        <StudioCard>
          <ul className="divide-y divide-st-border-soft">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-4 py-3">
                <span className="flex shrink-0 items-center -space-x-2">
                  <Avatar url={r.killer.avatarUrl} name={r.killer.name} size={32} />
                  <Avatar url={r.victim.avatarUrl} name={r.victim.name} size={32} />
                </span>
                <div className="flex min-w-0 flex-1 flex-col text-sm">
                  <span className="flex flex-wrap items-baseline gap-x-1.5 text-st-text">
                    {name(r.killer)} mató a {name(r.victim)}
                  </span>
                  <span className="truncate text-xs text-st-subtle">
                    {GAMES[r.game].name.es} · {sinceLabel(r.at)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </StudioCard>
      ) : desktop ? (
        <StudioTable minWidth={760}>
          <thead>
            <tr>
              <th className={STUDIO_TH}>Persona</th>
              <th className={cn(STUDIO_TH, "text-right")}>Se sacrificó</th>
              <th className={STUDIO_TH}>Mató a</th>
              <th className={cn(STUDIO_TH, "text-right")}>Murió</th>
              <th className={STUDIO_TH}>A manos de</th>
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id} className={cn(STUDIO_TR, "cursor-pointer")} onClick={() => setPerson(p.id)}>
                <td className={cn(STUDIO_TD, "max-w-[240px]")}>
                  <button type="button" className={cn("max-w-full rounded-st-sm", STUDIO_FOCUS)} onClick={() => setPerson(p.id)}>
                    {face(p)}
                  </button>
                </td>
                <td className={cn(STUDIO_TD, "text-right text-base font-semibold tabular-nums", p.kills ? "text-st-gold-ink" : "text-st-faint")}>{p.kills}</td>
                <td className={cn(STUDIO_TD, "text-st-text")}>{whoLabel(p.killed) || "—"}</td>
                <td className={cn(STUDIO_TD, "text-right text-base font-semibold tabular-nums", p.deaths ? "text-st-ink" : "text-st-faint")}>{p.deaths}</td>
                <td className={cn(STUDIO_TD, "text-st-text")}>{whoLabel(p.killedBy) || "—"}</td>
              </tr>
            ))}
          </tbody>
        </StudioTable>
      ) : (
        <StudioCard className="divide-y divide-st-border-soft">
          {people.map((p) => (
            <button key={p.id} type="button" onClick={() => setPerson(p.id)} className="flex w-full items-center gap-2 p-4 text-left">
              <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                {face(p)}
                {p.kills ? (
                  <span className="text-[13px] text-st-text">
                    <b className="font-semibold text-st-gold-ink">Se sacrificó {timesLabel(p.kills)}.</b> Mató a {whoLabel(p.killed)}
                  </span>
                ) : null}
                {p.deaths ? (
                  <span className="text-[13px] text-st-text">
                    <b className="font-semibold text-st-ink">Murió {timesLabel(p.deaths)}</b> a manos de {whoLabel(p.killedBy)}
                  </span>
                ) : null}
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-st-faint" aria-hidden />
            </button>
          ))}
        </StudioCard>
      )}

      <PersonDrawer id={person} onClose={() => setPerson(null)} onChange={() => void load()} />
    </StudioPage>
  );
}
