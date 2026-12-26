"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, Bell, BellOff, Copy, Minus, Plus, X } from "lucide-react";
import { callMessage, chestApi, errorText, messagePerson, score, sinceLabel, stateLabel } from "@/components/juegos/studio/shared";
import { PalmstreetIcon } from "@/components/live-stream/PlatformIcon";
import { Avatar } from "@/components/live-stream/ui";
import { StudioBadge, StudioBanner, StudioButton, StudioIconButton } from "@/components/studio/ui";
import BaseDrawer from "@/components/ui/BaseDrawer";
import type { PersonBoard, PersonPlay } from "@/lib/chests/people";
import { GAMES, formatCode, type GameKey } from "@/lib/chests/rules";
import { customerHref } from "@/lib/customers/links";
import { cn } from "@/lib/utils";

const LEVEL = ["", "VIP", "Yonko", "Rey de los Piratas"];

/**
 * Todo lo de una persona en un juego (dueño 2026-12-25): dar y quitar fichas, su código, sus números y cada ficha con lo que pasó. Se abre
 * tocando su nombre en la fila, en una tanda, en la tabla o en Personas.
 */
export function PersonDrawer({ id, game, liveId, onClose, onChange }: { id: number | null; game: GameKey; /** En qué live cuenta la ficha que se da. */ liveId: string | null; onClose: () => void; onChange: () => void }) {
  const [data, setData] = useState<PersonBoard | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; undo?: number } | null>(null);
  const asked = useRef<number | null>(null);
  asked.current = id;

  const load = useCallback(async () => {
    if (!id) return;
    const next = await chestApi<PersonBoard>(`?person=${id}&game=${game}`);
    if (asked.current === id) setData(next);
  }, [id, game]);
  useEffect(() => {
    if (!id) return;
    setData(null);
    setError(null);
    setNotice(null);
    load().catch((e) => setError(errorText(e)));
  }, [id, load]);

  const act = async (run: () => Promise<{ text: string; undo?: number } | null>) => {
    setBusy(true);
    setError(null);
    try {
      setNotice(await run());
      await load();
      onChange();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const give = () =>
    act(async () => {
      await chestApi("", { op: "gift", game, source: "extra", liveId, customerIds: [id] });
      return { text: "Le diste 1 ficha." };
    });
  const take = () =>
    act(async () => {
      const { id: play } = await chestApi<{ id: number }>("", { op: "take", customerId: id, game });
      return { text: "Le quitaste 1 ficha.", undo: play };
    });
  const restore = (play: number) =>
    act(async () => {
      await chestApi("", { op: "restore", id: play });
      return { text: "Ya tiene su ficha de regreso." };
    });

  const person = data?.person ?? null;
  const how = person ? (person.hasAccount ? "Entra con su cuenta" : person.byChat ? "Entró por el chat" : "Sin cuenta: entra por el chat o con su código") : null;
  return (
    <BaseDrawer isOpen={id !== null} onClose={onClose} desktopModal desktopMaxWidth="max-w-lg">
      <div className="flex max-h-[85vh] flex-col gap-4 overflow-y-auto p-5">
        <div className="flex items-start gap-3">
          <Avatar url={data?.avatarUrl ?? null} name={data?.name ?? ""} size={44} />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 className="truncate text-lg font-semibold text-st-ink">{data ? `@${data.name}` : "…"}</h2>
            <div className="flex flex-wrap items-center gap-1.5">
              {person?.level ? <StudioBadge tone="gold">{LEVEL[person.level]}</StudioBadge> : null}
              {person?.now ? <StudioBadge tone={person.now.kind === "playing" ? "live" : "neutral"}>{stateLabel(person)}</StudioBadge> : null}
              <span className="text-[13px] text-st-subtle">{GAMES[game].name.es}</span>
            </div>
          </div>
          <StudioIconButton label="Cerrar" onClick={onClose}>
            <X className="h-4 w-4" />
          </StudioIconButton>
        </div>

        {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
        {data ? (
          <>
            <section className="flex items-center justify-between gap-3 rounded-st-md border border-st-border px-4 py-3">
              <div className="flex min-w-0 flex-col">
                <span className="text-sm font-semibold text-st-ink">Fichas sin usar</span>
                <span className="text-xs text-st-subtle">
                  {person?.gifted ? `${person.gifted} ${person.gifted === 1 ? "regalada" : "regaladas"} · ` : ""}
                  {person?.now?.kind === "table" ? "Además de la que tiene en la tanda" : "Valen hasta que las use"}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <StudioIconButton size="icon" variant="secondary" label="Quitarle una ficha" disabled={busy || !person?.free} onClick={() => void take()}>
                  <Minus className="h-4 w-4" />
                </StudioIconButton>
                <span className="w-9 text-center text-2xl font-semibold tabular-nums text-st-ink">{person?.free ?? 0}</span>
                <StudioIconButton size="icon" variant="secondary" label="Darle una ficha" disabled={busy} onClick={() => void give()}>
                  <Plus className="h-4 w-4" />
                </StudioIconButton>
              </div>
            </section>
            {notice ? (
              <StudioBanner
                tone="success"
                action={
                  notice.undo ? (
                    <StudioButton size="sm" disabled={busy} onClick={() => void restore(notice.undo!)}>
                      Deshacer
                    </StudioButton>
                  ) : undefined
                }
              >
                {notice.text}
              </StudioBanner>
            ) : null}

            {person ? (
              <>
                <dl className="grid grid-cols-4 gap-2 text-center">
                  <Fact label={person.played === 1 ? "Partida" : "Partidas"} value={person.played} />
                  <Fact label="Ganó" value={GAMES[game].table ? person.won : person.prizes.length} />
                  <Fact label="Su mejor" value={person.best ?? "—"} />
                  <Fact label="Berries" value={person.berries ? `+${person.berries}` : 0} />
                </dl>
                <section className="flex flex-col gap-2.5 text-[13px] text-st-text">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1">{how}</span>
                    {person.code && !person.hasAccount ? (
                      <>
                        <button
                          type="button"
                          title="Copiar su código"
                          onClick={() =>
                            void act(async () => {
                              await navigator.clipboard.writeText(formatCode(person.code!));
                              return { text: "Código copiado." };
                            })
                          }
                          className="inline-flex h-8 items-center gap-1.5 rounded-st-sm border border-st-border px-2.5 font-st-mono text-[13px] font-semibold text-st-ink hover:bg-st-hover"
                        >
                          {formatCode(person.code)} <Copy className="h-3.5 w-3.5 text-st-subtle" />
                        </button>
                        <StudioButton size="sm" disabled={busy} onClick={() => void act(async () => ({ text: await messagePerson(person.palmstreet, person.name, callMessage(game, person.name, person.code!)) }))}>
                          <PalmstreetIcon className="h-3.5 w-3.5" /> Mandárselo
                        </StudioButton>
                      </>
                    ) : null}
                  </div>
                  <span className="flex items-center gap-2 text-st-subtle">
                    {person.notified ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
                    {person.notified ? "Le llega «¡Te toca!» a su teléfono" : "No tiene notificaciones: se entera por el stream o en la página"}
                  </span>
                </section>
              </>
            ) : null}

            <section className="flex flex-col gap-1">
              <h3 className="text-[13px] font-semibold text-st-text">Sus fichas</h3>
              {data.plays.length ? (
                <ul className="divide-y divide-st-border-soft">
                  {data.plays.map((play) => (
                    <PlayRow key={play.id} play={play} game={game} busy={busy} onRestore={() => void restore(play.id)} />
                  ))}
                </ul>
              ) : (
                <p className="text-[13px] text-st-subtle">Todavía no ha tenido ninguna de este juego.</p>
              )}
            </section>
            <Link href={customerHref(data.id)} className="inline-flex items-center gap-1 self-start text-[13px] font-semibold text-st-ink underline underline-offset-2">
              Ver su ficha de cliente <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </>
        ) : error ? null : (
          <div className="h-48 animate-pulse rounded-st-md bg-st-muted" />
        )}
      </div>
    </BaseDrawer>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col-reverse rounded-st-md bg-st-muted px-1 py-2">
      <dt className="truncate text-xs text-st-subtle">{label}</dt>
      <dd className="truncate text-lg font-semibold tabular-nums text-st-ink">{value}</dd>
    </div>
  );
}

function PlayRow({ play, game, busy, onRestore }: { play: PersonPlay; game: GameKey; busy: boolean; onRestore: () => void }) {
  const result =
    play.off === "removed"
      ? "La quitaste"
      : play.off === "cancelled"
        ? "Compra cancelada"
        : play.status === "READY"
          ? play.inTable
            ? "En la tanda"
            : "Sin usar"
          : play.status === "PLAYING"
            ? "Jugando"
            : [play.place ? `${play.place}.º lugar` : "", score(game, play.score), play.berries ? `+${play.berries} ฿` : ""].filter(Boolean).join(" · ");
  return (
    <li className="flex items-center gap-3 py-2.5 text-[13px]">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className={cn("truncate font-medium", play.off ? "text-st-subtle" : play.place === 1 ? "text-st-gold-ink" : "text-st-ink")}>{result}</span>
        <span className="truncate text-xs text-st-subtle">
          {play.product ?? (play.source === "tiebreak" ? "Desempate" : "Se la regalaste")} · {sinceLabel(play.at)}
        </span>
        {play.prize ? <span className="truncate text-xs font-semibold text-st-gold-ink">Ganó {[play.prize.name, play.prize.code].filter(Boolean).join(" ")}</span> : null}
      </div>
      {play.off === "removed" ? (
        <StudioButton size="sm" disabled={busy} onClick={onRestore}>
          Regresarla
        </StudioButton>
      ) : null}
    </li>
  );
}
