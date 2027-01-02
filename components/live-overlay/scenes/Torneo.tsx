"use client";

import { useEffect, useRef, useState } from "react";
import { PALM } from "@/components/live-overlay/overlayTheme";
import { GRAY, Name, Photo, SOFT, StageCard, useLastSeen } from "@/components/live-overlay/scenes/SalaRoom";
import { GAMES, SALA_URL } from "@/lib/chests/rules";
import { TORNEO_COMMAND } from "@/lib/chests/torneo/bracket";
import type { StreamPerson, TorneoOnStream } from "@/lib/chests/torneo/vista";
import { playOverlaySfx } from "@/lib/live-overlay/sfx";

/**
 * Lo de un torneo que sale solo (lib/chests/torneo/envivo.ts). «lista»: el dueño pasa lista, quien escribe «!torneo» aparece aquí. «duelo»: a quién le toca y quién no ha
 * entrado a la sala; en cuanto el dueño empieza se ve la partida. Si la llave también está puesta, se turnan.
 */
const PAGE_MS = 5000;
const DUEL_MS = 12_000;
const BRACKET_MS = 8000;

/** La llave y el duelo ocupan el mismo lugar: con las dos puestas, un rato cada una. Regresa true = le toca a la llave. */
export function useTurns(both: boolean) {
  const [bracket, setBracket] = useState(false);
  useEffect(() => {
    if (!both) return setBracket(false);
    const timer = window.setTimeout(() => setBracket(!bracket), bracket ? BRACKET_MS : DUEL_MS);
    return () => window.clearTimeout(timer);
  }, [both, bracket]);
  return both && bracket;
}

export default function TorneoScene({ torneo, visible, className, onShowing }: { torneo: TorneoOnStream | null; visible: boolean; className?: string; onShowing: (showing: boolean) => void }) {
  const last = useLastSeen(torneo);
  const on = torneo !== null && visible;
  // Suena cuando alguien confirma o entra, y cuando se llama a los que siguen.
  const sound = useRef<string | null>(null);
  const now = !on ? null : torneo.kind === "lista" ? `l${torneo.id}:${torneo.count}` : `d${torneo.id}:${torneo.of}:${torneo.people.filter((p) => p.here).length}`;
  useEffect(() => {
    if (now && sound.current !== null && sound.current !== now) playOverlaySfx("ding");
    sound.current = now ?? sound.current ?? "";
  }, [now]);
  return (
    <StageCard visible={on} className={className} onShowing={onShowing}>
      <style>{"@keyframes torneo-in{0%{opacity:0;transform:scale(.6)}65%{opacity:1;transform:scale(1.06)}100%{opacity:1;transform:scale(1)}}"}</style>
      {last?.kind === "lista" ? <Roll t={last} /> : last ? <Duel t={last} /> : null}
    </StageCard>
  );
}

const head = { display: "flex", alignItems: "center", gap: 12, background: PALM.yellow, borderBottom: `5px solid ${PALM.ink}`, padding: "7px 14px 9px" } as const;
const foot = { background: PALM.ink, color: PALM.white, fontSize: 25, lineHeight: 1, padding: "8px 14px 10px", textAlign: "center" } as const;

function usePage(pages: number) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (pages < 2) return;
    const timer = window.setInterval(() => setTick((n) => n + 1), PAGE_MS);
    return () => window.clearInterval(timer);
  }, [pages]);
  return pages > 1 ? tick % pages : 0;
}

// ─── La lista ─────────────────────────────────────────────────────────────

const PER_PAGE = 10;
const MISSING = 3;
function Roll({ t }: { t: Extract<TorneoOnStream, { kind: "lista" }> }) {
  const pages = Math.ceil(t.people.length / PER_PAGE);
  const page = usePage(pages);
  // Quien acaba de llegar se ve primero: al entrar alguien se regresa a la primera página.
  const [fresh, setFresh] = useState(false);
  const before = useRef(t.count);
  useEffect(() => {
    const more = t.count > before.current;
    before.current = t.count;
    if (!more) return;
    setFresh(true);
    const timer = window.setTimeout(() => setFresh(false), 3000);
    return () => window.clearTimeout(timer);
  }, [t.count]);
  const at = fresh ? 0 : page;
  const shown = t.people.slice(at * PER_PAGE, at * PER_PAGE + PER_PAGE);
  const rows = Math.min(PER_PAGE, Math.max(4, t.people.length)) / 2;
  return (
    <>
      <div style={head}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 18, lineHeight: 1.1 }}>{t.open ? "¿Quieres jugar el torneo?" : "¿Estás para el torneo?"}</div>
          <div style={{ fontSize: 38, lineHeight: 1.05, whiteSpace: "nowrap" }}>Escribe {TORNEO_COMMAND}</div>
        </div>
        <div style={{ flexShrink: 0, textAlign: "center", padding: "5px 12px 7px", borderRadius: 12, background: t.count && t.count >= t.total ? PALM.lime : PALM.white, border: `3px solid ${PALM.ink}` }}>
          <div key={t.count} style={{ fontSize: 34, lineHeight: 1, animation: "torneo-in 420ms ease-out" }}>{t.count}</div>
          <div style={{ fontSize: 15, lineHeight: 1 }}>{t.open && t.count >= t.total ? (t.count === 1 ? "entró" : "entraron") : `de ${t.total}`}</div>
        </div>
      </div>
      <div style={{ padding: "7px 14px 8px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 19, lineHeight: 1.2, marginBottom: 3 }}>
          <span>Ya están</span>
          {pages > 1 ? <span style={{ color: GRAY }}>{`${at + 1} de ${pages}`}</span> : null}
        </div>
        {shown.length ? (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gridAutoRows: 42, columnGap: 12, height: Math.ceil(rows) * 42 }}>
            {shown.map((p) => (
              <div key={p.name} style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0, animation: "torneo-in 420ms ease-out both" }}>
                <span style={{ position: "relative", display: "flex", flexShrink: 0 }}>
                  <Photo who={p} size={34} ring={PALM.ink} />
                  <Check />
                </span>
                <Name text={`@${p.name}`} size={22} width={190} />
              </div>
            ))}
          </div>
        ) : (
          <div style={{ height: 84, display: "grid", placeItems: "center", fontSize: 25, color: GRAY }}>Sé la primera persona</div>
        )}
      </div>
      {t.missing.length ? <Missing people={t.missing} count={t.total - t.count} /> : null}
      {t.open ? <div style={{ padding: "7px 14px 9px", background: SOFT, borderTop: `4px solid ${PALM.ink}`, fontSize: 21, lineHeight: 1, textAlign: "center" }}>Entras con una ficha de juego</div> : null}
      <div style={foot}>
        Para jugar entra en <span style={{ color: PALM.yellow }}>{SALA_URL}</span>
      </div>
    </>
  );
}

function Check() {
  return (
    <svg viewBox="0 0 20 20" width={18} height={18} aria-hidden style={{ position: "absolute", right: -6, bottom: -4 }}>
      <circle cx="10" cy="10" r="9" fill={PALM.lime} stroke={PALM.ink} strokeWidth="2" />
      <path d="M5.8 10.4l2.9 2.9 5.4-6" fill="none" stroke={PALM.ink} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Quién falta, de a pocos: así se entera quien está viendo y no ha escrito. */
function Missing({ people, count }: { people: StreamPerson[]; count: number }) {
  const pages = Math.ceil(people.length / MISSING);
  const page = usePage(pages);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, height: 50, padding: "0 14px", background: SOFT, borderTop: `4px solid ${PALM.ink}` }}>
      <span style={{ flexShrink: 0, fontSize: 20, lineHeight: 1 }}>{count === 1 ? "Falta 1" : `Faltan ${count}`}</span>
      <span style={{ display: "flex", flex: 1, minWidth: 0, gap: 10 }}>
        {people.slice(page * MISSING, page * MISSING + MISSING).map((p) => (
          <Name key={p.name} text={`@${p.name}`} size={18} width={119} color={GRAY} />
        ))}
      </span>
    </div>
  );
}

// ─── A quién le toca ──────────────────────────────────────────────────────

function Duel({ t }: { t: Extract<TorneoOnStream, { kind: "duelo" }> }) {
  const known = t.people.every((p) => p.here !== null);
  const missing = t.people.filter((p) => p.here === false).length;
  const versus = t.people.length === 2;
  return (
    <>
      <div style={head}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Name text={[t.match, t.part].filter(Boolean).join(" · ")} size={18} width={known ? 330 : 480} />
          <Name text={t.game ? GAMES[t.game].name.es : t.name} size={31} width={known ? 330 : 480} />
        </div>
        {known ? (
          <div style={{ flexShrink: 0, fontSize: 23, lineHeight: 1, padding: "9px 12px 10px", borderRadius: 12, background: missing ? PALM.white : PALM.lime, border: `3px solid ${PALM.ink}` }}>{missing === 0 ? "¡Listos!" : missing === 1 ? "Falta 1" : `Faltan ${missing}`}</div>
        ) : null}
      </div>
      {t.teams ? (
        <Teams key={t.of} t={t} teams={t.teams} />
      ) : versus ? (
        <div key={t.of} style={{ display: "grid", gridTemplateColumns: "1fr 62px 1fr", alignItems: "center", padding: "14px 10px 12px" }}>
          <Fighter p={t.people[0]} />
          <span style={{ justifySelf: "center", display: "grid", placeItems: "center", width: 62, height: 62, borderRadius: 999, background: PALM.ink, color: PALM.yellow, fontSize: 30, lineHeight: 1, animation: "torneo-in 520ms 260ms ease-out both" }}>VS</span>
          <Fighter p={t.people[1]} />
        </div>
      ) : (
        <div key={t.of} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gridAutoRows: 62, columnGap: 12, padding: "8px 14px" }}>
          {t.people.map((p) => (
            <div key={p.name} style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0, animation: "torneo-in 420ms ease-out both" }}>
              <Photo who={p} size={46} ring={PALM.ink} dim={p.here === false} />
              <span style={{ minWidth: 0 }}>
                <Name text={`@${p.name}`} size={22} width={180} />
                <Tag p={p} small />
              </span>
            </div>
          ))}
        </div>
      )}
      <div style={foot}>
        {known && !missing ? "¡Ya va a empezar!" : <>Entra ya en <span style={{ color: PALM.yellow }}>{SALA_URL}</span></>}
      </div>
    </>
  );
}

/** Equipo contra equipo: cada quien con su nombre y si ya entró. */
function Teams({ t, teams }: { t: Extract<TorneoOnStream, { kind: "duelo" }>; teams: { name: string; score: number | null }[] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 58px 1fr", alignItems: "center", padding: "9px 10px 10px" }}>
      {teams.map((team, side) => (
        <div key={team.name} style={{ gridColumn: side * 2 + 1, gridRow: 1, minWidth: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", fontSize: 25, lineHeight: 1.1, paddingBottom: 3 }}>
            <span>{team.name}</span>
            {team.score !== null ? <span style={{ fontSize: 18 }}>{`${team.score} ${team.score === 1 ? "ganada" : "ganadas"}`}</span> : null}
          </div>
          {t.people
            .filter((p) => p.side === side)
            .map((p) => (
              <div key={p.name} style={{ display: "flex", alignItems: "center", gap: 9, height: 50, minWidth: 0, animation: "torneo-in 420ms ease-out both" }}>
                <Photo who={p} size={40} ring={PALM.ink} dim={p.here === false} />
                <span style={{ minWidth: 0 }}>
                  <Name text={`@${p.name}`} size={20} width={166} />
                  <Tag p={p} small />
                </span>
              </div>
            ))}
        </div>
      ))}
      <span style={{ gridColumn: 2, gridRow: 1, justifySelf: "center", display: "grid", placeItems: "center", width: 42, height: 42, borderRadius: 999, background: PALM.ink, color: PALM.yellow, fontSize: 20, lineHeight: 1 }}>VS</span>
    </div>
  );
}

type Who = Extract<TorneoOnStream, { kind: "duelo" }>["people"][number];
function Fighter({ p }: { p: Who }) {
  return (
    <div style={{ minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 6, animation: "torneo-in 460ms ease-out both" }}>
      <Photo who={p} size={112} ring={PALM.ink} dim={p.here === false} />
      <div style={{ maxWidth: 212, textAlign: "center" }}>
        <Name text={`@${p.name}`} size={27} width={212} />
      </div>
      <Tag p={p} />
    </div>
  );
}
function Tag({ p, small = false }: { p: Who; small?: boolean }) {
  const text = [p.score !== null ? `${p.score} ${p.score === 1 ? "ganada" : "ganadas"}` : "", p.here === null ? "" : p.here ? "Ya entró" : "Falta"].filter(Boolean).join(" · ");
  if (!text) return null;
  return <span style={{ display: "inline-block", fontSize: small ? 15 : 20, lineHeight: 1, padding: small ? "3px 8px 4px" : "5px 11px 6px", borderRadius: 9, whiteSpace: "nowrap", background: p.here ? PALM.lime : p.here === false ? PALM.ink : SOFT, color: p.here === false ? PALM.white : PALM.ink }}>{text}</span>;
}
