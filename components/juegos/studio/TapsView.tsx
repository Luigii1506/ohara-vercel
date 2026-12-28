"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Hand } from "lucide-react";
import { DrawerFrame, useLast } from "@/components/juegos/studio/DrawerFrame";
import { chestApi, errorText, liveLabel, sinceLabel } from "@/components/juegos/studio/shared";
import { Avatar } from "@/components/live-stream/ui";
import { STUDIO_FOCUS, StudioBadge, StudioBanner, StudioCard, StudioCardHeader, StudioEmpty, StudioSelect } from "@/components/studio/ui";
import { SEAT_COLORS, levelName } from "@/lib/chests/rules";
import type { TapReport } from "@/lib/chests/taps";
import type { ReactionRow, ReactionsBoard, TapRow, TapsBoard } from "@/lib/chests/tapsBoard";
import { cn } from "@/lib/utils";

const POLL_MS = 10_000;
const VERDICT = {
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

function Board<B extends TapsBoard | ReactionsBoard>({ game, title, empty, tests, rows }: { game: "domino" | "espadas"; title: string; empty: string; tests: string; rows: (rows: B["rows"]) => ReactNode }) {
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

function Reactions({ rows }: { rows: ReactionRow[] }) {
  return (
    <ul className="divide-y divide-st-border-soft">
      {rows.map(({ report, ...row }) => (
        <li key={row.key} className="flex items-center gap-3 px-4 py-3">
          <Face row={row} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-sm font-medium text-st-ink">{row.color === null ? `@${row.name}` : row.name}</span>
            <span className="text-xs text-st-subtle">
              {[report.average === null ? "No alcanzó a tocar" : `${report.average} ms en promedio`, report.times.length > 1 ? `sus toques: ${report.times.join(", ")}` : "", report.early ? `se adelantó ${report.early}×` : "", levelName(report.level as 1), sinceLabel(row.at)].filter(Boolean).join(" · ")}
            </span>
            {report.signals.map((text) => (
              <span key={text} className="text-[13px] text-st-text">
                {text}
              </span>
            ))}
          </span>
          <StudioBadge tone={VERDICT[report.verdict].tone}>{report.verdict === "poco" ? "Muy pocos toques" : VERDICT[report.verdict].label}</StudioBadge>
        </li>
      ))}
    </ul>
  );
}

const Face = ({ row }: { row: Pick<TapRow, "avatarUrl" | "name" | "color"> }) => (row.color === null ? <Avatar url={row.avatarUrl} name={row.name} size={32} /> : <i className="h-3 w-3 shrink-0 rounded-full" style={{ background: SEAT_COLORS[row.color] }} />);

function Rows({ rows, onOpen }: { rows: TapRow[]; onOpen: (row: TapRow) => void }) {
  return (
    <ul className="divide-y divide-st-border-soft">
      {rows.map((row) => {
        const { report } = row;
        const v = VERDICT[report.verdict];
        return (
          <li key={row.key}>
            <button type="button" onClick={() => onOpen(row)} className={cn("flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-st-hover", STUDIO_FOCUS)}>
              <Face row={row} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium text-st-ink">{row.color === null ? `@${row.name}` : row.name}</span>
                <span className="truncate text-xs text-st-subtle">{[`${row.score} carteles`, `${report.speed} por segundo`, levelName(report.level as 1), sinceLabel(row.at)].join(" · ")}</span>
              </span>
              <StudioBadge tone={v.tone}>{v.label}</StudioBadge>
            </button>
          </li>
        );
      })}
    </ul>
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

const share = (n: number | null) => (n === null ? "—" : `${n}%`);
function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <dt className="text-st-subtle">{label}</dt>
      <dd className="shrink-0 font-semibold tabular-nums text-st-ink">{value}</dd>
    </div>
  );
}

/** Dónde tocó, en su pantalla. */
function Dots({ report }: { report: TapReport }) {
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
