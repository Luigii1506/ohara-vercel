"use client";

import { useEffect, useState } from "react";
import {
  ChevronDown,
  Eye,
  EyeOff,
  History,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  Square,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import { POLL_OPTION_COLORS } from "@/components/live-overlay/scenes/PollStrip";
import { pollOptionLetter } from "@/lib/live-stream/types";

/**
 * Encuestas del chat — mesa de control.
 *
 *   1. Encuesta en vivo: resultados al momento (mismos colores que el overlay),
 *      cuenta regresiva, últimos votantes y todos los controles.
 *   2. Lanzar: plantillas a un clic (+ duración / pantalla / posición) o una
 *      personalizada que se puede guardar como plantilla.
 *   3. Historial: resultados y quién votó; mostrar en pantalla, relanzar.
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
  !seconds ? "Sin tiempo" : seconds < 60 ? `${seconds} s` : `${Math.round((seconds / 60) * 10) / 10} min`;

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

/** Porcentajes enteros que suman 100 (mayor residuo), igual que el overlay. */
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

function VoterAvatar({ voter, color, size = 24 }: { voter: PollVoter; color: string; size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center overflow-hidden rounded-full border-2 bg-slate-800 text-[11px] font-bold uppercase text-white"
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

function Segmented<T extends string | number | null>({
  value,
  options,
  onChange,
  dark,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  dark?: boolean;
}) {
  return (
    <div className={`flex flex-wrap gap-1 rounded-xl p-1 ${dark ? "bg-white/10" : "bg-slate-100"}`}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            onClick={() => onChange(option.value)}
            className={`h-8 rounded-lg px-3 text-xs font-bold transition ${
              on
                ? dark
                  ? "bg-white text-slate-900"
                  : "bg-white text-slate-900 shadow-sm"
                : dark
                  ? "text-white/70 hover:text-white"
                  : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** Barras de resultados (oscuro = tarjeta en vivo, claro = historial). */
function ResultBars({ poll, dark }: { poll: Poll; dark?: boolean }) {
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
        return (
          <div key={option.key} className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => setOpen(open === option.key ? null : option.key)}
              className={`relative h-14 overflow-hidden rounded-2xl text-left ring-2 transition ${
                dark ? "bg-white/5" : "bg-slate-100"
              } ${top && poll.totalVotes ? "" : dark ? "ring-transparent" : "ring-transparent"}`}
              style={top && poll.totalVotes ? { boxShadow: `inset 0 0 0 2px ${color}` } : undefined}
            >
              <span
                className="absolute inset-y-0 left-0 transition-[width] duration-700 ease-out"
                style={{ width: `${pct}%`, background: color, opacity: dark ? 0.9 : 0.75 }}
              />
              <span className="relative flex h-full items-center gap-3 px-3">
                <span
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 text-xs font-black"
                  style={{ borderColor: color, background: dark ? "#0f172a" : "#fff", color: dark ? "#fff" : "#0f172a" }}
                >
                  {index + 1}
                </span>
                {option.emojis[0] ? <span className="text-2xl leading-none">{option.emojis[0]}</span> : null}
                <span className="flex min-w-0 flex-1 flex-col leading-tight">
                  <span className={`flex items-center gap-1 truncate font-black ${dark ? "text-white" : "text-slate-900"}`}>
                    {closed && top && poll.totalVotes ? "👑 " : ""}
                    {option.label}
                  </span>
                  <span className={`truncate text-[11px] ${dark ? "text-white/60" : "text-slate-500"}`}>
                    {triggers.join(" · ")}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end leading-tight">
                  <span className={`text-xl font-black tabular-nums ${dark ? "text-white" : "text-slate-900"}`}>{pct}%</span>
                  <span className={`text-[11px] tabular-nums ${dark ? "text-white/60" : "text-slate-500"}`}>
                    {option.count} {option.count === 1 ? "voto" : "votos"}
                  </span>
                </span>
              </span>
            </button>
            {open === option.key && (
              <div className={`flex flex-wrap gap-1.5 rounded-xl p-2 ${dark ? "bg-white/5" : "bg-slate-50"}`}>
                {option.voters.length === 0 ? (
                  <span className={`text-xs ${dark ? "text-white/50" : "text-slate-400"}`}>Nadie todavía</span>
                ) : (
                  option.voters.map((voter) => (
                    <span
                      key={voter.username}
                      title={voter.text ?? ""}
                      className={`flex items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-2 text-xs ${
                        dark ? "bg-white/10 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"
                      }`}
                    >
                      <VoterAvatar voter={voter} color={color} size={20} />
                      {voter.username}
                    </span>
                  ))
                )}
              </div>
            )}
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
    "flex h-10 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-sm font-bold text-white transition hover:bg-white/20 disabled:opacity-40";

  return (
    <div className="flex flex-col gap-4 rounded-3xl bg-slate-950 p-4 text-white shadow-xl sm:p-5">
      {/* Encabezado */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-black uppercase tracking-wide ${
                active ? "bg-red-500 text-white" : "bg-[#E0FF1A] text-slate-900"
              }`}
            >
              {active && <span className="h-2 w-2 animate-pulse rounded-full bg-white" />}
              {active ? "En vivo" : "Resultado"}
            </span>
            <span
              className={`rounded-md px-2 py-1 text-[11px] font-bold ${
                poll.showOnOverlay ? "bg-white/15 text-white" : "bg-white/5 text-white/50"
              }`}
            >
              {poll.showOnOverlay ? `📺 En pantalla · ${poll.overlayPosition === "bottom" ? "abajo" : "arriba"}` : "No se ve en pantalla"}
            </span>
            {!poll.allowChange && (
              <span className="rounded-md bg-white/5 px-2 py-1 text-[11px] font-bold text-white/60">Voto único</span>
            )}
          </div>
          <h3 className="text-2xl font-black leading-tight">{poll.question}</h3>
        </div>
        <div className="flex shrink-0 flex-col items-end">
          {active && left !== null ? (
            <>
              <span className={`text-4xl font-black tabular-nums leading-none ${urgent ? "animate-pulse text-red-400" : ""}`}>
                {left > 0 ? fmtClock(left) : "0:00"}
              </span>
              <span className="text-[11px] font-semibold uppercase text-white/50">{left > 0 ? "restante" : "cerrando…"}</span>
            </>
          ) : active ? (
            <>
              <span className="text-lg font-black leading-none">Manual</span>
              <span className="text-[11px] font-semibold uppercase text-white/50">sin tiempo</span>
            </>
          ) : (
            <>
              <span className="text-4xl font-black tabular-nums leading-none">{poll.totalVotes}</span>
              <span className="text-[11px] font-semibold uppercase text-white/50">votos</span>
            </>
          )}
        </div>
      </div>

      {fraction !== null && active && (
        <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ease-linear ${urgent ? "bg-red-400" : "bg-[#E0FF1A]"}`}
            style={{ width: `${fraction * 100}%` }}
          />
        </div>
      )}

      <ResultBars poll={poll} dark />

      {/* Últimos votos */}
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <span className="text-xs font-bold uppercase tracking-wide text-white/50">Últimos votos</span>
          <span className="text-xs font-semibold text-white/60">{poll.totalVotes} en total</span>
        </div>
        {recent.length === 0 ? (
          <span className="text-sm text-white/40">Esperando votos del chat…</span>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {recent.map((voter) => (
              <span
                key={`${voter.username}:${voter.updatedAt}`}
                className="flex items-center gap-1.5 rounded-full bg-white/10 py-0.5 pl-0.5 pr-2.5 text-xs"
              >
                <VoterAvatar voter={voter} color={colorByKey[voter.optionKey] ?? "#fff"} size={22} />
                <span className="font-semibold">{voter.username}</span>
                <span className="text-white/50">→ {labelByKey[voter.optionKey]}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Controles */}
      <div className="flex flex-col gap-2 border-t border-white/10 pt-4">
        {active ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy === key("close")}
              onClick={() => run("close", { action: "close_poll" })}
              className="flex h-11 items-center gap-2 rounded-xl bg-[#E0FF1A] px-4 text-sm font-black text-slate-900 transition hover:brightness-95 disabled:opacity-40"
            >
              <Square className="h-4 w-4 fill-current" /> Terminar y revelar
            </button>
            {poll.endsAt ? (
              <>
                <button type="button" className={darkBtn} disabled={busy === key("ext30")} onClick={() => run("ext30", { action: "extend_poll", seconds: 30 })}>
                  <Timer className="h-4 w-4" /> +30 s
                </button>
                <button type="button" className={darkBtn} disabled={busy === key("ext60")} onClick={() => run("ext60", { action: "extend_poll", seconds: 60 })}>
                  +1 min
                </button>
                <button type="button" className={darkBtn} disabled={busy === key("notimer")} onClick={() => run("notimer", { action: "set_poll_timer", durationSec: null })}>
                  Quitar tiempo
                </button>
              </>
            ) : (
              [30, 60, 120].map((seconds) => (
                <button
                  key={seconds}
                  type="button"
                  className={darkBtn}
                  disabled={busy === key(`timer${seconds}`)}
                  onClick={() => run(`timer${seconds}`, { action: "set_poll_timer", durationSec: seconds })}
                >
                  <Timer className="h-4 w-4" /> {fmtDuration(seconds)}
                </button>
              ))
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy === key("relaunch")}
              onClick={() => run("relaunch", { action: "relaunch_poll" })}
              className="flex h-11 items-center gap-2 rounded-xl bg-[#E0FF1A] px-4 text-sm font-black text-slate-900 disabled:opacity-40"
            >
              <Play className="h-4 w-4 fill-current" /> Relanzar
            </button>
            <button type="button" className={darkBtn} disabled={busy === key("reopen")} onClick={() => run("reopen", { action: "reopen_poll", durationSec: poll.durationSec })}>
              <RotateCcw className="h-4 w-4" /> Reabrir (mismos votos)
            </button>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={darkBtn}
            disabled={busy === key("overlay")}
            onClick={() => run("overlay", { action: "set_poll_overlay", show: !poll.showOnOverlay })}
          >
            {poll.showOnOverlay ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            {poll.showOnOverlay ? "Ocultar de pantalla" : active ? "Mostrar en pantalla" : "Mostrar resultado en pantalla"}
          </button>
          <Segmented
            dark
            value={poll.overlayPosition === "bottom" ? "bottom" : "top"}
            options={[
              { value: "top", label: "Arriba" },
              { value: "bottom", label: "Abajo" },
            ]}
            onChange={(position) => run("pos", { action: "set_poll_overlay", show: poll.showOnOverlay, position })}
          />
          <button
            type="button"
            className={`${darkBtn} ml-auto`}
            disabled={busy === key("reset")}
            onClick={() => {
              if (window.confirm("¿Borrar todos los votos de esta encuesta?")) run("reset", { action: "reset_poll_votes" });
            }}
          >
            <RotateCcw className="h-4 w-4" /> Reiniciar votos
          </button>
        </div>
        {active && (
          <p className="text-xs text-white/50">
            En el chat votan con el número (1, 2…), la letra (A, B…), <code>!voto 1</code> o los emojis/palabras de cada opción.
            {poll.allowChange ? " Si votan otra vez, cuenta el último." : " Cuenta solo el primer voto de cada persona."}
          </p>
        )}
      </div>
    </div>
  );
}

type DraftOption = { label: string; triggers: string };

const draftFromTemplate = (template: PollTemplate): DraftOption[] =>
  template.options.map((option) => ({ label: option.label, triggers: [...option.emojis, ...option.keywords].join(" ") }));

function LaunchCard({
  templates,
  durations,
  hasActive,
  act,
  busy,
  liveId,
}: {
  templates: PollTemplate[];
  durations: number[];
  hasActive: boolean;
  act: Act;
  busy: string | null;
  liveId: string | null;
}) {
  // "template" = la duración guardada en la plantilla.
  const [duration, setDuration] = useState<"template" | number | null>("template");
  const [showOnOverlay, setShowOnOverlay] = useState(true);
  const [position, setPosition] = useState<"top" | "bottom">("top");
  const [editing, setEditing] = useState(false);
  const [custom, setCustom] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<DraftOption[]>([
    { label: "Sí", triggers: "🔥 si sí" },
    { label: "No", triggers: "🌶️ no nel" },
  ]);
  const [allowChange, setAllowChange] = useState(true);

  const launchSettings = (templateDuration: number | null) => ({
    durationSec: duration === "template" ? templateDuration : duration,
    showOnOverlay,
    overlayPosition: position,
    liveId,
  });

  const openCustom = (template?: PollTemplate) => {
    setCustom(true);
    setEditId(template?.id ?? null);
    setName(template?.name ?? "");
    setQuestion(template?.question ?? "");
    setOptions(template ? draftFromTemplate(template) : [{ label: "Sí", triggers: "🔥 si sí" }, { label: "No", triggers: "🌶️ no nel" }]);
    setAllowChange(template?.allowChange ?? true);
    if (template && duration === "template") setDuration(template.durationSec);
  };

  return (
    <div className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col">
          <h3 className="text-lg font-black text-slate-900">Lanzar encuesta</h3>
          <span className="text-sm text-slate-500">
            Un clic en una plantilla y arranca{hasActive ? " (reemplaza la que está en curso)" : ""}.
          </span>
        </div>
        <button
          type="button"
          onClick={() => setEditing((value) => !value)}
          className={`flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-bold ${
            editing ? "bg-slate-900 text-white" : "text-slate-600 ring-1 ring-slate-200"
          }`}
        >
          <Pencil className="h-3.5 w-3.5" /> {editing ? "Listo" : "Editar plantillas"}
        </button>
      </div>

      {/* Ajustes que aplican al lanzar */}
      <div className="grid gap-3 rounded-2xl bg-slate-50 p-3 sm:grid-cols-[1fr_auto_auto]">
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Duración</span>
          <Segmented
            value={duration}
            onChange={setDuration}
            options={[
              { value: "template" as const, label: "La de la plantilla" },
              { value: null, label: "Sin tiempo" },
              ...durations.map((seconds) => ({ value: seconds, label: fmtDuration(seconds) })),
            ]}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">En pantalla</span>
          <Segmented
            value={showOnOverlay ? "on" : "off"}
            onChange={(value) => setShowOnOverlay(value === "on")}
            options={[
              { value: "on", label: "📺 Sí" },
              { value: "off", label: "No" },
            ]}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Posición</span>
          <Segmented
            value={position}
            onChange={setPosition}
            options={[
              { value: "top", label: "Arriba" },
              { value: "bottom", label: "Abajo" },
            ]}
          />
        </div>
      </div>

      {/* Plantillas */}
      <div className="grid gap-2 sm:grid-cols-2">
        {templates.map((template) => {
          const loading = busy === `tpl-${template.id}`;
          return (
            <div key={template.id} className="relative">
              <button
                type="button"
                disabled={loading || editing}
                onClick={() => act({ action: "launch_template", templateId: template.id, ...launchSettings(template.durationSec) }, `tpl-${template.id}`)}
                className="group flex h-full w-full flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-left transition hover:border-slate-900 hover:shadow-md disabled:cursor-default disabled:hover:border-slate-200 disabled:hover:shadow-none"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-black text-slate-900">{template.name}</span>
                    <span className="truncate text-sm text-slate-500">{template.question}</span>
                  </span>
                  {!editing && (
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-900 text-white transition group-hover:scale-110">
                      <Play className="h-3.5 w-3.5 fill-current" />
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {template.options.map((option, index) => (
                    <span
                      key={option.key}
                      className="flex items-center gap-1 rounded-full py-0.5 pl-1 pr-2 text-xs font-semibold text-slate-800"
                      style={{ background: `${colorOf(index)}55` }}
                    >
                      <span className="grid h-4 w-4 place-items-center rounded-full bg-white text-[10px] font-black">{index + 1}</span>
                      {option.emojis[0] ?? ""} {option.label}
                    </span>
                  ))}
                  <span className="ml-auto flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                    <Timer className="h-3 w-3" /> {fmtDuration(duration === "template" ? template.durationSec : duration)}
                  </span>
                </div>
              </button>
              {editing && (
                <div className="absolute right-2 top-2 flex gap-1">
                  <button
                    type="button"
                    title="Editar"
                    onClick={() => openCustom(template)}
                    className="grid h-8 w-8 place-items-center rounded-lg bg-white text-slate-600 ring-1 ring-slate-200"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Borrar plantilla"
                    disabled={busy === `tpl-del-${template.id}`}
                    onClick={() => {
                      if (window.confirm(`¿Borrar la plantilla "${template.name}"?`)) {
                        act({ action: "delete_template", templateId: template.id }, `tpl-del-${template.id}`);
                      }
                    }}
                    className="grid h-8 w-8 place-items-center rounded-lg bg-white text-red-600 ring-1 ring-red-200"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
        {!custom && (
          <button
            type="button"
            onClick={() => openCustom()}
            className="flex min-h-[92px] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-slate-200 text-sm font-bold text-slate-500 transition hover:border-slate-400 hover:text-slate-700"
          >
            <Plus className="h-5 w-5" /> Personalizada
          </button>
        )}
      </div>

      {/* Personalizada / editar plantilla */}
      {custom && (
        <form
          className="flex flex-col gap-3 rounded-2xl border border-slate-200 p-3"
          onSubmit={async (event) => {
            event.preventDefault();
            const ok = await act(
              { action: "create_poll", question, options, allowChange, ...launchSettings(null) },
              "create-poll"
            );
            if (ok) setCustom(false);
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-black text-slate-900">{editId ? "Editar plantilla" : "Encuesta personalizada"}</span>
            <button type="button" onClick={() => setCustom(false)} className="text-slate-400 hover:text-slate-700">
              <X className="h-4 w-4" />
            </button>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Pregunta</span>
            <input
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="¿Abro otro sobre?"
              maxLength={200}
              className="h-11 rounded-xl border border-slate-200 px-3 text-base font-semibold"
            />
          </label>
          <div className="flex flex-col gap-2">
            {options.map((option, index) => (
              <div key={index} className="flex items-end gap-2">
                <span
                  className="mb-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 text-xs font-black text-slate-900"
                  style={{ borderColor: colorOf(index) }}
                >
                  {index + 1}
                </span>
                <label className="flex flex-1 flex-col gap-1">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Opción</span>
                  <input
                    value={option.label}
                    onChange={(event) => setOptions(options.map((o, i) => (i === index ? { ...o, label: event.target.value } : o)))}
                    placeholder={`Opción ${index + 1}`}
                    maxLength={60}
                    className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
                  />
                </label>
                <label className="flex flex-[1.4] flex-col gap-1">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">También vota con</span>
                  <input
                    value={option.triggers}
                    onChange={(event) => setOptions(options.map((o, i) => (i === index ? { ...o, triggers: event.target.value } : o)))}
                    placeholder="🔥 si dale"
                    className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
                  />
                </label>
                {options.length > 2 && (
                  <button
                    type="button"
                    title="Quitar opción"
                    onClick={() => setOptions(options.filter((_, i) => i !== index))}
                    className="mb-1 grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
            {options.length < MAX_OPTIONS && (
              <button
                type="button"
                onClick={() => setOptions([...options, { label: "", triggers: "" }])}
                className="self-start text-xs font-bold text-slate-600 hover:text-slate-900"
              >
                + Agregar opción
              </button>
            )}
            <span className="text-[11px] text-slate-400">
              Siempre cuentan el número y la letra (1/A, 2/B…) y <code>!voto 1</code>; aquí agregas emojis o palabras extra.
            </span>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={allowChange} onChange={(event) => setAllowChange(event.target.checked)} />
            Si alguien vota otra vez, cuenta su último voto
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={busy === "create-poll" || !question.trim()}
              className="flex h-11 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-black text-white disabled:opacity-40"
            >
              <Play className="h-4 w-4 fill-current" /> Lanzar
            </button>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Nombre de la plantilla"
              maxLength={60}
              className="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-sm"
            />
            <button
              type="button"
              disabled={busy === "save-template" || !question.trim()}
              onClick={async () => {
                const ok = await act(
                  {
                    action: "save_template",
                    templateId: editId,
                    name,
                    question,
                    options,
                    allowChange,
                    durationSec: duration === "template" ? null : duration,
                  },
                  "save-template"
                );
                if (ok) setCustom(false);
              }}
              className="flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-bold text-slate-700 ring-1 ring-slate-200 disabled:opacity-40"
            >
              <Save className="h-4 w-4" /> {editId ? "Guardar cambios" : "Guardar plantilla"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function HistoryRow({ poll, act, busy }: { poll: Poll; act: Act; busy: string | null }) {
  const [open, setOpen] = useState(false);
  const max = Math.max(0, ...poll.options.map((option) => option.count));
  const winners = max > 0 ? poll.options.filter((option) => option.count === max) : [];
  const key = (name: string) => `poll-${poll.id}-${name}`;

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3">
      <button type="button" onClick={() => setOpen((value) => !value)} className="flex items-center gap-3 text-left">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-black text-slate-900">{poll.question}</span>
          <span className="text-xs text-slate-500">
            {ago(poll.closedAt ?? poll.createdAt)} · {poll.totalVotes} {poll.totalVotes === 1 ? "voto" : "votos"}
            {poll.durationSec ? ` · ${fmtDuration(poll.durationSec)}` : ""}
          </span>
        </span>
        {winners.length === 1 ? (
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-[#E0FF1A] px-2.5 py-1 text-xs font-black text-slate-900">
            👑 {winners[0].emojis[0] ?? ""} {winners[0].label} · {pctOf(winners[0].count, poll.totalVotes)}%
          </span>
        ) : winners.length > 1 ? (
          <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">Empate</span>
        ) : (
          <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-400">Sin votos</span>
        )}
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <>
          <ResultBars poll={poll} />
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={busy === key("show")}
              onClick={() => act({ action: "set_poll_overlay", pollId: poll.id, show: true }, key("show"))}
              className="flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-bold text-white disabled:opacity-40"
            >
              <Eye className="h-3.5 w-3.5" /> Mostrar resultado en pantalla
            </button>
            <button
              type="button"
              disabled={busy === key("relaunch")}
              onClick={() => act({ action: "relaunch_poll", pollId: poll.id }, key("relaunch"))}
              className="flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-slate-700 ring-1 ring-slate-200"
            >
              <Play className="h-3.5 w-3.5" /> Relanzar
            </button>
            <button
              type="button"
              disabled={busy === key("reopen")}
              onClick={() => act({ action: "reopen_poll", pollId: poll.id, durationSec: poll.durationSec }, key("reopen"))}
              className="flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-slate-700 ring-1 ring-slate-200"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reabrir
            </button>
            <button
              type="button"
              disabled={busy === key("delete")}
              onClick={() => {
                if (window.confirm("¿Borrar esta encuesta y sus votos?")) act({ action: "delete_poll", pollId: poll.id }, key("delete"));
              }}
              className="ml-auto flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-red-600 ring-1 ring-red-200"
            >
              <Trash2 className="h-3.5 w-3.5" /> Borrar
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default function PollsPanel({
  polls,
  templates,
  durations,
  act,
  busy,
  liveId,
}: {
  polls: Poll[];
  templates: PollTemplate[];
  durations: number[];
  act: Act;
  busy: string | null;
  liveId: string | null;
}) {
  const now = Date.now();
  const active = polls.find((poll) => poll.status === "ACTIVE") ?? null;
  // Sin activa: la que está en pantalla (revelación o mostrada a mano).
  const onScreen =
    polls.find(
      (poll) =>
        poll.status === "CLOSED" &&
        poll.showOnOverlay &&
        (!poll.overlayUntil || Date.parse(poll.overlayUntil) > now)
    ) ?? null;
  const focus = active ?? onScreen;
  const past = polls.filter((poll) => poll.id !== focus?.id && poll.status === "CLOSED");

  return (
    <section className="flex flex-col gap-4">
      {focus && <LivePollCard poll={focus} act={act} busy={busy} />}
      <LaunchCard templates={templates} durations={durations} hasActive={Boolean(active)} act={act} busy={busy} liveId={liveId} />
      {past.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-500">
            <History className="h-4 w-4" /> Historial
          </h3>
          {past.map((poll) => (
            <HistoryRow key={poll.id} poll={poll} act={act} busy={busy} />
          ))}
        </div>
      )}
    </section>
  );
}
