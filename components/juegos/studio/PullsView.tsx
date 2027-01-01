"use client";

import { useMemo, useState } from "react";
import { DrawerFrame, useLast } from "@/components/juegos/studio/DrawerFrame";
import { Board, Dots, Face, Fact, Line, StatsTable, VERDICT, ms, nameOf, share } from "@/components/juegos/studio/TapsView";
import { sinceLabel } from "@/components/juegos/studio/shared";
import { StudioBadge } from "@/components/studio/ui";
import { PULL_LIMIT, pullStats, type PullReport, type PullStats } from "@/lib/chests/pulls";
import { levelName } from "@/lib/chests/rules";
import type { PullRow, PullsBoard } from "@/lib/chests/tapsBoard";
import { cn } from "@/lib/utils";

/** «La cuerda de Enies Lobby» → Trampas (dueño 2026-12-31): a qué ritmo pica cada quien y cuánto tarda en cambiarse de botón. Solo avisa. */
export function PullsView() {
  return (
    <Board<PullsBoard>
      game="jala"
      title="Cómo jaló cada quien"
      empty="Sale aquí en cuanto termine una mesa de La cuerda."
      tests="Tus últimas pruebas. Juega una con el dedo y otra con un autoclicker para ver la diferencia."
      rows={(rows) => <Pulls rows={rows} />}
    />
  );
}

const doriki = (n: number) => `${n.toLocaleString("es-MX")} Doriki`;
const slips = (n: number) => `${n} ${n === 1 ? "resbalón" : "resbalones"}`;
const label = (report: PullReport) => (report.verdict === "poco" ? "Muy pocos toques" : VERDICT[report.verdict].label);

function Pulls({ rows }: { rows: PullRow[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <ul className="divide-y divide-st-border-soft">
        {rows.map((row) => (
          <Line
            key={row.key}
            row={row}
            onOpen={() => setOpen(row.key)}
            badge={label(row.report)}
            facts={[row.report.speed === null ? "" : `${row.report.speed} toques por segundo`, slips(row.report.slips), doriki(row.score), sinceLabel(row.at)]}
          />
        ))}
      </ul>
      <PullDrawer row={rows.find((r) => r.key === open) ?? null} rows={rows} onClose={() => setOpen(null)} />
    </>
  );
}

const STATS: [label: string, value: (s: PullStats) => string][] = [
  ["Toques por segundo", (s) => (s.speed === null ? "—" : String(s.speed))],
  ["Se cambia en", (s) => ms(s.average)],
  ["Su mejor cambio", (s) => ms(s.best)],
  ["Varía", (s) => (s.spread === null ? "—" : `± ${s.spread} ms`)],
  ["Toques buenos", (s) => String(s.hits)],
  ["Resbalones", (s) => (s.hits + s.slips ? `${s.slips} (${Math.round((100 * s.slips) / (s.hits + s.slips))}%)` : "—")],
];

/** Todos sus números junto a los de sus demás partidas del live y a los de los demás: así se ve si algo se sale de lo normal. */
function PullDrawer({ row, rows, onClose }: { row: PullRow | null; rows: PullRow[]; onClose: () => void }) {
  const shown = useLast(row);
  const columns = useMemo(() => {
    if (!shown) return [];
    const all = (list: PullRow[]) => pullStats(list.map((r) => r.report));
    const his = shown.customerId === null ? [] : rows.filter((r) => r.customerId === shown.customerId);
    const others = rows.filter((r) => (shown.customerId === null ? r.table === shown.table && r.key !== shown.key : r.customerId !== shown.customerId));
    return [{ label: "Esta partida", stats: all([shown]) }, ...(his.length > 1 ? [{ label: `Sus ${his.length}`, stats: all(his) }] : []), ...(others.length ? [{ label: "Los demás", stats: all(others) }] : [])];
  }, [shown, rows]);
  const report = shown?.report;
  return (
    <DrawerFrame open={row !== null} onClose={onClose} title={shown ? nameOf(shown) : ""} lead={shown ? <Face row={shown} /> : null}>
      {shown && report ? (
        <>
          <div className="flex flex-col gap-2">
            <StudioBadge tone={VERDICT[report.verdict].tone} className="self-start">
              {label(report)}
            </StudioBadge>
            <p className="text-sm text-st-text">{[`${report.won ? "Ganó" : "Perdió"} con ${report.team ? "el CP9" : "la banda de Luffy"}`, doriki(shown.score), `Dificultad: ${levelName(report.level as 1)}`, sinceLabel(shown.at)].join(" · ")}</p>
            {report.signals.length ? (
              <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-st-text">
                {report.signals.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-st-text">{report.verdict === "poco" ? "Con tan pocos toques no se puede saber." : "Nada raro: tarda, varía y se mueve como una persona."}</p>
            )}
          </div>
          <StatsTable rows={STATS} columns={columns} />
          {report.times.length > 1 ? <Times times={report.times} /> : null}
          <div className={cn("grid gap-4", report.dots.length && "grid-cols-[104px_minmax(0,1fr)] sm:grid-cols-[150px_minmax(0,1fr)]")}>
            {report.dots.length ? <Dots report={report} /> : null}
            <dl className="flex flex-col divide-y divide-st-border-soft text-[13px]">
              <Fact label="Con qué" value={report.with === "dedo" ? "pantalla táctil" : (report.with ?? "no se sabe")} />
              <Fact label="Al mismo ritmo" value={share(report.sameRhythm)} />
              <Fact label="En los mismos 4 puntos" value={share(report.samePoint)} />
              <Fact label="Duran lo mismo" value={share(report.sameHold)} />
              <Fact label="Cuánto aprieta" value={ms(report.hold)} />
            </dl>
          </div>
          <p className="text-xs text-st-subtle">
            «Se cambia en» es lo que tarda en darse cuenta de que brilla otro botón y tocarlo. Sale «Revisar» si promedia menos de {PULL_LIMIT.fast} ms, si pasa de {PULL_LIMIT.speed} toques por segundo, si {PULL_LIMIT.rhythm}% de sus toques van al mismo ritmo exacto o si siempre cae en los mismos puntos. Con dos señales, «Casi seguro programa». Un programa que imita a una persona puede salir «Normal»: si dudas, pídele que juegue otra vez grabando sus manos.
          </p>
        </>
      ) : null}
    </DrawerFrame>
  );
}

/** Cada punto es un cambio de botón: qué tan alto = cuánto tardó. Una persona sale regada; un programa, en una raya. */
function Times({ times }: { times: number[] }) {
  const top = Math.max(800, ...times);
  const y = (n: number) => 96 - (n / top) * 90;
  return (
    <figure className="flex flex-col gap-1.5">
      <svg viewBox="0 0 400 100" role="img" aria-label="Cuánto tardó en cada cambio" className="w-full rounded-st-md border border-st-border bg-st-muted text-st-ink">
        <line x1={0} x2={400} y1={y(PULL_LIMIT.fast)} y2={y(PULL_LIMIT.fast)} className="text-st-live-dot" stroke="currentColor" strokeWidth={1} strokeDasharray="4 4" />
        {times.map((t, i) => (
          <circle key={i} cx={8 + (i / (times.length - 1)) * 384} cy={y(t)} r={2.4} fill="currentColor" opacity={0.6} />
        ))}
      </svg>
      <figcaption className="text-xs text-st-subtle">Cuánto tardó en cambiarse cada vez, del primero al último: más abajo, más rápido. Una persona sale regada; un programa, en una raya. Debajo de la línea roja ({PULL_LIMIT.fast} ms) ya es demasiado rápido.</figcaption>
    </figure>
  );
}
