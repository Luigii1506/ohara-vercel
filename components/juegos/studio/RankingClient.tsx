"use client";

import { useDeferredValue, useState } from "react";
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bomb, ChevronRight, Crown, Flame, RotateCcw, Trophy, Undo2, X } from "lucide-react";
import { PersonDrawer } from "@/components/juegos/studio/PersonDrawer";
import { chestApi, errorText, liveLabel, score, sinceLabel } from "@/components/juegos/studio/shared";
import { Avatar } from "@/components/live-stream/ui";
import { useIsDesktopNow } from "@/components/oh/useMedia";
import { STUDIO_FOCUS, STUDIO_TD, STUDIO_TH, STUDIO_TR, StudioBadge, StudioBanner, StudioButton, StudioCard, StudioEmpty, StudioIconButton, StudioPage, StudioSearchInput, StudioSegmented, StudioSelect, StudioStatStrip, StudioTable, StudioToolbar } from "@/components/studio/ui";
import { gamesText, levelText, pct, recordTitle, recordValue, winsText } from "@/lib/chests/ranking";
import type { RankFace, RankMatches, RankRecord, RankRow, StudioRanking } from "@/lib/chests/rankingServer";
import { GAMES, GAME_KEYS, isTableGame, watchHref, type GameKey } from "@/lib/chests/rules";
import { foldName } from "@/lib/customers/names";
import { cn } from "@/lib/utils";

/**
 * Studio → Juegos → Ranking (dueño 2026-12-29): lo mismo que ve la gente en /juegos → Ranking, con todos (también las salas privadas, live por
 * live) y con poder sacar una partida del ranking (trampa, prueba): solo deja de contar, no quita Berries ni premios.
 */
type View = "people" | "records" | "matches";
const POLL_MS = 10_000;
type OutPlay = { id: number; label: string; out: boolean };

export default function RankingClient() {
  const queryClient = useQueryClient();
  const desktop = useIsDesktopNow();
  const [game, setGame] = useState<GameKey | "">("");
  const [live, setLive] = useState("all");
  const [view, setView] = useState<View>("people");
  const [query, setQuery] = useState("");
  const [person, setPerson] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<OutPlay | null>(null);

  const board = useQuery({
    queryKey: ["studio-ranking", game, live],
    queryFn: () => chestApi<StudioRanking>(`?${new URLSearchParams({ ranking: "1", game, live })}`),
    placeholderData: keepPreviousData,
    staleTime: 0,
    refetchOnMount: true,
    refetchInterval: POLL_MS,
  });
  const data = board.data;
  const problem = error ?? (board.error ? errorText(board.error) : null);
  if (!data) return <StudioPage>{problem ? <StudioBanner tone="danger">{problem}</StudioBanner> : <div className="h-40 animate-pulse rounded-st-lg bg-st-muted" />}</StudioPage>;

  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ["studio-ranking"] }), queryClient.invalidateQueries({ queryKey: ["studio-partidas"] })]);
  /** Sacar una partida del ranking o regresarla. */
  const setOut = async (play: OutPlay) => {
    setError(null);
    try {
      await chestApi("", { op: "rank_out", playId: play.id, out: play.out });
      setLast(play);
      await refresh();
    } catch (e) {
      setError(errorText(e));
    }
  };

  const shown = data.game;
  const solo = shown !== null && !isTableGame(shown);
  const q = foldName(query.replace(/^@+/, "").trim());
  const is = (face: RankFace) => !q || foldName(face?.name ?? "").includes(q);
  const people = data.people.filter((p) => is(p.face));
  const first = data.people[0];
  const streak = data.records.find((r) => r.kind === "streak");
  const mark = data.records.find((r) => r.kind === "mark");
  const face = (f: RankFace, size = 30) => (
    <button type="button" onClick={() => f?.id && setPerson(f.id)} className={cn("flex min-w-0 max-w-full items-center gap-2.5 rounded-st-sm text-left", STUDIO_FOCUS)}>
      <Avatar url={f?.avatarUrl ?? null} name={f?.name ?? "?"} size={size} />
      <span className="truncate font-medium text-st-ink hover:underline">@{f?.name}</span>
    </button>
  );
  const main = (p: RankRow) => (solo ? score(shown, p.best?.score ?? 0) : winsText(p.wins).es);
  const more = (p: RankRow) => (solo ? gamesText(p.games).es : `de ${p.games} · ${pct(p.wins, p.games)}`);
  const recordNote = (r: RankRecord) => [r.level === undefined ? "" : levelText({ level: r.level, mode: r.mode ?? null }, "es"), r.at ? sinceLabel(r.at) : "", r.tied ? `empate con ${r.tied} más` : ""].filter(Boolean).join(" · ");
  const top = (r: RankRecord | undefined) => (r ? { value: `@${r.face?.name}`, sub: [recordValue(r, shown).es, r.tied ? `empate con ${r.tied} más` : ""].filter(Boolean).join(" · ") } : { value: "—" });

  return (
    <StudioPage>
      {problem ? <StudioBanner tone="danger" onDismiss={error ? () => setError(null) : undefined}>{problem}</StudioBanner> : null}
      {last ? (
        <StudioBanner
          onDismiss={() => setLast(null)}
          action={
            <StudioButton size="sm" onClick={() => void setOut({ ...last, out: !last.out }).then(() => setLast(null))}>
              <Undo2 className="h-3.5 w-3.5" /> Deshacer
            </StudioButton>
          }
        >
          {last.out ? `${last.label} ya no cuenta en el ranking.` : `${last.label} vuelve a contar en el ranking.`} Sus Berries no cambian.
        </StudioBanner>
      ) : null}
      <StudioStatStrip
        items={[
          { label: "Partidas", value: data.total, sub: `${data.people.length} ${data.people.length === 1 ? "persona" : "personas"}` },
          { label: solo ? "Mejor marca" : "Quien más gana", tone: "gold", ...(solo ? top(mark) : first?.wins ? { value: `@${first.face?.name}`, sub: `${winsText(first.wins).es} de ${first.games}` } : { value: "—" }) },
          ...(solo ? [] : [{ label: "La racha más larga", ...top(streak) }]),
          ...(shown && !solo && mark ? [{ label: "Mejor marca", ...top(mark) }] : []),
        ]}
      />
      <StudioToolbar
        className="max-sm:flex-col max-sm:flex-nowrap max-sm:items-stretch"
        left={
          <>
            <StudioSearchInput value={query} onChange={setQuery} placeholder="Buscar @usuario" className="w-full sm:w-52" containerClassName="max-sm:w-full" />
            <StudioSelect aria-label="Juego" value={game} onChange={(e) => setGame(e.target.value as GameKey | "")} className="w-full sm:w-56">
              <option value="">Todos los juegos</option>
              {GAME_KEYS.map((g) => {
                const times = data.games.find((x) => x.game === g)?.times;
                return (
                  <option key={g} value={g}>
                    {GAMES[g].name.es}
                    {times ? ` (${times})` : ""}
                  </option>
                );
              })}
            </StudioSelect>
            <StudioSelect aria-label="De cuándo" value={live} onChange={(e) => setLive(e.target.value)} className="w-full sm:w-48">
              <option value="all">Desde siempre</option>
              <option value="semana">Esta semana</option>
              {data.lives.map((l) => (
                <option key={l.id} value={l.id}>
                  {liveLabel(l)} ({l.plays})
                </option>
              ))}
              {data.guests || live === "guest" ? <option value="guest">Salas privadas ({data.guests})</option> : null}
            </StudioSelect>
          </>
        }
        right={
          <StudioSegmented
            value={view}
            onChange={setView}
            options={[
              { value: "people", label: "Quién gana más" },
              { value: "records", label: "Récords" },
              { value: "matches", label: "Partidas" },
            ]}
          />
        }
      />

      <div className={cn("flex flex-col gap-[18px] transition-opacity", board.isPlaceholderData && "opacity-50")}>
        {!data.total ? (
          <StudioCard>
            <StudioEmpty icon={Trophy} title="No hay partidas aquí" description="Elige otro juego u otra fecha. Salen al terminar cada partida; las de prueba no se guardan." />
          </StudioCard>
        ) : view === "matches" ? (
          <Matches game={game} live={live} who={q ? query : ""} onPerson={setPerson} onOut={setOut} />
        ) : view === "records" ? (
          <>
            {data.records.length ? (
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {data.records.map((r) => (
                  <li key={r.kind}>
                    <StudioCard className="flex h-full flex-col gap-2.5 p-4">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-xs font-medium text-st-subtle">{recordTitle(r.kind).es}</span>
                        <b className="text-lg font-semibold tabular-nums text-st-ink">{recordValue(r, shown).es}</b>
                      </div>
                      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
                        {face(r.face, 26)}
                        {r.rival ? (
                          <>
                            <span className="text-xs text-st-subtle">contra</span>
                            {face(r.rival, 26)}
                          </>
                        ) : null}
                      </div>
                      {recordNote(r) ? <span className="text-xs text-st-subtle">{recordNote(r)}</span> : null}
                    </StudioCard>
                  </li>
                ))}
              </ul>
            ) : (
              <StudioCard>
                <StudioEmpty icon={Trophy} title="Todavía no hay récords" />
              </StudioCard>
            )}
            {shown && data.marks.length ? (
              <StudioCard>
                <h2 className="border-b border-st-border-soft px-4 py-3 text-sm font-semibold text-st-ink">Las mejores marcas</h2>
                <ol className="divide-y divide-st-border-soft">
                  {data.marks.map((m) => (
                    <li key={m.play} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5 text-sm">
                      <span className="w-6 shrink-0 text-center font-semibold tabular-nums text-st-subtle">{m.place}</span>
                      <span className="flex min-w-0 flex-1 basis-40">{face(m.face)}</span>
                      {m.flag ? <StudioBadge tone={m.flag === "maquina" ? "danger" : "warning"}>{m.flag === "maquina" ? "Casi seguro programa" : "Revisa cómo tocó"}</StudioBadge> : null}
                      <span className="flex shrink-0 flex-col items-end">
                        <span className="font-semibold tabular-nums text-st-ink">{score(shown, m.score)}</span>
                        <span className="text-xs text-st-subtle">{[levelText(m, "es"), sinceLabel(m.at)].filter(Boolean).join(" · ")}</span>
                      </span>
                      {m.play ? <PlayButtons game={shown} play={m.play} out={false} label={`La marca de @${m.face?.name}`} onOut={setOut} /> : null}
                    </li>
                  ))}
                </ol>
              </StudioCard>
            ) : null}
            {data.hall.length ? (
              <StudioCard>
                <h2 className="border-b border-st-border-soft px-4 py-3 text-sm font-semibold text-st-ink">El récord de cada juego</h2>
                <ul className="divide-y divide-st-border-soft">
                  {data.hall.map((h) => (
                    <li key={h.game} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2.5 text-sm">
                      <button type="button" onClick={() => setGame(h.game)} className={cn("min-w-0 flex-1 basis-48 truncate rounded-st-sm text-left font-medium text-st-ink hover:underline", STUDIO_FOCUS)}>
                        {GAMES[h.game].name.es}
                      </button>
                      {h.record ? (
                        <>
                          <span className="font-semibold tabular-nums text-st-ink">{recordValue(h.record, h.game).es}</span>
                          <span className="flex min-w-0 basis-44">{face(h.record.face, 26)}</span>
                        </>
                      ) : (
                        <span className="text-st-subtle">Sin récord</span>
                      )}
                    </li>
                  ))}
                </ul>
              </StudioCard>
            ) : null}
          </>
        ) : !people.length ? (
          <StudioCard>
            <StudioEmpty icon={Trophy} title={q ? "Nadie con ese nombre" : "Todavía no hay ganadores"} />
          </StudioCard>
        ) : desktop ? (
          <StudioTable minWidth={680}>
            <thead>
              <tr>
                <th className={cn(STUDIO_TH, "w-14 text-center")}>Lugar</th>
                <th className={STUDIO_TH}>Persona</th>
                {solo ? null : <th className={cn(STUDIO_TH, "text-right")}>Ganadas</th>}
                <th className={cn(STUDIO_TH, "text-right")}>Jugadas</th>
                {solo ? null : <th className={cn(STUDIO_TH, "text-right")}>Gana</th>}
                {solo ? null : <th className={cn(STUDIO_TH, "text-right")}>Mejor racha</th>}
                {solo ? null : <th className={cn(STUDIO_TH, "text-right")}>Lleva</th>}
                {shown && (solo || mark) ? <th className={cn(STUDIO_TH, "text-right")}>Mejor marca</th> : null}
              </tr>
            </thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.face?.id} className={STUDIO_TR}>
                  <td className={cn(STUDIO_TD, "text-center font-semibold tabular-nums", p.place === 1 ? "text-st-gold-ink" : "text-st-subtle")}>{p.place}</td>
                  <td className={cn(STUDIO_TD, "max-w-[260px]")}>{face(p.face)}</td>
                  {solo ? null : <td className={cn(STUDIO_TD, "text-right text-base font-semibold tabular-nums", p.wins ? "text-st-ink" : "text-st-faint")}>{p.wins}</td>}
                  <td className={cn(STUDIO_TD, "text-right tabular-nums text-st-text")}>{p.games}</td>
                  {solo ? null : <td className={cn(STUDIO_TD, "text-right tabular-nums text-st-text")}>{pct(p.wins, p.games)}</td>}
                  {solo ? null : <td className={cn(STUDIO_TD, "text-right tabular-nums text-st-text")}>{p.streak || "—"}</td>}
                  {solo ? null : (
                    <td className={cn(STUDIO_TD, "text-right tabular-nums")}>
                      <Streak now={p.now} />
                    </td>
                  )}
                  {shown && (solo || mark) ? (
                    <td className={cn(STUDIO_TD, "text-right tabular-nums text-st-text")}>
                      {p.best ? score(shown, p.best.score) : "—"}
                      {p.best && levelText(p.best, "es") ? <span className="block text-xs text-st-subtle">{levelText(p.best, "es")}</span> : null}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </StudioTable>
        ) : (
          <StudioCard className="divide-y divide-st-border-soft">
            {people.map((p) => (
              <button key={p.face?.id} type="button" onClick={() => p.face?.id && setPerson(p.face.id)} className="flex w-full items-center gap-2.5 p-3.5 text-left">
                <span className={cn("w-6 shrink-0 text-center text-sm font-semibold tabular-nums", p.place === 1 ? "text-st-gold-ink" : "text-st-subtle")}>{p.place}</span>
                <Avatar url={p.face?.avatarUrl ?? null} name={p.face?.name ?? "?"} size={34} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium text-st-ink">@{p.face?.name}</span>
                  <span className="flex flex-wrap items-center gap-x-2 text-xs tabular-nums text-st-subtle">
                    {more(p)}
                    <Streak now={p.now} text />
                  </span>
                </span>
                <span className="shrink-0 text-sm font-semibold tabular-nums text-st-ink">{main(p)}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-st-faint" aria-hidden />
              </button>
            ))}
          </StudioCard>
        )}
      </div>

      <PersonDrawer id={person} onClose={() => setPerson(null)} onChange={() => void refresh()} />
    </StudioPage>
  );
}

/** Las que lleva ganadas seguidas ahorita. */
function Streak({ now, text }: { now: number; text?: boolean }) {
  if (now < 2) return text ? null : <span className="text-st-faint">—</span>;
  return (
    <span className="inline-flex items-center gap-0.5 font-semibold text-st-gold-ink">
      <Flame className="h-3.5 w-3.5" aria-hidden />
      {text ? `${now} seguidas` : now}
    </span>
  );
}

/** Ver la repetición (los de una persona) y sacarla del ranking o regresarla. */
function PlayButtons({ game, play, out, label, onOut }: { game: GameKey; play: number; out: boolean; label: string; onOut: (play: OutPlay) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const text = out ? "Regresar al ranking" : "Quitar del ranking";
  return (
    <span className="flex shrink-0 items-center gap-1">
      {isTableGame(game) ? null : (
        <StudioIconButton label="Ver la repetición" onClick={() => window.open(watchHref({ game, id: play }), "_blank", "noopener")}>
          <RotateCcw className="h-4 w-4" />
        </StudioIconButton>
      )}
      <StudioIconButton label={text} disabled={busy} onClick={() => (setBusy(true), void onOut({ id: play, label, out: !out }).finally(() => setBusy(false)))}>
        {out ? <Undo2 className="h-4 w-4" /> : <X className="h-4 w-4" />}
      </StudioIconButton>
    </span>
  );
}

function Matches({ game, live, who, onPerson, onOut }: { game: GameKey | ""; live: string; who: string; onPerson: (id: number) => void; onOut: (play: OutPlay) => Promise<void> }) {
  const asked = useDeferredValue(who);
  const { data, error, isPending, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ["studio-partidas", game, live, asked],
    queryFn: ({ pageParam }) => chestApi<RankMatches>(`?${new URLSearchParams({ matches: "1", game, live, who: asked, before: pageParam })}`),
    initialPageParam: "",
    getNextPageParam: (page) => (page.more ? page.matches.at(-1)?.key : undefined),
    placeholderData: keepPreviousData,
    staleTime: 0,
    refetchOnMount: true,
    refetchInterval: POLL_MS,
  });
  if (error && !data) return <StudioBanner tone="danger">{errorText(error)}</StudioBanner>;
  if (isPending) return <div className="h-40 animate-pulse rounded-st-lg bg-st-muted" />;
  const matches = data?.pages.flatMap((page) => page.matches) ?? [];
  if (!matches.length)
    return (
      <StudioCard>
        <StudioEmpty icon={Trophy} title={who ? "Nadie con ese nombre jugó aquí" : "No hay partidas aquí"} />
      </StudioCard>
    );
  const name = (f: RankFace) => (
    <button type="button" onClick={() => f?.id && onPerson(f.id)} className={cn("max-w-full truncate rounded-st-sm font-medium text-st-ink hover:underline", STUDIO_FOCUS)}>
      @{f?.name}
    </button>
  );
  return (
    <>
      <ul className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {matches.map((m) => (
          <li key={m.key}>
            <StudioCard>
              <header className="flex items-start justify-between gap-3 border-b border-st-border-soft px-4 py-3">
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-semibold text-st-ink">{GAMES[m.game].name.es}</span>
                  <span className="text-xs text-st-subtle">
                    {sinceLabel(m.at)}
                    {m.table === null ? "" : ` · Mesa ${m.table}`}
                  </span>
                </div>
                <span className="flex shrink-0 flex-wrap justify-end gap-1.5">
                  {m.guest ? <StudioBadge>Sala privada</StudioBadge> : null}
                  {levelText(m, "es") ? <StudioBadge>{levelText(m, "es")}</StudioBadge> : null}
                </span>
              </header>
              <ol className="flex flex-col py-1.5">
                {m.players.map((p) => (
                  <li key={p.play} className={cn("flex items-center gap-2.5 py-1 pl-4 text-sm", m.guest ? "pr-4" : "pr-2")}>
                    <span className={cn("grid h-5 w-5 shrink-0 place-items-center text-xs font-semibold tabular-nums", p.place === 1 ? "text-st-gold-ink" : "text-st-subtle")}>{p.place === 1 && isTableGame(m.game) ? <Crown className="h-4 w-4" role="img" aria-label="Ganó" /> : (p.place ?? "–")}</span>
                    <Avatar url={p.face?.avatarUrl ?? null} name={p.face?.name ?? "?"} size={24} />
                    <span className={cn("flex min-w-0 flex-1", p.out && "line-through opacity-60")}>{name(p.face)}</span>
                    {p.out ? <StudioBadge tone="warning">No cuenta</StudioBadge> : null}
                    <span className="shrink-0 text-[13px] tabular-nums text-st-text">{score(m.game, p.score)}</span>
                    {p.play && !m.guest ? <PlayButtons game={m.game} play={p.play} out={Boolean(p.out)} label={`La partida de @${p.face?.name} en ${GAMES[m.game].name.es}`} onOut={onOut} /> : null}
                  </li>
                ))}
              </ol>
              {m.sacrifices.length ? (
                <ul className="flex flex-col gap-1 border-t border-st-border-soft px-4 py-2.5 text-[13px] text-st-text">
                  {m.sacrifices.map((s, i) => (
                    <li key={i} className="flex min-w-0 items-center gap-2">
                      <Bomb className="h-3.5 w-3.5 shrink-0 text-st-subtle" aria-hidden />
                      <span className="flex min-w-0 flex-wrap items-baseline gap-x-1">
                        {name(s.killer)} mató a {name(s.victim)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </StudioCard>
          </li>
        ))}
      </ul>
      {hasNextPage ? (
        <StudioButton className="self-center" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
          {isFetchingNextPage ? "Cargando…" : "Ver más partidas"}
        </StudioButton>
      ) : null}
    </>
  );
}
