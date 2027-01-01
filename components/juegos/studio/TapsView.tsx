"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronRight, Hand } from "lucide-react";
import { DrawerFrame, useLast } from "@/components/juegos/studio/DrawerFrame";
import { chestApi, errorText, liveLabel, sinceLabel } from "@/components/juegos/studio/shared";
import { Avatar } from "@/components/live-stream/ui";
import { STUDIO_FOCUS, STUDIO_TD, STUDIO_TH, STUDIO_TR, StudioBadge, StudioBanner, StudioCard, StudioCardHeader, StudioEmpty, StudioSelect, StudioTable } from "@/components/studio/ui";
import { REACTION_LIMIT, duelRounds, reactionStats, type DuelRound, type Reaction, type ReactionStats } from "@/lib/chests/reactions";
import { SEAT_COLORS, levelName } from "@/lib/chests/rules";
import type { TapReport } from "@/lib/chests/taps";
import type { ReactionRow, PullRow, PullsBoard, ReactionsBoard, TapRow, TapsBoard } from "@/lib/chests/tapsBoard";
import { cn } from "@/lib/utils";

const POLL_MS = 10_000;
export const VERDICT = {
  maquina: { tone: "danger", label: "Casi seguro programa" },
  revisar: { tone: "warning", label: "Revisar" },
  normal: { tone: "success", label: "Normal" },
  poco: { tone: "neutral", label: "Tocó muy poco" },
} as const;

/** ¿Tocó una persona o un autoclicker? (dueño 2026-12-27). Solo avisa: nadie pierde su lugar ni sus Berries por esto. */
export function TapsView() {
  const [open, setOpen] = useState<TapRow | null>(null);
  return (
    <>
      <Board<TapsBoard>
        game="domino"
        title="Cómo tocó cada quien"
        empty="Sale aquí en cuanto termine una mesa de Dominó."
        tests="Tus últimas pruebas. Juega una con el dedo y otra con un autoclicker para ver la diferencia."
        rows={(rows) => <Rows rows={rows} onOpen={setOpen} />}
      />
      <TapDrawer row={open} onClose={() => setOpen(null)} />
    </>
  );
}
/** «Duelo de espadas»: qué tan rápido reaccionó cada quien. */
export function ReactionsView() {
  return <Board<ReactionsBoard> game="espadas" title="Qué tan rápido reaccionó cada quien" empty="Sale aquí en cuanto termine un duelo." tests="Tus últimas pruebas." rows={(rows) => <Reactions rows={rows} />} />;
}

export function Board<B extends TapsBoard | ReactionsBoard | PullsBoard>({ game, title, empty, tests, rows }: { game: "domino" | "espadas" | "jala"; title: string; empty: string; tests: string; rows: (rows: B["rows"]) => ReactNode }) {
  const [board, setBoard] = useState<B | null>(null);
  const [live, setLive] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const wanted = useRef(live);
  wanted.current = live;

  const load = useCallback(async () => {
    try {
      const next = await chestApi<B>(`?${new URLSearchParams({ taps: "1", game, ...(live ? { live } : {}) })}`);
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

  if (!board) return error ? <StudioBanner tone="danger">{error}</StudioBanner> : <div className="h-40 animate-pulse rounded-st-lg bg-st-muted" />;
  return (
    <>
      {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
      {board.lives.length ? (
        <StudioSelect aria-label="Live" value={live ?? board.liveId ?? ""} onChange={(e) => setLive(e.target.value)} className="w-full sm:w-60">
          {board.lives.map((l) => (
            <option key={l.id} value={l.id}>
              {liveLabel(l)}
              {l.plays ? ` (${l.plays})` : ""}
            </option>
          ))}
        </StudioSelect>
      ) : null}
      <StudioCard>
        <StudioCardHeader title={title} description="Solo avisa: tú decides. Nadie pierde su lugar ni sus Berries por esto." />
        {board.rows.length ? rows(board.rows) : <StudioEmpty icon={Hand} title="Todavía no hay partidas que revisar" description={board.old ? `Las ${board.old} de este live son de antes: no se guardó cómo tocaron.` : empty} />}
      </StudioCard>
      {board.tests.length ? (
        <StudioCard>
          <StudioCardHeader title="Mesa de prueba" description={tests} />
          {rows(board.tests)}
        </StudioCard>
      ) : null}
    </>
  );
}

export const nameOf = (row: Pick<TapRow, "name" | "color">) => (row.color === null ? `@${row.name}` : row.name);
export const Face = ({ row }: { row: Pick<TapRow, "avatarUrl" | "name" | "color"> }) => (row.color === null ? <Avatar url={row.avatarUrl} name={row.name} size={32} /> : <i className="h-3 w-3 shrink-0 rounded-full" style={{ background: SEAT_COLORS[row.color] }} />);

/** Un renglón de la lista: se toca y abre todos sus números, también si salió «Normal». */
export function Line({ row, facts, badge, onOpen, children }: { row: TapRow | ReactionRow | PullRow; facts: string[]; badge: string; onOpen: () => void; children?: ReactNode }) {
  return (
    <li>
      <button type="button" onClick={onOpen} className={cn("flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-st-hover", STUDIO_FOCUS)}>
        <Face row={row} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-sm font-medium text-st-ink">{nameOf(row)}</span>
          <span className="text-xs text-st-subtle">{facts.filter(Boolean).join(" · ")}</span>
          {children}
        </span>
        <StudioBadge tone={VERDICT[row.report.verdict].tone}>{badge}</StudioBadge>
        <ChevronRight className="h-4 w-4 shrink-0 text-st-subtle" aria-hidden />
      </button>
    </li>
  );
}

function Rows({ rows, onOpen }: { rows: TapRow[]; onOpen: (row: TapRow) => void }) {
  return (
    <ul className="divide-y divide-st-border-soft">
      {rows.map((row) => (
        <Line key={row.key} row={row} onOpen={() => onOpen(row)} badge={VERDICT[row.report.verdict].label} facts={[`${row.score} carteles`, `${row.report.speed} por segundo`, levelName(row.report.level as 1), sinceLabel(row.at)]} />
      ))}
    </ul>
  );
}

const reactionLabel = (row: ReactionRow) => (row.report.verdict === "poco" ? "Muy pocos toques" : VERDICT[row.report.verdict].label);

function Reactions({ rows }: { rows: ReactionRow[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <ul className="divide-y divide-st-border-soft">
        {rows.map((row) => {
          const { report } = row;
          return (
            <Line
              key={row.key}
              row={row}
              onOpen={() => setOpen(row.key)}
              badge={reactionLabel(row)}
              facts={[report.average === null ? "No alcanzó a tocar" : `${report.average} ms en promedio`, report.times.length > 1 ? `sus toques: ${report.times.join(", ")}` : "", report.early ? `se adelantó ${report.early}×` : "", levelName(report.level as 1), sinceLabel(row.at)]}
            >
              {report.signals.map((text) => (
                <span key={text} className="text-[13px] text-st-text">
                  {text}
                </span>
              ))}
            </Line>
          );
        })}
      </ul>
      <ReactionDrawer row={rows.find((r) => r.key === open) ?? null} rows={rows} onClose={() => setOpen(null)} />
    </>
  );
}

const rivalOf = (row: ReactionRow, rows: ReactionRow[]) => rows.find((r) => r.table !== null && r.table === row.table && r.key !== row.key) ?? null;
const roundsOf = (row: ReactionRow, rows: ReactionRow[]) => duelRounds(row.report.log, rivalOf(row, rows)?.report.log ?? null);

/** Todos los números de un duelo, junto a los de sus demás duelos del live y a los de los demás: así se ve si algo se sale de lo normal. */
function ReactionDrawer({ row, rows, onClose }: { row: ReactionRow | null; rows: ReactionRow[]; onClose: () => void }) {
  const shown = useLast(row);
  const view = useMemo(() => {
    if (!shown) return null;
    const rounds = roundsOf(shown, rows);
    const all = (list: ReactionRow[]) => reactionStats(list.flatMap((r) => roundsOf(r, rows)));
    const his = shown.customerId === null ? [] : rows.filter((r) => r.customerId === shown.customerId);
    const others = shown.customerId === null ? [] : rows.filter((r) => r.customerId !== shown.customerId);
    return {
      rival: rivalOf(shown, rows),
      rounds,
      columns: [
        { label: "Este duelo", stats: reactionStats(rounds) },
        ...(his.length > 1 ? [{ label: `Sus ${his.length} duelos`, stats: all(his) }] : []),
        ...(others.length ? [{ label: "Los demás", stats: all(others) }] : []),
      ],
    };
  }, [shown, rows]);
  return (
    <DrawerFrame open={row !== null} onClose={onClose} title={shown ? nameOf(shown) : ""} lead={shown ? <Face row={shown} /> : null}>
      {shown && view ? (
        <>
          <div className="flex flex-col gap-2">
            <StudioBadge tone={VERDICT[shown.report.verdict].tone} className="self-start">
              {reactionLabel(shown)}
            </StudioBadge>
            <p className="text-sm text-st-text">
              {[view.rival ? `${shown.place === 1 ? "Ganó" : "Perdió"} ${shown.score} a ${view.rival.score} contra ${nameOf(view.rival)}` : `${shown.score} rondas ganadas`, `Dificultad: ${levelName(shown.report.level as 1)}`, sinceLabel(shown.at)].join(" · ")}
            </p>
            {shown.report.signals.length ? (
              <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-st-text">
                {shown.report.signals.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
            ) : null}
          </div>
          <StatsTable rows={STATS} columns={view.columns} />
          <RoundsTable rounds={view.rounds} me={nameOf(shown)} rival={view.rival ? nameOf(view.rival) : null} />
          <p className="text-xs text-st-subtle">
            Sale «Revisar» si promedia menos de {REACTION_LIMIT.fast} ms o si 3 toques o más tardan casi lo mismo ({REACTION_LIMIT.spread} ms o menos entre el más rápido y el más lento). Tocar en menos de {REACTION_LIMIT.least} ms cuenta como adelantarse.
          </p>
        </>
      ) : null}
    </DrawerFrame>
  );
}

export const ms = (n: number | null) => (n === null ? "—" : `${n} ms`);
const STATS: [label: string, value: (s: ReactionStats) => string][] = [
  ["Promedio", (s) => ms(s.average)],
  ["Más rápido", (s) => ms(s.best)],
  ["Más lento", (s) => ms(s.worst)],
  ["Varía", (s) => (s.spread === null ? "—" : `± ${s.spread} ms`)],
  [`Bajo ${REACTION_LIMIT.quick} ms`, (s) => `${s.quick} de ${s.touches}`],
  ["Se adelantó", (s) => `${s.early} de ${s.rounds}`],
  ["No tocó", (s) => `${s.idle} de ${s.rounds}`],
];
const TIGHT = "px-1.5 first:pl-3 last:pr-3 sm:px-3.5";
const NUMBER = cn(STUDIO_TD, TIGHT, "whitespace-nowrap text-right tabular-nums");

export function StatsTable<S>({ rows, columns }: { rows: [label: string, value: (stats: S) => string][]; columns: { label: string; stats: S }[] }) {
  return (
    <StudioTable minWidth={0} className="shrink-0">
      <thead>
        <tr>
          <th className={cn(STUDIO_TH, TIGHT)} aria-label="Dato" />
          {columns.map((c) => (
            <th key={c.label} className={cn(STUDIO_TH, TIGHT, "text-right normal-case tracking-normal")}>
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, value]) => (
          <tr key={label} className={STUDIO_TR}>
            <th scope="row" className={cn(STUDIO_TD, TIGHT, "whitespace-nowrap font-normal text-st-subtle [tr:last-child>&]:border-b-0")}>
              {label}
            </th>
            {columns.map((c, i) => (
              <td key={c.label} className={cn(NUMBER, i ? "text-st-text" : "font-semibold text-st-ink")}>
                {value(c.stats)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </StudioTable>
  );
}

const RESULT = { gano: "Ganó", perdio: "Perdió", repite: "Se repitió" } as const;
/** Si el otro se adelantó, a este ya no le tocaba. */
const touch = (mine: Reaction, theirs?: Reaction) => (mine === null ? (theirs === -1 ? "—" : "No tocó") : mine === -1 ? "Se adelantó" : `${mine} ms`);

function RoundsTable({ rounds, me, rival }: { rounds: DuelRound[]; me: string; rival: string | null }) {
  return (
    <StudioTable minWidth={0} className="shrink-0">
      <thead>
        <tr>
          <th className={cn(STUDIO_TH, TIGHT, "normal-case tracking-normal")}>Ronda</th>
          {[me, ...(rival ? [rival] : [])].map((name) => (
            <th key={name} className={cn(STUDIO_TH, TIGHT, "max-w-[5.25rem] truncate sm:max-w-[7.5rem] text-right normal-case tracking-normal")} title={name}>
              {name}
            </th>
          ))}
          {rival ? <th className={cn(STUDIO_TH, TIGHT, "text-right normal-case tracking-normal")}>Resultado</th> : null}
        </tr>
      </thead>
      <tbody>
        {rounds.map((r, i) => (
          <tr key={i} className={STUDIO_TR}>
            <td className={cn(STUDIO_TD, TIGHT, "tabular-nums text-st-subtle")}>{r.round}</td>
            <td className={cn(NUMBER, "font-semibold text-st-ink")}>{touch(r.mine, r.theirs)}</td>
            {rival ? (
              <>
                <td className={cn(NUMBER, "text-st-text")}>{touch(r.theirs ?? null, r.mine)}</td>
                <td className={cn(NUMBER, "text-st-text")}>{r.result ? RESULT[r.result] : "—"}</td>
              </>
            ) : null}
          </tr>
        ))}
      </tbody>
    </StudioTable>
  );
}

function TapDrawer({ row, onClose }: { row: TapRow | null; onClose: () => void }) {
  const shown = useLast(row);
  const report = shown?.report;
  return (
    <DrawerFrame open={row !== null} onClose={onClose} title={shown ? `${shown.color === null ? "@" : ""}${shown.name} · ${shown.score} carteles` : ""}>
      {report ? (
        <>
          <div className="flex flex-col gap-2">
            <StudioBadge tone={VERDICT[report.verdict].tone} className="self-start">
              {VERDICT[report.verdict].label}
            </StudioBadge>
            {report.signals.length ? (
              <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-st-text">
                {report.signals.map((s) => (
                  <li key={s.key}>{s.text}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-st-text">{report.verdict === "poco" ? "Con tan pocos toques no se puede saber." : "Nada raro: su lugar, ritmo y duración cambian como los de una persona."}</p>
            )}
          </div>
          <div className={cn("grid gap-4", report.dots.length && "grid-cols-[104px_minmax(0,1fr)] sm:grid-cols-[150px_minmax(0,1fr)]")}>
            {report.dots.length ? <Dots report={report} /> : null}
            <dl className="flex flex-col divide-y divide-st-border-soft text-[13px]">
              <Fact label="Toques por segundo" value={String(report.speed)} />
              <Fact label="Con qué" value={report.with === "dedo" ? "pantalla táctil" : (report.with ?? "no se sabe")} />
              <Fact label="En el mismo punto exacto" value={share(report.samePoint)} />
              <Fact label="Al mismo ritmo exacto" value={share(report.sameRhythm)} />
              <Fact label="Duran lo mismo" value={share(report.sameHold)} />
              <Fact label="Cuánto aprieta" value={report.hold === null ? "—" : `${report.hold} ms`} />
            </dl>
          </div>
          {report.times.length ? <Beat report={report} /> : null}
          <p className="text-xs text-st-subtle">Una sola señal puede ser casualidad. Un programa que imita a una persona puede salir «Normal»: si dudas, pídele que juegue otra vez grabando sus manos.</p>
        </>
      ) : null}
    </DrawerFrame>
  );
}

export const share = (n: number | null) => (n === null ? "—" : `${n}%`);
export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <dt className="text-st-subtle">{label}</dt>
      <dd className="shrink-0 font-semibold tabular-nums text-st-ink">{value}</dd>
    </div>
  );
}

/** Dónde tocó, en su pantalla. */
export function Dots({ report }: { report: Pick<TapReport, "screen" | "dots"> }) {
  const [w, h] = report.screen ?? [390, 760];
  const tall = Math.min(2.2, Math.max(0.5, h / Math.max(1, w)));
  return (
    <figure className="flex flex-col gap-1.5">
      <svg viewBox={`0 0 100 ${100 * tall}`} role="img" aria-label="Dónde tocó" className="w-full rounded-st-md border border-st-border bg-st-muted text-st-ink">
        {report.dots.map(([x, y], i) => (
          <circle key={i} cx={x * 100} cy={y * 100 * tall} r={1.6} fill="currentColor" opacity={0.35} />
        ))}
      </svg>
      <figcaption className="text-xs text-st-subtle">Dónde tocó</figcaption>
    </figure>
  );
}

/** Cada raya es un toque; lo sombreado, los «¡ALTO!». */
function Beat({ report }: { report: TapReport }) {
  const end = Math.max(report.times.at(-1) ?? 1, ...report.altos.map(([, b]) => b), 1);
  return (
    <figure className="flex flex-col gap-1.5">
      <svg viewBox="0 0 1000 60" preserveAspectRatio="none" role="img" aria-label="Cuándo tocó" className="h-14 w-full rounded-st-md border border-st-border bg-st-muted text-st-ink">
        {report.altos.map(([a, b]) => (
          <rect key={a} x={(a / end) * 1000} width={((b - a) / end) * 1000} y={0} height={60} className="text-st-live-dot" fill="currentColor" opacity={0.3} />
        ))}
        {report.times.map((t, i) => (
          <line key={i} x1={(t / end) * 1000} x2={(t / end) * 1000} y1={12} y2={48} stroke="currentColor" strokeWidth={2} opacity={0.6} />
        ))}
      </svg>
      <figcaption className="text-xs text-st-subtle">Cuándo tocó{report.altos.length ? ". Lo rojo son los «¡ALTO!»: ahí debe haber hueco" : ""}</figcaption>
    </figure>
  );
}
