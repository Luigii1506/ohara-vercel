"use client";

import { useEffect, useState } from "react";
import {
  ChevronDown,
  Eye,
  EyeOff,
  History,
  Play,
  Plus,
  RotateCcw,
  Square,
  Timer,
  Trash2,
  Users,
} from "lucide-react";
import { POLL_OPTION_COLORS } from "@/components/live-overlay/scenes/PollStrip";
import { pollOptionLetter } from "@/lib/live-stream/types";
import { StudioButton, StudioCard, StudioInput, StudioSegmented } from "@/components/studio/ui";

/**
 * Encuestas del chat — directas al grano:
 *   1. Encuesta en vivo (si hay una activa o mostrándose en pantalla).
 *   2. Compositor rápido «Nueva encuesta» para crear al momento (sin plantillas).
 *   3. Encuestas anteriores expandibles con resultados completos y quién votó por cada opción.
 */

export type PollVoter = { username: string; avatarUrl: string | null; text: string | null; updatedAt: string };

export type PollOption = {
  key: string;
  label: string;
  emojis: string[];
  keywords: string[];
  count: number;
  voters: PollVoter[];
};

export type Poll = {
  id: number;
  question: string;
  status: "ACTIVE" | "CLOSED";
  allowChange: boolean;
  createdAt: string;
  closedAt: string | null;
  durationSec: number | null;
  endsAt: string | null;
  showOnOverlay: boolean;
  overlayPosition: string;
  overlayUntil: string | null;
  options: PollOption[];
  totalVotes: number;
};

export type PollTemplate = {
  id: number;
  name: string;
  question: string;
  options: { key: string; label: string; emojis: string[]; keywords: string[] }[];
  allowChange: boolean;
  durationSec: number | null;
};

type Act = (payload: Record<string, unknown>, key: string) => Promise<boolean>;

const MAX_OPTIONS = 6;
const colorOf = (index: number) => POLL_OPTION_COLORS[index % POLL_OPTION_COLORS.length];

const fmtDuration = (seconds: number | null) =>
  !seconds ? "Manual" : seconds < 60 ? `${seconds} s` : `${Math.round((seconds / 60) * 10) / 10} min`;

const fmtClock = (ms: number) => {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

const ago = (iso: string) => {
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (minutes < 1) return "ahora";
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  return new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short" });
};

const pctOf = (count: number, total: number) => (total ? Math.round((count / total) * 100) : 0);

function percentages(counts: number[]): number[] {
  const total = counts.reduce((sum, n) => sum + n, 0);
  if (!total) return counts.map(() => 0);
  const exact = counts.map((n) => (n * 100) / total);
  const out = exact.map(Math.floor);
  let left = 100 - out.reduce((sum, n) => sum + n, 0);
  exact
    .map((value, index) => ({ index, rest: value - Math.floor(value) }))
    .sort((a, b) => b.rest - a.rest)
    .forEach(({ index }) => {
      if (left-- > 0) out[index] += 1;
    });
  return out;
}

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

function VoterAvatar({ voter, color, size = 20 }: { voter: PollVoter; color: string; size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center overflow-hidden rounded-full border-2 bg-st-primary-hover text-[10px] font-semibold uppercase text-st-on-primary"
      style={{ width: size, height: size, borderColor: color }}
      title={voter.username}
    >
      {voter.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={voter.avatarUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        voter.username.slice(0, 1)
      )}
    </span>
  );
}

/**
 * Barras de resultados con desglose de votantes.
 * - showAllVoters: muestra directo quién votó por cada opción (ideal en historial).
 * - sin showAllVoters: clic en una barra despliega/oculta quién votó ahí.
 */
function ResultBars({
  poll,
  dark,
  showAllVoters = false,
}: {
  poll: Poll;
  dark?: boolean;
  showAllVoters?: boolean;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const max = Math.max(0, ...poll.options.map((option) => option.count));
  const closed = poll.status === "CLOSED";
  const pcts = percentages(poll.options.map((option) => option.count));

  return (
    <div className="flex flex-col gap-2">
      {poll.options.map((option, index) => {
        const pct = pcts[index];
        const top = max > 0 && option.count === max;
        const color = colorOf(index);
        const triggers = [String(index + 1), pollOptionLetter(index), ...option.emojis, ...option.keywords];
        const votersVisible = showAllVoters || open === option.key;

        return (
          <div key={option.key} className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => !showAllVoters && setOpen(open === option.key ? null : option.key)}
              className={`relative h-12 overflow-hidden rounded-xl text-left transition ${
                dark ? "bg-st-on-primary/5" : "bg-st-muted"
              } ${showAllVoters ? "cursor-default" : "cursor-pointer"}`}
              style={top && poll.totalVotes ? { boxShadow: `inset 0 0 0 2px ${color}` } : undefined}
            >
              <span
                className="absolute inset-y-0 left-0 transition-[width] duration-500 ease-out"
                style={{ width: `${pct}%`, background: color, opacity: dark ? 0.85 : 0.55 }}
              />
              <span className="relative flex h-full items-center gap-2.5 px-3">
                <span
                  className="grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 text-[11px] font-semibold"
                  style={{ borderColor: color, background: dark ? "rgb(var(--st-primary))" : "rgb(var(--st-surface))", color: dark ? "rgb(var(--st-on-primary))" : "rgb(var(--st-ink))" }}
                >
                  {index + 1}
                </span>
                {option.emojis[0] ? <span className="text-lg leading-none">{option.emojis[0]}</span> : null}
                <span className="flex min-w-0 flex-1 flex-col leading-tight">
                  <span className={`flex items-center gap-1 truncate text-sm font-semibold ${dark ? "text-st-on-primary" : "text-st-ink"}`}>
                    {closed && top && poll.totalVotes ? "👑 " : ""}
                    {option.label}
                  </span>
                  <span className={`truncate text-[11px] ${dark ? "text-st-on-primary/60" : "text-st-subtle"}`}>
                    {triggers.join(" · ")}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end leading-tight">
                  <span className={`text-base font-semibold tabular-nums ${dark ? "text-st-on-primary" : "text-st-ink"}`}>{pct}%</span>
                  <span className={`text-[11px] tabular-nums ${dark ? "text-st-on-primary/60" : "text-st-subtle"}`}>
                    {option.count} {option.count === 1 ? "voto" : "votos"}
                  </span>
                </span>
              </span>
            </button>

            {votersVisible && (option.voters.length > 0 || !showAllVoters) ? (
              <div className={`flex flex-wrap items-center gap-1.5 rounded-lg px-2.5 py-2 ${dark ? "bg-st-on-primary/5" : "bg-st-hover border border-st-border-soft"}`}>
                {option.voters.length === 0 ? (
                  <span className={`text-xs ${dark ? "text-st-on-primary/50" : "text-st-subtle"}`}>Sin votos en esta opción</span>
                ) : (
                  option.voters.map((voter) => (
                    <span
                      key={`${voter.username}:${voter.updatedAt}`}
                      title={voter.text ? `Escribió: "${voter.text}"` : voter.username}
                      className={`inline-flex items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-2 text-xs ${
                        dark ? "bg-st-on-primary/10 text-st-on-primary" : "bg-st-surface text-st-text ring-1 ring-st-border"
                      }`}
                    >
                      <VoterAvatar voter={voter} color={color} size={18} />
                      <span className="font-medium">{voter.username}</span>
                      {voter.text ? (
                        <span className={`max-w-[120px] truncate text-[11px] ${dark ? "text-st-on-primary/50" : "text-st-subtle"}`}>
                          “{voter.text}”
                        </span>
                      ) : null}
                    </span>
                  ))
                )}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function LivePollCard({ poll, act, busy }: { poll: Poll; act: Act; busy: string | null }) {
  const active = poll.status === "ACTIVE";
  const now = useNow(active && Boolean(poll.endsAt));
  const left = poll.endsAt ? Math.max(0, Date.parse(poll.endsAt) - now) : null;
  const fraction = left !== null && poll.durationSec ? Math.min(1, left / (poll.durationSec * 1000)) : null;
  const urgent = left !== null && left <= 10_000;
  const key = (name: string) => `poll-${poll.id}-${name}`;
  const run = (name: string, payload: Record<string, unknown>) => act({ pollId: poll.id, ...payload }, key(name));

  const colorByKey = Object.fromEntries(poll.options.map((option, index) => [option.key, colorOf(index)]));
  const labelByKey = Object.fromEntries(poll.options.map((option) => [option.key, option.label]));
  const recent = poll.options
    .flatMap((option) => option.voters.map((voter) => ({ ...voter, optionKey: option.key })))
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .slice(0, 8);

  const darkBtn =
    "inline-flex h-8 items-center gap-1.5 rounded-lg bg-st-on-primary/10 px-2.5 text-xs font-medium text-st-on-primary transition-colors hover:bg-st-on-primary/20 disabled:opacity-40";

  return (
    <div className="flex flex-col gap-3.5 rounded-xl border border-st-primary bg-st-primary p-4 text-st-on-primary">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                active ? "bg-st-live-strong text-st-on-strong" : "bg-st-on-primary text-st-primary"
              }`}
            >
              {active ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-st-on-strong" /> : null}
              {active ? "Encuesta en vivo" : "Resultado"}
            </span>
            <span className="text-[11px] text-st-on-primary/50">
              {poll.showOnOverlay ? "Visible en OBS" : "Oculta en OBS"} · <span className="tabular-nums">{poll.totalVotes}</span>{" "}
              {poll.totalVotes === 1 ? "voto" : "votos"}
            </span>
          </div>
          <h3 className="text-lg font-semibold leading-snug">{poll.question}</h3>
        </div>
        <div className="flex shrink-0 flex-col items-end">
          {active && left !== null ? (
            <>
              <span className={`text-3xl font-semibold tabular-nums leading-none ${urgent ? "animate-pulse text-st-live-dot" : ""}`}>
                {left > 0 ? fmtClock(left) : "0:00"}
              </span>
              <span className="mt-0.5 text-[10px] uppercase text-st-on-primary/45">{left > 0 ? "restante" : "cerrando…"}</span>
            </>
          ) : active ? (
            <span className="text-xs font-medium text-st-on-primary/60">Manual</span>
          ) : (
            <span className="text-2xl font-semibold tabular-nums leading-none">{poll.totalVotes}</span>
          )}
        </div>
      </div>

      {fraction !== null && active ? (
        <div className="h-1 overflow-hidden rounded-full bg-st-on-primary/10">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ease-linear ${urgent ? "bg-st-live-dot" : "bg-st-on-primary"}`}
            style={{ width: `${fraction * 100}%` }}
          />
        </div>
      ) : null}

      <ResultBars poll={poll} dark />

      {recent.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-st-on-primary/40">Últimos votos (clic en una barra para ver todos):</span>
          {recent.map((voter) => (
            <span
              key={`${voter.username}:${voter.updatedAt}`}
              className="flex items-center gap-1 rounded-full bg-st-on-primary/10 py-0.5 pl-0.5 pr-2 text-[11px]"
            >
              <VoterAvatar voter={voter} color={colorByKey[voter.optionKey] ?? "#fff"} size={18} />
              <span className="font-medium">{voter.username}</span>
              <span className="text-st-on-primary/50">→ {labelByKey[voter.optionKey]}</span>
            </span>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 border-t border-st-on-primary/10 pt-3">
        {active ? (
          <>
            <button
              type="button"
              disabled={busy === key("close")}
              onClick={() => run("close", { action: "close_poll" })}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-st-on-primary px-3 text-xs font-semibold text-st-primary transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              <Square className="h-3.5 w-3.5 fill-current" /> Terminar y revelar
            </button>
            {poll.endsAt ? (
              <>
                <button type="button" className={darkBtn} disabled={busy === key("ext30")} onClick={() => run("ext30", { action: "extend_poll", seconds: 30 })}>
                  <Timer className="h-3.5 w-3.5" /> +30 s
                </button>
                <button type="button" className={darkBtn} disabled={busy === key("ext60")} onClick={() => run("ext60", { action: "extend_poll", seconds: 60 })}>
                  +1 min
                </button>
              </>
            ) : null}
            <button
              type="button"
              className={`${darkBtn} ml-auto`}
              disabled={busy === key("reset")}
              onClick={() => {
                if (window.confirm("¿Reiniciar todos los votos de esta encuesta?")) run("reset", { action: "reset_poll_votes" });
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reiniciar
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              disabled={busy === key("relaunch")}
              onClick={() => run("relaunch", { action: "relaunch_poll" })}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-st-on-primary px-3 text-xs font-semibold text-st-primary hover:opacity-90 disabled:opacity-40"
            >
              <Play className="h-3.5 w-3.5 fill-current" /> Relanzar
            </button>
            {poll.showOnOverlay ? (
              <button
                type="button"
                className={darkBtn}
                disabled={busy === key("overlay")}
                onClick={() => run("overlay", { action: "set_poll_overlay", show: false })}
              >
                <EyeOff className="h-3.5 w-3.5" /> Ocultar de OBS
              </button>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

function PastPollRow({ poll, act, busy }: { poll: Poll; act: Act; busy: string | null }) {
  const [open, setOpen] = useState(false);
  const max = Math.max(0, ...poll.options.map((o) => o.count));
  const winners = max > 0 ? poll.options.filter((o) => o.count === max) : [];
  const key = (name: string) => `poll-${poll.id}-${name}`;

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-2 px-4 py-3 transition-colors hover:bg-st-hover/70">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-st-subtle transition-transform ${open ? "rotate-180 text-st-text" : ""}`}
          />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-semibold text-st-ink">{poll.question}</span>
            <span className="flex items-center gap-2 text-xs text-st-subtle">
              <span>{ago(poll.closedAt ?? poll.createdAt)}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Users className="h-3 w-3 text-st-subtle" />
                {poll.totalVotes} {poll.totalVotes === 1 ? "voto" : "votos"}
              </span>
              {poll.durationSec ? (
                <>
                  <span>·</span>
                  <span>{fmtDuration(poll.durationSec)}</span>
                </>
              ) : null}
            </span>
          </div>
          {winners.length === 1 ? (
            <span className="hidden shrink-0 rounded-md border border-st-border bg-st-muted px-2 py-0.5 text-xs font-medium text-st-ink sm:inline">
              👑 {winners[0].emojis[0] ? `${winners[0].emojis[0]} ` : ""}
              {winners[0].label} · <span className="tabular-nums">{pctOf(winners[0].count, poll.totalVotes)}%</span>
            </span>
          ) : winners.length > 1 ? (
            <span className="hidden shrink-0 rounded-md bg-st-muted px-2 py-0.5 text-xs font-medium text-st-subtle sm:inline">
              Empate
            </span>
          ) : (
            <span className="hidden shrink-0 rounded-md bg-st-muted px-2 py-0.5 text-xs font-medium text-st-subtle sm:inline">
              Sin votos
            </span>
          )}
        </button>

        <div className="flex shrink-0 items-center gap-1">
          <StudioButton
            variant="secondary"
            size="xs"
            disabled={busy === key("relaunch")}
            onClick={() => act({ action: "relaunch_poll", pollId: poll.id }, key("relaunch"))}
            title="Volver a lanzar esta misma encuesta desde cero"
          >
            <Play className="h-3 w-3" /> Relanzar
          </StudioButton>
          <button
            type="button"
            title="Borrar encuesta"
            disabled={busy === key("delete")}
            onClick={() => {
              if (window.confirm("¿Borrar esta encuesta y sus votos?")) act({ action: "delete_poll", pollId: poll.id }, key("delete"));
            }}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-st-subtle transition-colors hover:bg-st-live-soft hover:text-st-live-ink"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Detalle completo: barras de resultado + quién votó en cada opción */}
      {open ? (
        <div className="flex flex-col gap-3 border-t border-st-border-soft bg-st-hover/40 px-4 py-3.5">
          <ResultBars poll={poll} showAllVoters />
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-st-subtle">
              Pasa el cursor sobre cualquier persona para ver qué escribió exactamente en el chat.
            </span>
            <StudioButton
              variant="secondary"
              size="xs"
              disabled={busy === key("show")}
              onClick={() => act({ action: "set_poll_overlay", pollId: poll.id, show: true }, key("show"))}
            >
              <Eye className="h-3 w-3" /> Mostrar resultado en OBS
            </StudioButton>
          </div>
        </div>
      ) : null}
    </div>
  );
}

type DraftOption = { label: string; triggers: string };

const EMPTY_OPTIONS = (): DraftOption[] => [
  { label: "", triggers: "🔥" },
  { label: "", triggers: "🌶️" },
];

export default function PollsPanel({
  polls,
  durations,
  act,
  busy,
  liveId,
}: {
  polls: Poll[];
  templates?: PollTemplate[];
  durations: number[];
  act: Act;
  busy: string | null;
  liveId: string | null;
}) {
  const now = Date.now();
  const active = polls.find((poll) => poll.status === "ACTIVE") ?? null;
  const onScreen =
    polls.find(
      (poll) =>
        poll.status === "CLOSED" &&
        poll.showOnOverlay &&
        (!poll.overlayUntil || Date.parse(poll.overlayUntil) > now)
    ) ?? null;
  const focus = active ?? onScreen;
  const past = polls.filter((poll) => poll.id !== focus?.id && poll.status === "CLOSED");

  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<DraftOption[]>(EMPTY_OPTIONS);
  const [durationSec, setDurationSec] = useState<number | null>(60);

  const filledOptions = options.filter((o) => o.label.trim());
  const canLaunch = Boolean(question.trim()) && filledOptions.length >= 2;

  const launch = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canLaunch) return;
    const ok = await act(
      {
        action: "create_poll",
        question: question.trim(),
        options: filledOptions,
        allowChange: true,
        durationSec,
        showOnOverlay: true,
        overlayPosition: "top",
        liveId,
      },
      "create-poll"
    );
    if (ok) {
      setQuestion("");
      setOptions(EMPTY_OPTIONS());
    }
  };

  return (
    <section className="flex w-full flex-col gap-4">
      {focus ? <LivePollCard poll={focus} act={act} busy={busy} /> : null}

      {/* Compositor rápido para crear al momento */}
      <StudioCard className="w-full">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-st-border-soft px-4 py-3">
          <div className="flex flex-col">
            <h2 className="text-sm font-semibold text-st-ink">Nueva encuesta</h2>
            <span className="text-xs text-st-subtle">
              Sale directo en OBS al lanzar. El chat vota con <b className="font-medium text-st-text">1, 2…</b>, letra o emoji.
            </span>
          </div>
          <StudioSegmented
            size="sm"
            value={durationSec}
            onChange={setDurationSec}
            options={[
              ...durations.map((s) => ({ value: s as number | null, label: fmtDuration(s) })),
              { value: null, label: "Manual" },
            ]}
          />
        </div>

        <form onSubmit={launch} className="flex flex-col gap-3 p-4">
          <StudioInput
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Escribe tu pregunta… ej. ¿Qué caja abrimos ahora?"
            maxLength={200}
            className="font-medium"
          />

          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-2">
            {options.map((option, index) => (
              <div key={index} className="flex items-center gap-2 rounded-lg border border-st-border bg-st-hover/50 p-2">
                <span
                  className="grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 bg-st-surface text-[11px] font-semibold text-st-ink"
                  style={{ borderColor: colorOf(index) }}
                >
                  {index + 1}
                </span>
                <StudioInput
                  value={option.label}
                  onChange={(e) => setOptions(options.map((o, i) => (i === index ? { ...o, label: e.target.value } : o)))}
                  placeholder={index === 0 ? "Opción 1 (ej. Sí)" : index === 1 ? "Opción 2 (ej. No)" : `Opción ${index + 1}`}
                  maxLength={60}
                  className="h-8 min-w-0 flex-1 text-xs"
                />
                <StudioInput
                  value={option.triggers}
                  onChange={(e) => setOptions(options.map((o, i) => (i === index ? { ...o, triggers: e.target.value } : o)))}
                  placeholder="emoji / palabra"
                  className="h-8 w-28 shrink-0 text-xs"
                  title="Opcional: emojis o palabras extra con las que también cuenta el voto"
                />
                {options.length > 2 ? (
                  <button
                    type="button"
                    title="Quitar opción"
                    onClick={() => setOptions(options.filter((_, i) => i !== index))}
                    className="grid h-8 w-7 shrink-0 place-items-center rounded-md text-st-subtle hover:bg-st-muted hover:text-st-live-ink"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {options.length < MAX_OPTIONS ? (
              <StudioButton
                variant="ghost"
                size="sm"
                onClick={() => setOptions([...options, { label: "", triggers: "" }])}
              >
                <Plus className="h-3.5 w-3.5" /> Agregar opción
              </StudioButton>
            ) : null}
            <StudioButton
              variant="ghost"
              size="sm"
              onClick={() =>
                setOptions([
                  { label: "Sí", triggers: "🔥 si sí" },
                  { label: "No", triggers: "🌶️ no" },
                ])
              }
            >
              Llenar Sí / No
            </StudioButton>
            <div className="ml-auto">
              <StudioButton type="submit" variant="primary" size="md" disabled={!canLaunch || busy === "create-poll"}>
                <Play className="h-3.5 w-3.5 fill-current" /> {active ? "Reemplazar y lanzar" : "Lanzar encuesta"}
              </StudioButton>
            </div>
          </div>
        </form>
      </StudioCard>

      {/* Historial de encuestas: clic para ver resultados completos y votantes */}
      {past.length > 0 ? (
        <StudioCard className="w-full">
          <div className="flex items-center justify-between border-b border-st-border-soft px-4 py-2.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-st-text">
              <History className="h-3.5 w-3.5 text-st-subtle" />
              Encuestas anteriores
              <span className="rounded bg-st-muted px-1.5 py-0.5 text-[10px] tabular-nums text-st-subtle">
                {past.length}
              </span>
            </span>
            <span className="text-[11px] text-st-subtle">Haz clic en una encuesta para ver resultados y votantes</span>
          </div>
          <div className="divide-y divide-st-border-soft">
            {past.map((poll) => (
              <PastPollRow key={poll.id} poll={poll} act={act} busy={busy} />
            ))}
          </div>
        </StudioCard>
      ) : null}
    </section>
  );
}
