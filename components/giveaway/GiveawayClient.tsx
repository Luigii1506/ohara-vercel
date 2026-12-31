"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Gift, Minus, MonitorOff, MonitorPlay, Plus, Shuffle, UserX, Users } from "lucide-react";
import { PlatformIcon } from "@/components/live-stream/PlatformIcon";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioCardBody,
  StudioCardFooter,
  StudioCardHeader,
  StudioChips,
  StudioEmpty,
  StudioIconButton,
  StudioInput,
  StudioPage,
} from "@/components/studio/ui";
import { customerHref } from "@/lib/customers/links";
import {
  GIVEAWAY_COMMAND,
  GIVEAWAY_MAX_SEC,
  GIVEAWAY_MAX_WINNERS,
  GIVEAWAY_MINUTES,
  giveawayClock,
  winnersText,
  type GiveawayBoard,
  type GiveawayEntrant,
  type GiveawayView,
} from "@/lib/giveaway/rules";
import { SHOP_TZ } from "@/lib/time/shopZone";
import { cn } from "@/lib/utils";

/**
 * Studio → Giveaway (dueño 2026-12-30; lib/giveaway): prenderlo con cuántos ganan y cuánto dura, ver quién entra y, al acabarse el tiempo, quién ganó.
 * Se sortea solo y las fichas se dan solas.
 */

const MAX_MINUTES = GIVEAWAY_MAX_SEC / 60;
const when = (iso: string) => new Intl.DateTimeFormat("es-MX", { timeZone: SHOP_TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

type Send = (body: Record<string, unknown>) => Promise<boolean>;

export default function GiveawayClient() {
  const [board, setBoard] = useState<GiveawayBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Hora del servidor menos la de esta computadora. */
  const skew = useRef(0);
  // Lo que se pidió antes de un cambio no debe pisarlo.
  const turn = useRef(0);

  const take = (data: GiveawayBoard) => {
    skew.current = Date.parse(data.now) - Date.now();
    setBoard(data);
  };
  const load = useCallback(async () => {
    const mine = turn.current;
    try {
      const res = await fetch("/api/admin/giveaway", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error);
      if (turn.current === mine) take(data as GiveawayBoard);
    } catch (err) {
      setError((err instanceof Error && err.message) || "No pudimos cargar el giveaway");
    }
  }, []);
  const send: Send = async (body) => {
    turn.current += 1;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/giveaway", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "No pudimos guardar el cambio");
      take(data as GiveawayBoard);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos guardar el cambio");
      return false;
    } finally {
      turn.current += 1;
      setBusy(false);
    }
  };

  const open = Boolean(board?.active);
  useEffect(() => {
    void load();
    const timer = window.setInterval(load, open ? 2000 : 8000);
    return () => window.clearInterval(timer);
  }, [load, open]);

  return (
    <StudioPage>
      {error ? (
        <StudioBanner tone="danger" onDismiss={() => setError(null)}>
          {error}
        </StudioBanner>
      ) : null}
      {!board ? (
        <div className="h-64 animate-pulse rounded-st-lg border border-st-border bg-st-surface" />
      ) : (
        <>
          <div className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            {board.active ? <Running giveaway={board.active} skew={skew.current} busy={busy} send={send} /> : <Setup last={board.past[0] ?? null} live={board.live} busy={busy} send={send} />}
            {board.active ? <People people={board.active.people} outside={board.active.outside} /> : <Latest giveaway={board.past[0] ?? null} busy={busy} send={send} />}
          </div>
          <Past rows={board.active ? board.past : board.past.slice(1)} busy={busy} canShow={!board.active} send={send} />
        </>
      )}
    </StudioPage>
  );
}

// ─── Prenderlo ────────────────────────────────────────────────────────────

function Setup({ last, live, busy, send }: { last: GiveawayView | null; live: boolean; busy: boolean; send: Send }) {
  // Arranca como el último que hiciste.
  const [winners, setWinners] = useState(last?.winners ?? 1);
  const lastMinutes = last ? last.durationSec / 60 : 5;
  const isPreset = (GIVEAWAY_MINUTES as readonly number[]).includes(lastMinutes);
  const [minutes, setMinutes] = useState<number | null>(isPreset ? lastMinutes : null);
  const [custom, setCustom] = useState(isPreset ? "" : String(lastMinutes));
  const [show, setShow] = useState(last?.shown ?? true);
  const chosen = minutes ?? Number(custom);
  const ok = Number.isInteger(chosen) && chosen >= 1 && chosen <= MAX_MINUTES;
  return (
    <StudioCard>
      <StudioCardHeader title="Nuevo giveaway" icon={Gift} />
      <StudioCardBody className="flex flex-col gap-5">
        <Row label="Ganadores" hint="Una ficha para cada quien">
          <Stepper value={winners} onChange={setWinners} />
        </Row>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-st-text">Cuánto dura</span>
          <div className="flex flex-wrap items-center gap-2">
            <StudioChips<number | null> label="Cuánto dura" value={minutes} onChange={setMinutes} options={[...GIVEAWAY_MINUTES.map((m) => ({ value: m as number | null, label: `${m} min` })), { value: null, label: "Otro" }]} />
            {minutes === null ? (
              <span className="flex items-center gap-2 text-[13px] text-st-subtle">
                <StudioInput autoFocus inputMode="numeric" value={custom} onChange={(e) => setCustom(e.target.value.replace(/\D/g, "").slice(0, 3))} aria-label="Minutos" className="w-20 text-center tabular-nums" /> minutos{ok || !custom ? "" : ` (de 1 a ${MAX_MINUTES})`}
              </span>
            ) : null}
          </div>
        </div>
        <Row label="Anuncio en el stream" hint="Qué escribir, cuánto falta y cuántos van">
          <Switch checked={show} onChange={setShow} label="Anuncio en el stream" />
        </Row>
      </StudioCardBody>
      <StudioCardFooter>
        <span className="min-w-0 flex-1 basis-40 text-[13px] text-st-subtle">{live ? `Entra quien escriba ${GIVEAWAY_COMMAND} con su cuenta vinculada.` : "No hay live al aire: nadie podría entrar todavía."}</span>
        <StudioButton variant="primary" disabled={busy || !ok} onClick={() => void send({ op: "start", winners, durationSec: chosen * 60, show })}>
          <Gift className="h-4 w-4" /> Empezar
        </StudioButton>
      </StudioCardFooter>
    </StudioCard>
  );
}

function Row({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex min-w-0 flex-col">
        <span className="text-[13px] font-medium text-st-text">{label}</span>
        <span className="text-xs text-st-subtle">{hint}</span>
      </div>
      {children}
    </div>
  );
}

function Stepper({ value, onChange, disabled }: { value: number; onChange: (n: number) => void; disabled?: boolean }) {
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <StudioIconButton variant="secondary" size="icon" label="Un ganador menos" disabled={disabled || value <= 1} onClick={() => onChange(value - 1)}>
        <Minus className="h-4 w-4" />
      </StudioIconButton>
      <span className="w-10 text-center text-xl font-semibold tabular-nums text-st-ink" aria-live="polite">
        {value}
      </span>
      <StudioIconButton variant="secondary" size="icon" label="Un ganador más" disabled={disabled || value >= GIVEAWAY_MAX_WINNERS} onClick={() => onChange(value + 1)}>
        <Plus className="h-4 w-4" />
      </StudioIconButton>
    </div>
  );
}

function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)} className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-45", checked ? "bg-st-ok-strong" : "bg-st-border")}>
      <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-st-surface shadow-sm transition-all", checked ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}

// ─── Mientras está abierto ────────────────────────────────────────────────

function Running({ giveaway, skew, busy, send }: { giveaway: NonNullable<GiveawayBoard["active"]>; skew: number; busy: boolean; send: Send }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => tick((n) => n + 1), 250);
    return () => window.clearInterval(timer);
  }, []);
  const [sure, setSure] = useState(false);
  const left = Date.parse(giveaway.endsAt) - (Date.now() + skew);
  const closed = left <= 0;
  return (
    <StudioCard>
      <StudioCardHeader
        title={closed ? "Sorteando…" : "Giveaway abierto"}
        icon={Gift}
        actions={
          <StudioBadge tone={closed ? "gold" : "live"} dot={!closed}>
            {winnersText(giveaway.winners)}
          </StudioBadge>
        }
      />
      <StudioCardBody className="flex flex-col gap-5">
        <div className="flex items-end justify-between gap-4">
          <div className="flex flex-col">
            <span className="text-[13px] text-st-subtle">Tiempo</span>
            <span className={cn("text-5xl font-semibold tabular-nums leading-none", left <= 10_000 ? "text-st-live-ink" : "text-st-ink")}>{giveawayClock(left)}</span>
          </div>
          <div className="flex flex-col items-end">
            <span className="text-[13px] text-st-subtle">Participan</span>
            <span className="text-5xl font-semibold tabular-nums leading-none text-st-ink">{giveaway.people.length}</span>
          </div>
        </div>
        <Row label="Ganadores" hint="Una ficha para cada quien">
          <Stepper value={giveaway.winners} disabled={busy || closed} onChange={(winners) => void send({ op: "winners", winners })} />
        </Row>
        <Row label="Anuncio en el stream" hint="Los ganadores salen aunque lo apagues">
          <Switch checked={giveaway.shown} disabled={busy} onChange={(show) => void send({ op: "show", show })} label="Anuncio en el stream" />
        </Row>
      </StudioCardBody>
      <StudioCardFooter>
        {sure ? (
          <>
            <span className="min-w-0 flex-1 text-[13px] text-st-text">¿Cancelarlo sin ganadores?</span>
            <StudioButton onClick={() => setSure(false)}>No</StudioButton>
            <StudioButton variant="danger" disabled={busy} onClick={() => void send({ op: "cancel" })}>
              Sí, cancelar
            </StudioButton>
          </>
        ) : (
          <>
            <StudioButton variant="danger-ghost" disabled={busy || closed} onClick={() => setSure(true)}>
              Cancelar
            </StudioButton>
            <span className="flex-1" />
            <StudioButton disabled={busy || closed} onClick={() => void send({ op: "time", sec: 60 })}>
              <Plus className="h-4 w-4" /> 1 min
            </StudioButton>
            <StudioButton variant="primary" className="w-full sm:w-auto" disabled={busy || closed} onClick={() => void send({ op: "draw" })}>
              <Shuffle className="h-4 w-4" /> Sortear ya
            </StudioButton>
          </>
        )}
      </StudioCardFooter>
    </StudioCard>
  );
}

function People({ people, outside }: { people: GiveawayEntrant[]; outside: GiveawayEntrant[] }) {
  const [tab, setTab] = useState<"in" | "out">("in");
  const list = tab === "in" ? people : outside;
  return (
    <StudioCard>
      <div className="flex items-center border-b border-st-border-soft px-[18px] py-3">
        <StudioChips
          label="Quién lo escribió"
          value={tab}
          onChange={setTab}
          options={[
            { value: "in", label: "Participan", count: people.length },
            { value: "out", label: "Sin cuenta vinculada", count: outside.length },
          ]}
        />
      </div>
      {list.length ? (
        <>
          {tab === "out" ? <p className="px-[18px] pt-3 text-[13px] text-st-subtle">Lo escribieron, pero no participan. Si vinculan su cuenta antes de que acabe el tiempo, entran solos.</p> : null}
          <ul className="grid max-h-[380px] grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-x-4 overflow-y-auto px-[18px] py-2.5">
            {list.map((p) => (
              <li key={p.id} className="min-w-0 py-1.5">
                <Person who={p} />
              </li>
            ))}
          </ul>
        </>
      ) : (
        <StudioEmpty icon={tab === "in" ? Users : UserX} title={tab === "in" ? "Todavía no entra nadie" : "Todos tienen su cuenta vinculada"} description={tab === "in" ? `Aquí salen en cuanto escriban ${GIVEAWAY_COMMAND} en el chat.` : undefined} />
      )}
    </StudioCard>
  );
}

function Person({ who, big = false }: { who: GiveawayEntrant; big?: boolean }) {
  const [broken, setBroken] = useState(false);
  const size = big ? "h-11 w-11" : "h-7 w-7";
  const inside = (
    <>
      {who.avatarUrl && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={who.avatarUrl} alt="" onError={() => setBroken(true)} className={cn(size, "shrink-0 rounded-full object-cover ring-1 ring-st-border")} />
      ) : (
        <span className={cn(size, "grid shrink-0 place-items-center rounded-full bg-st-muted text-xs font-semibold uppercase text-st-subtle ring-1 ring-st-border")}>{who.name.slice(0, 1)}</span>
      )}
      <span className={cn("truncate font-medium text-st-ink", big ? "text-base" : "text-[13px]")} title={`@${who.name}`}>
        @{who.name}
      </span>
      {who.platform === "tiktok" ? <PlatformIcon platform="tiktok" className="h-3 w-3 shrink-0" /> : null}
    </>
  );
  const row = "flex min-w-0 items-center gap-2.5";
  return who.customerId ? (
    <Link href={customerHref(who.customerId)} className={cn(row, "hover:underline")}>
      {inside}
    </Link>
  ) : (
    <span className={row}>{inside}</span>
  );
}

// ─── Los que ya pasaron ───────────────────────────────────────────────────

const summary = (g: GiveawayView) => `${when(g.startedAt)} · ${g.entrants === 1 ? "1 participó" : `${g.entrants} participaron`}`;

function OnAirButton({ giveaway, busy, send }: { giveaway: GiveawayView; busy: boolean; send: Send }) {
  return giveaway.won.length ? (
    <StudioButton size="sm" variant={giveaway.onAir ? "gold" : "secondary"} disabled={busy} onClick={() => void send({ op: "winners_on_air", id: giveaway.id, show: !giveaway.onAir })}>
      {giveaway.onAir ? <MonitorOff className="h-3.5 w-3.5" /> : <MonitorPlay className="h-3.5 w-3.5" />} {giveaway.onAir ? "Quitar del stream" : "Poner en el stream"}
    </StudioButton>
  ) : null;
}

function Latest({ giveaway, busy, send }: { giveaway: GiveawayView | null; busy: boolean; send: Send }) {
  if (!giveaway)
    return (
      <StudioCard>
        <StudioEmpty icon={Gift} title="Todavía no haces ninguno" description="Aquí van a salir los ganadores de cada giveaway." />
      </StudioCard>
    );
  return (
    <StudioCard>
      <StudioCardHeader title={giveaway.won.length ? "Últimos ganadores" : "El último no tuvo ganadores"} description={summary(giveaway)} actions={<OnAirButton giveaway={giveaway} busy={busy} send={send} />} />
      {giveaway.won.length ? (
        <ul className="grid max-h-[380px] grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-x-4 gap-y-1 overflow-y-auto px-[18px] py-3">
          {giveaway.won.map((p) => (
            <li key={p.id} className="flex min-w-0 flex-col gap-0.5 py-1.5">
              <Person who={p} big />
              {p.paid ? null : <span className="pl-[54px] text-xs text-st-warn-ink">Su ficha va en camino</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-[18px] py-4 text-[13px] text-st-subtle">Nadie con su cuenta vinculada escribió {GIVEAWAY_COMMAND}.</p>
      )}
    </StudioCard>
  );
}

function Past({ rows, busy, canShow, send }: { rows: GiveawayView[]; busy: boolean; canShow: boolean; send: Send }) {
  if (!rows.length) return null;
  return (
    <StudioCard>
      <StudioCardHeader title="Anteriores" />
      <ul className="divide-y divide-st-border-soft">
        {rows.map((g) => (
          <li key={g.id} className="flex flex-col gap-2 px-[18px] py-3 sm:flex-row sm:items-center sm:gap-4">
            <span className="shrink-0 text-[13px] text-st-subtle sm:w-60">{summary(g)}</span>
            <div className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1.5">{g.won.length ? g.won.map((p) => <Person key={p.id} who={p} />) : <span className="text-[13px] text-st-subtle">Sin ganadores</span>}</div>
            {canShow ? <OnAirButton giveaway={g} busy={busy} send={send} /> : null}
          </li>
        ))}
      </ul>
    </StudioCard>
  );
}
