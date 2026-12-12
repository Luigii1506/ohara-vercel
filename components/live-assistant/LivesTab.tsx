"use client";

import { useState } from "react";
import { ChevronDown, Film, HelpCircle, MessagesSquare, Play, Sparkles, Tv, Users } from "lucide-react";
import ConversationDrawer from "./ConversationDrawer";
import RecordingDrawer from "./RecordingDrawer";
import {
  Button,
  Card,
  Chip,
  duration,
  Empty,
  ErrorNote,
  formatLongDay,
  formatTime,
  ago,
  number,
  post,
  Spinner,
  Stat,
  useApi,
  useBusy,
  type LiveItem,
} from "./shared";

type RunResult = { rounds?: number; lines?: number; viewers?: number; calls?: number; errors?: string[]; error?: string; skipped?: string };
type RunReport = {
  liveId?: string | null;
  online?: boolean;
  digest?: RunResult;
  profiles?: RunResult;
  ended?: { liveId: string; done: boolean; digest?: RunResult; profiles?: RunResult; lore?: { added?: number; updated?: number } };
} & RunResult;

/** Convierte el reporte del cron en frases. */
function describe(report: RunReport): string[] {
  const out: string[] = [];
  const digest = (d?: RunResult) =>
    d?.error ? `⚠️ Resumen: ${d.error}` : d?.skipped ? `Resumen: ${d.skipped}` : d?.lines ? `📝 Resumen al día (${number(d.lines)} mensajes nuevos).` : null;
  const profiles = (p?: RunResult) =>
    p?.errors?.length ? `⚠️ Perfiles: ${p.errors.join(" · ")}` : p?.viewers ? `🧠 ${p.viewers} perfiles actualizados.` : null;

  if ("viewers" in report && report.calls !== undefined && !report.digest && !report.ended) {
    out.push(profiles(report) ?? "Todos los perfiles ya estaban al día.");
    return out;
  }
  if (report.online) out.push("🔴 Hay un live en curso.");
  const d = digest(report.digest);
  if (d) out.push(d);
  const p = profiles(report.profiles);
  if (p) out.push(p);
  if (report.ended) {
    const e = report.ended;
    const ed = digest(e.digest);
    if (ed) out.push(ed);
    const ep = profiles(e.profiles);
    if (ep) out.push(ep);
    if (e.lore) out.push(`📚 Lore: ${e.lore.added ?? 0} nuevos, ${e.lore.updated ?? 0} actualizados.`);
    out.push(e.done ? "✅ Live terminado y procesado." : "⏳ Faltó tiempo; se sigue en el próximo minuto.");
  }
  if (!out.length) out.push("Todo estaba al día: no había nada nuevo que procesar.");
  return out;
}

export default function LivesTab({ onChanged }: { onChanged: () => void }) {
  const lives = useApi<{ lives: LiveItem[] }>("view=lives");
  const { busy, run } = useBusy();
  const [report, setReport] = useState<string[] | null>(null);

  const runOp = (key: string, body: Record<string, unknown>) =>
    run(key, async () => {
      setReport(null);
      const data = await post<{ report: RunReport }>({ op: "run", ...body });
      setReport(describe(data.report));
      await lives.reload();
      onChanged();
    });

  const list = lives.data?.lives ?? [];

  return (
    <div className="flex flex-col gap-4">
      <Card
        title="Procesamiento"
        icon={Sparkles}
        description="Corre solo cada minuto. En vivo: resumen y perfiles de quien escribe. Al terminar un live: su resumen completo, todos los perfiles y el lore."
      >
        <div className="flex flex-wrap gap-2">
          <Button icon={Play} busy={busy === "now"} disabled={busy !== null} onClick={() => runOp("now", { what: "now" })}>
            Procesar ahora
          </Button>
          <Button variant="soft" icon={Users} busy={busy === "profiles"} disabled={busy !== null} onClick={() => runOp("profiles", { what: "profiles" })}>
            Actualizar perfiles
          </Button>
        </div>
        {busy ? <p className="text-xs text-slate-500">Puede tardar hasta un minuto…</p> : null}
        {report ? (
          <ul className="flex flex-col gap-1 rounded-2xl bg-slate-50 p-3 text-sm text-slate-700">
            {report.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        ) : null}
      </Card>

      {lives.error ? <ErrorNote onRetry={lives.reload}>{lives.error}</ErrorNote> : null}
      {lives.loading && !lives.data ? <Spinner /> : null}
      {lives.data && !list.length ? (
        <Card>
          <Empty icon={Tv} title="Todavía no hay lives">
            Cuando la extensión lea tu primer live, aquí aparece con su resumen.
          </Empty>
        </Card>
      ) : null}

      {list.map((live, i) => (
        <LiveCard
          key={live.liveId}
          live={live}
          defaultOpen={i === 0}
          busy={busy}
          onFinish={() => runOp(`finish:${live.liveId}`, { what: "finish", liveId: live.liveId })}
        />
      ))}
    </div>
  );
}

function LiveCard({ live, defaultOpen, busy, onFinish }: { live: LiveItem; defaultOpen: boolean; busy: string | null; onFinish: () => void }) {
  const [open, setOpen] = useState(defaultOpen);
  const [talk, setTalk] = useState(false);
  const [video, setVideo] = useState(false);
  const d = live.digest;
  const tiny = !live.online && live.chats < 30;
  const status = live.online ? (
    <Chip tone="bg-rose-100 text-rose-700">
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500" /> En vivo
    </Chip>
  ) : d?.consolidatedAt ? (
    <Chip tone="bg-emerald-100 text-emerald-700">Procesado</Chip>
  ) : (
    <Chip tone="bg-amber-100 text-amber-800">{live.backlog ? `${number(live.backlog)} por resumir` : "Falta el lore"}</Chip>
  );

  return (
    <section className="flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex items-start gap-3 p-4 text-left transition hover:bg-slate-50 sm:p-5">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-black text-slate-900">{formatLongDay(live.startedAt)}</h3>
            {status}
            {tiny ? <Chip tone="bg-slate-100 text-slate-500">De prueba</Chip> : null}
          </div>
          <span className="text-xs font-semibold text-slate-500">
            {tiny
              ? `${formatTime(live.startedAt)} · ${number(live.chats)} mensajes`
              : `${formatTime(live.startedAt)} – ${live.online ? "ahora" : formatTime(live.endedAt)} · ${duration(live.startedAt, live.endedAt)}`}
          </span>
          {!open && d?.summary ? <p className="line-clamp-2 text-sm text-slate-600">{d.summary}</p> : null}
        </div>
        <ChevronDown className={`mt-1 h-5 w-5 shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
      </button>

      {open ? (
        <div className="flex flex-col gap-4 border-t border-slate-100 p-4 sm:p-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Mensajes" value={number(live.chats)} />
            <Stat label="Personas" value={number(live.chatters)} hint="escribieron" />
            <Stat label="Compras" value={number(live.orders)} hint={live.units !== live.orders ? `${number(live.units)} artículos` : undefined} />
            <Stat label="Resumen" value={d ? ago(d.updatedAt) : "—"} hint={d?.data.mood || undefined} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button icon={MessagesSquare} onClick={() => setTalk(true)}>
              Ver conversación
            </Button>
            <Button icon={Film} onClick={() => setVideo(true)}>
              Repetición
            </Button>
            <span className="text-xs text-slate-500">Voz + chat en orden · el video con el sobre de cada orden.</span>
          </div>
          <ConversationDrawer live={live} isOpen={talk} onClose={() => setTalk(false)} />
          {video ? <RecordingDrawer live={live} isOpen={video} onClose={() => setVideo(false)} /> : null}

          {d?.summary ? (
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Qué pasó</span>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{d.summary}</p>
            </div>
          ) : (
            <p className="text-sm text-slate-400">Sin resumen todavía.</p>
          )}

          {d?.data.topics.length ? (
            <div className="flex flex-wrap gap-1.5">
              {d.data.topics.map((t) => (
                <Chip key={t}>{t}</Chip>
              ))}
            </div>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2">
            {d?.data.moments.length ? (
              <div className="flex flex-col gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Momentos</span>
                <ul className="flex flex-col gap-1.5">
                  {d.data.moments.slice(-8).map((m, i) => (
                    <li key={i} className="flex gap-2 rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-900">
                      <span>⭐</span>
                      <span className="min-w-0">{m.text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="flex flex-col gap-4">
              {live.topChatters.length ? (
                <div className="flex flex-col gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Los que más hablaron</span>
                  <div className="flex flex-wrap gap-1.5">
                    {live.topChatters.map((t, i) => (
                      <Chip key={t.username} tone={i === 0 ? "bg-amber-100 text-amber-800" : undefined}>
                        {i === 0 ? "👑 " : ""}@{t.username} · {t.n}
                      </Chip>
                    ))}
                  </div>
                </div>
              ) : null}

              {d?.data.openQuestions.length ? (
                <div className="flex flex-col gap-2">
                  <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">
                    <HelpCircle className="h-3.5 w-3.5" /> Preguntas sin responder
                  </span>
                  <ul className="flex flex-col gap-1.5">
                    {d.data.openQuestions.map((q, i) => (
                      <li key={i} className="flex flex-col rounded-xl bg-sky-50 px-3 py-2 text-sm">
                        <span className="text-xs font-bold text-sky-800">@{q.username}</span>
                        <span className="text-sky-950">{q.question}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </div>

          {!live.online && !d?.consolidatedAt ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
              <Button size="sm" variant="soft" icon={Play} busy={busy === `finish:${live.liveId}`} disabled={busy !== null} onClick={onFinish}>
                Terminar de procesar
              </Button>
              <span className="text-xs text-slate-500">Resumen completo, perfiles y lore de este live.</span>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
