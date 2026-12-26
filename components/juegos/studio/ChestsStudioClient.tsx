"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Copy, Eye, Gamepad2, Gift, MonitorPlay, Power, RotateCcw, Send, SlidersHorizontal, Trash2, Volume2, VolumeX, X } from "lucide-react";
import { GiftDrawer } from "@/components/juegos/studio/GiftDrawer";
import { PrizePicker } from "@/components/juegos/studio/PrizePicker";
import { SettingsDrawer } from "@/components/juegos/studio/SettingsDrawer";
import { TablesView, type CallTarget } from "@/components/juegos/studio/TablesView";
import { callMessage, chestApi, codeMessage, errorText, handle, liveLabel, score, sinceLabel } from "@/components/juegos/studio/shared";
import { Avatar } from "@/components/live-stream/ui";
import { useIsDesktopNow } from "@/components/oh/useMedia";
import { extensionCanMessage, extensionVersion, sendPalmstreetMessage } from "@/components/shipping/extensionBridge";
import {
  StudioAlerts,
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioEmpty,
  StudioIconButton,
  StudioPage,
  StudioSegmented,
  StudioSelect,
  StudioStatStrip,
  StudioTable,
  StudioToolbar,
  STUDIO_TD,
  STUDIO_TH,
  STUDIO_TR,
} from "@/components/studio/ui";
import type { ChestBoard, ChestPerson, OwnerChestPlay } from "@/lib/chests";
import { GAMES, GAME_KEYS, demoHref, isPlayingNow, isTableGame, watchHref, type GameKey } from "@/lib/chests/rules";
import { customerHref } from "@/lib/customers/links";
import { cn } from "@/lib/utils";

/**
 * Studio → Juegos (dueño 2026-12-25): la tabla de UN juego en UN live, ver cada partida en vivo o repetida (el mismo juego, al
 * lado), dar partidas extra o de desempate, qué juego dan las compras y sus ajustes. Las cartas de premio: PrizesClient.
 */

const POLL_MS = 4000;
type Screen = { title: string; src: string };

export default function ChestsStudioClient() {
  const [board, setBoard] = useState<ChestBoard | null>(null);
  const [liveId, setLiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<"gift" | "settings" | null>(null);
  const [screen, setScreen] = useState<Screen | null>(null);
  const [busy, setBusy] = useState(false);
  const [prizing, setPrizing] = useState(false);
  /** Lo que eligió el dueño; null = lo que diga el servidor (el juego de las compras, el live al aire). */
  const wanted = useRef<{ live: string | null; game: GameKey | null }>({ live: null, game: null });
  const desktop = useIsDesktopNow();

  const load = useCallback(async () => {
    const asked = wanted.current;
    try {
      const query = new URLSearchParams();
      if (asked.live) query.set("live", asked.live);
      if (asked.game) query.set("game", asked.game);
      const next = await chestApi<ChestBoard>(`?${query}`);
      // Cambió de live o de juego mientras llegaba: esta respuesta ya no es la que pidió.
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

  const pickLive = (id: string) => {
    wanted.current = { ...wanted.current, live: id };
    setLiveId(id);
    setScreen(null);
    void load();
  };

  const pickGame = (game: GameKey) => {
    wanted.current = { live: null, game };
    setLiveId(null);
    setScreen(null);
    void load();
  };

  const act = async (run: () => Promise<string | null>) => {
    setBusy(true);
    setNotice(null);
    try {
      setNotice(await run());
      setError(null);
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (!board) return <StudioPage>{error ? <StudioBanner tone="danger">{error}</StudioBanner> : <div className="h-40 animate-pulse rounded-st-lg bg-st-muted" />}</StudioPage>;

  const { settings, game, rows, tied, winner } = board;
  const gameName = GAMES[game].name.es;
  /** Las compras dan partida de ESTE juego. */
  const on = settings.enabled && settings.game === game;
  const personOf = new Map(board.people.map((p) => [p.id, p]));
  const nameOf = (row: ChestBoard["rows"][number]) => handle(personOf.get(row.customerId), row.plays);
  const plays = rows.flatMap((row) => row.plays);
  const now = plays.filter((p) => isPlayingNow(p, board.serverNow));
  const leader = rows.find((row) => row.place === 1 && (row.best ?? 0) > 0);
  // Con un desempate ya dado y sin jugar no se ofrece otro.
  const tieOpen = tied.length > 0 && tied.every((row) => !row.pending);

  const onAir = board.onAir;
  const obs = (change: { playId?: number | null; tableId?: number; auto?: boolean; sound?: boolean }, done: string | null = null) =>
    void act(async () => {
      await chestApi("", { op: "obs", ...change });
      return done;
    });

  const send = async (play: OwnerChestPlay, person: ChestPerson | undefined, name: string) => {
    const text = codeMessage(play, name);
    if (person?.palmstreet && extensionCanMessage(extensionVersion()) && (await sendPalmstreetMessage({ ...person.palmstreet, text }))) {
      return `Se abrió el chat de ${name} con el mensaje escrito: revísalo y presiona Enter.`;
    }
    await navigator.clipboard.writeText(text);
    return `Mensaje para ${name} copiado: pégalo en su chat.`;
  };

  const call = async (target: CallTarget) => {
    const text = callMessage(game, target.name, target.code);
    if (target.palmstreet && extensionCanMessage(extensionVersion()) && (await sendPalmstreetMessage({ ...target.palmstreet, text }))) {
      return `Se abrió el chat de @${target.name} con el mensaje escrito: revísalo y presiona Enter.`;
    }
    await navigator.clipboard.writeText(text);
    return `Mensaje para @${target.name} copiado: pégalo en su chat.`;
  };
  const table = isTableGame(game);
  const showing = Boolean(onAir?.playId || onAir?.tableId);
  const winnerPlay = winner?.plays.find((p) => p.status === "DONE" && p.keys === winner.best);

  // Las piezas de cada persona: las mismas en la tabla (escritorio) y en la lista (celular).
  type Row = ChestBoard["rows"][number];
  const placeCls = (row: Row) => cn("font-semibold tabular-nums", row.place === 1 ? "text-st-gold-ink" : "text-st-subtle");
  const tiebreaks = (row: Row) =>
    row.tiebreaks.length ? <span className="text-xs text-st-subtle">Desempate: {row.tiebreaks.map((n) => n ?? "sin jugar").join(", ")}</span> : null;
  const who = (row: Row) => {
    const person = personOf.get(row.customerId);
    const name = nameOf(row);
    return (
      <div className="flex min-w-0 items-center gap-2.5">
        <Avatar url={person?.avatarUrl ?? null} name={name.slice(1)} size={30} />
        <div className="flex min-w-0 flex-col">
          <Link href={customerHref(row.customerId)} className="truncate font-medium text-st-ink hover:underline">
            {name}
          </Link>
          <span className="text-xs text-st-subtle">{person?.hasAccount ? "Le sale en su perfil" : "Sin cuenta: mándale su código"}</span>
        </div>
      </div>
    );
  };
  const playLines = (row: Row) => {
    const person = personOf.get(row.customerId);
    const name = nameOf(row);
    return (
      <div className="flex flex-col gap-1.5">
        {row.plays.map((play) => (
          <PlayLine
            key={play.id}
            play={play}
            live={isPlayingNow(play, board.serverNow)}
            watching={screen?.src === watchHref(play)}
            busy={busy}
            inObs={onAir ? onAir.playId === play.id : null}
            onObs={() => (onAir?.playId === play.id ? obs({ playId: null }) : obs({ playId: play.id }))}
            onWatch={() => setScreen({ title: name, src: watchHref(play) })}
            onSend={() => void act(() => send(play, person, name))}
            onCopy={() =>
              void act(async () => {
                await navigator.clipboard.writeText(codeMessage(play, name));
                return `Mensaje para ${name} copiado.`;
              })
            }
            onRemove={() =>
              void act(async () => {
                await chestApi("", { op: "remove", id: play.id });
                return `Se quitó la partida de ${name}.`;
              })
            }
          />
        ))}
      </div>
    );
  };

  return (
    <StudioPage>
      <StudioToolbar
        className="max-sm:flex-col max-sm:items-stretch"
        left={
          <>
            <StudioSegmented value={game} onChange={pickGame} options={GAME_KEYS.map((value) => ({ value, label: GAMES[value].name.es }))} />
            {board.lives.length ? (
            <StudioSelect aria-label="Live" value={liveId ?? board.liveId ?? ""} onChange={(e) => pickLive(e.target.value)} className="w-full sm:w-auto sm:min-w-[190px]">
              {board.lives.map((live) => (
                <option key={live.id} value={live.id}>
                  {liveLabel(live)}
                  {live.plays ? ` (${live.plays})` : ""}
                </option>
              ))}
            </StudioSelect>
            ) : null}
          </>
        }
        right={
          <>
            <StudioButton onClick={() => setDrawer("settings")}>
              <SlidersHorizontal className="h-4 w-4" /> Ajustes
            </StudioButton>
            <StudioButton onClick={() => setDrawer("gift")} disabled={!on && table}>
              <Gift className="h-4 w-4" /> Dar fichas
            </StudioButton>
          </>
        }
      />

      <StudioAlerts
        alerts={[
          ...(error ? [{ key: "error", tone: "danger" as const, content: error }] : []),
          ...(winner && !table
            ? [
                {
                  key: "winner",
                  tone: "success" as const,
                  content: <b>Ganó {nameOf(winner)} con {score(game, winner.best ?? 0)}.</b>,
                  action: winnerPlay ? (
                    <StudioButton size="sm" disabled={busy} onClick={() => setPrizing(true)}>
                      <Gift className="h-3.5 w-3.5" /> Darle un premio
                    </StudioButton>
                  ) : undefined,
                },
              ]
            : []),
          ...(tieOpen && !table
            ? [
                {
                  key: "tie",
                  tone: "warning" as const,
                  content: `Empate en primer lugar con ${score(game, tied[0].best ?? 0)}: ${tied.map(nameOf).join(", ")}.`,
                  action: (
                    <StudioButton
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        void act(async () => {
                          await chestApi("", { op: "gift", game, source: "tiebreak", liveId: board.liveId, customerIds: tied.map((row) => row.customerId) });
                          return "Listo: cada quien tiene su partida de desempate. Mándales su código desde la tabla.";
                        })
                      }
                    >
                      Dar desempate
                    </StudioButton>
                  ),
                },
              ]
            : []),
          ...(game === "tren" && !board.stock.some((g) => g.free.length || g.held)
            ? [
                {
                  key: "prizes",
                  tone: "neutral" as const,
                  content: "Sin premios la vía dorada no sale: solo se juntan berries.",
                  action: (
                    <Link href="/studio/juegos/cartas" className="font-semibold text-st-ink underline underline-offset-2">
                      Elegir premios
                    </Link>
                  ),
                },
              ]
            : []),
        ]}
      />
      <StudioCard className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
        <div className="flex min-w-[200px] flex-1 items-center gap-3">
          <Power className={cn("h-5 w-5 shrink-0", on ? "text-st-ok-ink" : "text-st-subtle")} />
          <div className="flex min-w-0 flex-col">
            <span className="flex items-center gap-2 text-sm font-semibold text-st-ink">
              {on ? "Juego abierto" : "Abrir"}: «{gameName}»
              <StudioBadge tone={on ? "success" : "neutral"}>{on ? "Prendido" : "Apagado"}</StudioBadge>
            </span>
            <span className="text-xs text-st-subtle">
              {on && settings.enabledAt
                ? `Cada sobre de «${settings.productMatch}» da 1 ficha, desde ${sinceLabel(settings.enabledAt)}`
                : settings.enabled
                  ? `Ahorita está abierto «${GAMES[settings.game].name.es}». Si prendes este, las fichas sin usar pasan a este.`
                  : `Al prenderlo, las compras nuevas de «${settings.productMatch}» dan ficha.`}
            </span>
          </div>
        </div>
        <StudioButton
          variant={on ? "secondary" : "primary"}
          disabled={busy}
          onClick={() =>
            void act(async () => {
              await chestApi("", { op: "settings", enabled: !on, ...(on ? {} : { game }) });
              return on ? "Apagado: las compras ya no dan ficha. Las que ya tienen siguen sirviendo." : null;
            })
          }
        >
          {on ? "Apagar" : "Prender"}
        </StudioButton>
      </StudioCard>
      {onAir ? (
        <StudioCard className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
          <div className="flex min-w-[200px] flex-1 items-center gap-3">
            <MonitorPlay className={cn("h-5 w-5 shrink-0", showing ? "text-st-live-ink" : "text-st-subtle")} />
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-semibold text-st-ink">{onAir.playId ? `En OBS: partida de @${onAir.name}` : onAir.tableId ? "En OBS: la mesa" : "En OBS: nada"}</span>
              <span className="text-xs text-st-subtle">
                {onAir.auto ? (table ? "Cada mesa sale sola al llamarla y se quita después del podio." : "Cada partida sale sola al empezar; si juegan varios, una tras otra.") : `Ponla tú con el botón de pantalla de cada ${table ? "mesa" : "partida"}.`}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {showing ? (
              <StudioButton size="sm" onClick={() => obs({ playId: null })} disabled={busy}>
                <X className="h-3.5 w-3.5" /> Quitar
              </StudioButton>
            ) : null}
            <StudioIconButton label={onAir.sound ? "Quitar sonido en OBS" : "Poner sonido en OBS"} onClick={() => obs({ sound: !onAir.sound })} disabled={busy}>
              {onAir.sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </StudioIconButton>
            <StudioSegmented
              value={onAir.auto ? "auto" : "manual"}
              onChange={(v) => obs({ auto: v === "auto" })}
              options={[
                { value: "manual", label: "A mano" },
                { value: "auto", label: "Sale sola" },
              ]}
            />
          </div>
        </StudioCard>
      ) : null}
      {notice ? (
        <StudioBanner tone="success" onDismiss={() => setNotice(null)}>
          {notice}
        </StudioBanner>
      ) : null}

      <div className={cn("grid items-start gap-[18px]", screen && "lg:grid-cols-[minmax(0,1fr)_360px]")}>
        <div className="flex min-w-0 flex-col gap-[18px]">
          {board.tables ? (
            <TablesView
              board={board}
              tables={board.tables}
              busy={busy}
              act={act}
              onAirTable={onAir ? onAir.tableId : undefined}
              onObs={(tableId) => (tableId ? obs({ tableId }) : obs({ playId: null }))}
              onWatch={(title, src) => setScreen({ title, src })}
              onCall={(target) => void act(() => call(target))}
            />
          ) : rows.length ? (
            <>
              <StudioStatStrip
                items={[
                  { label: winner ? "Ganó" : "Va ganando", value: leader ? (tied.length ? "Empate" : nameOf(leader)) : "Nadie todavía", sub: leader ? score(game, leader.best ?? 0) : undefined, tone: leader ? "gold" : undefined },
                  { label: "Partidas", value: plays.length, sub: board.pending ? `${board.pending} sin terminar` : "Todas jugadas" },
                  { label: "Jugando ahora", value: now.length, tone: now.length ? "live" : undefined },
                ]}
              />
              {desktop ? (
                <StudioTable minWidth={680}>
                  <thead>
                    <tr>
                      <th className={cn(STUDIO_TH, "w-14")}>Lugar</th>
                      <th className={STUDIO_TH}>Persona</th>
                      <th className={STUDIO_TH}>{game === "tren" ? "Berries" : "Cofres"}</th>
                      <th className={STUDIO_TH}>Partidas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.customerId} className={STUDIO_TR}>
                        <td className={cn(STUDIO_TD, "text-base", placeCls(row))}>{row.place ?? "—"}</td>
                        <td className={STUDIO_TD}>{who(row)}</td>
                        <td className={STUDIO_TD}>
                          <div className="flex flex-col">
                            <span className="text-base font-semibold tabular-nums text-st-ink">{row.best?.toLocaleString("es-MX") ?? "—"}</span>
                            {tiebreaks(row)}
                          </div>
                        </td>
                        <td className={STUDIO_TD}>{playLines(row)}</td>
                      </tr>
                    ))}
                  </tbody>
                </StudioTable>
              ) : (
                <StudioCard className="divide-y divide-st-border-soft">
                  {rows.map((row) => (
                    <div key={row.customerId} className="flex flex-col gap-3 p-4">
                      <div className="flex items-center gap-3">
                        <span className={cn("w-5 shrink-0 text-lg", placeCls(row))}>{row.place ?? "—"}</span>
                        <div className="min-w-0 flex-1">{who(row)}</div>
                        <div className="flex shrink-0 flex-col items-end">
                          <span className="font-semibold tabular-nums text-st-ink">{row.best === null ? "—" : score(game, row.best)}</span>
                          {tiebreaks(row)}
                        </div>
                      </div>
                      {playLines(row)}
                    </div>
                  ))}
                </StudioCard>
              )}
            </>
          ) : (
            <StudioCard>
              <StudioEmpty
                icon={Gamepad2}
                title={board.liveId ? "Nadie tiene partida en este live" : "Todavía no hay partidas de este juego"}
                description={on ? "Cuando alguien compre el producto del juego, sale aquí solo." : "Préndelo arriba o dale una partida a quien quieras."}
              />
            </StudioCard>
          )}
        </div>
        {screen ? <Phone screen={screen} onClose={() => setScreen(null)} /> : null}
      </div>

      <PrizePicker
        title={prizing && winner ? `Premio para ${nameOf(winner)}` : null}
        stock={board.stock}
        busy={busy}
        onClose={() => setPrizing(false)}
        onPick={(prizeId) => {
          setPrizing(false);
          void act(async () => {
            await chestApi("", { op: "prize_give", prizeId, playId: winnerPlay!.id });
            return "Listo: ya está en Pedidos → Empaque a su nombre.";
          });
        }}
      />
      <GiftDrawer
        open={drawer === "gift"}
        game={game}
        liveId={board.liveId}
        liveName={board.lives.find((l) => l.id === board.liveId) ?? null}
        onClose={() => setDrawer(null)}
        onDone={(text) => {
          setDrawer(null);
          setNotice(text);
          void load();
        }}
      />
      <SettingsDrawer
        open={drawer === "settings"}
        game={game}
        settings={settings}
        onClose={() => setDrawer(null)}
        onSaved={() => void load()}
        onTry={(tried) => {
          setDrawer(null);
          setScreen({ title: "Prueba (no se guarda)", src: demoHref(game, tried.model, tried.prizeLevel) });
        }}
      />
    </StudioPage>
  );
}

const SOURCE = { purchase: null, extra: "Regalo", tiebreak: "Desempate" } as const;

function PlayLine({
  play,
  live,
  watching,
  busy,
  inObs,
  onObs,
  onWatch,
  onSend,
  onCopy,
  onRemove,
}: {
  play: OwnerChestPlay;
  live: boolean;
  watching: boolean;
  busy: boolean;
  /** Se ve en OBS ahora; null = no hay overlay configurado. */
  inObs: boolean | null;
  onObs: () => void;
  onWatch: () => void;
  onSend: () => void;
  onCopy: () => void;
  onRemove: () => void;
}) {
  const source = SOURCE[play.source];
  const ready = play.status === "READY";
  return (
    // En celular los botones van a la derecha, en columna; en la tabla, pegados a su partida.
    <div className="flex items-center justify-between gap-2 text-sm md:justify-start md:gap-1.5">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        {source ? <StudioBadge tone="gold">{source}</StudioBadge> : null}
        {ready ? (
          <StudioBadge tone="neutral">Sin jugar</StudioBadge>
        ) : (
          <>
            {live ? <StudioBadge tone="live">Jugando</StudioBadge> : play.status === "PLAYING" ? <StudioBadge tone="warning">A medias</StudioBadge> : null}
            <span className="tabular-nums text-st-text">{score(play.game, play.keys)}</span>
            {play.prize ? <StudioBadge tone="gold">Ganó {play.prize.code}</StudioBadge> : null}
          </>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-0.5 md:gap-1.5">
        {ready ? (
          <>
            <StudioButton size="sm" onClick={onSend} disabled={busy}>
              <Send className="h-3.5 w-3.5" /> Mandar <span className="max-md:sr-only">código</span>
            </StudioButton>
            <StudioIconButton label="Copiar mensaje" onClick={onCopy} disabled={busy}>
              <Copy className="h-4 w-4" />
            </StudioIconButton>
            {play.source !== "purchase" ? (
              <StudioIconButton label="Quitar partida" variant="danger-ghost" onClick={onRemove} disabled={busy}>
                <Trash2 className="h-4 w-4" />
              </StudioIconButton>
            ) : null}
          </>
        ) : (
          <StudioButton size="sm" variant={watching ? "gold" : "secondary"} onClick={onWatch}>
            {play.status === "DONE" ? <RotateCcw className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {play.status === "DONE" ? "Repetición" : "Ver en vivo"}
          </StudioButton>
        )}
        {inObs !== null ? (
          <StudioIconButton label={inObs ? "Quitar de OBS" : "Poner en OBS"} variant={inObs ? "gold" : "ghost"} onClick={onObs} disabled={busy}>
            <MonitorPlay className="h-4 w-4" />
          </StudioIconButton>
        ) : null}
      </div>
    </div>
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
