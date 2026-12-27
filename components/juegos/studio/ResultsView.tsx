"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Eye, Gift, MonitorPlay, RotateCcw, Trophy, X } from "lucide-react";
import { PersonDrawer } from "@/components/juegos/studio/PersonDrawer";
import { PrizePicker } from "@/components/juegos/studio/PrizePicker";
import { chestApi, errorText, handle, liveLabel, score } from "@/components/juegos/studio/shared";
import { Avatar } from "@/components/live-stream/ui";
import { useIsDesktopNow } from "@/components/oh/useMedia";
import { STUDIO_TD, STUDIO_TH, STUDIO_TR, StudioAlerts, StudioBadge, StudioBanner, StudioButton, StudioCard, StudioEmpty, StudioIconButton, StudioSelect, StudioTable } from "@/components/studio/ui";
import type { ChestBoard, OwnerChestPlay } from "@/lib/chests";
import type { PrizeGroup } from "@/lib/chests/prizes";
import { isPlayingNow, isTableGame, watchHref, type GameKey } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

const POLL_MS = 5000;
type Screen = { title: string; src: string };
type Row = ChestBoard["rows"][number];

/** Cómo quedó un juego en un live: la tabla, las repeticiones y, en los de una persona, quién va ganando y el desempate. */
export function ResultsView({ game }: { game: GameKey }) {
  const [board, setBoard] = useState<ChestBoard | null>(null);
  const [live, setLive] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [screen, setScreen] = useState<Screen | null>(null);
  const [person, setPerson] = useState<number | null>(null);
  const [stock, setStock] = useState<PrizeGroup[] | null>(null);
  const desktop = useIsDesktopNow();
  const wanted = useRef(live);
  wanted.current = live;

  const load = useCallback(async () => {
    const params = new URLSearchParams({ game });
    if (live) params.set("live", live);
    try {
      const next = await chestApi<ChestBoard>(`?${params}`);
      if (wanted.current !== live) return;
      setBoard(next);
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, [game, live]);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => document.visibilityState === "visible" && void load(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [load]);
  const act = async (body: Record<string, unknown>, done: string | null) => {
    setBusy(true);
    try {
      await chestApi("", body);
      setNotice(done);
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (!board) return error ? <StudioBanner tone="danger">{error}</StudioBanner> : <div className="h-40 animate-pulse rounded-st-lg bg-st-muted" />;
  const table = isTableGame(game);
  const { tied, winner, onAir } = board;
  const personOf = new Map(board.people.map((p) => [p.id, p]));
  const nameOf = (row: Row) => handle(personOf.get(row.customerId), row.plays);
  const winnerPlay = winner?.plays.find((p) => p.status === "DONE" && p.keys === winner.best);
  const now = board.liveId === board.currentLiveId;
  const sum = (row: Row, of: (p: OwnerChestPlay) => number) => row.plays.reduce((total, p) => total + of(p), 0);
  const won = (row: Row) => sum(row, (p) => Number(p.place === 1));
  // En los de mesa manda quién ganó más; en los de una persona, su mejor partida.
  const rows = table ? [...board.rows].sort((a, b) => won(b) - won(a) || sum(b, (p) => p.berries) - sum(a, (p) => p.berries) || b.plays.length - a.plays.length) : board.rows;

  const who = (row: Row) => (
    <button type="button" onClick={() => setPerson(row.customerId)} className="flex min-w-0 items-center gap-2.5 text-left">
      <Avatar url={personOf.get(row.customerId)?.avatarUrl ?? null} name={nameOf(row).slice(1)} size={30} />
      <span className="truncate font-medium text-st-ink hover:underline">{nameOf(row)}</span>
    </button>
  );
  const plays = (row: Row) => (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
      {row.plays.map((play) => {
        const src = watchHref(play);
        const inObs = onAir?.playId === play.id;
        return (
          <span key={play.id} className="flex items-center gap-1.5">
            {play.source === "tiebreak" ? <StudioBadge tone="gold">Desempate</StudioBadge> : play.source === "link" ? <StudioBadge>Link</StudioBadge> : play.source === "gift" ? <StudioBadge>Regalo</StudioBadge> : null}
            {isPlayingNow(play, board.serverNow) ? <StudioBadge tone="live">Jugando</StudioBadge> : null}
            <span className="whitespace-nowrap text-[13px] tabular-nums text-st-text">{score(game, play.keys)}</span>
            {play.prize ? <StudioBadge tone="gold">Ganó {play.prize.code || play.prize.name}</StudioBadge> : null}
            <StudioIconButton label={play.status === "DONE" ? "Ver la repetición" : "Ver en vivo"} active={screen?.src === src} onClick={() => setScreen({ title: nameOf(row), src })}>
              {play.status === "DONE" ? <RotateCcw className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </StudioIconButton>
            {onAir ? (
              <StudioIconButton label={inObs ? "Quitar de OBS" : "Poner en OBS"} active={inObs} disabled={busy} onClick={() => void act({ op: "obs", playId: inObs ? null : play.id }, null)}>
                <MonitorPlay className="h-4 w-4" />
              </StudioIconButton>
            ) : null}
          </span>
        );
      })}
    </div>
  );
  const numbers = (row: Row) => (table ? [won(row), row.plays.length, sum(row, (p) => p.berries)] : [row.best, null, sum(row, (p) => p.berries)]);

  return (
    <>
      {board.lives.length ? (
        <StudioSelect
          aria-label="Live"
          value={live ?? board.liveId ?? ""}
          onChange={(e) => {
            setLive(e.target.value);
            setScreen(null);
          }}
          className="w-full sm:w-60"
        >
          {board.lives.map((l) => (
            <option key={l.id} value={l.id}>
              {liveLabel(l)}
              {l.plays ? ` (${l.plays})` : ""}
            </option>
          ))}
        </StudioSelect>
      ) : null}
      <StudioAlerts
        alerts={[
          ...(error ? [{ key: "error", tone: "danger" as const, content: error }] : []),
          ...(!table && winner && winnerPlay
            ? [
                {
                  key: "winner",
                  tone: "success" as const,
                  content: `${now ? "Va ganando" : "Ganó"} ${nameOf(winner)} con ${score(game, winner.best ?? 0)}.`,
                  action: (
                    <StudioButton size="sm" disabled={busy} onClick={() => void chestApi<{ stock: PrizeGroup[] }>("?prizes=1").then((next) => setStock(next.stock), (e) => setError(errorText(e)))}>
                      <Gift className="h-3.5 w-3.5" /> Darle un premio
                    </StudioButton>
                  ),
                },
              ]
            : []),
          ...(!table && tied.length
            ? [
                {
                  key: "tie",
                  tone: "warning" as const,
                  content: `Empate en primer lugar con ${score(game, tied[0].best ?? 0)}: ${tied.map(nameOf).join(", ")}.`,
                  action: now ? (
                    <StudioButton size="sm" disabled={busy} onClick={() => void act({ op: "tiebreak", game, people: tied.map((row) => row.customerId) }, "Listo: el desempate ya está en la Sala, uno por uno. No gasta ficha.")}>
                      Hacer desempate
                    </StudioButton>
                  ) : undefined,
                },
              ]
            : []),
        ]}
      />
      {notice ? (
        <StudioBanner tone="success" onDismiss={() => setNotice(null)}>
          {notice}
        </StudioBanner>
      ) : null}

      <div className={cn("grid items-start gap-[18px]", screen && "lg:grid-cols-[minmax(0,1fr)_360px]")}>
        {!rows.length ? (
          <StudioCard>
            <StudioEmpty icon={Trophy} title="Nadie lo ha jugado en este live" />
          </StudioCard>
        ) : desktop ? (
          <StudioTable minWidth={table ? 520 : 640}>
            <thead>
              <tr>
                <th className={cn(STUDIO_TH, "w-14")}>Lugar</th>
                <th className={STUDIO_TH}>Persona</th>
                {(table ? ["Ganó", "Jugó", "Berries"] : ["Su mejor", "Berries"]).map((label) => (
                  <th key={label} className={cn(STUDIO_TH, "text-right")}>
                    {label}
                  </th>
                ))}
                {table ? null : <th className={STUDIO_TH}>Partidas</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => {
                const place = table ? i + 1 : row.place;
                return (
                  <tr key={row.customerId} className={STUDIO_TR}>
                    <td className={cn(STUDIO_TD, "text-base font-semibold tabular-nums", place === 1 ? "text-st-gold-ink" : "text-st-subtle")}>{place ?? "—"}</td>
                    <td className={STUDIO_TD}>{who(row)}</td>
                    {numbers(row).map((n, k) =>
                      !table && k === 1 ? null : (
                        <td key={k} className={cn(STUDIO_TD, "text-right tabular-nums", k === 0 ? "font-semibold text-st-ink" : "text-st-text")}>
                          {n?.toLocaleString("es-MX") ?? "—"}
                        </td>
                      ),
                    )}
                    {table ? null : <td className={STUDIO_TD}>{plays(row)}</td>}
                  </tr>
                );
              })}
            </tbody>
          </StudioTable>
        ) : (
          <StudioCard className="divide-y divide-st-border-soft">
            {rows.map((row, i) => {
              const place = table ? i + 1 : row.place;
              return (
                <div key={row.customerId} className="flex flex-col gap-2 p-4">
                  <div className="flex items-center gap-3">
                    <span className={cn("w-5 shrink-0 text-lg font-semibold tabular-nums", place === 1 ? "text-st-gold-ink" : "text-st-subtle")}>{place ?? "—"}</span>
                    <div className="min-w-0 flex-1">{who(row)}</div>
                    <span className="shrink-0 text-[13px] tabular-nums text-st-text">{table ? `Ganó ${won(row)} de ${row.plays.length}` : row.best === null ? "—" : score(game, row.best)}</span>
                  </div>
                  {table ? null : plays(row)}
                </div>
              );
            })}
          </StudioCard>
        )}
        {screen ? <Phone screen={screen} onClose={() => setScreen(null)} /> : null}
      </div>

      <PersonDrawer id={person} onClose={() => setPerson(null)} onChange={() => void load()} />
      <PrizePicker
        title={stock && winner ? `Premio para ${nameOf(winner)}` : null}
        stock={stock ?? []}
        busy={busy}
        onClose={() => setStock(null)}
        onPick={(prizeId) => {
          setStock(null);
          if (winnerPlay) void act({ op: "prize_give", prizeId, playId: winnerPlay.id }, "Listo: ya está en Pedidos → Empaque a su nombre.");
        }}
      />
    </>
  );
}

/** El juego, al lado de la tabla (en celular, a pantalla completa). */
function Phone({ screen, onClose }: { screen: Screen; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-st-surface lg:sticky lg:inset-auto lg:top-4 lg:z-auto lg:overflow-hidden lg:rounded-st-lg lg:border lg:border-st-border">
      <div className="flex items-center justify-between gap-2 border-b border-st-border-soft py-2 pl-4 pr-2">
        <span className="truncate text-sm font-semibold text-st-ink">{screen.title}</span>
        <StudioIconButton label="Cerrar" onClick={onClose}>
          <X className="h-4 w-4" />
        </StudioIconButton>
      </div>
      {/* `key`: cambiar solo lo que va después del # no recarga el iframe. */}
      <iframe key={screen.src} src={screen.src} title={`Juego: ${screen.title}`} allow="autoplay" className="min-h-0 w-full flex-1 bg-black lg:h-[660px] lg:flex-none" />
    </div>
  );
}
