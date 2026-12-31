"use client";

import { useEffect, useState } from "react";
import { PALM } from "@/components/live-overlay/overlayTheme";
import { GRAY, Name, Photo, SOFT, StageCard, useLastSeen } from "@/components/live-overlay/scenes/SalaRoom";
import { GAMES, RESULTS_SCENE_ID, isTableGame, readResults, seatColor, type ResultsOnAir, type TableResult } from "@/lib/chests/rules";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";

/**
 * Los resultados en el stream (Studio → En vivo → Sala → «Resultados»; lib/chests/results.ts): cómo quedó una mesa, con todos sus lugares, o todas las
 * de hoy con quién ganó cada una. Ocupa el mismo lugar que la sala, y va por encima de ella.
 */

/** Cuántas mesas se ven a la vez, y cada cuánto pasan las demás. */
const ROWS = 5;
const ROW_H = 60;
const PAGE_MS = 6000;
type Player = TableResult["people"][number];
const GOLD = "#F2B705";

export default function GameResultsScene({ scenes, hidden, className, onShowing }: { scenes: LiveOverlayScene[]; hidden: boolean; className?: string; onShowing: (showing: boolean) => void }) {
  const scene = scenes.find((s) => s.id === RESULTS_SCENE_ID);
  const read = scene?.visible ? readResults(scene.props) : null;
  const now = read?.show && read.tables.length ? read : null;
  const air = useLastSeen(now);
  return (
    <StageCard visible={now !== null && !hidden} className={className} onShowing={onShowing}>
      {!air ? null : air.show === "all" ? <Day key={air.at} air={air} /> : <OneTable table={air.tables[0]} />}
    </StageCard>
  );
}

function Header({ over, title, tag }: { over?: string; title: string; tag: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, background: PALM.yellow, borderBottom: `5px solid ${PALM.ink}`, padding: over ? "7px 14px 8px" : "13px 14px 15px" }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        {over ? <div style={{ fontSize: 17, lineHeight: 1.1 }}>{over}</div> : null}
        <Name text={title} size={over ? 29 : 33} width={340} />
      </div>
      <div style={{ flexShrink: 0, fontSize: 22, lineHeight: 1, padding: "8px 12px 9px", borderRadius: 12, background: PALM.white, border: `3px solid ${PALM.ink}` }}>{tag}</div>
    </div>
  );
}

// ─── Una mesa ─────────────────────────────────────────────────────────────

const points = (table: TableResult, p: Player) => GAMES[table.game].score(p.score).es;
const ring = (table: TableResult, p: Player) => (isTableGame(table.game) ? seatColor(p) : PALM.ink);

function OneTable({ table }: { table: TableResult }) {
  const first = table.people.filter((p) => p.place === 1);
  const rest = table.people.filter((p) => p.place > 1);
  const solo = !isTableGame(table.game);
  // De 5 en adelante, los demás van en dos columnas.
  const wide = rest.length > 4;
  const pair = first.length > 1;
  return (
    <>
      <Header over={`Mesa ${table.number}`} title={GAMES[table.game].name.es} tag="Resultado" />
      <div style={{ display: "grid", gridTemplateColumns: pair ? "1fr 1fr" : "1fr", gap: 10, padding: "14px 16px" }}>
        {first.map((p) => (
          <div key={p.color} style={{ display: "flex", alignItems: "center", gap: pair ? 10 : 16, minWidth: 0 }}>
            <Photo who={p} size={pair ? 64 : 92} ring={ring(table, p)} />
            <div style={{ minWidth: 0 }}>
              <span style={{ display: "inline-block", fontSize: pair ? 17 : 21, lineHeight: 1, padding: "5px 10px 6px", borderRadius: 9, background: PALM.lime, border: `3px solid ${PALM.ink}`, marginBottom: 5 }}>{solo ? points(table, p) : pair ? "¡Ganaron!" : "¡Ganó!"}</span>
              <Name text={`@${p.name}`} size={pair ? 27 : 40} width={pair ? 160 : 370} />
              {solo ? null : <div style={{ fontSize: pair ? 16 : 19, lineHeight: 1.1, color: GRAY }}>{points(table, p)}</div>}
            </div>
          </div>
        ))}
      </div>
      {rest.length ? (
        <ul style={{ margin: 0, padding: "6px 14px 8px", listStyle: "none", background: SOFT, borderTop: `4px solid ${PALM.ink}`, ...(wide ? { display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 14 } : null) }}>
          {rest.map((p) => (
            <li key={p.color} style={{ display: "flex", alignItems: "center", gap: wide ? 7 : 10, height: 44 }}>
              <span style={{ width: wide ? 30 : 36, flexShrink: 0, fontSize: wide ? 20 : 25, lineHeight: 1 }}>{p.place}.º</span>
              <Photo who={p} size={wide ? 28 : 34} ring={ring(table, p)} />
              <Name text={`@${p.name}`} size={wide ? 20 : 25} width={wide ? 158 : 240} />
              {wide ? null : <span style={{ marginLeft: "auto", flexShrink: 0, fontSize: 18, lineHeight: 1, color: GRAY }}>{points(table, p)}</span>}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

// ─── Todas las de hoy ─────────────────────────────────────────────────────

function Day({ air }: { air: ResultsOnAir }) {
  const { tables, title } = air;
  const [tick, setTick] = useState(0);
  const pages = Math.ceil(tables.length / ROWS);
  useEffect(() => {
    if (pages < 2) return;
    const timer = window.setInterval(() => setTick((n) => n + 1), PAGE_MS);
    return () => window.clearInterval(timer);
  }, [pages]);
  const page = tick % pages;
  return (
    <>
      <Header title={title} tag={tables.length === 1 ? "1 mesa" : `${tables.length} mesas`} />
      {/* Con varias páginas la tarjeta no cambia de alto. */}
      <ul style={{ margin: 0, padding: "5px 14px 6px", listStyle: "none", height: Math.min(ROWS, tables.length) * ROW_H + 11 }}>
        {tables.slice(page * ROWS, page * ROWS + ROWS).map((table, i) => {
          const pair = table.people.length > 1;
          return (
            <li key={table.id} style={{ display: "flex", alignItems: "center", gap: 11, height: ROW_H, borderTop: i ? `3px solid ${SOFT}` : undefined }}>
              <span style={{ width: 34, flexShrink: 0, textAlign: "center", fontSize: 27, lineHeight: 1, color: GRAY }}>{table.number}</span>
              <span style={{ display: "flex", flexShrink: 0 }}>
                {table.people.slice(0, 2).map((p, n) => (
                  <span key={p.color} style={{ display: "flex", marginLeft: n ? -14 : 0 }}>
                    <Photo who={p} size={44} ring={GOLD} />
                  </span>
                ))}
              </span>
              <div style={{ minWidth: 0 }}>
                <Name text={new Intl.ListFormat("es").format(table.people.map((p) => `@${p.name}`))} size={27} width={pair ? 345 : 375} />
                <Name text={isTableGame(table.game) ? GAMES[table.game].name.es : `${GAMES[table.game].name.es} · ${points(table, table.people[0])}`} size={17} width={pair ? 345 : 375} color={GRAY} />
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
