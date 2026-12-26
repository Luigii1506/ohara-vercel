"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Copy, Eye, Gamepad2, Gift, Megaphone, MonitorPlay, Power, RotateCcw, Send, Trash2, X } from "lucide-react";
import { GiftDrawer } from "@/components/juegos/studio/GiftDrawer";
import { PersonDrawer } from "@/components/juegos/studio/PersonDrawer";
import { PrizePicker } from "@/components/juegos/studio/PrizePicker";
import { TablesView, type CallTarget } from "@/components/juegos/studio/TablesView";
import { callMessage, chestApi, codeMessage, errorText, handle, liveLabel, messagePerson, score, sinceLabel, type Done } from "@/components/juegos/studio/shared";
import { Avatar } from "@/components/live-stream/ui";
import { useIsDesktopNow } from "@/components/oh/useMedia";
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
import { GAMES, GAME_KEYS, isPlayingNow, isTableGame, watchHref, type GameKey } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/**
 * Studio → Juegos → Jugar (dueño 2026-12-25): lo que se usa DURANTE el live. Prender el juego (las compras dan ficha), las tandas de
 * 4 (TablesView) o la tabla de los juegos de una persona, ver cada partida y dar fichas. Lo que se deja listo antes va en las otras
 * pestañas: RulesClient (reglas), StageClient (cómo se ve en OBS) y PrizesClient (premios).
 */

/** Con una tanda abierta se mira más seguido: quién entró y cómo va. */
const POLL_MS = 4000;
const FAST_POLL_MS = 1500;
type Screen = { title: string; src: string };

export default function ChestsStudioClient() {
  const [board, setBoard] = useState<ChestBoard | null>(null);
  const [liveId, setLiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Done>(null);
  const [drawer, setDrawer] = useState<"gift" | null>(null);
  const [screen, setScreen] = useState<Screen | null>(null);
  const [busy, setBusy] = useState(false);
  const [prizing, setPrizing] = useState(false);
  /** De quién se ve todo (PersonDrawer). */
  const [person, setPerson] = useState<number | null>(null);
  /** Lo que eligió el dueño; null = lo que diga el servidor (el juego de las compras, el live al aire). */
  const wanted = useRef<{ live: string | null; game: GameKey | null }>({ live: null, game: null });
  const desktop = useIsDesktopNow();
  const [sent, markSent] = useSent(board?.liveId ?? null);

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
  useEffect(() => void load(), [load]);
  const open = board?.tables?.tables.some((t) => t.status !== "DONE") ?? false;
  useEffect(() => {
    const timer = window.setInterval(() => document.visibilityState === "visible" && void load(), open ? FAST_POLL_MS : POLL_MS);
    return () => window.clearInterval(timer);
  }, [load, open]);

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

  const act = async (run: () => Promise<Done>) => {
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
  const obs = (change: { playId?: number | null; tableId?: number }) =>
    void act(async () => {
      await chestApi("", { op: "obs", ...change });
      return null;
    });

  const send = (play: OwnerChestPlay, person: ChestPerson | undefined, name: string) => messagePerson(person?.palmstreet, name.slice(1), codeMessage(play, name));
  const call = (target: CallTarget) => messagePerson(target.palmstreet, target.name, callMessage(game, target.name, target.code));
  const table = isTableGame(game);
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
          <button type="button" onClick={() => setPerson(row.customerId)} className="truncate text-left font-medium text-st-ink hover:underline">
            {name}
          </button>
          <span className="text-xs text-st-subtle">{person?.hasAccount ? "Le sale en su perfil" : person?.byChat ? "Entró por el chat" : "Sin cuenta: mándale su código"}</span>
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
        className="max-sm:flex-col max-sm:flex-nowrap max-sm:items-stretch"
        left={
          <>
            <StudioSegmented className="max-w-full overflow-x-auto" value={game} onChange={pickGame} options={GAME_KEYS.map((value) => ({ value, label: GAMES[value].name.es }))} />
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
          <StudioButton onClick={() => setDrawer("gift")} title="No hace falta prender el juego: las fichas regaladas se juegan a cualquier hora">
            <Gift className="h-4 w-4" /> Dar fichas
          </StudioButton>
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
              {on ? "Registrando compras" : `Abrir «${gameName}»`}
              <StudioBadge tone={on ? "success" : "neutral"}>{on ? "Prendido" : "Apagado"}</StudioBadge>
            </span>
            <span className="text-xs text-st-subtle">
              {on && settings.enabledAt
                ? `Cada sobre de «${settings.productMatch}» da 1 ficha y forma a la persona, desde ${sinceLabel(settings.enabledAt)}`
                : settings.enabled
                  ? `Ahorita está abierto «${GAMES[settings.game].name.es}». Si prendes este, las fichas de compra sin usar pasan a este.`
                  : `Solo para las compras: al prenderlo, cada sobre de «${settings.productMatch}» da ficha. Regalar fichas o links no lo necesita.`}
            </span>
          </div>
        </div>
        <StudioButton
          variant={on ? "secondary" : "primary"}
          className="h-12 px-6 text-base max-sm:w-full"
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
        {board.notice ? (
          <NoticeRow
            notice={board.notice}
            busy={busy}
            table={table}
            onChange={(change) =>
              void act(async () => {
                await chestApi("", { op: "notice", ...change });
                return null;
              })
            }
          />
        ) : null}
      </StudioCard>
      {notice ? (
        <StudioBanner
          tone="success"
          onDismiss={() => setNotice(null)}
          action={
            typeof notice === "string" ? undefined : (
              <StudioButton
                size="sm"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    await chestApi("", { op: "restore", ids: notice.undo });
                    return "Listo: ya tiene sus fichas de regreso y está en la fila.";
                  })
                }
              >
                Deshacer
              </StudioButton>
            )
          }
        >
          {typeof notice === "string" ? notice : notice.text}
        </StudioBanner>
      ) : null}

      <div className={cn("grid items-start gap-[18px]", screen && "lg:grid-cols-[minmax(0,1fr)_360px]")}>
        <div className="flex min-w-0 flex-col gap-[18px]">
          {board.tables ? (
            <TablesView
              board={board}
              tables={board.tables}
              on={on}
              busy={busy}
              act={act}
              onAirTable={onAir ? onAir.tableId : undefined}
              onObs={(tableId) => (tableId ? obs({ tableId }) : obs({ playId: null }))}
              onWatch={(title, src) => setScreen({ title, src })}
              sent={sent}
              onPerson={setPerson}
              onCall={(target) =>
                void act(async () => {
                  const text = await call(target);
                  if (target.customerId) markSent(target.customerId);
                  return text;
                })
              }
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
      <PersonDrawer id={person} game={game} liveId={board.liveId} onClose={() => setPerson(null)} onChange={() => void load()} />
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
    </StudioPage>
  );
}

/** El aviso en grande del stream: se muestra y se quita cuando quieras (lib/chests/notice.ts). */
function NoticeRow({ notice, busy, table, onChange }: { notice: NonNullable<ChestBoard["notice"]>; busy: boolean; table: boolean; onChange: (change: { show?: boolean; auto?: boolean }) => void }) {
  return (
    <div className="-mx-4 -mb-3 flex basis-[calc(100%+2rem)] flex-wrap items-center gap-x-4 gap-y-2.5 border-t border-st-border-soft px-4 py-2.5">
      <div className="flex min-w-[200px] flex-1 items-center gap-3">
        <Megaphone className={cn("h-5 w-5 shrink-0", notice.visible ? "text-st-gold-ink" : "text-st-subtle")} />
        <div className="flex min-w-0 flex-col">
          <span className="flex items-center gap-2 text-sm font-semibold text-st-ink">
            Aviso en el stream {notice.visible ? <StudioBadge tone="gold">Se ve</StudioBadge> : null}
          </span>
          <span className="text-xs text-st-subtle">
            {notice.visible
              ? notice.people.length
                ? `«¡Les toca!» ${notice.people.map((p) => `@${p.name}`).join(", ")}. Se quita solo al empezar.`
                : "La invitación: cómo entrar a jugar desde el chat."
              : table
                ? "Con una tanda esperando dice a quién le toca; si no, invita a jugar."
                : "Invita a jugar y dice cómo entrar desde el chat."}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-2 max-sm:w-full max-sm:justify-between">
        {table ? (
          <StudioSegmented
            value={notice.auto ? "auto" : "manual"}
            onChange={(v) => !busy && onChange({ auto: v === "auto" })}
            options={[
              { value: "auto", label: "Sale solo" },
              { value: "manual", label: "Lo pongo yo" },
            ]}
          />
        ) : null}
        <StudioButton variant={notice.visible ? "gold" : "secondary"} disabled={busy} onClick={() => onChange({ show: !notice.visible })}>
          {notice.visible ? "Quitar" : "Mostrar"}
        </StudioButton>
      </div>
    </div>
  );
}

/** A quién ya le mandaste su código en este live (se recuerda en este navegador). */
function useSent(liveId: string | null) {
  const key = `ohara-juegos-mandados:${liveId}`;
  const [ids, setIds] = useState<Set<number>>(new Set());
  useEffect(() => {
    try {
      setIds(new Set(JSON.parse(localStorage.getItem(key) ?? "[]") as number[]));
    } catch {
      setIds(new Set());
    }
  }, [key]);
  const mark = (id: number) =>
    setIds((prev) => {
      const next = new Set(prev).add(id);
      try {
        for (const old of Object.keys(localStorage)) if (old.startsWith("ohara-juegos-mandados:") && old !== key) localStorage.removeItem(old);
        localStorage.setItem(key, JSON.stringify(Array.from(next)));
      } catch {
        // Sin espacio o en privado: solo no se recuerda.
      }
      return next;
    });
  return [ids, mark] as const;
}

const SOURCE = { purchase: null, extra: "Regalo", tiebreak: "Desempate", link: "Link" } as const;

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
