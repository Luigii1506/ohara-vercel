"use client";

import { useEffect, useState } from "react";
import { PALM } from "@/components/live-overlay/overlayTheme";
import { GRAY, Name, Photo, SOFT, StageCard, useLastSeen } from "@/components/live-overlay/scenes/SalaRoom";
import { GAMES } from "@/lib/chests/rules";
import { BRACKET_SCENE_ID, championsOf, readBracket, type TorneoView, type ViewMatch } from "@/lib/chests/torneo/vista";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";

/**
 * La llave de un torneo en el stream (Studio → Juegos → Torneos → «Poner en el stream»; lib/chests/torneo/stream.ts): una ronda a la vez, empezando por la que se juega, y al
 * final quién ganó. Ocupa el mismo lugar que la sala; con una partida en pantalla se esconde y regresa sola.
 */
const PAGE_MS = 7000;
const GOLD = "#F2B705";
const ROW = 40;

export default function BracketScene({ scenes, hidden, className, onShowing }: { scenes: LiveOverlayScene[]; hidden: boolean; className?: string; onShowing: (showing: boolean) => void }) {
  const scene = scenes.find((s) => s.id === BRACKET_SCENE_ID);
  const now = scene?.visible ? readBracket(scene.props).view : null;
  const view = useLastSeen(now);
  return (
    <StageCard visible={now !== null && !hidden} className={className} onShowing={onShowing}>
      {view ? <Pages view={view} /> : null}
    </StageCard>
  );
}

type Page = { title: string; matches: ViewMatch[]; of: string };
/** Cuántas caben: de dos en dos columnas si son duelos; los grupos, según cuánta gente traen. */
const fit = (matches: ViewMatch[], team: boolean) => {
  if (team) return 2;
  const tall = Math.max(...matches.map((m) => m.slots.length));
  return tall === 2 ? 8 : tall > 4 ? 2 : 4;
};
function pagesOf(view: TorneoView): Page[] {
  return view.rounds.flatMap((round, i) => {
    const matches = [...round.matches.filter((m) => m.state !== "pase"), ...(i === view.rounds.length - 1 && view.third ? [view.third] : [])];
    if (!matches.length) return [];
    const size = fit(matches, Boolean(view.team));
    const count = Math.ceil(matches.length / size);
    return Array.from({ length: count }, (_, k) => ({ title: round.name.es, matches: matches.slice(k * size, k * size + size), of: count > 1 ? `${k + 1} de ${count}` : "" }));
  });
}

function Pages({ view }: { view: TorneoView }) {
  const all = pagesOf(view);
  const champion = championsOf(view).length > 0;
  // Primero la ronda que se juega y las que siguen; las que ya pasaron, al final.
  const first = Math.max(0, all.findIndex((p) => p.matches.some((m) => m.state !== "fin")));
  const order = champion ? [] : [...all.slice(first), ...all.slice(0, first)];
  const [tick, setTick] = useState(0);
  useEffect(() => setTick(0), [view.now, view.id]);
  useEffect(() => {
    if (order.length < 2) return;
    const timer = window.setInterval(() => setTick((n) => n + 1), PAGE_MS);
    return () => window.clearInterval(timer);
  }, [order.length]);
  // La que se está jugando se ve el doble que las demás: una sí, una no.
  const page = order.length ? (tick % 2 && order.length > 1 ? order[1 + (Math.floor(tick / 2) % (order.length - 1))] : order[0]) : null;
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 12, background: PALM.yellow, borderBottom: `5px solid ${PALM.ink}`, padding: "7px 14px 8px" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 17, lineHeight: 1.1 }}>{view.name}</div>
          <Name text={champion ? "¡Se acabó el torneo!" : (page?.title ?? "Torneo")} size={29} width={340} />
        </div>
        {page?.of ? <div style={{ flexShrink: 0, fontSize: 20, lineHeight: 1, padding: "8px 12px 9px", borderRadius: 12, background: PALM.white, border: `3px solid ${PALM.ink}` }}>{page.of}</div> : null}
      </div>
      {champion ? view.team ? <TeamChampion view={view} /> : <Champion view={view} /> : page ? <Round page={page} view={view} /> : null}
    </>
  );
}

function Round({ page, view }: { page: Page; view: TorneoView }) {
  const wide = page.matches.length > 2;
  return (
    <div style={{ display: "grid", gridTemplateColumns: wide ? "1fr 1fr" : "1fr", gap: 10, padding: 12, background: SOFT }}>
      {page.matches.map((m) => (
        <Match key={m.id} m={m} view={view} wide={wide} />
      ))}
    </div>
  );
}

const STATE: Partial<Record<ViewMatch["state"], string>> = { lista: "Sigue", llamada: "¡Les toca!", jugando: "Jugando" };
function Match({ m, view, wide }: { m: ViewMatch; view: TorneoView; wide: boolean }) {
  const hot = m.state === "llamada" || m.state === "jugando";
  const state = m.state === "lista" && !m.next ? (m.skipped ? "Pendiente" : undefined) : STATE[m.state];
  const width = wide ? 236 : 486;
  const group = m.slots.length > 2;
  const row = wide ? ROW - 4 : ROW;
  return (
    <div style={{ minWidth: 0, background: PALM.white, border: `3px solid ${hot ? GOLD : PALM.ink}`, borderRadius: 12, overflow: "hidden", boxShadow: hot ? `0 0 0 3px ${PALM.ink}` : undefined }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 9px 5px", background: hot ? PALM.lime : PALM.white, borderBottom: `2px solid ${PALM.ink}` }}>
        <Name text={m.game ? GAMES[m.game].name.es : m.name.es} size={wide ? 16 : 20} width={width - (state ? (wide ? 96 : 130) : 24)} />
        {state ? <span style={{ marginLeft: "auto", flexShrink: 0, fontSize: wide ? 14 : 18, lineHeight: 1, color: hot ? PALM.ink : GRAY }}>{state}</span> : null}
      </div>
      {view.team ? <TeamRows m={m} view={view} /> : m.slots.map((slot, i) => {
        const who = slot.who === null ? null : view.players[slot.who];
        const out = m.state === "fin" && !slot.through;
        return (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, height: row, padding: "0 9px", borderTop: i ? `2px solid ${SOFT}` : undefined, background: slot.through ? "#FFF3C4" : undefined }}>
            {group && slot.rank ? <span style={{ width: 20, flexShrink: 0, fontSize: 18, lineHeight: 1, color: out ? GRAY : PALM.ink }}>{slot.rank}</span> : null}
            {who ? <Photo who={who} size={wide ? 26 : 30} ring={slot.through ? GOLD : PALM.ink} dim={out} /> : <span style={{ width: wide ? 26 : 30, height: wide ? 26 : 30, flexShrink: 0, borderRadius: 999, border: `3px dashed ${GRAY}` }} />}
            <Name text={who ? `@${who.name}` : (slot.from?.es ?? "")} size={wide ? 18 : 23} width={width - (wide ? 62 : 80) - (group && slot.rank ? 28 : 0) - (slot.score !== null ? 30 : 0)} color={who && !out ? PALM.ink : GRAY} />
            {slot.score !== null ? <span style={{ marginLeft: "auto", flexShrink: 0, fontSize: wide ? 20 : 25, lineHeight: 1 }}>{slot.score}</span> : null}
          </div>
        );
      })}
    </div>
  );
}

/** Los dos equipos lado a lado, con el nombre de cada quien. */
function TeamRows({ m, view }: { m: ViewMatch; view: TorneoView }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr" }}>
      {m.slots.map((slot, i) => {
        const out = m.state === "fin" && !slot.through;
        return (
          <div key={i} style={{ minWidth: 0, padding: "5px 9px 6px", borderLeft: i ? `2px solid ${PALM.ink}` : undefined, background: slot.through ? "#FFF3C4" : undefined }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 20, lineHeight: 1.2, color: out || !slot.team ? GRAY : PALM.ink }}>
              <span>{slot.team ? `Equipo ${slot.team.n}` : (slot.from?.es ?? "")}</span>
              {slot.score !== null ? <span>{slot.score}</span> : null}
            </div>
            {(slot.team?.members ?? []).map((who) => (
              <div key={who} style={{ display: "flex", alignItems: "center", gap: 7, height: 31 }}>
                <Photo who={view.players[who]} size={25} ring={slot.through ? GOLD : PALM.ink} dim={out} />
                <Name text={`@${view.players[who].name}`} size={18} width={188} color={out ? GRAY : PALM.ink} />
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

/** El equipo que ganó, completo. */
function TeamChampion({ view }: { view: TorneoView }) {
  return (
    <div style={{ padding: "12px 16px 14px" }}>
      <span style={{ display: "inline-block", fontSize: 21, lineHeight: 1, padding: "5px 10px 6px", borderRadius: 9, background: PALM.lime, border: `3px solid ${PALM.ink}`, marginBottom: 6 }}>¡Ganaron!</span>
      {championsOf(view).map((p) => (
        <div key={p.name} style={{ display: "flex", alignItems: "center", gap: 14, height: 66 }}>
          <Photo who={p} size={56} ring={GOLD} />
          <Name text={`@${p.name}`} size={32} width={410} />
        </div>
      ))}
    </div>
  );
}

function Champion({ view }: { view: TorneoView }) {
  const top = view.players.filter((p) => p.place && p.place <= 4).sort((a, b) => a.place! - b.place!);
  const [first, ...rest] = top;
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 16, padding: "16px 16px" }}>
        <Photo who={first} size={104} ring={GOLD} />
        <div style={{ minWidth: 0 }}>
          <span style={{ display: "inline-block", fontSize: 21, lineHeight: 1, padding: "5px 10px 6px", borderRadius: 9, background: PALM.lime, border: `3px solid ${PALM.ink}`, marginBottom: 5 }}>¡Ganó!</span>
          <Name text={`@${first.name}`} size={42} width={356} />
        </div>
      </div>
      {rest.length ? (
        <div style={{ padding: "6px 14px 8px", background: SOFT, borderTop: `4px solid ${PALM.ink}` }}>
          {rest.map((p, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, height: 44 }}>
              <span style={{ width: 36, flexShrink: 0, fontSize: 25, lineHeight: 1 }}>{p.place}.º</span>
              <Photo who={p} size={34} ring={PALM.ink} />
              <Name text={`@${p.name}`} size={25} width={360} />
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}
