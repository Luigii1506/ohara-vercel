"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bell, Gift, Users } from "lucide-react";
import { GiftDrawer } from "@/components/juegos/studio/GiftDrawer";
import { PersonDrawer } from "@/components/juegos/studio/PersonDrawer";
import { foldName } from "@/lib/customers/names";
import { chestApi, errorText, liveLabel, score, stateLabel } from "@/components/juegos/studio/shared";
import { Avatar } from "@/components/live-stream/ui";
import { useIsDesktopNow } from "@/components/oh/useMedia";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioChips,
  StudioEmpty,
  StudioPage,
  StudioSearchInput,
  StudioSegmented,
  StudioSelect,
  StudioStatStrip,
  StudioTable,
  StudioToolbar,
  STUDIO_TD,
  STUDIO_TH,
  STUDIO_TR,
} from "@/components/studio/ui";
import type { GamePerson, PeopleBoard } from "@/lib/chests/people";
import { GAMES, GAME_KEYS, isTableGame, type GameKey } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/**
 * Studio → Juegos → Personas (dueño 2026-12-25: «ver las tablas de las personas, yo como dueño del lobby»): todos los que tienen o usaron
 * fichas de un juego, en un live o en todos. Tocar a alguien abre su cajón: dar o quitar fichas, su código y ficha por ficha.
 */

const POLL_MS = 5000;
const LEVEL = ["", "VIP", "Yonko", "Rey"];

const FILTERS = {
  all: { label: "Todos", is: () => true },
  free: { label: "Con ficha", is: (p: GamePerson) => p.free > 0 },
  now: { label: "Jugando", is: (p: GamePerson) => p.now?.kind === "playing" || p.now?.kind === "table" },
  played: { label: "Ya jugaron", is: (p: GamePerson) => p.played > 0 },
  won: { label: "Ganaron", is: (p: GamePerson) => p.won > 0 || p.prizes.length > 0 },
  noAccount: { label: "Sin cuenta", is: (p: GamePerson) => !p.hasAccount },
} as const;
type Filter = keyof typeof FILTERS;

const nowRank = (p: GamePerson) => (p.now?.kind === "playing" ? 0 : p.now?.kind === "table" ? 1 : p.now?.kind === "queue" ? 1 + p.now.at : p.free ? 9_000 : 10_000);
const SORTS = {
  now: { label: "Como va la fila", by: (a: GamePerson, b: GamePerson) => nowRank(a) - nowRank(b) || b.lastAt.localeCompare(a.lastAt) },
  free: { label: "Más fichas", by: (a: GamePerson, b: GamePerson) => b.free - a.free },
  won: { label: "Más ganadas", by: (a: GamePerson, b: GamePerson) => b.won - a.won || (b.best ?? -1) - (a.best ?? -1) },
  best: { label: "Mejor marcador", by: (a: GamePerson, b: GamePerson) => (b.best ?? -1) - (a.best ?? -1) },
  berries: { label: "Más Berries", by: (a: GamePerson, b: GamePerson) => b.berries - a.berries },
  recent: { label: "Lo más nuevo", by: (a: GamePerson, b: GamePerson) => b.lastAt.localeCompare(a.lastAt) },
} as const;
type Sort = keyof typeof SORTS;

export default function PeopleClient() {
  const [board, setBoard] = useState<PeopleBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("now");
  const [person, setPerson] = useState<number | null>(null);
  const [giving, setGiving] = useState(false);
  const wanted = useRef<{ live: string | null; game: GameKey | null }>({ live: null, game: null });
  const desktop = useIsDesktopNow();

  const load = useCallback(async () => {
    const asked = wanted.current;
    const params = new URLSearchParams({ people: "1" });
    if (asked.live) params.set("live", asked.live);
    if (asked.game) params.set("game", asked.game);
    try {
      const next = await chestApi<PeopleBoard>(`?${params}`);
      if (asked !== wanted.current) return;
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
  const pick = (next: Partial<typeof wanted.current>) => {
    wanted.current = { ...wanted.current, ...next };
    void load();
  };

  const people = useMemo(() => board?.people ?? [], [board]);
  const shown = useMemo(() => people.filter((p) => FILTERS[filter].is(p) && (!query.trim() || foldName(p.name).includes(foldName(query)))).sort(SORTS[sort].by), [people, filter, query, sort]);

  if (!board) return <StudioPage>{error ? <StudioBanner tone="danger">{error}</StudioBanner> : <div className="h-40 animate-pulse rounded-st-lg bg-st-muted" />}</StudioPage>;
  const { game } = board;
  const table = isTableGame(game);
  const sum = (of: (p: GamePerson) => number) => people.reduce((total, p) => total + of(p), 0);
  const live = board.lives.find((l) => l.id === board.liveId) ?? null;

  const who = (p: GamePerson) => (
    <div className="flex min-w-0 items-center gap-2.5">
      <Avatar url={p.avatarUrl} name={p.name} size={30} />
      <div className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <button type="button" onClick={() => setPerson(p.id)} className="truncate font-medium text-st-ink hover:underline">
            @{p.name}
          </button>
          {p.level ? <StudioBadge tone="gold">{LEVEL[p.level]}</StudioBadge> : null}
        </span>
        <span className="flex items-center gap-1 text-xs text-st-subtle">
          {p.hasAccount ? "Con cuenta" : p.byChat ? "Entró por el chat" : "Sin cuenta"}
          {p.notified ? <Bell className="h-3 w-3" aria-label="Le llegan notificaciones" /> : null}
        </span>
      </div>
    </div>
  );
  const state = (p: GamePerson) => (p.now ? <StudioBadge tone={p.now.kind === "playing" ? "live" : p.now.kind === "table" ? "gold" : "neutral"}>{stateLabel(p)}</StudioBadge> : <span className="text-st-subtle">—</span>);
  const prizes = (p: GamePerson) => p.prizes.map((x) => [x.name, x.code].filter(Boolean).join(" ")).join(", ");

  return (
    <StudioPage>
      <StudioToolbar
        className="max-sm:flex-col max-sm:flex-nowrap max-sm:items-stretch"
        left={
          <>
            <StudioSegmented className="max-w-full overflow-x-auto" value={game} onChange={(value) => pick({ game: value, live: wanted.current.live === "all" ? "all" : null })} options={GAME_KEYS.map((value) => ({ value, label: GAMES[value].name.es }))} />
            <StudioSelect aria-label="Live" value={board.liveId ?? "all"} onChange={(e) => pick({ live: e.target.value })} className="w-full sm:w-auto sm:min-w-[190px]">
              <option value="all">Todos los lives</option>
              {board.lives.map((l) => (
                <option key={l.id} value={l.id}>
                  {liveLabel(l)}
                  {l.plays ? ` (${l.plays})` : ""}
                </option>
              ))}
            </StudioSelect>
          </>
        }
        right={
          <StudioButton variant="primary" disabled={board.open !== game} title={board.open !== game ? "Las fichas son para el juego que está abierto" : undefined} onClick={() => setGiving(true)}>
            <Gift className="h-4 w-4" /> Dar fichas
          </StudioButton>
        }
      />
      {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
      {notice ? (
        <StudioBanner tone="success" onDismiss={() => setNotice(null)}>
          {notice}
        </StudioBanner>
      ) : null}
      <StudioStatStrip
        items={[
          { label: "Personas", value: people.length, sub: `${people.filter((p) => !p.hasAccount).length} sin cuenta` },
          { label: "Fichas sin usar", value: sum((p) => p.free), sub: `de ${people.filter((p) => p.free).length} personas` },
          { label: "Partidas jugadas", value: sum((p) => p.played), sub: `por ${people.filter((p) => p.played).length} personas` },
          { label: "Berries que ganaron", value: sum((p) => p.berries).toLocaleString("es-MX"), tone: "gold", sub: `${sum((p) => p.prizes.length)} premios` },
        ]}
      />
      <StudioToolbar
        className="max-sm:flex-col max-sm:flex-nowrap max-sm:items-stretch"
        left={
          <>
            <StudioSearchInput value={query} onChange={setQuery} placeholder="Buscar @usuario" className="w-full sm:w-56" containerClassName="max-sm:w-full" />
            <StudioChips className="max-sm:-mx-1 max-sm:w-[calc(100%+0.5rem)] max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:px-1 max-sm:[&>*]:shrink-0" label="Filtrar personas" value={filter} onChange={setFilter} options={(Object.keys(FILTERS) as Filter[]).map((value) => ({ value, label: FILTERS[value].label, count: people.filter(FILTERS[value].is).length }))} />
          </>
        }
        right={
          <StudioSelect aria-label="Ordenar" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            {(Object.keys(SORTS) as Sort[]).map((value) => (
              <option key={value} value={value}>
                {SORTS[value].label}
              </option>
            ))}
          </StudioSelect>
        }
      />

      {!shown.length ? (
        <StudioCard>
          <StudioEmpty icon={Users} title={people.length ? "Nadie con ese filtro" : "Todavía nadie tiene ficha"} description={people.length ? undefined : "Salen aquí al comprar el producto del juego o cuando les das una ficha."} />
        </StudioCard>
      ) : desktop ? (
        <StudioTable minWidth={860}>
          <thead>
            <tr>
              <th className={STUDIO_TH}>Persona</th>
              <th className={STUDIO_TH}>Ahorita</th>
              <th className={cn(STUDIO_TH, "text-right")}>Fichas</th>
              <th className={cn(STUDIO_TH, "text-right")}>Jugó</th>
              {table ? <th className={cn(STUDIO_TH, "text-right")}>Ganó</th> : null}
              <th className={cn(STUDIO_TH, "text-right")}>Su mejor</th>
              <th className={cn(STUDIO_TH, "text-right")}>Berries</th>
              <th className={STUDIO_TH}>Premios</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.id} className={cn(STUDIO_TR, "cursor-pointer")} onClick={() => setPerson(p.id)}>
                <td className={STUDIO_TD}>{who(p)}</td>
                <td className={STUDIO_TD}>{state(p)}</td>
                <td className={cn(STUDIO_TD, "text-right tabular-nums")}>
                  <b className="font-semibold text-st-ink">{p.free}</b>
                  {p.gifted ? <span className="block text-xs text-st-subtle">{p.gifted} de regalo</span> : null}
                </td>
                <td className={cn(STUDIO_TD, "text-right tabular-nums")}>{p.played}</td>
                {table ? <td className={cn(STUDIO_TD, "text-right tabular-nums", p.won && "font-semibold text-st-gold-ink")}>{p.won}</td> : null}
                <td className={cn(STUDIO_TD, "whitespace-nowrap text-right tabular-nums")}>{p.best === null ? "—" : score(game, p.best)}</td>
                <td className={cn(STUDIO_TD, "text-right tabular-nums")}>{p.berries ? `+${p.berries}` : "—"}</td>
                <td className={cn(STUDIO_TD, "max-w-[220px] truncate")}>{prizes(p) || "—"}</td>
              </tr>
            ))}
          </tbody>
        </StudioTable>
      ) : (
        <StudioCard className="divide-y divide-st-border-soft">
          {shown.map((p) => (
            <div key={p.id} className="flex flex-col gap-2 p-4" onClick={() => setPerson(p.id)}>
              <div className="flex items-center justify-between gap-3">
                {who(p)}
                {p.now ? state(p) : null}
              </div>
              <p className="text-[13px] tabular-nums text-st-text">
                {[
                  `${p.free} ${p.free === 1 ? "ficha" : "fichas"}`,
                  p.played ? `jugó ${p.played}` : "",
                  p.won ? `ganó ${p.won}` : "",
                  p.best === null ? "" : `mejor: ${score(game, p.best)}`,
                  p.berries ? `+${p.berries} ฿` : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {p.prizes.length ? <p className="text-[13px] font-medium text-st-gold-ink">Ganó {prizes(p)}</p> : null}
            </div>
          ))}
        </StudioCard>
      )}

      <PersonDrawer id={person} game={game} liveId={live?.id ?? null} onClose={() => setPerson(null)} onChange={() => void load()} />
      <GiftDrawer
        open={giving}
        game={game}
        liveId={live?.id ?? null}
        liveName={live}
        onClose={() => setGiving(false)}
        onDone={(text) => {
          setGiving(false);
          setNotice(text);
          void load();
        }}
      />
    </StudioPage>
  );
}
