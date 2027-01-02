"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, ChevronRight, Eye, EyeOff, Minus, Plus, X, Zap } from "lucide-react";
import { DrawerFrame } from "@/components/juegos/studio/DrawerFrame";
import { chestApi, dayLabel, errorText, score, sinceLabel, timesLabel, whoLabel } from "@/components/juegos/studio/shared";
import { gameName, moves, roomIn, spotName, spotsOf, type Spot, type SpotPerson } from "@/components/juegos/studio/spots";
import type { SalaState } from "@/components/juegos/studio/useSalaBoard";
import { Avatar } from "@/components/live-stream/ui";
import { STUDIO_FOCUS, StudioBadge, StudioBanner, StudioButton, StudioIconButton } from "@/components/studio/ui";
import type { PersonBoard, PersonFicha } from "@/lib/chests/people";
import { GAMES, placeText } from "@/lib/chests/rules";
import { customerHref } from "@/lib/customers/links";
import { cn } from "@/lib/utils";

const LEVEL = ["", "VIP", "Yonko", "Rey de los Piratas"];

/**
 * Una persona de los juegos (dueño 2026-12-27): lo que se hace con ella en pleno live (en qué mesa va, sacarla, juego rápido), sus
 * fichas y qué pasó con cada una. Se abre tocando su nombre en la sala, en los resultados o en Personas.
 */
export function PersonDrawer({ id, into = null, sala, onQuick, onClose, onChange }: { id: number | null; /** Se soltó encima de esta mesa, que está llena: falta decir en lugar de quién. */ into?: string | null; /** Con la sala enfrente salen sus mesas. */ sala?: SalaState; onQuick?: (id: number) => void; onClose: () => void; onChange?: () => void }) {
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
  /** Lo que mueve la sala cierra el cajón: el resultado se ve ahí, con «Deshacer». */
  const move = async (run: (to: ReturnType<typeof moves>) => Promise<unknown>) => {
    if (sala && (await run(moves(sala)))) onClose();
  };

  const person = data?.person ?? null;
  const deeds = data?.sacrifices;
    const board = sala?.board ?? null;
  const turn = board?.line.find((t) => t.customerId === id);
  const spots = spotsOf(board);
  const playing = board?.playing.find((t) => t.seats.some((s) => s.customerId === id));
  const mine = spots.find((s) => s.people.some((p) => p.customerId === id)) ?? null;
  // La fila ya sabe cómo se llama: no hay que esperar su historial para moverlo.
  const known = person?.name ?? turn?.name ?? mine?.people.find((p) => p.customerId === id)?.name;
  const noFicha = !turn && !mine;
  const who = id !== null && known ? { customerId: id, name: known } : null;

  return (
    <DrawerFrame
      open={id !== null}
      onClose={onClose}
      lead={<Avatar url={person?.avatarUrl ?? turn?.avatarUrl ?? null} name={known ?? ""} size={44} />}
      title={
        <span className="flex min-w-0 flex-col gap-1">
          <span className="truncate">{known ? `@${known}` : "…"}</span>
          {person ? (
            <span className="flex flex-wrap items-center gap-1.5">
              {person.level ? <StudioBadge tone="gold">{LEVEL[person.level]}</StudioBadge> : null}
              <StudioBadge tone={playing ? "live" : person.here ? "success" : "neutral"}>{playing ? "Jugando" : person.here ? "Adentro" : "No está en la sala"}</StudioBadge>
              {turn?.rest ? <StudioBadge tone="warning">En espera</StudioBadge> : null}
            </span>
          ) : null}
        </span>
      }
    >
      {error || sala?.error ? <StudioBanner tone="danger">{error ?? sala?.error}</StudioBanner> : null}
      {sala && who && !playing ? (
        <div className="flex flex-col gap-3">
          {spots.length ? <Tables key={`${who.customerId}-${into}`} spots={spots} mine={mine} noFicha={noFicha} into={into} busy={sala.busy} onPut={(to, instead) => void move((m) => m.put(who, to, { from: mine, instead, gives: noFicha }))} onKick={() => mine && void move((m) => m.kick({ ...who, fixed: mine.people.find((p) => p.customerId === id)?.fixed }, mine))} /> : null}
          <div className="grid gap-2 sm:grid-cols-2">
            <StudioButton size="lg" disabled={sala.busy} onClick={() => onQuick?.(who.customerId)}>
              <Zap className="h-4 w-4" /> Juego rápido
            </StudioButton>
            {turn?.rest ? (
              <StudioButton size="lg" disabled={sala.busy} onClick={() => void move((m) => m.rest({ ...turn, ...who }, false))}>
                <Eye className="h-4 w-4" /> Regresar a la fila
              </StudioButton>
            ) : turn || mine ? (
              <StudioButton size="lg" disabled={sala.busy} title="Conserva sus fichas. No sale en el stream ni en las mesas hasta que tú lo regreses." onClick={() => void move((m) => m.rest(who, true))}>
                <EyeOff className="h-4 w-4" /> Dejar en espera
              </StudioButton>
            ) : null}
            {turn?.held && !turn.rest ? (
              <StudioButton size="lg" className="sm:col-span-2" disabled={sala.busy} onClick={() => void move((m) => m.rest({ ...turn, ...who }, false))}>
                <Eye className="h-4 w-4" /> Usar también {turn.held === 1 ? "su ficha de otro live" : `sus ${turn.held} de otros lives`}
              </StudioButton>
            ) : null}
          </div>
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
          {deeds && (deeds.kills || deeds.deaths) ? (
            <section className="flex flex-col gap-1 text-[13px] text-st-text">
              <h3 className="font-semibold">Sacrificios</h3>
              {deeds.kills ? (
                <p>
                  <b className="font-semibold text-st-gold-ink">Se sacrificó {timesLabel(deeds.kills)}.</b> Mató a {whoLabel(deeds.killed)}
                </p>
              ) : null}
              {deeds.deaths ? (
                <p>
                  <b className="font-semibold text-st-ink">Murió {timesLabel(deeds.deaths)}</b> a manos de {whoLabel(deeds.killedBy)}
                </p>
              ) : null}
            </section>
          ) : null}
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

/** En qué mesa va: tocar otra lo pasa ahí. Si está llena se elige en lugar de quién. */
function Tables({ spots, mine, noFicha, into, busy, onPut, onKick }: { spots: Spot[]; mine: Spot | null; noFicha: boolean; into: string | null; busy: boolean; onPut: (to: Spot, instead?: SpotPerson) => void; onKick: () => void }) {
  const [full, setFull] = useState<string | null>(into);
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="text-[13px] font-medium text-st-text">{mine ? "Está en esta mesa. Toca otra para pasarlo" : "¿En qué mesa lo pones?"}</h3>
      {noFicha ? <p className="text-[13px] text-st-subtle">No tiene fichas: al ponerlo le das 1. Se gasta al jugar.</p> : null}
      <ul className="flex flex-col gap-1.5">
        {spots.map((s) => {
          const here = s === mine;
          const free = roomIn(s);
          const open = full === s.ref && !here && !free;
          return (
            <li key={`${s.ref}-${s.number}`} className={cn("flex flex-col rounded-st border", here || open ? "border-st-gold bg-st-gold-soft" : "border-st-border bg-st-surface")}>
              <div className="flex items-center gap-1 pr-1.5">
                <button type="button" disabled={busy || here} aria-expanded={free || here ? undefined : open} onClick={() => (free ? onPut(s) : setFull(open ? null : s.ref))} className={cn("flex min-h-12 min-w-0 flex-1 items-center gap-2.5 rounded-st px-3 py-1.5 text-left", !here && "hover:bg-st-hover", STUDIO_FOCUS)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={GAMES[s.game].cover} alt="" className="h-8 w-8 shrink-0 rounded-st-sm bg-st-muted object-cover" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium text-st-ink">{`${s.kind === "quick" ? "Rápido" : spotName(s)} · ${gameName(s.game)}`}</span>
                    <span className="truncate text-xs text-st-subtle">{free ? `${free === 1 ? "Queda 1 lugar" : `Quedan ${free} lugares`}` : "Llena"}</span>
                  </span>
                  {here ? <Check className="h-5 w-5 shrink-0 text-st-gold-ink" aria-label="Está aquí" /> : <ChevronRight className={cn("h-4 w-4 shrink-0 text-st-faint transition-transform", open && "rotate-90")} aria-hidden />}
                </button>
                {here ? (
                  <StudioButton size="sm" disabled={busy} onClick={onKick}>
                    <X className="h-3.5 w-3.5" /> Quitar
                  </StudioButton>
                ) : null}
              </div>
              {open ? (
                <div className="flex flex-col gap-1.5 px-3 pb-3">
                  <span className="text-xs text-st-text">{mine ? "¿Con quién cambia de lugar?" : "¿En lugar de quién?"}</span>
                  <div className="flex flex-wrap gap-1.5">
                    {s.people.filter((p) => !p.host).map((p) => (
                      <StudioButton key={p.customerId} disabled={busy} className="max-w-full pl-2" onClick={() => onPut(s, p)}>
                        <Avatar url={p.avatarUrl} name={p.name} size={22} />
                        <span className="truncate">@{p.name}</span>
                      </StudioButton>
                    ))}
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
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

const STATE = { free: "Sin usar", table: "Apartada en su mesa", playing: "Jugando", expired: "Venció sin usarse", removed: "Se la quitaste", cancelled: "Compra cancelada", torneo: "Entró a un torneo" } as const;
const FROM = { purchase: "Compra", extra: "Se la diste tú", gift: "Juego regalado", tiebreak: "Desempate", link: "Link" } as const;

function FichaRow({ ficha, busy, onBack }: { ficha: PersonFicha; busy: boolean; onBack: () => void }) {
  const { game, state } = ficha;
  const used = state === "used" && game;
  const title = used ? GAMES[game].name.es : state === "table" || state === "playing" ? `${STATE[state]}${game ? ` · ${GAMES[game].name.es}` : ""}` : state === "used" ? "Usada" : STATE[state];
  const result = used ? [ficha.place ? placeText(game, ficha.place).es : "", score(game, ficha.score), ficha.berries ? `+${ficha.berries} ฿` : ""].filter(Boolean).join(" · ") : ficha.expiresAt ? `Vence el ${dayLabel(ficha.expiresAt)}` : "";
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
