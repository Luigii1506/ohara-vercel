"use client";

import { useState } from "react";
import { ChevronDown, Film, HelpCircle, Loader2, MessagesSquare, MoreHorizontal, Play, RefreshCw, Tv, Users } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { StudioBanner, StudioIconButton, StudioToolbar } from "@/components/studio/ui";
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
  const [hideTests, setHideTests] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);

  const runOp = (key: string, body: Record<string, unknown>) =>
    run(key, async () => {
      setReport(null);
      const data = await post<{ report: RunReport }>({ op: "run", ...body });
      setReport(describe(data.report));
      await lives.reload();
      onChanged();
    });

  const list = lives.data?.lives ?? [];
  const isTiny = (l: LiveItem) => !l.online && l.chats < 30;
  const testCount = list.filter(isTiny).length;
  const visible = hideTests && testCount < list.length ? list.filter((l) => !isTiny(l)) : list;

  return (
    <div className="flex flex-col gap-4">
      <StudioToolbar
        left={
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium tabular-nums text-zinc-500">
              {lives.data ? `${visible.length} live${visible.length === 1 ? "" : "s"}` : "Cargando…"}
            </span>
            {testCount > 0 && testCount < list.length ? (
              <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-zinc-600">
                <input
                  type="checkbox"
                  checked={hideTests}
                  onChange={(e) => setHideTests(e.target.checked)}
                  className="accent-zinc-900"
                />
                Ocultar de prueba ({testCount})
              </label>
            ) : null}
            {busy ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Procesando…
              </span>
            ) : null}
          </div>
        }
        right={
          <>
            <StudioIconButton variant="secondary" onClick={lives.reload} aria-label="Actualizar" title="Actualizar">
              <RefreshCw className={`h-4 w-4 ${lives.loading ? "animate-spin" : ""}`} />
            </StudioIconButton>
            <Popover open={menuOpen} onOpenChange={setMenuOpen}>
              <PopoverTrigger asChild>
                <StudioIconButton variant="secondary" aria-label="Mantenimiento de resúmenes" title="Mantenimiento de resúmenes">
                  <MoreHorizontal className="h-4 w-4" />
                </StudioIconButton>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-60 rounded-xl border-zinc-200 p-1.5 shadow-lg">
                <p className="px-2.5 pb-1.5 pt-1 text-[11px] text-zinc-400">El resumen corre solo cada minuto.</p>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => {
                    setMenuOpen(false);
                    runOp("now", { what: "now" });
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-45"
                >
                  <Play className="h-3.5 w-3.5 text-zinc-400" /> Procesar ahora
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => {
                    setMenuOpen(false);
                    runOp("profiles", { what: "profiles" });
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-45"
                >
                  <Users className="h-3.5 w-3.5 text-zinc-400" /> Actualizar perfiles
                </button>
              </PopoverContent>
            </Popover>
          </>
        }
      />

      {report ? (
        <StudioBanner tone="info" onDismiss={() => setReport(null)}>
          <ul className="flex flex-col gap-0.5 text-xs">
            {report.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </StudioBanner>
      ) : null}

      {lives.error ? <ErrorNote onRetry={lives.reload}>{lives.error}</ErrorNote> : null}
      {lives.loading && !lives.data ? <Spinner /> : null}
      {lives.data && !visible.length ? (
        <Card>
          <Empty icon={Tv} title="Todavía no hay lives">
            Cuando la extensión lea tu primer live, aquí aparece con su resumen.
          </Empty>
        </Card>
      ) : null}

      {visible.map((live, i) => (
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
    <Chip tone="border-rose-200 bg-rose-50 text-rose-700">
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500" /> En vivo
    </Chip>
  ) : d?.consolidatedAt ? (
    <Chip tone="border-emerald-200 bg-emerald-50 text-emerald-700">Resumido</Chip>
  ) : (
    <Chip tone="border-amber-200 bg-amber-50 text-amber-800">
      {live.backlog ? `${number(live.backlog)} pendientes` : "Pendiente de resumir"}
    </Chip>
  );

  return (
    <section className="flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex items-start gap-3 p-4 text-left transition-colors hover:bg-zinc-50/60">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-zinc-950">{formatLongDay(live.startedAt)}</h3>
            {status}
            {tiny ? <Chip tone="border-zinc-200 bg-zinc-100 text-zinc-500">De prueba</Chip> : null}
          </div>
          <span className="text-xs text-zinc-500">
            {tiny
              ? `${formatTime(live.startedAt)} · ${number(live.chats)} mensajes`
              : `${formatTime(live.startedAt)} – ${live.online ? "ahora" : formatTime(live.endedAt)} · ${duration(live.startedAt, live.endedAt)}`}
          </span>
          {!open && d?.summary ? <p className="line-clamp-2 block text-xs text-zinc-600">{d.summary}</p> : null}
        </div>
        <ChevronDown className={`mt-0.5 h-4 w-4 shrink-0 text-zinc-400 transition ${open ? "rotate-180" : ""}`} />
      </button>

      {open ? (
        <div className="flex flex-col gap-4 border-t border-zinc-100 p-4">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Stat label="Mensajes" value={number(live.chats)} />
            <Stat label="Personas" value={number(live.chatters)} hint="escribieron" />
            <Stat label="Compras" value={number(live.orders)} hint={live.units !== live.orders ? `${number(live.units)} artículos` : undefined} />
            <Stat label="Resumen" value={d ? ago(d.updatedAt) : "—"} hint={d?.data.mood || undefined} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" icon={MessagesSquare} onClick={() => setTalk(true)}>
              Ver conversación
            </Button>
            <Button size="sm" variant="soft" icon={Film} onClick={() => setVideo(true)}>
              Repetición
            </Button>
            <span className="text-xs text-zinc-500">Voz + chat en orden · el video con el sobre de cada orden.</span>
          </div>
          <ConversationDrawer live={live} isOpen={talk} onClose={() => setTalk(false)} />
          {video ? <RecordingDrawer live={live} isOpen={video} onClose={() => setVideo(false)} /> : null}

          {d?.summary ? (
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-medium uppercase tracking-wide text-zinc-400">Qué pasó</span>
              <p className="block whitespace-pre-wrap text-sm leading-relaxed text-zinc-700">{d.summary}</p>
            </div>
          ) : (
            <p className="block text-sm text-zinc-400">Sin resumen todavía.</p>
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
                <span className="text-[11px] font-medium uppercase tracking-wide text-zinc-400">Momentos</span>
                <ul className="flex flex-col gap-1.5">
                  {d.data.moments.slice(-8).map((m, i) => (
                    <li key={i} className="flex gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50 px-3 py-2 text-xs text-zinc-800">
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
                  <span className="text-[11px] font-medium uppercase tracking-wide text-zinc-400">Los que más hablaron</span>
                  <div className="flex flex-wrap gap-1.5">
                    {live.topChatters.map((t, i) => (
                      <Chip key={t.username} tone={i === 0 ? "border-amber-200 bg-amber-50 text-amber-800" : undefined}>
                        {i === 0 ? "👑 " : ""}@{t.username} · {t.n}
                      </Chip>
                    ))}
                  </div>
                </div>
              ) : null}

              {d?.data.openQuestions.length ? (
                <div className="flex flex-col gap-2">
                  <span className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-zinc-400">
                    <HelpCircle className="h-3.5 w-3.5" /> Preguntas sin responder
                  </span>
                  <ul className="flex flex-col gap-1.5">
                    {d.data.openQuestions.map((q, i) => (
                      <li key={i} className="flex flex-col rounded-lg border border-sky-200/80 bg-sky-50/70 px-3 py-2 text-xs">
                        <span className="font-semibold text-sky-900">@{q.username}</span>
                        <span className="text-sky-950">{q.question}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </div>

          {!live.online && !d?.consolidatedAt ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3">
              <Button size="sm" variant="soft" icon={Play} busy={busy === `finish:${live.liveId}`} disabled={busy !== null} onClick={onFinish}>
                Generar resumen completo
              </Button>
              <span className="text-xs text-zinc-500">Resumen final, perfiles y lore de este live.</span>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
