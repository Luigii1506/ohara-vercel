"use client";

import { useEffect, useRef, useState } from "react";
import { PALM, stickerShadow } from "@/components/live-overlay/overlayTheme";
import { GRAY, Name, Photo, SOFT, StageCard, useLastSeen } from "@/components/live-overlay/scenes/SalaRoom";
import { SALA_URL } from "@/lib/chests/rules";
import { GIVEAWAY_COMMAND, GIVEAWAY_GRACE_MS, GIVEAWAY_PAGE, GIVEAWAY_PAGE_MS, GIVEAWAY_SPIN_MS, giveawayClock, winnersText, type GiveawayPerson, type LiveOverlayGiveaway } from "@/lib/giveaway/rules";
import { overlayNow } from "@/lib/live-overlay/clock";
import { playOverlaySfx } from "@/lib/live-overlay/sfx";

/**
 * Giveaway de fichas en el stream (Studio → Giveaway; lib/giveaway). Abierto = una franja: qué escribir, cuánto falta y cuántos van. Al cerrar giran los
 * nombres y salen los ganadores en la zona segura. Con una partida o el break en pantalla, los ganadores salen también en la franja, para no taparlos.
 */

export const GIVEAWAY_STRIP_H = 152;

/** «open» = se puede entrar · «drawing» = cerró y se está sorteando · «won» = los ganadores en pantalla */
export type GiveawayPhase = "none" | "open" | "drawing" | "won";

export function useGiveaway(giveaway: LiveOverlayGiveaway | null, reload: () => void, onReveal: () => void): GiveawayPhase {
  const [, tick] = useState(0);
  const endsAt = giveaway?.status === "ACTIVE" ? Date.parse(giveaway.endsAt) : null;
  const shownAt = giveaway?.status === "DONE" && giveaway.shownAt ? Date.parse(giveaway.shownAt) : null;
  const hideAt = giveaway?.status === "DONE" && giveaway.hideAt ? Date.parse(giveaway.hideAt) : null;
  // La lectura es la que sortea: hay que pedirla en cuanto cierra.
  useEffect(() => {
    if (endsAt === null) return;
    const left = endsAt - overlayNow();
    const timers = [window.setTimeout(() => tick((n) => n + 1), Math.max(0, left)), ...[250, 1500, 4000].map((ms) => window.setTimeout(reload, Math.max(0, left + GIVEAWAY_GRACE_MS) + ms))];
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [endsAt, reload]);
  useEffect(() => {
    if (hideAt === null) return;
    const timer = window.setTimeout(() => tick((n) => n + 1), Math.max(0, hideAt - overlayNow()) + 30);
    return () => window.clearTimeout(timer);
  }, [hideAt]);
  // Fanfarria y confeti cuando salen los nombres (al recargar OBS a la mitad, no).
  const reveal = useRef(onReveal);
  reveal.current = onReveal;
  useEffect(() => {
    if (shownAt === null) return;
    const left = shownAt + GIVEAWAY_SPIN_MS - overlayNow();
    if (left < -2000) return;
    const timer = window.setTimeout(() => {
      reveal.current();
      // Se dan las fichas en la lectura que sigue.
      window.setTimeout(reload, 1200);
    }, Math.max(0, left));
    return () => window.clearTimeout(timer);
  }, [shownAt, reload]);

  if (!giveaway) return "none";
  if (giveaway.status === "DONE") return giveaway.won.length && hideAt !== null && hideAt > overlayNow() ? "won" : "none";
  if (!giveaway.shown) return "none";
  return endsAt !== null && endsAt <= overlayNow() ? "drawing" : "open";
}

function useEvery(ms: number) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => tick((n) => n + 1), ms);
    return () => window.clearInterval(timer);
  }, [ms]);
  return overlayNow();
}

// ─── La franja ────────────────────────────────────────────────────────────

const frame = { boxSizing: "border-box", height: GIVEAWAY_STRIP_H, borderRadius: 18, border: `5px solid ${PALM.ink}`, background: PALM.white, boxShadow: stickerShadow(6), color: PALM.ink, overflow: "hidden", display: "flex", flexDirection: "column" } as const;
const foot = { background: PALM.ink, color: PALM.white, fontSize: 17, lineHeight: 1, padding: "6px 12px 7px", textAlign: "center", whiteSpace: "nowrap" } as const;

export function GiveawayStrip({ giveaway, phase, width }: { giveaway: LiveOverlayGiveaway; phase: GiveawayPhase; width: number }) {
  return phase === "won" ? <WinnersStrip giveaway={giveaway} width={width} /> : <OpenStrip giveaway={giveaway} width={width} />;
}

function OpenStrip({ giveaway, width }: { giveaway: LiveOverlayGiveaway; width: number }) {
  const left = Date.parse(giveaway.endsAt) - useEvery(200);
  const closed = left <= 0;
  const hurry = left <= 10_000;
  // Quien entra se ve: su foto llega primero y el número brinca.
  const [bump, setBump] = useState(0);
  const last = useRef(giveaway.total);
  useEffect(() => {
    if (giveaway.total > last.current) setBump((n) => n + 1);
    last.current = giveaway.total;
  }, [giveaway.total]);
  return (
    <div className="shrink-0" style={{ ...frame, width }}>
      <style>{"@keyframes giveaway-bump{0%{transform:scale(1)}35%{transform:scale(1.28)}100%{transform:scale(1)}}"}</style>
      <div style={{ display: "flex", flex: 1, minHeight: 0, background: PALM.yellow, borderBottom: `4px solid ${PALM.ink}` }}>
        <div style={{ flex: 1, minWidth: 0, padding: "6px 14px 0" }}>
          <div style={{ fontSize: 17, lineHeight: 1 }}>{closed ? `Giveaway · ${winnersText(giveaway.winners)}` : "Gana una ficha para jugar"}</div>
          <div style={{ fontSize: 37, lineHeight: 1.05, whiteSpace: "nowrap" }}>{closed ? "Sorteando…" : <>Escribe {GIVEAWAY_COMMAND}</>}</div>
        </div>
        {closed ? null : (
          <div style={{ minWidth: 118, padding: "0 14px", display: "grid", placeItems: "center", background: hurry ? PALM.red : PALM.ink, color: PALM.white, fontSize: 40, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>{giveawayClock(left)}</div>
        )}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, height: 44, padding: "0 12px" }}>
        {giveaway.recent.length ? (
          <span style={{ display: "flex", flexShrink: 0 }}>
            {giveaway.recent.slice(0, 6).map((p, i) => (
              <span key={p.id} style={{ display: "flex", marginLeft: i ? -10 : 0, zIndex: 6 - i, position: "relative" }}>
                <Photo who={p} size={32} ring={PALM.ink} />
              </span>
            ))}
          </span>
        ) : null}
        <span key={bump} style={{ fontSize: 24, lineHeight: 1, whiteSpace: "nowrap", transformOrigin: "left center", animation: bump ? "giveaway-bump 420ms ease-out" : undefined }}>
          {giveaway.total === 0 ? "Sé el primero" : giveaway.total === 1 ? "1 participa" : `${giveaway.total} participan`}
        </span>
        <span style={{ marginLeft: "auto", flexShrink: 0, fontSize: 21, lineHeight: 1, padding: "5px 11px 6px", borderRadius: 9, background: PALM.lime, border: `3px solid ${PALM.ink}` }}>{winnersText(giveaway.winners)}</span>
      </div>
      <div style={foot}>Solo con tu cuenta vinculada en oharatcg.com</div>
    </div>
  );
}

const STRIP_PAGE = 2;
function WinnersStrip({ giveaway, width }: { giveaway: LiveOverlayGiveaway; width: number }) {
  const { spinning, name, page } = useReveal(giveaway, STRIP_PAGE, 3000);
  const shown = spinning ? [name] : page;
  return (
    <div className="shrink-0" style={{ ...frame, width }}>
      <div style={{ background: PALM.yellow, borderBottom: `4px solid ${PALM.ink}`, padding: "7px 14px 8px", fontSize: 28, lineHeight: 1 }}>{spinning ? "Sorteando…" : giveaway.won.length === 1 ? "¡Ganó una ficha!" : "¡Ganaron una ficha!"}</div>
      <div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: shown.length > 1 ? "1fr 1fr" : "1fr", alignItems: "center", gap: 10, padding: "0 12px" }}>
        {shown.map((p) => (
          <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
            <Photo who={p} size={42} ring={PALM.ink} />
            <Name text={`@${p.name}`} size={shown.length > 1 ? 24 : 30} width={shown.length > 1 ? 178 : 400} />
          </div>
        ))}
      </div>
      <div style={foot}>Juega en {SALA_URL}</div>
    </div>
  );
}

// ─── Los ganadores ────────────────────────────────────────────────────────

/** Los nombres que giran, cada vez más lento, y luego los ganadores (de a `size`). */
function useReveal(giveaway: LiveOverlayGiveaway, size: number, pageMs: number) {
  const now = useEvery(50);
  const since = now - Date.parse(giveaway.shownAt ?? "");
  const spinning = since < GIVEAWAY_SPIN_MS;
  const bag = giveaway.recent.length ? giveaway.recent : giveaway.won;
  const progress = Math.min(1, Math.max(0, since / GIVEAWAY_SPIN_MS));
  const step = Math.floor((1 - (1 - progress) ** 2.2) * 34);
  const lastStep = useRef(step);
  useEffect(() => {
    if (step === lastStep.current) return;
    lastStep.current = step;
    if (spinning) playOverlaySfx("tick");
  }, [step, spinning]);
  const pages = Math.max(1, Math.ceil(giveaway.won.length / size));
  const at = pages > 1 ? Math.floor(Math.max(0, since - GIVEAWAY_SPIN_MS) / pageMs) % pages : 0;
  return { spinning, name: bag[step % bag.length], page: giveaway.won.slice(at * size, at * size + size), at, pages };
}

export function GiveawayWinnersScene({ giveaway, visible, className, onShowing }: { giveaway: LiveOverlayGiveaway | null; visible: boolean; className?: string; onShowing: (showing: boolean) => void }) {
  const last = useLastSeen(visible ? giveaway : null);
  return (
    <StageCard visible={visible} className={className} onShowing={onShowing}>
      {last ? <Winners key={`${last.id}:${last.shownAt}`} giveaway={last} /> : null}
    </StageCard>
  );
}

function Winners({ giveaway }: { giveaway: LiveOverlayGiveaway }) {
  const { spinning, name, page, at, pages } = useReveal(giveaway, GIVEAWAY_PAGE, GIVEAWAY_PAGE_MS);
  const { won, total } = giveaway;
  const wide = won.length > 3;
  // Con varias páginas la tarjeta no cambia de alto.
  const rows = wide ? Math.ceil(Math.min(GIVEAWAY_PAGE, won.length) / 2) : won.length;
  const rowH = wide ? 74 : won.length === 1 ? 214 : won.length === 2 ? 107 : 78;
  return (
    <>
      <style>{"@keyframes giveaway-in{0%{opacity:0;transform:scale(.6)}65%{opacity:1;transform:scale(1.07)}100%{opacity:1;transform:scale(1)}}"}</style>
      <div style={{ display: "flex", alignItems: "center", gap: 12, background: PALM.yellow, borderBottom: `5px solid ${PALM.ink}`, padding: "11px 14px 13px" }}>
        <div style={{ flex: 1, minWidth: 0, fontSize: 35, lineHeight: 1, whiteSpace: "nowrap" }}>{spinning ? "Sorteando…" : won.length === 1 ? "¡Ganó una ficha!" : "¡Ganaron una ficha!"}</div>
        <div style={{ flexShrink: 0, fontSize: 19, lineHeight: 1, padding: "7px 11px 8px", borderRadius: 11, background: PALM.white, border: `3px solid ${PALM.ink}` }}>{total === 1 ? "1 participó" : `${total} participaron`}</div>
      </div>
      <div style={{ height: Math.max(214, rows * rowH) + 16, padding: "8px 14px" }}>
        {spinning ? (
          <div style={{ height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10 }}>
            <Photo who={name} size={112} ring={PALM.ink} />
            <Centered text={`@${name.name}`} size={40} color={GRAY} />
          </div>
        ) : won.length === 1 ? (
          <div style={{ height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, animation: "giveaway-in 520ms cubic-bezier(.22,1,.36,1) both" }}>
            <Photo who={won[0]} size={132} ring={PALM.ink} />
            <Centered text={`@${won[0].name}`} size={52} />
          </div>
        ) : (
          <ul key={at} style={{ margin: 0, padding: 0, listStyle: "none", height: "100%", display: "grid", gridTemplateColumns: wide ? "1fr 1fr" : "1fr", gridAutoRows: rowH, columnGap: 14, alignContent: "center" }}>
            {page.map((p: GiveawayPerson, i) => (
              <li key={p.id} style={{ display: "flex", alignItems: "center", gap: wide ? 10 : 16, minWidth: 0, animation: `giveaway-in 460ms ${i * 130}ms cubic-bezier(.22,1,.36,1) both` }}>
                <Photo who={p} size={wide ? 54 : won.length === 2 ? 84 : 62} ring={PALM.ink} />
                <Name text={`@${p.name}`} size={wide ? 27 : 40} width={wide ? 172 : 380} />
              </li>
            ))}
          </ul>
        )}
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 14, background: spinning ? SOFT : PALM.ink, color: spinning ? PALM.ink : PALM.white, borderTop: spinning ? `4px solid ${PALM.ink}` : undefined, fontSize: 25, lineHeight: 1, padding: spinning ? "6px 14px 10px" : "10px 14px 10px" }}>
        {spinning ? (
          winnersText(won.length)
        ) : (
          <>
            <span>
              Juega en <span style={{ color: PALM.yellow }}>{SALA_URL}</span>
            </span>
            {pages > 1 ? <span style={{ fontSize: 19 }}>{`${at + 1}/${pages}`}</span> : null}
          </>
        )}
      </div>
    </>
  );
}

/** Un nombre al centro; si no cabe, se hace angosto. */
function Centered({ text, size, color = PALM.ink }: { text: string; size: number; color?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState(1);
  useEffect(() => {
    if (ref.current) setFit(Math.min(1, 480 / Math.max(1, ref.current.offsetWidth)));
  }, [text, size]);
  return (
    <span ref={ref} style={{ fontSize: size, lineHeight: 1.1, whiteSpace: "nowrap", color, transform: `scaleX(${fit})` }}>
      {text}
    </span>
  );
}
