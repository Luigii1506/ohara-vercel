"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, Minus, Plus, UserMinus, Zap } from "lucide-react";
import { DrawerFrame } from "@/components/juegos/studio/DrawerFrame";
import { chestApi, dayLabel, errorText, score, sinceLabel } from "@/components/juegos/studio/shared";
import type { SalaState } from "@/components/juegos/studio/useSalaBoard";
import { Avatar } from "@/components/live-stream/ui";
import { StudioBadge, StudioBanner, StudioButton, StudioIconButton } from "@/components/studio/ui";
import type { PersonBoard, PersonFicha } from "@/lib/chests/people";
import { GAMES, type GameKey } from "@/lib/chests/rules";
import { customerHref } from "@/lib/customers/links";
import { cn } from "@/lib/utils";

const LEVEL = ["", "VIP", "Yonko", "Rey de los Piratas"];
type Spot = { ref: string; number: number; game: GameKey; test?: boolean };

/**
 * Una persona de los juegos (dueño 2026-12-27): lo que se hace con ella en pleno live (juego rápido, cambiarla o quitarla de su mesa), sus
 * fichas y qué pasó con cada una. Se abre tocando su nombre en la sala, en los resultados o en Personas.
 */
export function PersonDrawer({ id, sala, onQuick, onClose, onChange }: { id: number | null; /** Con la sala enfrente salen sus mesas. */ sala?: SalaState; onQuick?: (id: number) => void; onClose: () => void; onChange?: () => void }) {
  const [data, setData] = useState<PersonBoard | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; undo?: number } | null>(null);
  const asked = useRef<number | null>(null);
  asked.current = id;

  const load = useCallback(async () => {
    if (!id) return;
    const next = await chestApi<PersonBoard>(`?person=${id}`);
    if (asked.current === id) setData(next);
  }, [id]);
  useEffect(() => {
    if (!id) return;
    setData(null);
    setError(null);
    setNotice(null);
    load().catch((e) => setError(errorText(e)));
  }, [id, load]);

  const act = async (run: () => Promise<{ text: string; undo?: number }>) => {
    setBusy(true);
    setError(null);
    try {
      setNotice(await run());
      await Promise.all([load(), sala?.load()]);
      onChange?.();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const back = (ficha: number) =>
    act(async () => {
      await chestApi("", { op: "ficha_back", ids: [ficha] });
      return { text: "Ya tiene su ficha de regreso." };
    });
  /** Lo que mueve la sala cierra el cajón: el resultado se ve ahí. */
  const move = async (body: Record<string, unknown>, text: string, undo?: Record<string, unknown>) => {
    if (!sala) return;
    setBusy(true);
    const ok = await sala.act(body, { text, undo });
    setBusy(false);
    if (ok) onClose();
    else setError("No se pudo mover. Revisa la mesa e intenta otra vez.");
  };

  const person = data?.person ?? null;
  const name = person ? `@${person.name}` : "…";
  const board = sala?.board ?? null;
  const waiting: (Spot & { in: boolean })[] = board ? [...board.waiting.map((t) => ({ ref: t.ref, number: t.number, game: t.game, in: t.seats.some((s) => s.customerId === id) })), ...board.next.map((m) => ({ ref: m.id, number: m.number, game: m.game, in: m.people.some((p) => p.customerId === id) }))] : [];
  const playing = board?.playing.find((t) => t.seats.some((s) => s.customerId === id));
  const mine = waiting.find((s) => s.in);
  const others = waiting.filter((s) => !s.in).slice(0, 8);
  const where = (s: Spot) => `Mesa ${s.number} · ${GAMES[s.game].name.es}`;

  return (
    <DrawerFrame
      open={id !== null}
      onClose={onClose}
      lead={<Avatar url={person?.avatarUrl ?? null} name={person?.name ?? ""} size={44} />}
      title={
        <span className="flex min-w-0 flex-col gap-1">
          <span className="truncate">{name}</span>
          {person ? (
            <span className="flex flex-wrap items-center gap-1.5">
              {person.level ? <StudioBadge tone="gold">{LEVEL[person.level]}</StudioBadge> : null}
              <StudioBadge tone={playing ? "live" : person.here ? "success" : "neutral"}>{playing ? "Jugando" : person.here ? "Adentro" : "No está en la sala"}</StudioBadge>
              {mine ? <StudioBadge tone="gold">{where(mine)}</StudioBadge> : null}
            </span>
          ) : null}
        </span>
      }
    >
      {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
      {sala && id !== null && !playing ? (
        <div className="flex flex-col gap-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <StudioButton size="lg" disabled={busy} onClick={() => onQuick?.(id)}>
              <Zap className="h-4 w-4" /> Juego rápido
            </StudioButton>
            {mine ? (
              <StudioButton size="lg" disabled={busy} onClick={() => void move({ op: "out", ref: mine.ref, customerId: id }, `${name} salió de la Mesa ${mine.number}: pasa a la que sigue.`, { op: "out", ref: mine.ref, customerId: id, back: true })}>
                <UserMinus className="h-4 w-4" /> Quitar de la Mesa {mine.number}
              </StudioButton>
            ) : null}
          </div>
          {others.length ? (
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-st-text">{mine ? "Pasarlo a" : "Ponerlo en"}</span>
              <div className="flex flex-wrap gap-1.5">
                {others.map((s) => (
                  <StudioButton key={s.ref} size="sm" disabled={busy} onClick={() => void move({ op: "put", ref: s.ref, customerId: id }, `${name} va en la Mesa ${s.number}.`)}>
                    {where(s)}
                  </StudioButton>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {person ? (
        <>
          <section className="flex items-center justify-between gap-3 rounded-st-md border border-st-border px-4 py-3">
            <div className="flex min-w-0 flex-col">
              <span className="text-sm font-semibold text-st-ink">Fichas</span>
              <span className="text-xs text-st-subtle">{person.expiresAt ? `La primera vence el ${dayLabel(person.expiresAt)}` : "No le queda ninguna"}</span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <StudioIconButton
                size="icon"
                variant="secondary"
                label="Quitarle una ficha"
                disabled={busy || !person.fichas}
                onClick={() =>
                  void act(async () => {
                    const { id: ficha } = await chestApi<{ id: number }>("", { op: "ficha_take", customerId: person.id });
                    return { text: "Le quitaste 1 ficha.", undo: ficha };
                  })
                }
              >
                <Minus className="h-4 w-4" />
              </StudioIconButton>
              <span className="w-9 text-center text-2xl font-semibold tabular-nums text-st-ink">{person.fichas}</span>
              <StudioIconButton
                size="icon"
                variant="secondary"
                label="Darle una ficha"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    await chestApi("", { op: "ficha_give", customerIds: [person.id], count: 1 });
                    return { text: "Le diste 1 ficha." };
                  })
                }
              >
                <Plus className="h-4 w-4" />
              </StudioIconButton>
            </div>
          </section>
          {notice ? (
            <StudioBanner
              tone="success"
              action={
                notice.undo ? (
                  <StudioButton size="sm" disabled={busy} onClick={() => void back(notice.undo!)}>
                    Deshacer
                  </StudioButton>
                ) : undefined
              }
            >
              {notice.text}
            </StudioBanner>
          ) : null}
          <dl className="grid grid-cols-4 gap-2 text-center">
            <Fact label="Jugó" value={person.played} />
            <Fact label="Ganó" value={person.won} />
            <Fact label="Premios" value={person.prizes.length} />
            <Fact label="Berries" value={person.berries} />
          </dl>
          <section className="flex flex-col gap-1">
            <h3 className="text-[13px] font-semibold text-st-text">Qué pasó con cada ficha</h3>
            {data!.fichas.length ? (
              <ul className="divide-y divide-st-border-soft">
                {data!.fichas.map((ficha) => (
                  <FichaRow key={ficha.id} ficha={ficha} busy={busy} onBack={() => void back(ficha.id)} />
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-st-subtle">Todavía no ha tenido ninguna.</p>
            )}
          </section>
          <Link href={customerHref(person.id)} className="inline-flex items-center gap-1 self-start text-[13px] font-semibold text-st-ink underline underline-offset-2">
            Ver su ficha de cliente <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </>
      ) : error ? null : (
        <div className="h-48 animate-pulse rounded-st-md bg-st-muted" />
      )}
    </DrawerFrame>
  );
}

function Fact({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex min-w-0 flex-col-reverse rounded-st-md bg-st-muted px-1 py-2">
      <dt className="truncate text-xs text-st-subtle">{label}</dt>
      <dd className="truncate text-lg font-semibold tabular-nums text-st-ink">{value.toLocaleString("es-MX")}</dd>
    </div>
  );
}

const STATE = { free: "Sin usar", table: "Apartada en su mesa", playing: "Jugando", expired: "Venció sin usarse", removed: "Se la quitaste", cancelled: "Compra cancelada" } as const;
const FROM = { purchase: "Compra", extra: "Se la diste tú", gift: "Juego regalado", tiebreak: "Desempate", link: "Link" } as const;

function FichaRow({ ficha, busy, onBack }: { ficha: PersonFicha; busy: boolean; onBack: () => void }) {
  const { game, state } = ficha;
  const used = state === "used" && game;
  const title = used ? GAMES[game].name.es : state === "table" || state === "playing" ? `${STATE[state]}${game ? ` · ${GAMES[game].name.es}` : ""}` : state === "used" ? "Usada" : STATE[state];
  const result = used ? [ficha.place ? `${ficha.place}.º lugar` : "", score(game, ficha.score), ficha.berries ? `+${ficha.berries} ฿` : ""].filter(Boolean).join(" · ") : ficha.expiresAt ? `Vence el ${dayLabel(ficha.expiresAt)}` : "";
  const off = state === "removed" || state === "cancelled" || state === "expired";
  return (
    <li className="flex items-center gap-3 py-2.5 text-[13px]">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className={cn("truncate font-medium", off ? "text-st-subtle" : ficha.place === 1 ? "text-st-gold-ink" : "text-st-ink")}>{title}</span>
        {result ? <span className="truncate text-st-text">{result}</span> : null}
        <span className="truncate text-xs text-st-subtle">
          {ficha.product ?? FROM[ficha.source]} · {sinceLabel(ficha.at)}
        </span>
        {ficha.prize ? <span className="truncate text-xs font-semibold text-st-gold-ink">Ganó {[ficha.prize.name, ficha.prize.code].filter(Boolean).join(" ")}</span> : null}
      </div>
      {state === "removed" ? (
        <StudioButton size="sm" disabled={busy} onClick={onBack}>
          Regresársela
        </StudioButton>
      ) : null}
    </li>
  );
}
